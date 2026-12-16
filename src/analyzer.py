"""Basic XAUUSD candle analysis. No broker connection or order execution."""

from pathlib import Path
import sys

import numpy as np
import pandas as pd

REQUIRED_COLUMNS = {"time", "open", "high", "low", "close", "volume"}


def rsi(series: pd.Series, period: int = 14) -> pd.Series:
    delta = series.diff()
    gain = delta.clip(lower=0).ewm(alpha=1 / period, adjust=False).mean()
    loss = (-delta.clip(upper=0)).ewm(alpha=1 / period, adjust=False).mean()
    rs = gain / loss.replace(0, np.nan)
    return 100 - (100 / (1 + rs))


def analyze(csv_path: Path) -> dict:
    candles = pd.read_csv(csv_path)
    missing = REQUIRED_COLUMNS - set(candles.columns)
    if missing:
        raise ValueError(f"CSV is missing columns: {', '.join(sorted(missing))}")

    for column in ("open", "high", "low", "close", "volume"):
        candles[column] = pd.to_numeric(candles[column], errors="coerce")
    candles = candles.dropna(subset=["high", "low", "close"]).copy()

    if len(candles) < 60:
        raise ValueError("At least 60 valid candles are required for this prototype.")

    candles["ema20"] = candles["close"].ewm(span=20, adjust=False).mean()
    candles["ema50"] = candles["close"].ewm(span=50, adjust=False).mean()
    candles["rsi14"] = rsi(candles["close"])
    previous_close = candles["close"].shift(1)
    true_range = pd.concat(
        [
            candles["high"] - candles["low"],
            (candles["high"] - previous_close).abs(),
            (candles["low"] - previous_close).abs(),
        ],
        axis=1,
    ).max(axis=1)
    candles["atr14"] = true_range.ewm(alpha=1 / 14, adjust=False).mean()

    latest = candles.iloc[-1]
    signal = "WAIT"
    reason = "Trend and momentum conditions do not agree."

    if latest["ema20"] > latest["ema50"] and 50 < latest["rsi14"] < 70:
        signal = "BUY"
        reason = "EMA20 is above EMA50 and RSI shows positive, non-extreme momentum."
    elif latest["ema20"] < latest["ema50"] and 30 < latest["rsi14"] < 50:
        signal = "SELL"
        reason = "EMA20 is below EMA50 and RSI shows negative, non-extreme momentum."

    return {
        "signal": signal,
        "reason": reason,
        "time": str(latest["time"]),
        "close": round(float(latest["close"]), 3),
        "ema20": round(float(latest["ema20"]), 3),
        "ema50": round(float(latest["ema50"]), 3),
        "rsi14": round(float(latest["rsi14"]), 2),
        "atr14": round(float(latest["atr14"]), 3),
        "candles_used": int(len(candles)),
    }


if __name__ == "__main__":
    file_path = Path(sys.argv[1]) if len(sys.argv) > 1 else Path("data/XAUUSD.csv")
    try:
        result = analyze(file_path)
        print("XAUUSD ANALYSIS — research prototype only")
        for key, value in result.items():
            print(f"{key}: {value}")
        print("\nNo trade has been placed. Verify all data independently.")
    except (OSError, ValueError, pd.errors.ParserError) as exc:
        print(f"Analysis error: {exc}", file=sys.stderr)
        sys.exit(1)
