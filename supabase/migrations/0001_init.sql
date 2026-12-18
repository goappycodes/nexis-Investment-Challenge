-- OUTCLASS · ₹1 Crore Challenge: Supabase schema
--
-- The Next.js server is the only client: it signs students and faculty in,
-- runs the game engine (src/lib/data/engine.ts) and writes through
-- apply_changes(), which commits every change of one action in a single
-- transaction. Row-level security is enabled with no policies, so the public
-- (publishable/anon) key can read or write nothing; the server uses the
-- secret key.

-- ---------------------------------------------------------------- tables
create table public.app_meta (
  id         smallint primary key default 1 check (id = 1),
  rev        bigint      not null default 0,          -- bumps on every change; clients poll it
  config     jsonb       not null,                    -- ChallengeConfig
  snapshot_at timestamptz,                            -- last portfolio-value snapshot
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.students (
  id         text primary key,
  roll_no    text not null unique,
  name       text not null,
  cash       numeric(16,2) not null check (cash >= 0),
  pin_hash   text not null,
  hue        smallint not null default 220,
  joined_at  timestamptz not null default now(),
  demo       boolean not null default false,
  game       jsonb not null default '{}'::jsonb,      -- XP, streak, badges, quests, XP log
  rev        integer not null default 0,              -- optimistic lock: no lost updates
  created_at timestamptz not null default now()
);

create table public.transactions (
  id          text primary key,
  student_id  text not null references public.students (id) on delete cascade,
  symbol      text not null,
  side        text not null check (side in ('BUY', 'SELL')),
  qty         numeric(18,4) not null check (qty > 0),
  price       numeric(16,4) not null check (price > 0),
  quote_price numeric(16,4) not null,
  fees        numeric(12,2) not null default 0,
  cash_flow   numeric(16,2) not null,
  at          timestamptz not null
);
create index transactions_student_at on public.transactions (student_id, at);

-- Portfolio value over time, one row per student (the engine thins it to 1,500 points).
create table public.student_history (
  student_id text primary key references public.students (id) on delete cascade,
  points     jsonb not null default '[]'::jsonb       -- [{ t: epoch ms, v: value }]
);

create table public.activity (
  id         text primary key,
  student_id text not null references public.students (id) on delete cascade,
  kind       text not null,
  icon       text not null default '',
  text       text not null,
  at         timestamptz not null
);
create index activity_at on public.activity (at desc);

-- Full snapshots taken before resets, removals, imports and restores.
create table public.backups (
  id     bigint generated always as identity primary key,
  at     timestamptz not null default now(),
  reason text not null,
  state  jsonb not null
);

alter table public.app_meta        enable row level security;
alter table public.students        enable row level security;
alter table public.transactions    enable row level security;
alter table public.student_history enable row level security;
alter table public.activity        enable row level security;
alter table public.backups         enable row level security;

-- ------------------------------------------------------------- helpers
create or replace function public.iso(ts timestamptz)
returns text language sql immutable as $$
  select to_char(ts at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"');
$$;

-- ----------------------------------------------------------- get_state
-- Whole challenge as one JSON document in the engine's AppState shape.
-- p_history: 'all' = every point, 'self' = only p_student's history,
-- 'recent' = p_student's full history + everyone's last 26 hours.
create or replace function public.get_state(p_history text default 'recent', p_student text default null)
returns jsonb language sql stable security definer set search_path = public as $$
  select case when m.id is null then null else jsonb_build_object(
    'version', 1,
    'rev', m.rev,
    'createdAt', iso(m.created_at),
    'updatedAt', iso(m.updated_at),
    'snapshotAt', iso(m.snapshot_at),
    'config', m.config,
    'students', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', s.id, 'rollNo', s.roll_no, 'name', s.name, 'cash', s.cash, 'pin', s.pin_hash,
        'hue', s.hue, 'joinedAt', iso(s.joined_at), 'demo', s.demo, 'rev', s.rev
      ) order by s.created_at, s.roll_no) from students s), '[]'::jsonb),
    'game', coalesce((select jsonb_object_agg(s.id, s.game) from students s), '{}'::jsonb),
    'transactions', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', t.id, 'studentId', t.student_id, 'symbol', t.symbol, 'side', t.side, 'qty', t.qty,
        'price', t.price, 'quotePrice', t.quote_price, 'fees', t.fees, 'cashFlow', t.cash_flow, 'at', iso(t.at)
      ) order by t.at, t.id) from transactions t), '[]'::jsonb),
    'activity', coalesce((
      select jsonb_agg(x.j order by x.at desc) from (
        select a.at, jsonb_build_object('id', a.id, 'at', iso(a.at), 'studentId', a.student_id,
                                        'kind', a.kind, 'icon', a.icon, 'text', a.text) j
        from activity a order by a.at desc limit 300) x), '[]'::jsonb),
    'history', coalesce((
      select jsonb_object_agg(h.student_id,
        case
          when p_history = 'all' or h.student_id = p_student then h.points
          else coalesce((select jsonb_agg(e) from jsonb_array_elements(h.points) e
                         where (e->>'t')::bigint >= (extract(epoch from now() - interval '26 hours') * 1000)::bigint), '[]'::jsonb)
        end)
      from student_history h
      where p_history in ('all', 'recent') or h.student_id = p_student), '{}'::jsonb)
  ) end
  from (select 1) one left join app_meta m on m.id = 1;
