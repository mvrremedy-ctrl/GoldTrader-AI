"""Market-structure trade-level calculations for genuine OHLC candle data.

This module deliberately does not accept sampled spot-price series as candles.
Input rows must represent completed candles with time, open, high, low, close.
"""
from __future__ import annotations

import pandas as pd


REQUIRED_COLUMNS = {"time", "open", "high", "low", "close"}


def analyze_ohlc(
    candles: pd.DataFrame,
    *,
    swing_left: int = 3,
    swing_right: int = 3,
    atr_period: int = 14,
    atr_buffer: float = 0.20,
    reward_risk: float = 2.0,
) -> dict:
    """Return a conservative breakout setup, or WAIT with a reason."""
    if not REQUIRED_COLUMNS.issubset(candles.columns):
        return {"signal": "WAIT", "reason": "CSV must contain time, open, high, low, close."}

    data = candles.copy()
    for col in ("open", "high", "low", "close"):
        data[col] = pd.to_numeric(data[col], errors="coerce")
    data = data.dropna(subset=["time", "open", "high", "low", "close"])
    data = data.sort_values("time").drop_duplicates("time").reset_index(drop=True)

    if len(data) < max(200, atr_period + swing_left + swing_right + 5):
        return {"signal": "WAIT", "reason": "Upload at least 200 completed candles so EMA200 has enough history."}
    if ((data["high"] < data[["open", "close", "low"]].max(axis=1)) |
        (data["low"] > data[["open", "close", "high"]].min(axis=1))).any():
        return {"signal": "WAIT", "reason": "OHLC values are inconsistent. Check the uploaded candle data."}
    if (data["high"] < data["low"]).any() or (data[["open", "high", "low", "close"]] <= 0).any().any():
        return {"signal": "WAIT", "reason": "Candle prices must be positive and High must be at least Low."}

    prev_close = data["close"].shift(1)
    true_range = pd.concat(
        [
            data["high"] - data["low"],
            (data["high"] - prev_close).abs(),
            (data["low"] - prev_close).abs(),
        ],
        axis=1,
    ).max(axis=1)
    data["atr"] = true_range.rolling(atr_period).mean()
    data["ema20"] = data["close"].ewm(span=20, adjust=False).mean()
    data["ema50"] = data["close"].ewm(span=50, adjust=False).mean()
    data["ema200"] = data["close"].ewm(span=200, adjust=False).mean()

    # A pivot is only usable after swing_right candles have closed.
    pivot_highs: list[tuple[int, float]] = []
    pivot_lows: list[tuple[int, float]] = []
    for i in range(swing_left, len(data) - swing_right):
        window = data.iloc[i - swing_left : i + swing_right + 1]
        if data.at[i, "high"] == window["high"].max() and (window["high"] == data.at[i, "high"]).sum() == 1:
            pivot_highs.append((i, float(data.at[i, "high"])))
        if data.at[i, "low"] == window["low"].min() and (window["low"] == data.at[i, "low"]).sum() == 1:
            pivot_lows.append((i, float(data.at[i, "low"])))

    # The latest candle is treated as closed because the uploader asks for completed candles.
    last_i = len(data) - 1
    last = data.iloc[last_i]
    prior_highs = [(i, p) for i, p in pivot_highs if i < last_i]
    prior_lows = [(i, p) for i, p in pivot_lows if i < last_i]
    if pd.isna(last["atr"]) or not prior_highs or not prior_lows:
        return {"signal": "WAIT", "reason": "Not enough confirmed swing points or ATR data yet."}

    resistance_i, resistance = prior_highs[-1]
    support_i, support = prior_lows[-1]
    atr = float(last["atr"])
    entry = float(last["close"])
    ema_bull = float(last["ema20"]) > float(last["ema50"])
    ema_bear = float(last["ema20"]) < float(last["ema50"])
    above_ema200 = entry > float(last["ema200"])
    below_ema200 = entry < float(last["ema200"])

    if ema_bull and above_ema200 and entry > resistance:
        direction = "BUY"
        stop = support - atr_buffer * atr
        if not stop < entry:
            return {"signal": "WAIT", "reason": "No valid swing-low stop can be placed below the breakout entry."}
        risk = entry - stop
        target = entry + reward_risk * risk
        explanation = "Closed candle broke above the latest confirmed swing high; EMA20 > EMA50 and price is above EMA200."
    elif ema_bear and below_ema200 and entry < support:
        direction = "SELL"
        stop = resistance + atr_buffer * atr
        if not stop > entry:
            return {"signal": "WAIT", "reason": "No valid swing-high stop can be placed above the breakdown entry."}
        risk = stop - entry
        target = entry - reward_risk * risk
        if target <= 0:
            return {"signal": "WAIT", "reason": "Calculated target is invalid; no setup shown."}
        explanation = "Closed candle broke below the latest confirmed swing low; EMA20 < EMA50 and price is below EMA200."
    else:
        return {
            "signal": "WAIT",
            "reason": "No confirmed breakout with EMA20/EMA50 alignment and EMA200 trend confirmation. Waiting is intentional.",
            "atr": atr,
            "ema200": float(last["ema200"]),
            "support": support,
            "resistance": resistance,
        }

    return {
        "signal": direction,
        "reason": explanation,
        "entry": entry,
        "stop_loss": float(stop),
        "take_profit": float(target),
        "risk_reward": float(reward_risk),
        "atr": atr,
        "ema200": float(last["ema200"]),
        "support": support,
        "resistance": resistance,
        "candle_time": str(last["time"]),
    }
