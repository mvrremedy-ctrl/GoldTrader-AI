# GoldTrader AI — MT5 read-only bridge setup

This bridge is designed for a **Windows MT5 desktop terminal** and starts in read-only mode. It sends account summary data, the selected gold symbol's bid/ask, and completed M5 candles to the GoldTrader AI Supabase Edge Function. It has no order-placement code.

## 1. Apply the database migration

In the NEXORA Supabase project, open **SQL Editor**, paste and run:

`supabase/migrations/20261221_mt5_readonly_bridge.sql` and then `supabase/migrations/20261222_advanced_strategy_data.sql`

The two tables have RLS enabled and no access for `anon` or `authenticated`; only the Edge Function's service role can access them.

## 2. Deploy the Edge Function

From the repository root, with the Supabase CLI linked to the NEXORA project:

```sh
supabase functions deploy mt5-bridge
```

The function uses the existing Supabase project secrets `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY`. Never place the service-role key in the website, EA, or GitHub.

## 3. Add the URL to MT5

In MT5 desktop: **Tools → Options → Expert Advisors → Allow WebRequest for listed URL**. Add:

`https://szuwxrfwlbzbpmyngqnq.supabase.co`

Do not enable DLL imports. The EA does not need them.

## 4. Pair the terminal

1. Open GoldTrader AI → MT5 connection → generate a pairing code.
2. In MT5 desktop, open MetaEditor, create a new Expert Advisor, and paste `mt5/GoldTraderAI_ReadOnly.mq5`.
3. Compile it. Attach it to an XAUUSD chart (or the broker's exact gold symbol).
4. In the EA Inputs, set `PairingCode` to the 10-character code from the web app and confirm `BridgeUrl` points to the deployed function.
5. Keep the terminal connected to the **CXM demo** account. The EA stores its generated bridge token in the MT5 terminal's own Files folder; the pairing code is single-use.

After pairing, clear the PairingCode input (the stored token is reused). Keep MT5 running for live status updates.

## Safety and current limits

- This connector is telemetry-only: it does not call OrderSend, CTrade, or any trade execution API.
- It reports account login/server metadata, balance/equity/free margin, open-position count, quote, up to 600 completed M5 candles, 120 completed H1 candles, 60 completed H4 candles, and 20 D1 candles including the current daily bar for today's open.
- It does not send position tickets, order history, passwords, investor passwords, or API secrets.
- The bridge status turns stale if no heartbeat is received for 45 seconds.
- This first version has no multi-user account login, device revocation UI, or server-side IP rate limiting. Treat pairing codes and the browser's local app key as secrets; do not use on a shared device. Add authenticated user accounts and rate limiting before opening this to public users.
- The EA source is supplied for review but must be compiled and tested on your Windows MT5 terminal. This repository update cannot certify broker-specific symbol names or MT5 build compatibility.
- Keep live trading disabled. This bridge is not a trade copier and does not make signals executable.

## Advanced strategy analysis

The strategy engine includes modular checks for supply/demand base-and-departure zones, PDH/PDL/PDC and previous-week levels, Golden Zone 50–61.8% pullbacks with 78.6% invalidation, confirmed trendline breaks/retests, SMC structure/liquidity/FVG/order-block context, and ATR volatility percentile.

The modules produce analysis votes and diagnostics; they do not independently execute orders. The existing signal engine still requires directional agreement across independent strategy groups, EMA/RSI alignment, a strong candle, and a risk/reward check before a confirmed signal is saved and pushed. Low-volatility conditions are filtered. Higher-timeframe H1/H4 alignment is used when those candles are available.

After applying the migration, redeploy `mt5-bridge` and `check-signals`, then compile and attach the updated read-only EA in MT5. The new higher-timeframe fields will remain empty until the updated EA sends them.
