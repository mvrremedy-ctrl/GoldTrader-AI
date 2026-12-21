-- Atomic claim for Auto Trade 1.0 command polling.
-- Only service_role may invoke this RPC; the function claims at most one pending command.
create or replace function public.claim_mt5_trade_command(p_device_id uuid)
returns setof public.mt5_trade_commands
language sql
security definer
set search_path = public
as $$
  update public.mt5_trade_commands c
  set status = 'CLAIMED',
      claimed_at = now()
  where c.id = (
    select q.id
    from public.mt5_trade_commands q
    where q.device_id = p_device_id
      and q.status = 'PENDING'
      and q.created_at > now() - interval '2 minutes'
    order by q.created_at asc
    for update skip locked
    limit 1
  )
  returning c.*;
$$;

revoke all on function public.claim_mt5_trade_command(uuid) from public, anon, authenticated;
grant execute on function public.claim_mt5_trade_command(uuid) to service_role;
