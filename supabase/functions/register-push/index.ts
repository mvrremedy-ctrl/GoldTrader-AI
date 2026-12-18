const allowedOrigin="https://mvrremedy-ctrl.github.io";
function cors(origin:string|null){return {"Access-Control-Allow-Origin":allowedOrigin,"Access-Control-Allow-Headers":"content-type","Access-Control-Allow-Methods":"POST, OPTIONS","Vary":"Origin"}}
Deno.serve(async(req:Request)=>{
 const origin=req.headers.get("origin");
 const headers=cors(origin);
 if(req.method==="OPTIONS")return new Response("ok",{headers});
 if(origin!==allowedOrigin)return Response.json({status:"forbidden"},{status:403,headers});
 if(req.method!=="POST")return Response.json({status:"method_not_allowed"},{status:405,headers});
 const url=Deno.env.get("SUPABASE_URL");
 const key=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
 if(!url||!key)return Response.json({status:"not_configured",message:"Supabase server configuration is missing."},{status:503,headers});
 try{
  const body=await req.json();
  const sub=body?.subscription;
  if(!sub||typeof sub.endpoint!=="string"||typeof sub.keys?.p256dh!=="string"||typeof sub.keys?.auth!=="string")return Response.json({status:"invalid_subscription"},{status:400,headers});
  if(sub.endpoint.length>4096||!/^https:\/\//i.test(sub.endpoint))return Response.json({status:"invalid_endpoint"},{status:400,headers});
  const payload={endpoint:sub.endpoint,subscription:sub,user_agent:typeof body.user_agent==="string"?body.user_agent.slice(0,500):null,updated_at:new Date().toISOString()};
  const result=await fetch(url+"/rest/v1/push_subscriptions?on_conflict=endpoint",{method:"POST",headers:{"apikey":key,"Authorization":"Bearer "+key,"Content-Type":"application/json","Prefer":"resolution=merge-duplicates,return=minimal"},body:JSON.stringify(payload)});
  if(!result.ok){const detail=await result.text();console.error("subscription storage failed",result.status,detail.slice(0,300));return Response.json({status:"storage_error",message:"NEXORA could not save this subscription."},{status:502,headers})}
  return Response.json({status:"ok"},{headers});
 }catch(_){return Response.json({status:"invalid_request"},{status:400,headers})}
});