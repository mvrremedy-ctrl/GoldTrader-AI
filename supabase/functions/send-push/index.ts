import * as webpush from "jsr:@negrel/webpush@0.5.0";

const allowedOrigin = "https://mvrremedy-ctrl.github.io";
const encoder = new TextEncoder();

function corsHeaders() {
  return {
    "Access-Control-Allow-Origin": allowedOrigin,
    "Access-Control-Allow-Headers": "authorization, content-type",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Vary": "Origin",
  };
}

function decodeBase64Url(value: string): Uint8Array {
  const padded = value.replace(/-/g, "+").replace(/_/g, "/") + "=".repeat((4 - value.length % 4) % 4);
  const binary = atob(padded);
  return Uint8Array.from(binary, (char) => char.charCodeAt(0));
}

function encodeBase64Url(value: Uint8Array): string {
  let binary = "";
  for (const byte of value) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}

function vapidJwk(publicValue: string, privateValue: string) {
  const publicBytes = decodeBase64Url(publicValue);
  const privateBytes = decodeBase64Url(privateValue);
  if (publicBytes.length !== 65 || publicBytes[0] !== 4 || privateBytes.length !== 32) {
    throw new Error("VAPID key format is invalid. Expected a P-256 public key and 32-byte private key.");
  }
  return {
    publicKey: {
      kty: "EC", crv: "P-256",
      x: encodeBase64Url(publicBytes.slice(1, 33)),
      y: encodeBase64Url(publicBytes.slice(33, 65)),
      ext: true, key_ops: ["verify"],
    },
    privateKey: {
      kty: "EC", crv: "P-256",
      x: encodeBase64Url(publicBytes.slice(1, 33)),
      y: encodeBase64Url(publicBytes.slice(33, 65)),
      d: encodeBase64Url(privateBytes),
      ext: true, key_ops: ["sign"],
    },
  };
}

Deno.serve(async (request: Request) => {
  const headers = corsHeaders();
  if (request.method === "OPTIONS") return new Response("ok", { headers });
  const origin = request.headers.get("origin");
  if (origin && origin !== allowedOrigin) {
    return Response.json({ status: "forbidden" }, { status: 403, headers });
  }
  if (request.method !== "POST") {
    return Response.json({ status: "method_not_allowed" }, { status: 405, headers });
  }

  const senderSecret = Deno.env.get("PUSH_SENDER_SECRET");
  const auth = request.headers.get("authorization") || "";
  if (!senderSecret || auth !== "Bearer " + senderSecret) {
    return Response.json({ status: "unauthorized" }, { status: 401, headers });
  }

  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  const publicKey = Deno.env.get("VAPID_PUBLIC_KEY");
  const privateKey = Deno.env.get("VAPID_PRIVATE_KEY");
  const subject = Deno.env.get("VAPID_SUBJECT");
  if (!supabaseUrl || !serviceKey || !publicKey || !privateKey || !subject) {
    return Response.json({ status: "not_configured", message: "A required server secret is missing." }, { status: 503, headers });
  }

  try {
    const body = await request.json();
    if (body?.action !== "test") {
      return Response.json({ status: "invalid_action", message: "Only the test action is enabled in this first sender version." }, { status: 400, headers });
    }

    const keys = await webpush.importVapidKeys(vapidJwk(publicKey, privateKey));
    const appServer = await webpush.ApplicationServer.new({ contactInformation: subject, vapidKeys: keys });
    const query = await fetch(supabaseUrl + "/rest/v1/push_subscriptions?select=id,endpoint,subscription", {
      headers: { apikey: serviceKey, Authorization: "Bearer " + serviceKey },
    });
    if (!query.ok) {
      console.error("subscription query failed", query.status, (await query.text()).slice(0, 300));
      return Response.json({ status: "storage_error", message: "Could not read registered devices." }, { status: 502, headers });
    }

    const rows = await query.json();
    if (!Array.isArray(rows) || rows.length === 0) {
      return Response.json({ status: "no_subscriptions", sent: 0, message: "No registered devices were found." }, { headers });
    }

    const payload = JSON.stringify({
      title: "GoldTrader AI · Push test",
      body: "Success! NEXORA delivered this test through background push. This is not a trading signal.",
      url: "./#settings",
      tag: "goldtrader-server-test",
    });
    let sent = 0;
    let failed = 0;
    let removed = 0;

    for (const row of rows) {
      try {
        const subscription = row.subscription;
        if (!subscription?.endpoint || !subscription?.keys?.p256dh || !subscription?.keys?.auth) {
          failed++;
          continue;
        }
        await appServer.subscribe(subscription).pushTextMessage(payload, {
          ttl: 300,
          urgency: webpush.Urgency.High,
          topic: "gt-push-test",
        });
        sent++;
      } catch (error) {
        failed++;
        if (error instanceof webpush.PushMessageError && error.isGone()) {
          removed++;
          await fetch(supabaseUrl + "/rest/v1/push_subscriptions?id=eq." + encodeURIComponent(String(row.id)), {
            method: "DELETE",
            headers: { apikey: serviceKey, Authorization: "Bearer " + serviceKey },
          }).catch(() => {});
        } else {
          console.error("push delivery failed", error instanceof Error ? error.message : String(error));
        }
      }
    }

    return Response.json({ status: "ok", total: rows.length, sent, failed, removed }, { headers });
  } catch (error) {
    console.error("push sender error", error instanceof Error ? error.message : String(error));
    return Response.json({ status: "sender_error", message: "The push sender could not complete the test." }, { status: 500, headers });
  }
});
