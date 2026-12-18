-- GoldTrader AI: Web Push subscription storage
-- Run this in Supabase SQL Editor for the NEXORA project.
-- The browser never receives service-role credentials or VAPID private keys.

create table if not exists public.push_subscriptions (
  id bigint generated always as identity primary key,
  endpoint text not null unique,
  subscription jsonb not null,
  user_agent text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.push_subscriptions enable row level security;

-- Only trusted Edge Functions using the service role may read or change subscriptions.
revoke all on table public.push_subscriptions from anon, authenticated;
grant all on table public.push_subscriptions to service_role;

create index if not exists push_subscriptions_updated_at_idx
  on public.push_subscriptions (updated_at desc);

comment on table public.push_subscriptions is
  'Web Push endpoints for GoldTrader AI devices. Keep endpoint and subscription keys private; service-role Edge Functions only.';
