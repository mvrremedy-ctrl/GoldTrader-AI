const allowedOrigin = "https://mvrremedy-ctrl.github.io";

function corsHeaders(origin: string | null) {
  const permitted = origin === allowedOrigin ? origin : allowedOrigin;
  return {
    "Access-Control-Allow-Origin": permitted,
    "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
    "Access-Control-Allow-Methods": "GET, OPTIONS",
    "Vary": "Origin",
  };
}

Deno.serve(async (request: Request) => {
  const headers = corsHeaders(request.headers.get("origin"));
  if (request.method === "OPTIONS") {
    return new Response("ok", { headers });
  }
  if (request.method !== "GET") {
    return Response.json({ status: "method_not_allowed" }, { status: 405, headers });
  }

  const apiKey = Deno.env.get("MARKETAPI_API_KEY");
  if (!apiKey) {
    return Response.json(
      { status: "not_configured", provider: "MarketAPI", symbol: "XAUUSD", timeframe: "M5", candles: [] },
      { status: 503, headers: { ...headers, "Cache-Control": "no-store" } },
    );
  }

  try {
    const to = new Date();
    const from = new Date(to.getTime() - 12 * 60 * 60 * 1000);
    const url = new URL("https://api.marketapi.app/v1/bars");
    url.searchParams.set("symbol", "XAUUSD");
    url.searchParams.set("timeframe", "M5");
    url.searchParams.set("from", from.toISOString());
    url.searchParams.set("to", to.toISOString());
    url.searchParams.set("limit", "500");

    const upstream = await fetch(url, {
      headers: { Authorization: `Bearer ${apiKey}`, Accept: "application/json" },
      signal: AbortSignal.timeout(12000),
    });
    if (!upstream.ok) {
      return Response.json(
        { status: "provider_error", provider: "MarketAPI", symbol: "XAUUSD", timeframe: "M5", http_status: upstream.status, candles: [] },
        { status: 502, headers: { ...headers, "Cache-Control": "no-store" } },
      );
    }

    const source = await upstream.json();
    const rows = Array.isArray(source?.data) ? source.data : [];
    const candles = rows.flatMap((row: Record<string, unknown>) => {
      const candle = {
        time: row.time ?? row.timestamp,
        open: row.open,
        high: row.high,
        low: row.low,
        close: row.close,
        complete: row.complete === true,
        spread: row.spread ?? null,
        tick_volume: row.tick_volume ?? null,
      };
      const valid = [candle.time, candle.open, candle.high, candle.low, candle.close].every((v) => v !== null && v !== undefined);
      return valid ? [candle] : [];
    }).sort((a: { time: unknown }, b: { time: unknown }) => String(a.time).localeCompare(String(b.time)));

    return Response.json({
      status: candles.length ? "ok" : "empty",
      provider: "MarketAPI",
      symbol: "XAUUSD",
      timeframe: "M5",
      price_basis: source?.price_basis ?? "unknown",
      fetched_at: new Date().toISOString(),
      candle_count: candles.length,
      candles,
      cxm_match_verified: false,
    }, { headers: { ...headers, "Cache-Control": "no-store" } });
  } catch (_error) {
    return Response.json(
      { status: "upstream_unavailable", provider: "MarketAPI", symbol: "XAUUSD", timeframe: "M5", candles: [] },
      { status: 502, headers: { ...headers, "Cache-Control": "no-store" } },
    );
  }
});
