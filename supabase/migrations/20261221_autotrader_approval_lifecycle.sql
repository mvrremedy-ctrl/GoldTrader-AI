-- AutoTrader 1.0: proposal lifecycle fields. Still fail-closed; no execution is enabled.
alter table public.autotrader_approval_requests
  alter column requested_volume drop not null,
  add column if not exists risk_percent numeric(4,2) not null default 0.25
    check (risk_percent > 0 and risk_percent <= 0.50),
  add column if not exists approval_nonce_hash text,
  add column if not exists execution_attempts integer not null default 0
    check (execution_attempts between 0 and 1),
  add column if not exists broker_order_ticket text,
  add column if not exists broker_deal_ticket text;

create unique index if not exists autotrader_approval_nonce_idx
  on public.autotrader_approval_requests (approval_nonce_hash)
  where approval_nonce_hash is not null;

-- Requests can only transition to approved once; actual state transitions are
-- performed by a service-role Edge Function after owner authentication.
comment on column public.autotrader_approval_requests.approval_nonce_hash is
  'Hash of one-time execution nonce; never store or expose the raw nonce.';
comment on column public.autotrader_approval_requests.execution_attempts is
  'At most one execution attempt is permitted per approved request.';