$$;

-- ------------------------------------------------------- apply_changes
-- Applies one action's change-set atomically. Student rows carry the rev
-- they were read at; if someone else changed that student in between, the
-- whole action rolls back with SQLSTATE 40001 and the server retries it.
create or replace function public.apply_changes(p jsonb)
returns bigint language plpgsql security definer set search_path = public as $$
declare
  r jsonb;
  n integer;
  new_rev bigint;
begin
  if p ? 'init' then
    insert into app_meta (id, config, created_at) values (1, p->'init', now()) on conflict (id) do nothing;
    get diagnostics n = row_count;
    if n = 0 then raise exception 'already initialised' using errcode = '40001'; end if;
  end if;

  if jsonb_typeof(p->'config') = 'object' then
    update app_meta set config = p->'config' where id = 1;
  end if;

  delete from students where id in (select jsonb_array_elements_text(coalesce(p->'studentsDelete', '[]')));

  for r in select * from jsonb_array_elements(coalesce(p->'studentsUpsert', '[]')) loop
    if jsonb_typeof(r->'expectRev') = 'number' then
      update students set
        roll_no = r->>'rollNo', name = r->>'name', cash = (r->>'cash')::numeric, pin_hash = r->>'pin',
        hue = (r->>'hue')::smallint, demo = (r->>'demo')::boolean, game = r->'game', rev = rev + 1
      where id = r->>'id' and rev = (r->>'expectRev')::integer;
      get diagnostics n = row_count;
      if n = 0 then raise exception 'student % changed concurrently', r->>'id' using errcode = '40001'; end if;
    else
      insert into students (id, roll_no, name, cash, pin_hash, hue, joined_at, demo, game)
      values (r->>'id', r->>'rollNo', r->>'name', (r->>'cash')::numeric, r->>'pin', (r->>'hue')::smallint,
              coalesce((r->>'joinedAt')::timestamptz, now()), (r->>'demo')::boolean, r->'game');
    end if;
  end loop;

  delete from transactions where id in (select jsonb_array_elements_text(coalesce(p->'txnsDelete', '[]')));
  insert into transactions (id, student_id, symbol, side, qty, price, quote_price, fees, cash_flow, at)
  select x.id, x."studentId", x.symbol, x.side, x.qty, x.price, x."quotePrice", x.fees, x."cashFlow", x.at
  from jsonb_to_recordset(coalesce(p->'txnsInsert', '[]')) as x(
    id text, "studentId" text, symbol text, side text, qty numeric, price numeric,
    "quotePrice" numeric, fees numeric, "cashFlow" numeric, at timestamptz)
  on conflict (id) do nothing;

  insert into student_history (student_id, points)
  select key, value from jsonb_each(coalesce(p->'historyUpsert', '{}'))
  on conflict (student_id) do update set points = excluded.points;

  -- Resets wipe a student's whole feed, not just the entries the server loaded.
  delete from activity where student_id in (select jsonb_array_elements_text(coalesce(p->'activityClear', '[]')));
  insert into activity (id, student_id, kind, icon, text, at)
  select x.id, x."studentId", x.kind, x.icon, x.text, x.at
  from jsonb_to_recordset(coalesce(p->'activityInsert', '[]')) as x(
    id text, "studentId" text, kind text, icon text, text text, at timestamptz)
  where exists (select 1 from students s where s.id = x."studentId")
  on conflict (id) do nothing;

  if jsonb_typeof(p->'backup') = 'object' then
    insert into backups (reason, state) values (p->'backup'->>'reason', p->'backup'->'state');
    delete from backups where id not in (select id from backups order by id desc limit 30);
  end if;

  update app_meta set
    rev = rev + 1,
    updated_at = now(),
    snapshot_at = case when (p->>'snapshot')::boolean then now() else snapshot_at end
  where id = 1
  returning rev into new_rev;
  return new_rev;
end;
$$;

-- Only the server (service role / secret key) may call these.
revoke all on function public.get_state(text, text) from public, anon, authenticated;
revoke all on function public.apply_changes(jsonb) from public, anon, authenticated;
grant execute on function public.get_state(text, text) to service_role;
grant execute on function public.apply_changes(jsonb) to service_role;

-- Newer Supabase projects don't expose new tables automatically: only the
-- server (service_role) may touch these. anon/authenticated get nothing.
grant usage on schema public to service_role;
grant select, insert, update, delete on all tables in schema public to service_role;
grant usage, select on all sequences in schema public to service_role;
revoke all on all tables in schema public from anon, authenticated;
