const cors={"Access-Control-Allow-Origin":"https://mvrremedy-ctrl.github.io","Access-Control-Allow-Headers":"authorization, apikey, content-type, x-client-info","Access-Control-Allow-Methods":"GET, OPTIONS","Vary":"Origin"};
Deno.serve(async(req:Request)=>{
 if(req.method==="OPTIONS")return new Response("ok",{headers:cors});
 if(req.method!=="GET")return Response.json({status:"method_not_allowed"},{status:405,headers:cors});
 const url=Deno.env.get("SUPABASE_URL"),key=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
 if(!url||!key)return Response.json({status:"not_configured"},{status:503,headers:cors});
 try{
  const requested=Number(new URL(req.url).searchParams.get("limit")||100),limit=Math.min(100,Math.max(1,Number.isFinite(requested)?Math.floor(requested):100));
  const endpoint=url+"/rest/v1/signal_events?select=event_id,symbol,timeframe,candle_time,signal,reason,strategy,entry,sl,tp1,tp2,rr,created_at&order=created_at.desc&limit="+limit;
  const response=await fetch(endpoint,{headers:{apikey:key,Authorization:"Bearer "+key,Accept:"application/json",Prefer:"count=exact"}});
  if(!response.ok){console.error("signal history query failed",response.status,(await response.text()).slice(0,300));return Response.json({status:"database_error"},{status:502,headers:cors});}
  const signals=await response.json();
  return Response.json({status:"ok",count:signals.length,signals},{headers:{...cors,"Cache-Control":"no-store"}});
 }catch(error){console.error("signal history error",error instanceof Error?error.message:String(error));return Response.json({status:"history_error"},{status:500,headers:cors});}
});
