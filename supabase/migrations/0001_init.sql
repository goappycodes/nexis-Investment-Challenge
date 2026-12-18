-- OUTCLASS · ₹1 Crore Challenge: Supabase schema
-- Mirrors the local-mode AppState (src/lib/data/types.ts) so data can be
-- imported from a faculty JSON backup without reshaping.
--
-- Roles: every signed-in user has a row in public.profiles with role
-- 'student' or 'faculty'. Students see their own trades and the public
-- leaderboard; faculty see and manage everything.

create extension if not exists pgcrypto;

-- ---------------------------------------------------------------- config
create table public.challenge_config (
  id                   smallint primary key default 1 check (id = 1), -- single row
  name                 text        not null default 'OUTCLASS · ₹1 Crore Challenge',
  starting_cash        numeric(16,2) not null default 10000000,
  start_date           date        not null,
  end_date             date        not null,
  trading_frozen       boolean     not null default false,
  allow_short          boolean     not null default false,
  costs_enabled        boolean     not null default true,
  brokerage_bps        numeric(8,2) not null default 3,
  brokerage_cap        numeric(10,2) not null default 20,
  slippage_bps         numeric(8,2) not null default 5,
  enforce_market_hours boolean     not null default true,
  max_position_pct     numeric(5,2) not null default 0,
  announcement         text        not null default '',
  updated_at           timestamptz not null default now(),
  check (end_date >= start_date)
);

-- -------------------------------------------------------------- profiles
create table public.profiles (
  id         uuid primary key references auth.users (id) on delete cascade,
  role       text not null default 'student' check (role in ('student', 'faculty')),
  name       text not null,
  roll_no    text unique,                      -- students only, e.g. OC26-01
  hue        smallint not null default 220 check (hue between 0 and 360),
  cash       numeric(16,2) not null default 10000000 check (cash >= 0),
  joined_at  timestamptz not null default now()
);
create index on public.profiles (role);

create or replace function public.is_faculty()
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.profiles where id = auth.uid() and role = 'faculty');
$$;

-- ---------------------------------------------------------- transactions
create table public.transactions (
  id          uuid primary key default gen_random_uuid(),
  student_id  uuid not null references public.profiles (id) on delete cascade,
  symbol      text not null,
  side        text not null check (side in ('BUY', 'SELL')),
  qty         numeric(18,4) not null check (qty > 0),
  price       numeric(16,4) not null check (price > 0),   -- fill price incl. slippage
  fees        numeric(12,2) not null default 0,
  cash_flow   numeric(16,2) not null,                       -- negative for buys
  quote_price numeric(16,4),                                -- reference price before slippage
  quote_src   text,                                         -- mock | mfapi | ...
  at          timestamptz not null default now()
);
create index on public.transactions (student_id, at desc);

-- ---------------------------------------------------------- gamification
create table public.game_state (
  student_id         uuid primary key references public.profiles (id) on delete cascade,
  xp                 integer not null default 0,
  streak             integer not null default 0,
  last_check_in      date,
  visit_days         date[] not null default '{}',
  leaderboard_days   date[] not null default '{}',
  quests_done        jsonb  not null default '{}'::jsonb   -- { "2026-12-18": ["any-trade", ...] }
);

create table public.achievements (
  student_id     uuid not null references public.profiles (id) on delete cascade,
  achievement_id text not null,
  unlocked_at    timestamptz not null default now(),
  primary key (student_id, achievement_id)
);

create table public.xp_log (
  id         bigint generated always as identity primary key,
  student_id uuid not null references public.profiles (id) on delete cascade,
  amount     integer not null,
  reason     text not null,
  at         timestamptz not null default now()
);
create index on public.xp_log (student_id, at desc);

-- Portfolio value snapshots for charts and 24h rank movement.
create table public.value_history (
  student_id uuid not null references public.profiles (id) on delete cascade,
  t          timestamptz not null,
  v          numeric(16,2) not null,
  primary key (student_id, t)
);

-- Public trading-floor feed.
create table public.activity (
  id         uuid primary key default gen_random_uuid(),
  student_id uuid not null references public.profiles (id) on delete cascade,
  kind       text not null check (kind in ('trade','achievement','levelup','bonus','join','quest')),
  icon       text not null default '',
  text       text not null,
  at         timestamptz not null default now()
);
create index on public.activity (at desc);

-- ------------------------------------------------------------------ RLS
alter table public.challenge_config enable row level security;
alter table public.profiles         enable row level security;
alter table public.transactions     enable row level security;
alter table public.game_state       enable row level security;
alter table public.achievements     enable row level security;
alter table public.xp_log           enable row level security;
alter table public.value_history    enable row level security;
alter table public.activity         enable row level security;

