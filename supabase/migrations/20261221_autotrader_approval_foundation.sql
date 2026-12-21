-- AutoTrader 1.0 foundation: approval queue and fail-closed demo guardrails.
-- This migration deliberately creates NO order-execution endpoint and grants no client access.
create table if not exists public.autotrader_demo_config (
  id boolean primary key default true check (id = true),
  enabled boolean not null default false,
  emergency_stop boolean not null default true,
  allowed_broker_server text not null default 'CXMDirect-Demo',
  allowed_symbol_prefix text not null default 'XAUUSD',
  max_risk_percent numeric(4,2) not null default 0.25 check (max_risk_percent > 0 and max_risk_percent <= 0.50),
  max_trades_per_day integer not null default 3 check (max_trades_per_day between 1 and 5),
  updated_at timestamptz not null default now()
);

insert into public.autotrader_demo_config (id) values (true)
on conflict (id) do nothing;

create table if not exists public.autotrader_approval_requests (
  id uuid primary key default gen_random_uuid(),
  event_id text not null unique,
  device_id uuid not null references public.mt5_bridge_devices(id) on delete cascade,
  broker_server text not null,
  account_login text not null,
  symbol text not null,
  side text not null check (side in ('BUY','SELL')),
  timeframe text not null check (timeframe = 'M5'),
  signal text not null check (signal = 'CONFIRMED BUY' or signal = 'CONFIRMED SELL'),
  entry_price numeric(20,8) not null check (entry_price > 0),
  stop_loss numeric(20,8) not null check (stop_loss > 0),
  take_profit numeric(20,8) not null check (take_profit > 0),
  requested_volume numeric(12,4) not null check (requested_volume > 0),
  status text not null default 'pending'
    check (status in ('pending','approved','rejected','expired','executing','executed','failed')),
  expires_at timestamptz not null,
  approved_at timestamptz,
  consumed_at timestamptz,
  result_code integer,
  result_message text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check ((side = 'BUY' and stop_loss < entry_price and take_profit > entry_price)
      or (side = 'SELL' and stop_loss > entry_price and take_profit < entry_price))
);

create index if not exists autotrader_approval_pending_idx
  on public.autotrader_approval_requests (status, expires_at)
  where status in ('pending','approved');

alter table public.autotrader_demo_config enable row level security;
alter table public.autotrader_approval_requests enable row level security;
revoke all on public.autotrader_demo_config from anon, authenticated;
revoke all on public.autotrader_approval_requests from anon, authenticated;
grant all on public.autotrader_demo_config to service_role;
grant all on public.autotrader_approval_requests to service_role;

comment on table public.autotrader_demo_config is
  'Fail-closed AutoTrader demo controls. Execution remains disabled and emergency stop enabled by default.';
comment on table public.autotrader_approval_requests is
  'One-time, expiring approval queue. Service-role Edge Functions only; no direct browser or MT5 database access.';
