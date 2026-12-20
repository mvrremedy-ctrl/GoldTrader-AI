// Read-only MT5 ingestion endpoint. Never sends trading commands.
const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "content-type, x-mt5-token",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

function reply(body: Record<string, unknown>, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json", "Cache-Control": "no-store" },
  });
}

function isNum(v: unknown): v is number {
  return typeof v === "number" && Number.isFinite(v);
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return reply({ status: "method_not_allowed" }, 405);

  const expected = Deno.env.get("MT5_INGEST_TOKEN");
  const supplied = req.headers.get("x-mt5-token") ?? "";
  if (!expected || supplied.length !== expected.length ||
      !crypto.subtle.timingSafeEqual) {
    // Web Crypto does not expose timingSafeEqual in every Deno runtime; compare below.
    if (!expected || supplied !== expected) return reply({ status: "unauthorized" }, 401);
  } else if (supplied !== expected) {
    return reply({ status: "unauthorized" }, 401);
  }

  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!supabaseUrl || !serviceKey) return reply({ status: "server_not_configured" }, 503);

  let body: Record<string, unknown>;
  try {
    const raw = await req.text();
    if (raw.length > 200_000) return reply({ status: "payload_too_large" }, 413);
    body = JSON.parse(raw);
  } catch {
    return reply({ status: "invalid_json" }, 400);
  }

  const account = body.account;
  if (!account || typeof account !== "object" || Array.isArray(account)) {
    return reply({ status: "missing_account" }, 400);
  }
  const a = account as Record<string, unknown>;
  const snapshot = {
    account_login: String(a.login ?? "").slice(0, 40),
    broker_server: String(a.server ?? "").slice(0, 100),
    account_currency: String(a.currency ?? "").slice(0, 12),
    balance: isNum(a.balance) ? a.balance : null,
    equity: isNum(a.equity) ? a.equity : null,
    margin: isNum(a.margin) ? a.margin : null,
    free_margin: isNum(a.free_margin) ? a.free_margin : null,
    leverage: Number.isInteger(a.leverage) ? a.leverage : null,
    terminal_connected: a.connected === true,
    observed_at: new Date().toISOString(),
  };

  const headers = {
    "Authorization": `Bearer ${serviceKey}`,
    "apikey": serviceKey,
    "Content-Type": "application/json",
    "Prefer": "return=minimal",
  };
  async function insert(table: string, rows: unknown[], prefer = "return=minimal") {
    if (!rows.length) return;
    const response = await fetch(`${supabaseUrl}/rest/v1/${table}`, {
      method: "POST",
      headers: { ...headers, "Prefer": prefer },
      body: JSON.stringify(rows),
    });
    if (!response.ok) throw new Error(`${table} write failed: ${response.status}`);
  }

  try {
    await insert("mt5_account_snapshots", [snapshot]);
    const rawCandles = Array.isArray(body.candles) ? body.candles.slice(0, 30) : [];
    const candles = rawCandles.flatMap((item) => {
      if (!item || typeof item !== "object") return [];
      const c = item as Record<string, unknown>;
      const t = Date.parse(String(c.time ?? ""));
      if (!Number.isFinite(t) || ![c.open, c.high, c.low, c.close].every(isNum)) return [];
      if (c.high < Math.max(c.open as number, c.close as number, c.low as number) ||
          c.low > Math.min(c.open as number, c.close as number, c.high as number)) return [];
      return [{
        symbol: String(c.symbol ?? "XAUUSD").slice(0, 30),
        timeframe: "M5",
        candle_time: new Date(t).toISOString(),
        open: c.open, high: c.high, low: c.low, close: c.close,
        tick_volume: isNum(c.tick_volume) ? Math.trunc(c.tick_volume) : null,
        spread: Number.isInteger(c.spread) ? c.spread : null,
      }];
    });
    await insert("mt5_candles", candles, "resolution=merge-duplicates,return=minimal");

    const rawPositions = Array.isArray(body.positions) ? body.positions.slice(0, 100) : [];
    const positions = rawPositions.flatMap((item) => {
      if (!item || typeof item !== "object") return [];
      const p = item as Record<string, unknown>;
      if (!Number.isInteger(p.ticket) || typeof p.symbol !== "string" ||
          typeof p.type !== "string" || !isNum(p.volume)) return [];
      return [{
        position_ticket: p.ticket,
        symbol: p.symbol.slice(0, 30),
        position_type: p.type.slice(0, 12),
        volume: p.volume,
        price_open: isNum(p.price_open) ? p.price_open : null,
        current_price: isNum(p.current_price) ? p.current_price : null,
        stop_loss: isNum(p.stop_loss) ? p.stop_loss : null,
        take_profit: isNum(p.take_profit) ? p.take_profit : null,
        profit: isNum(p.profit) ? p.profit : null,
        observed_at: snapshot.observed_at,
      }];
    });
    await insert("mt5_open_positions", positions);

    return reply({
      status: "ok",
      received_at: snapshot.observed_at,
      candles_saved: candles.length,
      positions_saved: positions.length,
      account_snapshot_saved: true,
      trading_actions: "none",
    });
  } catch (error) {
    return reply({ status: "write_failed", message: String(error).slice(0, 180) }, 502);
  }
});
