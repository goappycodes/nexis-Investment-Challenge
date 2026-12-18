-- Last good live price per instrument. If the free price feed is briefly
-- unavailable, the server serves these instead of jumping to simulated prices.
create table if not exists public.price_cache (
  symbol     text primary key,
  quote      jsonb not null,
  updated_at timestamptz not null default now()
);
alter table public.price_cache enable row level security;
grant select, insert, update, delete on public.price_cache to service_role;
revoke all on public.price_cache from anon, authenticated;
