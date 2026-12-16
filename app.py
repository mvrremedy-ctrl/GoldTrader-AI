"""Mobile-friendly XAUUSD research dashboard. Read-only; no broker orders."""
from datetime import datetime, timezone

import pandas as pd
import plotly.graph_objects as go
import streamlit as st
import yfinance as yf

st.set_page_config(page_title="GoldTrader AI", page_icon="🟡", layout="wide")
st.title("🟡 GoldTrader AI")
st.caption("XAUUSD research dashboard · Read-only · No trade execution")

TIMEFRAMES = {
    "5 minutes": ("5m", "5d"),
    "15 minutes": ("15m", "1mo"),
    "1 hour": ("1h", "3mo"),
    "1 day": ("1d", "1y"),
}

@st.cache_data(ttl=60, show_spinner=False)
def load_gold(interval: str, period: str) -> pd.DataFrame:
    data = yf.download(
        "XAUUSD=X",
        period=period,
        interval=interval,
        auto_adjust=False,
        progress=False,
        threads=False,
    )
    if data is None or data.empty:
        return pd.DataFrame()
    if isinstance(data.columns, pd.MultiIndex):
        data.columns = data.columns.get_level_values(0)
    data = data.rename(columns={c: str(c).lower() for c in data.columns})
    needed = ["open", "high", "low", "close"]
    if any(c not in data.columns for c in needed):
        return pd.DataFrame()
    data = data.dropna(subset=needed).copy()
    close = data["close"]
    data["ema20"] = close.ewm(span=20, adjust=False).mean()
    data["ema50"] = close.ewm(span=50, adjust=False).mean()
    delta = close.diff()
    gain = delta.clip(lower=0).ewm(alpha=1 / 14, adjust=False).mean()
    loss = (-delta.clip(upper=0)).ewm(alpha=1 / 14, adjust=False).mean()
    rs = gain / loss.replace(0, float("nan"))
    data["rsi14"] = 100 - (100 / (1 + rs))
    previous = close.shift(1)
    tr = pd.concat(
        [
            data["high"] - data["low"],
            (data["high"] - previous).abs(),
            (data["low"] - previous).abs(),
        ],
        axis=1,
    ).max(axis=1)
    data["atr14"] = tr.ewm(alpha=1 / 14, adjust=False).mean()
    return data.dropna(subset=["ema50", "rsi14", "atr14"])

with st.sidebar:
    st.header("Settings")
    timeframe = st.selectbox("Chart timeframe", list(TIMEFRAMES.keys()), index=0)
    st.caption("Data source: Yahoo Finance (XAUUSD=X)")
    refresh = st.button("↻ Refresh data", use_container_width=True)
    if refresh:
        st.cache_data.clear()

interval, period = TIMEFRAMES[timeframe]
with st.spinner("Loading gold market data..."):
    candles = load_gold(interval, period)

if candles.empty or len(candles) < 5:
    st.error("Gold data is temporarily unavailable. Please try Refresh data later.")
    st.info("This dashboard depends on an external market-data provider and may be delayed or unavailable.")
    st.stop()

latest = candles.iloc[-1]
previous = candles.iloc[-2]
price = float(latest["close"])
change = price - float(previous["close"])
change_pct = (change / float(previous["close"])) * 100 if float(previous["close"]) else 0.0

if latest["ema20"] > latest["ema50"] and 50 < latest["rsi14"] < 70:
    signal = "BUY"
    reason = "EMA20 is above EMA50 and RSI shows positive, non-extreme momentum."
elif latest["ema20"] < latest["ema50"] and 30 < latest["rsi14"] < 50:
    signal = "SELL"
    reason = "EMA20 is below EMA50 and RSI shows negative, non-extreme momentum."
else:
    signal = "WAIT"
    reason = "Trend and momentum conditions do not agree."

st.caption(f"Last candle time: {candles.index[-1]} · Data checked: {datetime.now(timezone.utc).strftime('%Y-%m-%d %H:%M UTC')}")
a, b, c, d = st.columns(4)
a.metric("Gold price (USD/oz)", f"${price:,.2f}", f"{change:+.2f} ({change_pct:+.2f}%)")
b.metric("Research signal", signal)
c.metric("RSI (14)", f"{float(latest['rsi14']):.1f}")
d.metric("ATR (14)", f"${float(latest['atr14']):.2f}")

if signal == "BUY":
    st.success("BUY research condition detected")
elif signal == "SELL":
    st.error("SELL research condition detected")
else:
    st.warning("WAIT — no clear research condition")

st.write(reason)
st.caption("This is a rule-based indicator signal, not a prediction or a recommendation to trade.")

chart = go.Figure()
chart.add_trace(go.Candlestick(
    x=candles.index, open=candles["open"], high=candles["high"],
    low=candles["low"], close=candles["close"], name="XAUUSD"
))
chart.add_trace(go.Scatter(x=candles.index, y=candles["ema20"], name="EMA 20", line=dict(width=1.5)))
chart.add_trace(go.Scatter(x=candles.index, y=candles["ema50"], name="EMA 50", line=dict(width=1.5)))
chart.update_layout(
    title=f"XAUUSD · {timeframe}",
    xaxis_title="Time",
    yaxis_title="USD per troy ounce",
    xaxis_rangeslider_visible=False,
    height=520,
    margin=dict(l=10, r=10, t=45, b=10),
    legend=dict(orientation="h", yanchor="bottom", y=1.02, xanchor="right", x=1),
)
st.plotly_chart(chart, use_container_width=True)

st.subheader("Indicator details")
left, right = st.columns(2)
with left:
    st.metric("EMA 20", f"${float(latest['ema20']):,.2f}")
    st.metric("EMA 50", f"${float(latest['ema50']):,.2f}")
with right:
    st.metric("ATR 14", f"${float(latest['atr14']):,.2f}")
    st.metric("Candles analyzed", f"{len(candles):,}")

with st.expander("Latest candle data"):
    st.dataframe(candles.tail(10).sort_index(ascending=False), use_container_width=True)

st.divider()
st.warning(
    "Important: Yahoo Finance data can be delayed, incomplete, or different from your broker's MT5 feed. "
    "Use this for learning and demo research only. Confirm every price on MT5. "
    "No stop-loss, take-profit, or order is sent by this app."
)
st.caption("GoldTrader AI · Prototype · Not financial advice")
