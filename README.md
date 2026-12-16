# GoldTrader-AI

A mobile-friendly development project for XAUUSD (gold) market analysis.

## Current stage
The first version is a **rule-based research prototype**. It reads candle data from a CSV file and calculates EMA, RSI, and ATR to produce a BUY / SELL / WAIT *analysis signal*. It does not connect to a broker and cannot place orders.

## Run locally later
1. Install Python 3.10 or newer.
2. Install dependencies: `pip install -r requirements.txt`
3. Put candle data in `data/XAUUSD.csv` with columns: `time,open,high,low,close,volume`.
4. Run: `python src/analyzer.py`

## Safety
- Signals are educational research outputs, not guarantees or financial advice.
- Test with historical data and a demo account before considering any live use.
- No broker passwords, account numbers, API keys, or other secrets belong in this repository.
- Live order execution is intentionally not implemented.
