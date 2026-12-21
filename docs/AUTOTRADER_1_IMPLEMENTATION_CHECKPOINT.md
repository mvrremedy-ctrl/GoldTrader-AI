# AutoTrader 1.0 implementation checkpoint

## Implemented on this branch
- Fail-closed demo configuration and approval-request schema.
- Approval requests are tied to a specific paired MT5 device and account identity.
- One-time nonce hash and single execution-attempt field are available for the later execution protocol.
- Browser and authenticated roles have no direct table privileges.

## Not implemented or enabled
- No signal-to-proposal creation endpoint.
- No owner-authenticated approval endpoint.
- No MT5 order polling or order-placement endpoint.
- No execution Expert Advisor.
- No live trading capability.

## Why execution remains blocked
The current website uses a browser-generated pairing key stored locally. It is not a secure owner login and must not be treated as sufficient authentication for approving financial orders. Before approval buttons can be enabled, connect Supabase Auth (or another verified owner-authentication method) and bind the authenticated owner to the paired device. The later Edge Function must validate that identity server-side.

## Next engineering steps
1. Implement owner authentication and device ownership binding.
2. Implement server-side creation of proposals from fresh, confirmed M5 signal events only.
3. Implement authenticated approve/reject with immutable trade parameters and a short expiry.
4. Implement separate demo-only MT5 execution EA with account/server allowlist, broker contract validation, risk sizing via OrderCalcProfit, one-shot command consumption, SL/TP checks, daily limits and kill switch.
5. Test replay, stale signal, changed parameters, wrong account, market closed, rejected order, partial fill and disconnect cases.

**Safety:** execution remains disabled and emergency stop remains enabled by default. Do not deploy or enable execution until all steps are complete and tested on the CXM demo account.