-- Everyone signed in can read the rules, the roster (leaderboard needs
-- names and cash) and public game data; only faculty can change them.
create policy "config readable"   on public.challenge_config for select to authenticated using (true);
create policy "config faculty"    on public.challenge_config for all    to authenticated using (public.is_faculty()) with check (public.is_faculty());

create policy "profiles readable" on public.profiles for select to authenticated using (true);
create policy "profiles faculty"  on public.profiles for all    to authenticated using (public.is_faculty()) with check (public.is_faculty());

-- Trades: the leaderboard values portfolios, so holdings are visible to the
-- batch (as on most contest platforms). Writes only via place_trade().
create policy "trades readable"   on public.transactions for select to authenticated using (true);
create policy "trades faculty"    on public.transactions for all    to authenticated using (public.is_faculty()) with check (public.is_faculty());

-- XP and streaks change only through the server (service role), so students cannot edit their own score.
create policy "game readable"     on public.game_state   for select to authenticated using (true);
create policy "game faculty"      on public.game_state   for all    to authenticated using (public.is_faculty()) with check (public.is_faculty());

create policy "badges readable"   on public.achievements for select to authenticated using (true);
create policy "badges faculty"    on public.achievements for all    to authenticated using (public.is_faculty()) with check (public.is_faculty());

create policy "xp own read"       on public.xp_log       for select to authenticated using (student_id = auth.uid() or public.is_faculty());
create policy "xp faculty"        on public.xp_log       for all    to authenticated using (public.is_faculty()) with check (public.is_faculty());

create policy "history readable"  on public.value_history for select to authenticated using (true);
create policy "history faculty"   on public.value_history for all    to authenticated using (public.is_faculty()) with check (public.is_faculty());

create policy "activity readable" on public.activity     for select to authenticated using (true);
create policy "activity faculty"  on public.activity     for all    to authenticated using (public.is_faculty()) with check (public.is_faculty());

-- ------------------------------------------------------------ trading RPC
-- Atomic order placement. The app server validates market hours, lot sizes
-- and the price (from its quote feed) and calls this with the service role;
-- the row lock stops two quick orders from overspending.
create or replace function public.place_trade(
  p_student uuid, p_symbol text, p_side text, p_qty numeric,
  p_price numeric, p_fees numeric, p_quote_price numeric, p_quote_src text
) returns public.transactions
language plpgsql security definer set search_path = public as $$
declare
  cfg   public.challenge_config;
  bal   numeric;
  held  numeric;
  flow  numeric;
  rec   public.transactions;
begin
  select * into cfg from public.challenge_config where id = 1;
  if cfg.trading_frozen then raise exception 'Trading is paused by the faculty.'; end if;

  select cash into bal from public.profiles where id = p_student and role = 'student' for update;
  if not found then raise exception 'Unknown student.'; end if;

  flow := case when p_side = 'BUY' then -(p_qty * p_price + p_fees) else (p_qty * p_price - p_fees) end;

  if p_side = 'BUY' and bal + flow < 0 then
    raise exception 'Not enough cash for this order.';
  end if;

  if p_side = 'SELL' and not cfg.allow_short then
    select coalesce(sum(case when side = 'BUY' then qty else -qty end), 0) into held
      from public.transactions where student_id = p_student and symbol = p_symbol;
    if held < p_qty then raise exception 'You can only sell what you hold.'; end if;
  end if;

  update public.profiles set cash = round(bal + flow, 2) where id = p_student;

  insert into public.transactions (student_id, symbol, side, qty, price, fees, cash_flow, quote_price, quote_src)
  values (p_student, p_symbol, p_side, p_qty, p_price, round(p_fees, 2), round(flow, 2), p_quote_price, p_quote_src)
  returning * into rec;
  return rec;
end;
$$;
revoke all on function public.place_trade from public, anon, authenticated;

-- New auth users become students by default; faculty are promoted by SQL:
--   update public.profiles set role = 'faculty', roll_no = null where id = '<uuid>';
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, name, roll_no, cash)
  values (
    new.id,
    coalesce(new.raw_user_meta_data ->> 'name', split_part(new.email, '@', 1)),
    new.raw_user_meta_data ->> 'roll_no',
    coalesce((select starting_cash from public.challenge_config where id = 1), 10000000)
  );
  insert into public.game_state (student_id) values (new.id);
  return new;
end;
$$;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

-- Seed the single config row (edit the dates for your batch).
insert into public.challenge_config (start_date, end_date)
values ('2026-12-14', '2027-04-14')
on conflict (id) do nothing;

-- Live leaderboard updates.
alter publication supabase_realtime add table public.activity, public.transactions;
