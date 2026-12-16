"""Read-only XAUUSD dashboard using XAUS spot and sampled intraday prices."""
from datetime import datetime, timezone

import pandas as pd
import plotly.graph_objects as go
import requests
import streamlit as st

from trade_levels import analyze_ohlc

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
    hours = st.selectbox(
        "Intraday chart range", [1, 6, 12, 24, 48], index=3,
        format_func=lambda x: f"{x} hours",
    )
    timeframe = st.selectbox(
        "Analysis interval", ["5min", "15min", "1h"], index=0,
        format_func=lambda x: {"5min": "5-minute (approx.)", "15min": "15-minute (approx.)", "1h": "1-hour (approx.)"}[x],
    )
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
if df.empty:
    st.error("No valid intraday price observations were returned.")
    st.stop()

# XAUS points are irregularly sampled spot observations, not broker candles.
# Resampling uses the last observed price in each time bucket; it does not create OHLC.
analysis_df = (
    df.set_index("time")["close"]
    .resample(timeframe)
    .last()
    .dropna()
    .rename("close")
    .reset_index()
)

if len(analysis_df) < 50:
    st.warning(
        f"Only {len(analysis_df)} completed price buckets are available for {timeframe}. "
        "At least 50 are needed for EMA 50. Choose a longer chart range."
    )
    st.metric("Gold spot (USD / troy oz)", f"${float(price):,.2f}")
    st.caption(f"Price timestamp: {price_as_of or 'not supplied'} · Source: XAUS")
    st.stop()

analysis_df["ema20"] = analysis_df["close"].ewm(span=20, adjust=False).mean()
analysis_df["ema50"] = analysis_df["close"].ewm(span=50, adjust=False).mean()
delta = analysis_df["close"].diff()
gain = delta.clip(lower=0).ewm(alpha=1 / 14, adjust=False).mean()
loss = (-delta.clip(upper=0)).ewm(alpha=1 / 14, adjust=False).mean()
rs = gain / loss.replace(0, float("nan"))
analysis_df["rsi14"] = 100 - 100 / (1 + rs)
latest = analysis_df.iloc[-1]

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

st.caption(
    f"Spot timestamp: {price_as_of or 'not supplied'} · "
    f"Last analysis sample: {latest['time']} · XAUS data status: {status}"
)
if status == "fresh":
    st.success("Provider reports a fresh spot quote.")
st.write(reason)
st.caption(
    "Signal is a rule-based research output calculated from resampled recorded spot prices. "
    "It is not a prediction or trade recommendation."
)

# MT5-inspired chart styling. XAUS currently provides sampled prices, not OHLC candles,
# so keep the truthful line series until genuine broker candle data is connected.
fig = go.Figure()
fig.add_trace(go.Scatter(
    x=analysis_df["time"], y=analysis_df["close"],
    name="Reference price", mode="lines",
    line=dict(color="#35c98b", width=1.8),
    hovertemplate="Time: %{x|%Y-%m-%d %H:%M UTC}<br>Price: $%{y:,.2f}<extra></extra>",
))
fig.add_trace(go.Scatter(
    x=analysis_df["time"], y=analysis_df["ema20"],
    name="EMA 20", mode="lines",
    line=dict(color="#f2c14e", width=1.2),
    hovertemplate="EMA 20: $%{y:,.2f}<extra></extra>",
))
fig.add_trace(go.Scatter(
    x=analysis_df["time"], y=analysis_df["ema50"],
    name="EMA 50", mode="lines",
    line=dict(color="#65a9ff", width=1.2),
    hovertemplate="EMA 50: $%{y:,.2f}<extra></extra>",
))
fig.update_layout(
    title=dict(text=f"XAUUSD · Approx. {timeframe} · Last {hours} hours", font=dict(color="#e6edf3", size=15)),
    template="plotly_dark",
    paper_bgcolor="#101820",
    plot_bgcolor="#101820",
    font=dict(color="#c9d1d9", family="Arial"),
    xaxis=dict(
        title="Time (UTC)", side="bottom",
        showgrid=True, gridcolor="#263442", zeroline=False,
        showspikes=True, spikemode="across", spikesnap="cursor",
        spikethickness=1, spikecolor="#9aa7b4",
        rangeslider=dict(visible=False),
    ),
    yaxis=dict(
        title="Price (USD)", side="right",
        showgrid=True, gridcolor="#263442", zeroline=False,
        tickformat=",.2f", fixedrange=False,
        showspikes=True, spikemode="across", spikesnap="cursor",
        spikethickness=1, spikecolor="#9aa7b4",
    ),
    hovermode="x unified",
    height=540,
    margin=dict(l=12, r=18, t=52, b=42),
    legend=dict(
        orientation="h", yanchor="bottom", y=1.02,
        xanchor="left", x=0, bgcolor="rgba(16,24,32,0)",
        font=dict(size=11),
    ),
    dragmode="pan",
)
fig.update_xaxes(rangeselector=dict(
    buttons=[
        dict(count=1, label="1h", step="hour", stepmode="backward"),
        dict(count=6, label="6h", step="hour", stepmode="backward"),
        dict(count=1, label="1d", step="day", stepmode="backward"),
        dict(step="all", label="All"),
    ],
    bgcolor="#1d2a36", activecolor="#31506a",
    font=dict(color="#e6edf3"),
))


