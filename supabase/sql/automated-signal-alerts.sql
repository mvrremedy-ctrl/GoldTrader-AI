-- GoldTrader AI automated signal alert storage
create table if not exists public.signal_events (
  event_id text primary key,
  symbol text not null,
  timeframe text not null,
  candle_time timestamptz not null,
  signal text not null check (signal in ('POTENTIAL BUY','POTENTIAL SELL','BUY','SELL')),
  reason text not null,
  strategy text not null,
  entry numeric,
  sl numeric,
  tp1 numeric,
  tp2 numeric,
  rr numeric,
  created_at timestamptz not null default now()
);
alter table public.signal_events enable row level security;
revoke all on public.signal_events from anon, authenticated;
grant all on public.signal_events to service_role;
