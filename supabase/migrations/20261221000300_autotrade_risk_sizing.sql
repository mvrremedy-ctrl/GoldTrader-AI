-- Auto Trade 1.0: lot size is calculated by the MT5 EA from live account equity and broker symbol contract specifications, never hardcoded by the signal service.
alter table public.mt5_trade_commands alter column volume drop not null;
alter table public.mt5_trade_commands drop constraint if exists mt5_trade_commands_volume_check;
alter table public.mt5_trade_commands add constraint mt5_trade_commands_volume_check check (volume is null or volume > 0);