left, right = st.columns(2)
left.metric("EMA 20", f"${float(latest['ema20']):,.2f}")
right.metric("EMA 50", f"${float(latest['ema50']):,.2f}")

st.subheader("Automatic Trade Analysis")
st.caption(
    "This panel automatically explains the current research bias. "
    "It does not generate executable trade levels from the XAUS reference feed."
)

bias_col, price_col, mt5_col = st.columns(3)
bias_col.metric("Market bias", signal)
price_col.metric("Reference price", f"${float(price):,.2f}")
mt5_col.metric("MT5 demo connection", "Not connected")

st.write("**Why this result?**")
st.write(reason)
st.write(
    f"EMA 20: ${float(latest['ema20']):,.2f} · "
    f"EMA 50: ${float(latest['ema50']):,.2f} · "
    f"RSI 14: {float(latest['rsi14']):.1f}"
)

st.markdown("**Trade Levels · Independent planning mode**")
st.caption(
    "Entry, Stop-loss, and Take-profit are separate price levels. "
    "Changing the market reference price will NOT move your planned levels."
)
trade_col1, trade_col2 = st.columns(2)
with trade_col1:
    trade_direction = st.selectbox("Trade direction", ["BUY", "SELL"], key="trade_direction")
    entry_price = st.number_input(
        "Planned entry (USD)", min_value=0.01, value=float(price),
        step=0.10, format="%.2f", key="planned_entry_price",
        help="Your planned entry price. This field is independent of the market quote."
    )
    planned_sl = st.number_input(
        "Stop-loss price (USD)", min_value=0.01,
        value=max(0.01, float(price) - 5.0), step=0.10,
        format="%.2f", key="planned_sl_price",
        help="Set this level independently. It will not move when Entry changes."
    )
with trade_col2:
    planned_tp = st.number_input(
        "Take-profit price (USD)", min_value=0.01,
        value=float(price) + 10.0, step=0.10,
        format="%.2f", key="planned_tp_price",
        help="Set this level independently. It will not move when Entry changes."
    )
    st.metric("Live reference price", f"${float(price):,.2f}")

risk = abs(entry_price - planned_sl)
reward = abs(planned_tp - entry_price)
valid_direction = (
    planned_sl < entry_price < planned_tp if trade_direction == "BUY"
    else planned_tp < entry_price < planned_sl
)
if risk <= 0 or reward <= 0:
    st.error("Entry, SL, and TP must be different prices.")
elif not valid_direction:
    expected = "SL below Entry and TP above Entry" if trade_direction == "BUY" else "TP below Entry and SL above Entry"
    st.error(f"Invalid {trade_direction} levels. Set {expected}.")
