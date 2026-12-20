-- GoldTrader AI: read-only MetaTrader 5 bridge
-- Run once in Supabase SQL Editor. No broker passwords are stored.
create table if not exists public.mt5_pairing_codes (
  id uuid primary key default gen_random_uuid(),
  app_key_hash text not null,
  code_hash text not null unique,
  expires_at timestamptz not null,
  claimed_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists mt5_pairing_codes_expiry_idx
  on public.mt5_pairing_codes (expires_at);

create table if not exists public.mt5_bridge_devices (
  id uuid primary key default gen_random_uuid(),
  app_key_hash text not null,
  token_hash text not null unique,
  broker_server text,
  account_login text,
  account_currency text,
  balance numeric,
  equity numeric,
  free_margin numeric,
  open_positions integer,
  symbol text,
  bid numeric,
  ask numeric,
  candles jsonb not null default '[]'::jsonb,
  last_seen timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists mt5_bridge_devices_app_key_idx
  on public.mt5_bridge_devices (app_key_hash, last_seen desc);

alter table public.mt5_pairing_codes enable row level security;
alter table public.mt5_bridge_devices enable row level security;
revoke all on public.mt5_pairing_codes from anon, authenticated;
revoke all on public.mt5_bridge_devices from anon, authenticated;
grant all on public.mt5_pairing_codes to service_role;
grant all on public.mt5_bridge_devices to service_role;

comment on table public.mt5_bridge_devices is
  'Read-only MT5 demo telemetry. Access only through the authenticated mt5-bridge Edge Function.';
