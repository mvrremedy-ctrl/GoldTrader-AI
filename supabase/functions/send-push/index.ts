import * as webpush from "jsr:@negrel/webpush@0.5.0";

const allowedOrigin = "https://mvrremedy-ctrl.github.io";
function corsHeaders() { return {"Access-Control-Allow-Origin":allowedOrigin,"Access-Control-Allow-Headers":"authorization, content-type","Access-Control-Allow-Methods":"POST, OPTIONS","Vary":"Origin"}; }
function decodeBase64Url(value:string):Uint8Array { const padded=value.replace(/-/g,"+").replace(/_/g,"/")+"=".repeat((4-value.length%4)%4); const binary=atob(padded); return Uint8Array.from(binary,c=>c.charCodeAt(0)); }
function encodeBase64Url(value:Uint8Array):string { let binary=""; for(const byte of value)binary+=String.fromCharCode(byte); return btoa(binary).replace(/\+/g,"-").replace(/\//g,"_").replace(/=+$/g,""); }
function vapidJwk(publicValue:string,privateValue:string) { const pub=decodeBase64Url(publicValue),priv=decodeBase64Url(privateValue); if(pub.length!==65||pub[0]!==4||priv.length!==32)throw new Error("VAPID key format is invalid."); return {publicKey:{kty:"EC",crv:"P-256",x:encodeBase64Url(pub.slice(1,33)),y:encodeBase64Url(pub.slice(33,65)),ext:true,key_ops:["verify"]},privateKey:{kty:"EC",crv:"P-256",x:encodeBase64Url(pub.slice(1,33)),y:encodeBase64Url(pub.slice(33,65)),d:encodeBase64Url(priv),ext:true,key_ops:["sign"]}}; }

Deno.serve(async(request:Request)=>{
 const headers=corsHeaders(); if(request.method==="OPTIONS")return new Response("ok",{headers}); if(request.method!=="POST")return Response.json({status:"method_not_allowed"},{status:405,headers});
 const senderSecret=Deno.env.get("PUSH_SENDER_SECRET"),auth=request.headers.get("authorization")||"";
 if(!senderSecret||auth!=="Bearer "+senderSecret)return Response.json({status:"unauthorized"},{status:401,headers});
 const supabaseUrl=Deno.env.get("SUPABASE_URL"),serviceKey=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY"),publicKey=Deno.env.get("VAPID_PUBLIC_KEY"),privateKey=Deno.env.get("VAPID_PRIVATE_KEY"),subject=Deno.env.get("VAPID_SUBJECT");
 if(!supabaseUrl||!serviceKey||!publicKey||!privateKey||!subject)return Response.json({status:"not_configured"},{status:503,headers});
 try {
  const body=await request.json(); const action=body?.action;
  let payload:any;
  if(action==="test")payload={title:"GoldTrader AI · Push test",body:"Success! NEXORA delivered this test through background push. This is not a trading signal.",url:"./#settings",tag:"goldtrader-server-test"};
  else if(action==="signal"){
   const signal=String(body.signal||""); if(!["CONFIRMED BUY","CONFIRMED SELL","POTENTIAL BUY","POTENTIAL SELL","BUY","SELL"].includes(signal)||typeof body.candleTime!=="string"||typeof body.reason!=="string")return Response.json({status:"invalid_signal"},{status:400,headers});
   const potential=signal.startsWith("POTENTIAL");
   const confirmed=signal.startsWith("CONFIRMED ");
   const levels=body.entry&&body.sl&&body.tp2?"Entry "+Number(body.entry).toFixed(2)+" · SL "+Number(body.sl).toFixed(2)+" · TP2 "+Number(body.tp2).toFixed(2):"";
   payload={title:"GoldTrader AI · "+(confirmed?signal:signal)+(potential?" ⚠":""),body:(potential?"NOT CONFIRMED — do not enter. ":confirmed?"CONFIRMED by the M5 rules. Verify price and spread in CXM MT5 before any decision. ":"")+String(body.reason).slice(0,220)+(levels?" · "+levels:"")+" · Source: read-only CXM MT5 "+String(body.brokerSymbol||"XAUUSD")+" M5.",url:"./#signals",tag:"gt-"+signal.replace(/\s+/g,"-")+"-"+String(body.candleTime).replace(/[^0-9]/g,"")};
  } else return Response.json({status:"invalid_action"},{status:400,headers});
  const keys=await webpush.importVapidKeys(vapidJwk(publicKey,privateKey)); const appServer=await webpush.ApplicationServer.new({contactInformation:subject,vapidKeys:keys});
  const query=await fetch(supabaseUrl+"/rest/v1/push_subscriptions?select=id,endpoint,subscription",{headers:{apikey:serviceKey,Authorization:"Bearer "+serviceKey}});
  if(!query.ok){console.error("subscription query failed",query.status,(await query.text()).slice(0,300));return Response.json({status:"storage_error"},{status:502,headers});}
  const rows=await query.json(); if(!Array.isArray(rows)||rows.length===0)return Response.json({status:"no_subscriptions",sent:0},{headers});
  let sent=0,failed=0,removed=0;
  for(const row of rows){try{const sub=row.subscription;if(!sub?.endpoint||!sub?.keys?.p256dh||!sub?.keys?.auth){failed++;continue;} await appServer.subscribe(sub).pushTextMessage(JSON.stringify(payload),{ttl:300,urgency:webpush.Urgency.High,topic:action==="test"?"gt-push-test":"gt-signal"});sent++;}catch(error){failed++;if(error instanceof webpush.PushMessageError&&error.isGone()){removed++;await fetch(supabaseUrl+"/rest/v1/push_subscriptions?id=eq."+encodeURIComponent(String(row.id)),{method:"DELETE",headers:{apikey:serviceKey,Authorization:"Bearer "+serviceKey}}).catch(()=>{});}else console.error("push delivery failed",error instanceof Error?error.message:String(error));}}
  return Response.json({status:"ok",total:rows.length,sent,failed,removed},{headers});
 }catch(error){console.error("push sender error",error instanceof Error?error.message:String(error));return Response.json({status:"sender_error"},{status:500,headers});}
});