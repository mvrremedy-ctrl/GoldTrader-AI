"""Read-only XAUUSD dashboard using XAUS spot and recorded intraday prices."""
from datetime import datetime, timezone
import time

import pandas as pd
import plotly.graph_objects as go
import requests
import streamlit as st

st.set_page_config(page_title="GoldTrader AI", page_icon="🟡", layout="wide")
st.title("🟡 GoldTrader AI")
st.caption("XAUUSD research dashboard · Read-only · No trade execution")

API = "https://xaus.com/api/v1"

@st.cache_data(ttl=30, show_spinner=False)
def get_json(url: str, params: dict | None = None) -> dict:
    response = requests.get(url, params=params, timeout=20)
    response.raise_for_status()
    return response.json()

@st.cache_data(ttl=60, show_spinner=False)
def get_intraday(hours: int) -> dict:
    return get_json(f"{API}/intraday", {"symbol": "xau", "hours": hours})

with st.sidebar:
    st.header("Settings")
    hours = st.selectbox("Intraday chart range", [1, 6, 12, 24, 48], index=3, format_func=lambda x: f"{x} hours")
    if st.button("↻ Refresh data", use_container_width=True):
        st.cache_data.clear()

try:
    spot = get_json(f"{API}/spot", {"compact": "1"})
    series = get_intraday(hours)
except requests.RequestException as exc:
    st.error("Unable to reach the gold data provider right now.")
    st.caption(f"Connection detail: {exc}")
    st.info("Try Refresh data again later. No price or signal is being guessed.")
    st.stop()
except (ValueError, KeyError) as exc:
    st.error("The data provider returned an unexpected response.")
    st.caption(str(exc))
    st.stop()

state = spot.get("data_state", {})
status = state.get("status", "unknown")
price = spot.get("spot_usd_oz")
price_as_of = spot.get("price_as_of") or state.get("as_of") or spot.get("updated_at")
if price is None or status == "unavailable":
    st.error("A real gold spot price is not currently available.")
    st.stop()

age = state.get("age_seconds")
if status == "stale":
    st.warning(f"Provider reports a stale last-known real price. Age reported: {age} seconds. Do not use it as a live quote.")
elif status != "fresh":
    st.warning(f"Provider freshness status: {status}. Verify the timestamp before using this information.")

points = series.get("points", [])
if not points:
    st.warning("No intraday observations are available for the selected range. The spot quote is shown, but no chart signal can be calculated.")
    st.metric("Gold spot (USD / troy oz)", f"${float(price):,.2f}")
    st.caption(f"Price timestamp: {price_as_of or 'not supplied'} · Source: XAUS")
    st.stop()

df = pd.DataFrame(points)
if not {"t", "p"}.issubset(df.columns):
    st.error("Intraday data format was not recognized.")
    st.stop()

df["time"] = pd.to_datetime(df["t"], unit="s", utc=True)
df["close"] = pd.to_numeric(df["p"], errors="coerce")
df = df.dropna(subset=["time", "close"]).sort_values("time").drop_duplicates("time")
if len(df) < 50:
    st.warning(f"Only {len(df)} intraday observations are available. At least 50 are needed for the EMA 50 analysis.")
    st.metric("Gold spot (USD / troy oz)", f"${float(price):,.2f}")
    st.caption(f"Price timestamp: {price_as_of or 'not supplied'} · Source: XAUS")
    st.stop()

df["ema20"] = df["close"].ewm(span=20, adjust=False).mean()
df["ema50"] = df["close"].ewm(span=50, adjust=False).mean()
delta = df["close"].diff()
gain = delta.clip(lower=0).ewm(alpha=1/14, adjust=False).mean()
loss = (-delta.clip(upper=0)).ewm(alpha=1/14, adjust=False).mean()
rs = gain / loss.replace(0, float("nan"))
df["rsi14"] = 100 - 100 / (1 + rs)

latest = df.iloc[-1]
if latest["ema20"] > latest["ema50"] and 50 < latest["rsi14"] < 70:
    signal = "BUY"
    reason = "EMA20 is above EMA50 and RSI shows positive, non-extreme momentum."
elif latest["ema20"] < latest["ema50"] and 30 < latest["rsi14"] < 50:
    signal = "SELL"
    reason = "EMA20 is below EMA50 and RSI shows negative, non-extreme momentum."
else:
    signal = "WAIT"
    reason = "Trend and momentum conditions do not agree."

a, b, c = st.columns(3)
a.metric("Gold spot (USD / troy oz)", f"${float(price):,.2f}")
b.metric("Research signal", signal)
c.metric("RSI (14)", f"{float(latest['rsi14']):.1f}")

st.caption(f"Spot timestamp: {price_as_of or 'not supplied'} · Last intraday sample: {latest['time']} · XAUS data status: {status}")
if status == "fresh":
    st.success("Provider reports a fresh spot quote.")
st.write(reason)
st.caption("Signal is calculated from recorded intraday price samples, not broker candles. It is a rule-based research output, not a prediction or trade recommendation.")

fig = go.Figure()
fig.add_trace(go.Scatter(x=df["time"], y=df["close"], name="Recorded XAU price", mode="lines"))
fig.add_trace(go.Scatter(x=df["time"], y=df["ema20"], name="EMA 20", mode="lines"))
fig.add_trace(go.Scatter(x=df["time"], y=df["ema50"], name="EMA 50", mode="lines"))
fig.update_layout(
    title=f"Recorded XAU/USD prices · Last {hours} hours",
    xaxis_title="Time (UTC)", yaxis_title="USD per troy ounce",
    height=500, margin=dict(l=10, r=10, t=45, b=10),
    legend=dict(orientation="h", yanchor="bottom", y=1.02, xanchor="right", x=1),
)
st.plotly_chart(fig, use_container_width=True)

left, right = st.columns(2)
left.metric("EMA 20", f"${float(latest['ema20']):,.2f}")
right.metric("EMA 50", f"${float(latest['ema50']):,.2f}")

with st.expander("Latest recorded samples"):
    st.dataframe(df[["time", "close", "ema20", "ema50", "rsi14"]].tail(15).sort_values("time", ascending=False), use_container_width=True)

st.divider()
st.warning(
    "XAUS provides indicative spot reference prices, not tradable broker quotes. "
    "The intraday series is sampled price data, not true OHLC candles; no candle open/high/low or ATR is fabricated. "
    "Compare every observation with your MT5 broker feed. No order, stop-loss, or take-profit is sent."
)
st.markdown("Data source: [XAUS Gold Data API](https://xaus.com/api/) · Prototype only · Not financial advice")