else:
    rr = reward / risk
    st.caption("Your independent planned levels")
    level_a, level_b, level_c, level_d = st.columns(4)
    level_a.metric("Entry", f"${entry_price:,.2f}")
    level_b.metric("Stop-loss", f"${planned_sl:,.2f}")
    level_c.metric("Take-profit", f"${planned_tp:,.2f}")
    level_d.metric("Risk / reward", f"1 : {rr:.2f}")
    st.success(
        f"{trade_direction} plan is mathematically valid: risk ${risk:,.2f} · "
        f"potential reward ${reward:,.2f}."
    )

st.info(
    "Planning mode only: these three levels are independent and stay where you set them, "
    "even when the live reference price moves. The app does not yet choose Entry, SL, or TP "
    "automatically from market structure. XAUS currently supplies sampled prices, not genuine "
    "broker OHLC candles, so candle-based swing levels and ATR cannot be calculated honestly yet. "
    "No order is sent."
)


st.subheader("Automatic Market-Structure Levels · Candle Data Test")
st.caption(
    "Upload completed XAUUSD OHLC candles from your broker. The engine checks EMA trend, "
    "confirmed swing breakouts, and ATR-buffered swing stops. It never uses the XAUS spot line as candles."
)
uploaded_candles = st.file_uploader(
    "Upload XAUUSD candle CSV",
    type=["csv"],
    help="Required columns: time, open, high, low, close. Use completed candles from one timeframe."
)
if uploaded_candles is not None:
    try:
        candle_input = pd.read_csv(uploaded_candles)
        candle_result = analyze_ohlc(candle_input)
        st.metric("Candle-data setup", candle_result["signal"])
        st.write(candle_result["reason"])
        if candle_result["signal"] in ("BUY", "SELL"):
            st.caption("Levels calculated from the uploaded candle file, not a live MT5 connection.")
            ca, cb, cc, cd = st.columns(4)
            ca.metric("Entry", f"${candle_result['entry']:,.2f}")
            cb.metric("Stop-loss", f"${candle_result['stop_loss']:,.2f}")
            cc.metric("Take-profit", f"${candle_result['take_profit']:,.2f}")
            cd.metric("Risk / reward", f"1 : {candle_result['risk_reward']:.2f}")
            st.write(
                f"ATR(14): ${candle_result['atr']:,.2f} · "
                f"Last candle: {candle_result['candle_time']}"
            )
        else:
            if "atr" in candle_result:
                st.caption(
                    f"ATR(14): ${candle_result['atr']:,.2f} · "
                    f"Last confirmed support: ${candle_result['support']:,.2f} · "
                    f"Last confirmed resistance: ${candle_result['resistance']:,.2f}"
                )
    except (ValueError, TypeError, KeyError, pd.errors.ParserError) as exc:
        st.error(f"Could not read this candle CSV: {exc}")
    except Exception as exc:
        st.error(f"Candle analysis could not be completed: {exc}")
else:
    st.info(
        "Waiting for genuine broker candles. Until a CSV is uploaded, this section will not "
        "invent automatic Entry, SL, or TP values. The next step is connecting read-only CXM MT5 candle data."
    )

with st.expander("Latest analysis samples"):
    st.dataframe(
        analysis_df[["time", "close", "ema20", "ema50", "rsi14"]]
        .tail(15).sort_values("time", ascending=False),
        use_container_width=True,
    )

st.divider()
st.warning(
    "Important data limitation: XAUS supplies indicative spot reference prices sampled at irregular intervals, "
    "not tradable broker quotes or genuine M1/M5 OHLC candles. The selected intervals are approximate buckets "
    "using the last observed price; missing buckets are not invented. This cannot support reliable scalping entries, "
    "ATR, candle-based stop-losses, or broker execution. Compare with your MT5 feed. No order is sent."
)
st.markdown("Data source: [XAUS Gold Data API](https://xaus.com/api/) · Prototype only · Not financial advice")
