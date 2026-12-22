-- GoldTrader AI advanced strategy data
-- Adds read-only higher-timeframe history required for prior-day/week levels and trend filters.
alter table public.mt5_bridge_devices
  add column if not exists h1_candles jsonb not null default '[]'::jsonb,
  add column if not exists h4_candles jsonb not null default '[]'::jsonb,
  add column if not exists d1_candles jsonb not null default '[]'::jsonb;

comment on column public.mt5_bridge_devices.candles is
  'Completed M5 candles; up to 600 bars for strategy analysis.';
comment on column public.mt5_bridge_devices.h1_candles is
  'Completed H1 candles; read-only higher-timeframe trend context.';
comment on column public.mt5_bridge_devices.h4_candles is
  'Completed H4 candles; read-only higher-timeframe trend context.';
comment on column public.mt5_bridge_devices.d1_candles is
  'Completed D1 candles; previous-day and previous-week reference levels.';
