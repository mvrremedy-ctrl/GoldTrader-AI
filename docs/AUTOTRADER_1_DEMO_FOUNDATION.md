# AutoTrader 1.0 — approval-required demo foundation

## Current state
- Existing `GoldTraderAI_ReadOnly.mq5` remains read-only and must not be modified into an execution EA.
- This branch adds database structure only. It does not send or execute orders.
- Default configuration is fail-closed: `enabled=false`, `emergency_stop=true`.
- Client roles have no table access. Service-role Edge Functions are the only intended database interface.

## Required execution design before enabling anything
1. Add an authenticated owner approval channel. The current browser-generated app key is not sufficient proof of user identity for financial order approval.
2. Add a server-side signal-to-request function that accepts only fresh, completed CXM M5 signals, validates the paired demo device/server/account, rejects duplicate event IDs, calculates volume from verified contract/tick metadata and risk caps, and creates a short-lived pending request.
3. Add explicit approve/reject actions bound to the authenticated owner and exact request ID + immutable trade parameters. Approval must be one-time and expire quickly.
4. Add a separate MT5 execution EA that identifies the exact CXM demo account, polls only approved requests, revalidates expiry, quote, symbol specification, risk, stop/target and emergency stop, then uses an idempotent request ID before placing one order.
5. Return execution receipts and reconcile actual broker order/deal IDs. Never infer execution from a successful HTTP response alone.
6. Add server-side daily limits, max one open AutoTrader position, kill switch, audit log, and tests for stale/duplicate/replayed/altered requests and live-account rejection.

## Hard safety boundary
No live trading. No auto-approval. No order placement until authentication, account binding, independent risk validation, execution EA and demo test suite are complete and reviewed.
