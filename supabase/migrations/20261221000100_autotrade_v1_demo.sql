-- GoldTrader AI Auto Trade 1.0: server-side command queue and safety settings.
-- Demo-only by design. No client roles can read or write these tables.
create table if not exists public.mt5_autotrade_settings (
  device_id uuid primary key references public.mt5_bridge_devices(id) on delete cascade,
  enabled boolean not null default false,
  environment text not null default 'DEMO' check (environment = 'DEMO'),
  max_risk_percent numeric not null default 0.5 check (max_risk_percent > 0 and max_risk_percent <= 1),
  max_daily_loss_percent numeric not null default 2 check (max_daily_loss_percent > 0 and max_daily_loss_percent <= 3),
  max_open_positions integer not null default 1 check (max_open_positions between 1 and 2),
  max_spread_points integer not null default 80 check (max_spread_points between 1 and 500),
  updated_at timestamptz not null default now()
);
create table if not exists public.mt5_trade_commands (
  id uuid primary key default gen_random_uuid(),
  device_id uuid not null references public.mt5_bridge_devices(id) on delete cascade,
  signal_event_id text not null,
  symbol text not null default 'XAUUSDs',
  side text not null check (side in ('BUY','SELL')),
  volume numeric not null check (volume > 0),
  stop_loss numeric not null,
  take_profit numeric not null,
  status text not null default 'PENDING' check (status in ('PENDING','CLAIMED','EXECUTED','REJECTED','CANCELLED','EXPIRED')),
  result_code integer,
  result_message text,
  broker_ticket text,
  created_at timestamptz not null default now(),
  claimed_at timestamptz,
  completed_at timestamptz,
  unique(device_id, signal_event_id)
);
create index if not exists mt5_trade_commands_pending_idx
  on public.mt5_trade_commands(device_id, status, created_at);
alter table public.mt5_autotrade_settings enable row level security;
alter table public.mt5_trade_commands enable row level security;
revoke all on public.mt5_autotrade_settings from anon, authenticated;
revoke all on public.mt5_trade_commands from anon, authenticated;
grant all on public.mt5_autotrade_settings to service_role;
grant all on public.mt5_trade_commands to service_role;
