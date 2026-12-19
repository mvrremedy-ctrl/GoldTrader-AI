-- GoldTrader AI: allow the signal labels emitted by check-signals.
-- Safe to run in the Supabase SQL Editor more than once.
do $$
declare
  constraint_name text;
begin
  for constraint_name in
    select c.conname
    from pg_constraint c
    join pg_class t on t.oid = c.conrelid
    join pg_namespace n on n.oid = t.relnamespace
    where n.nspname = 'public'
      and t.relname = 'signal_events'
      and c.contype = 'c'
      and pg_get_constraintdef(c.oid) ilike '%signal%'
  loop
    execute format('alter table public.signal_events drop constraint %I', constraint_name);
  end loop;
end $$;

alter table public.signal_events
  add constraint signal_events_signal_check
  check (signal in (
    'POTENTIAL BUY',
    'POTENTIAL SELL',
    'CONFIRMED BUY',
    'CONFIRMED SELL',
    'BUY',
    'SELL'
  ));

comment on constraint signal_events_signal_check on public.signal_events is
  'Accepts potential and confirmed XAUUSD signal labels written by the signal engine.';
