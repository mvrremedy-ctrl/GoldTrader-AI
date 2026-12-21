const cors = {
  "Access-Control-Allow-Origin": "https://mvrremedy-ctrl.github.io",
  "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-app-key",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Cache-Control": "no-store",
  "Vary": "Origin",
};
const reply = (body: unknown, status = 200) => Response.json(body, { status, headers: cors });
async function digest(value: string) {
  const bytes = new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value)));
  return Array.from(bytes, b => b.toString(16).padStart(2, "0")).join("");
}
async function db(path: string, method = "GET", body?: unknown) {
  const url = Deno.env.get("SUPABASE_URL"), key = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!url || !key) throw new Error("Server secrets missing");
  const r = await fetch(url + "/rest/v1/" + path, { method, headers: {
    apikey: key, Authorization: "Bearer " + key, "Content-Type": "application/json", Prefer: "return=representation"
  }, ...(body === undefined ? {} : { body: JSON.stringify(body) }) });
  const raw = await r.text();
  if (!r.ok) throw new Error("Database request failed: " + r.status);
  return raw ? JSON.parse(raw) : [];
}
Deno.serve(async req => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return reply({status:"method_not_allowed"},405);
  try {
    const body = await req.json();
    const auth = req.headers.get("authorization") || "";
    const token = auth.startsWith("Bearer ") ? auth.slice(7) : "";
    if (!/^[a-f0-9]{64}$/i.test(token)) return reply({status:"unauthorized"},401);
    const devices = await db("mt5_bridge_devices?select=id&token_hash=eq." + await digest(token) + "&limit=1");
    if (!devices.length) return reply({status:"unauthorized"},401);
    const deviceId = devices[0].id;
    const action = String(body?.action || "");
    if (action === "poll") {
      const settings = await db("mt5_autotrade_settings?device_id=eq." + deviceId + "&limit=1");
      if (!settings.length || !settings[0].enabled) return reply({status:"paused", command:null, settings:settings[0] || null});
      const rows = await db("mt5_trade_commands?device_id=eq." + deviceId + "&status=eq.PENDING&order=created_at.asc&limit=1");
      if (!rows.length) return reply({status:"idle",command:null,settings:settings[0]});
      const claimed = await db("mt5_trade_commands?id=eq." + rows[0].id + "&status=eq.PENDING","PATCH",{status:"CLAIMED",claimed_at:new Date().toISOString()});
      return reply(claimed.length ? {status:"command",command:claimed[0],settings:settings[0]} : {status:"idle",command:null,settings:settings[0]});
    }
    if (action === "ack") {
      const id = String(body?.command_id || "");
      const outcome = String(body?.outcome || "");
      if (!/^[0-9a-f-]{36}$/i.test(id) || !["EXECUTED","REJECTED"].includes(outcome)) return reply({status:"invalid_ack"},400);
      const rows = await db("mt5_trade_commands?id=eq." + id + "&device_id=eq." + deviceId + "&status=eq.CLAIMED","PATCH",{
        status:outcome, result_code:Number.isInteger(body?.result_code)?body.result_code:null,
        result_message:String(body?.message || "").slice(0,240), broker_ticket:String(body?.ticket || "").slice(0,40),
        completed_at:new Date().toISOString()
      });
      return reply(rows.length ? {status:"acknowledged",command_id:id} : {status:"not_claimed"},rows.length?200:409);
    }
    return reply({status:"invalid_action"},400);
  } catch (e) {
    console.error("autotrade-control",e instanceof Error?e.message:"unknown");
    return reply({status:"server_error"},500);
  }
});
