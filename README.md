# GoldTrader-AI

A mobile-friendly XAUUSD (gold) market research dashboard.

## Current features
- Indicative XAUUSD price feed from Yahoo Finance (`XAUUSD=X`)
- 5-minute, 15-minute, 1-hour, and daily chart choices
- Candlestick chart with EMA 20 and EMA 50
- RSI 14 and ATR 14
- Rule-based BUY / SELL / WAIT research signal
- Manual refresh; cached data refreshes every 60 seconds

## Run locally
1. Install Python 3.10 or newer.
2. Install dependencies: `pip install -r requirements.txt`
3. Run: `streamlit run app.py`

## Deploy free for phone access
1. Sign in to Streamlit Community Cloud using your GitHub account.
2. Create a new app and select this repository: `mvrremedy-ctrl/GoldTrader-AI`.
3. Select the default branch and set the main file path to `app.py`.
4. Deploy. Open the generated app URL in Chrome on your phone.

## Data and limitations
- Yahoo Finance's `XAUUSD=X` feed is an indicative third-party data source. It may be delayed, incomplete, unavailable, or different from the user's broker feed.
- Always compare prices and candles with the broker's MT5 chart.
- The signal is a simple rule-based research output, not a trained AI model or a prediction.
- This app does not connect to a broker, calculate a personalized position size, or place orders.

## Safety
- Educational/research prototype only; no guarantee of profit and not financial advice.
- Test on demo and verify data before relying on any analysis.
- Never commit broker passwords, account numbers, API keys, or other secrets.
- Live order execution is intentionally not implemented.
