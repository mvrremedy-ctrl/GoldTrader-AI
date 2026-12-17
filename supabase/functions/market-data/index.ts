const allowedOrigin = "https://mvrremedy-ctrl.github.io";

function corsHeaders(origin: string | null) {
  return {
    "Access-Control-Allow-Origin": origin === allowedOrigin ? origin : allowedOrigin,
    "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
    "Access-Control-Allow-Methods": "GET, OPTIONS",
    "Vary": "Origin",
  };
}

Deno.serve(async (request: Request) => {
  const headers = corsHeaders(request.headers.get("origin"));
  if (request.method === "OPTIONS") return new Response("ok", { headers });
  if (request.method !== "GET") return Response.json({ status: "method_not_allowed" }, { status: 405, headers });

  const apiKey = Deno.env.get("MARKETAPI_API_KEY");
  if (!apiKey) return Response.json(
    { status: "not_configured", provider: "MarketAPI", symbol: "XAUUSD", timeframe: "M5", candles: [] },
    { status: 503, headers: { ...headers, "Cache-Control": "no-store" } },
  );

  try {
    const now = new Date();
    const from = new Date(now.getTime() - 24 * 60 * 60 * 1000);
    const auth = { Authorization: `Bearer ${apiKey}`, Accept: "application/json" };
    const barsUrl = new URL("https://api.marketapi.app/v1/bars");
    barsUrl.searchParams.set("symbol", "XAUUSD");
    barsUrl.searchParams.set("timeframe", "M5");
    barsUrl.searchParams.set("from", from.toISOString());
    barsUrl.searchParams.set("to", now.toISOString());
    barsUrl.searchParams.set("limit", "500");
    const quoteUrl = new URL("https://api.marketapi.app/v1/prices/latest");
    quoteUrl.searchParams.set("symbols", "XAUUSD");
    quoteUrl.searchParams.set("require_live", "true");

    const [barsResponse, quoteResponse] = await Promise.all([
      fetch(barsUrl, { headers: auth, signal: AbortSignal.timeout(12000) }),
      fetch(quoteUrl, { headers: auth, signal: AbortSignal.timeout(12000) }),
    ]);
    if (!barsResponse.ok || !quoteResponse.ok) {
      return Response.json({
        status: "provider_error", provider: "MarketAPI", symbol: "XAUUSD", timeframe: "M5",
        bars_http_status: barsResponse.status, quote_http_status: quoteResponse.status, candles: [], quote: null,
      }, { status: 502, headers: { ...headers, "Cache-Control": "no-store" } });
    }

    const [barsSource, quoteSource] = await Promise.all([barsResponse.json(), quoteResponse.json()]);
    const rawRows = Array.isArray(barsSource?.data) ? barsSource.data : [];
    const currentBucket = Math.floor(now.getTime() / 300000) * 300000;
    const candles = rawRows.flatMap((row: Record<string, unknown>) => {
      const rawTime = row.time ?? row.timestamp;
      const timeMs = typeof rawTime === "number" ? (rawTime < 1e12 ? rawTime * 1000 : rawTime) : Date.parse(String(rawTime));
      const candle = {
        time: Number.isFinite(timeMs) ? new Date(timeMs).toISOString() : null,
        open: Number(row.open), high: Number(row.high), low: Number(row.low), close: Number(row.close),
        complete: Number.isFinite(timeMs) && timeMs + 300000 <= currentBucket,
        tick_volume: row.tick_volume ?? row.volume ?? null,
      };
      const valid = candle.time && [candle.open, candle.high, candle.low, candle.close].every(Number.isFinite)
        && candle.high >= Math.max(candle.open, candle.close, candle.low)
        && candle.low <= Math.min(candle.open, candle.close, candle.high);
      return valid ? [candle] : [];
    }).sort((a, b) => String(a.time).localeCompare(String(b.time)));

    const quote = Array.isArray(quoteSource?.data) ? quoteSource.data.find((item: Record<string, unknown>) => item.symbol === "XAUUSD") ?? null : null;
    const liveQuote = quote && quote.status === "LIVE" ? {
      symbol: "XAUUSD", bid: quote.bid ?? null, ask: quote.ask ?? null,
      time: quote.time ?? null, status: quote.status,
    } : null;

    return Response.json({
      status: candles.length ? "ok" : "empty", provider: "MarketAPI", symbol: "XAUUSD", timeframe: "M5",
      fetched_at: now.toISOString(), candle_count: candles.length, candles,
      quote: liveQuote, quote_status: quote?.status ?? "UNAVAILABLE",
      price_basis: barsSource?.price_basis ?? "unknown", cxm_match_verified: false,
    }, { headers: { ...headers, "Cache-Control": "no-store" } });
  } catch (_error) {
    return Response.json(
      { status: "upstream_unavailable", provider: "MarketAPI", symbol: "XAUUSD", timeframe: "M5", candles: [], quote: null },
      { status: 502, headers: { ...headers, "Cache-Control": "no-store" } },
    );
  }
});
