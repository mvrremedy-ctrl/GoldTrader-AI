# GoldTrader AI

A mobile-friendly XAUUSD (gold) market research prototype, being prepared for a future Android / Google Play release.

## Current web prototype
- Indicative XAU/USD spot quote from the XAUS Gold Data API
- Recorded intraday price series (1 to 48 hours)
- EMA 20, EMA 50, RSI 14, and a basic rule-based BUY / SELL / WAIT research signal
- Approximate time-bucket analysis from irregularly sampled prices
- Manual refresh, caching, and provider freshness indicators
- Manual hypothetical risk/reward calculator

## Important current limitations
- This repository currently contains a **Streamlit web prototype**, not a published Android app.
- XAUS spot prices are indicative reference prices, not executable CXM broker quotes.
- XAUS intraday points are irregularly sampled observations, not genuine OHLC candles. The app must not invent candle open/high/low values or ATR.
- The current signal is a simple rule-based research output, not a trained AI model and not a proven profitable strategy.
- A read-only MT5 bridge source, Supabase Edge Function, and database migration are now scaffolded. They are **not active** until the migration is applied, the function is deployed, and the EA is compiled and paired in Windows MT5.
- There is no order execution or trade-management endpoint. Keep all live trading disabled.
- Do not use this prototype as a basis for live trading decisions.

## Product direction
The planned business model is Free + Premium:
- Free: core gold dashboard and basic educational market analysis.
- Premium (planned): additional analysis tools, saved signal history, and configurable alerts.
- Premium features will not be advertised as available until implemented and tested.

## Development milestones
1. Improve the mobile web experience and make the product's data limitations clear.
2. Deploy and test the read-only CXM MT5 demo bridge; verify server, symbol, bid/ask, and M5 candles against the broker terminal.
3. Add validated analysis, backtesting, transparent performance reporting, and user controls.
4. Build and test the Android app / release bundle (AAB), privacy disclosures, and Google Play listing.
5. Complete Google Play declarations, closed testing where applicable, and applicable legal/regulatory checks before launch.

## Security and safety
- Never commit broker passwords, account numbers, investor passwords, API keys, or other secrets.
- Never ask users to send credentials in chat or store them in source code.
- Start broker integration in read-only demo mode. Any future order-placement feature would require a separate security review, explicit user consent, and robust safeguards.
- Clearly disclose data source, timestamps, delays, and known limitations.
- No guarantee of profit. Trading CFDs and leveraged products involves substantial risk.

## Run locally
Install dependencies from `requirements.txt`, then run:

```bash
streamlit run app.py
```

## Streamlit Community Cloud
- Repository: `mvrremedy-ctrl/GoldTrader-AI`
- Branch: `main`
- Main file: `app.py`
