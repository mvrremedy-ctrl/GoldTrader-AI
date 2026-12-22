const allowedOrigin = "https://mvrremedy-ctrl.github.io";
const cors = {
  "Access-Control-Allow-Origin": allowedOrigin,
  "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-app-key",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Vary": "Origin",
};
const json = (body: unknown, status = 200) =>
  Response.json(body, { status, headers: { ...cors, "Cache-Control": "no-store" } });
const hex = (bytes: Uint8Array) => Array.from(bytes, b => b.toString(16).padStart(2, "0")).join("");
async function sha256(value: string) {
  return hex(new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value))));
}
function randomHex(size: number) {
  const bytes = crypto.getRandomValues(new Uint8Array(size));
  return hex(bytes);
}
async function db(path: string, method = "GET", body?: unknown) {
  const url = Deno.env.get("SUPABASE_URL");
  const key = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!url || !key) throw new Error("Supabase server secrets are not configured.");
  const response = await fetch(url + "/rest/v1/" + path, {
    method,
    headers: {
      apikey: key,
      Authorization: "Bearer " + key,
      "Content-Type": "application/json",
      Prefer: "return=representation",
    },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
  const text = await response.text();
  if (!response.ok) throw new Error("Database request failed (" + response.status + ").");
  return text ? JSON.parse(text) : [];
}
function validKey(value: string) { return /^[a-f0-9]{64}$/i.test(value); }
function cleanCandleArray(raw: unknown, limit: number) {
  if (!Array.isArray(raw)) return [];
  return raw.slice(0, limit).filter((c: any) =>
    c && Number.isFinite(Number(c.time)) &&
    [c.open, c.high, c.low, c.close].every((v: unknown) => Number.isFinite(Number(v))) &&
    Number(c.high) >= Math.max(Number(c.open), Number(c.close), Number(c.low)) &&
    Number(c.low) <= Math.min(Number(c.open), Number(c.close), Number(c.high))
  ).map((c: any) => ({
    time: new Date(Number(c.time) < 1e12 ? Number(c.time) * 1000 : Number(c.time)).toISOString(),
    open: Number(c.open), high: Number(c.high), low: Number(c.low), close: Number(c.close),
    tick_volume: Number(c.tick_volume || 0),
  }));
}
Deno.serve(async (request: Request) => {
  if (request.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (request.headers.get("origin") && request.headers.get("origin") !== allowedOrigin) return json({ status: "forbidden" }, 403);
  if (request.method !== "POST") return json({ status: "method_not_allowed" }, 405);
  try {
    const body = await request.json();
    const action = String(body?.action || "");
    if (action === "create_pairing") {
      const appKey = request.headers.get("x-app-key") || "";
      if (!validKey(appKey)) return json({ status: "invalid_app_key" }, 400);
      const code = randomHex(5).toUpperCase();
      const expiresAt = new Date(Date.now() + 10 * 60 * 1000).toISOString();
      await db("mt5_pairing_codes", "POST", {
        app_key_hash: await sha256(appKey),
        code_hash: await sha256(code),
        expires_at: expiresAt,
      });
      return json({ status: "ok", pairing_code: code, expires_at: expiresAt, expires_in_seconds: 600 });
    }
    if (action === "claim") {
      const code = String(body?.pairing_code || "").trim().toUpperCase();
      if (!/^[A-F0-9]{10}$/.test(code)) return json({ status: "invalid_pairing_code" }, 400);
      const codeHash = await sha256(code);
      const now = new Date().toISOString();
      const matches = await db("mt5_pairing_codes?select=id,app_key_hash,expires_at&code_hash=eq." + codeHash + "&claimed_at=is.null&expires_at=gt." + encodeURIComponent(now) + "&limit=1");
      if (!matches.length) return json({ status: "pairing_code_invalid_or_expired" }, 404);
      const pairing = matches[0];
      const claimed = await db("mt5_pairing_codes?id=eq." + pairing.id + "&claimed_at=is.null", "PATCH", { claimed_at: now });
      if (!claimed.length) return json({ status: "pairing_code_already_used" }, 409);
      const token = randomHex(32);
      const devices = await db("mt5_bridge_devices", "POST", {
        app_key_hash: pairing.app_key_hash,
        token_hash: await sha256(token),
        broker_server: String(body?.broker_server || "").slice(0, 120),
        account_login: String(body?.account_login || "").slice(0, 32),
      });
      return json({ status: "paired", device_id: devices[0].id, access_token: token });
    }
    if (action === "heartbeat") {
      const authorization = request.headers.get("authorization") || "";
      const token = authorization.startsWith("Bearer ") ? authorization.slice(7) : "";
      if (!/^[a-f0-9]{64}$/i.test(token)) return json({ status: "unauthorized" }, 401);
      const cleanCandles = cleanCandleArray(body?.candles, 600);
      const cleanH1 = cleanCandleArray(body?.h1_candles, 200);
      const cleanH4 = cleanCandleArray(body?.h4_candles, 80);
      const cleanD1 = cleanCandleArray(body?.d1_candles, 20);
      const tokenHash = await sha256(token);
      const updated = await db("mt5_bridge_devices?token_hash=eq." + tokenHash, "PATCH", {
        broker_server: String(body?.broker_server || "").slice(0, 120),
        account_login: String(body?.account_login || "").slice(0, 32),
        account_currency: String(body?.account_currency || "").slice(0, 12),
        balance: Number.isFinite(Number(body?.balance)) ? Number(body.balance) : null,
        equity: Number.isFinite(Number(body?.equity)) ? Number(body.equity) : null,
        free_margin: Number.isFinite(Number(body?.free_margin)) ? Number(body.free_margin) : null,
        open_positions: Math.max(0, Math.min(1000, Math.floor(Number(body?.open_positions) || 0))),
        symbol: String(body?.symbol || "XAUUSD").slice(0, 24),
        bid: Number.isFinite(Number(body?.bid)) ? Number(body.bid) : null,
        ask: Number.isFinite(Number(body?.ask)) ? Number(body.ask) : null,
        candles: cleanCandles,
        h1_candles: cleanH1,
        h4_candles: cleanH4,
        d1_candles: cleanD1,
        last_seen: new Date().toISOString(),
      });
      if (!updated.length) return json({ status: "unauthorized" }, 401);
      return json({ status: "ok", received_candles: cleanCandles.length, received_h1: cleanH1.length, received_h4: cleanH4.length, received_d1: cleanD1.length, last_seen: updated[0].last_seen });
    }
    if (action === "status") {
      const appKey = request.headers.get("x-app-key") || "";
      if (!validKey(appKey)) return json({ status: "invalid_app_key" }, 400);
      const rows = await db("mt5_bridge_devices?select=id,broker_server,account_login,account_currency,balance,equity,free_margin,open_positions,symbol,bid,ask,candles,h1_candles,h4_candles,d1_candles,last_seen&app_key_hash=eq." + await sha256(appKey) + "&order=last_seen.desc&limit=1");
      if (!rows.length) return json({ status: "not_paired", connected: false });
      const device = rows[0];
      const age = Date.now() - Date.parse(device.last_seen || "");
      const connected = Number.isFinite(age) && age >= 0 && age <= 45000;
      return json({ status: connected ? "connected" : "stale", connected, device });
    }
    return json({ status: "invalid_action" }, 400);
  } catch (error) {
    console.error("mt5-bridge error", error instanceof Error ? error.message : "unknown");
    return json({ status: "server_error", message: "The bridge service could not complete the request." }, 500);
  }
});
