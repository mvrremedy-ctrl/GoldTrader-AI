# GoldTrader-AI

A mobile-friendly XAUUSD (gold) market research dashboard.

## Current features
- Indicative XAU/USD spot quote from the XAUS Gold Data API
- Recorded intraday price series (1 to 48 hours)
- Line chart with EMA 20 and EMA 50
- RSI 14 and a rule-based BUY / SELL / WAIT research signal
- Manual refresh; cached requests for 30–60 seconds
- Provider freshness status and source timestamps

## Deploy on Streamlit Community Cloud
- Repository: `mvrremedy-ctrl/GoldTrader-AI`
- Branch: `main`
- Main file path: `app.py`

## Data limitations
- XAUS provides indicative spot reference prices, not tradable broker quotes.
- The intraday endpoint provides sampled prices, not true OHLC candles. The app therefore uses a line chart and does not invent candle open/high/low values or ATR.
- Signals are computed from sampled third-party data and may differ from your MT5 broker feed.
- Check provider freshness and compare every price with MT5.

## Safety
- Educational/research prototype only. No guarantee of profit and not financial advice.
- This app does not connect to a broker or place orders.
- Never commit broker passwords, account numbers, API keys, or other secrets.
- Demo-test and verify data before relying on any analysis.
