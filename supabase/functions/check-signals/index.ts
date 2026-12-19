const MARKET_DATA_URL="https://szuwxrfwlbzbpmyngqnq.supabase.co/functions/v1/market-data";
const cors={"Access-Control-Allow-Origin":"https://mvrremedy-ctrl.github.io","Access-Control-Allow-Headers":"authorization, content-type","Access-Control-Allow-Methods":"POST, OPTIONS","Vary":"Origin"};
const ema=(values:number[],p:number)=>{const k=2/(p+1),out:number[]=[];values.forEach((v,i)=>out.push(i?v*k+out[i-1]*(1-k):v));return out;};
function rsi(values:number[],p=14){let g=0,l=0;for(let i=1;i<=p;i++){const d=values[i]-values[i-1];g+=Math.max(d,0);l+=Math.max(-d,0);}let ag=g/p,al=l/p;const out=Array(values.length).fill(null);for(let i=p;i<values.length;i++){if(i>p){const d=values[i]-values[i-1];ag=(ag*(p-1)+Math.max(d,0))/p;al=(al*(p-1)+Math.max(-d,0))/p;}out[i]=al===0?100:100-100/(1+ag/al);}return out;}
function atr(c:any[],p=14){const tr:number[]=[];for(let i=1;i<c.length;i++)tr.push(Math.max(c[i].high-c[i].low,Math.abs(c[i].high-c[i-1].close),Math.abs(c[i].low-c[i-1].close)));if(tr.length<p)return null;let v=tr.slice(0,p).reduce((a,b)=>a+b,0)/p;for(let i=p;i<tr.length;i++)v=(v*(p-1)+tr[i])/p;return v;}
function evaluate(rows:any[]){
 const c=rows.slice(-250),n=c.length;if(n<60)return {signal:"WAIT",reason:"Need at least 60 completed M5 candles."};
 const close=c.map(x=>+x.close),high=c.map(x=>+x.high),low=c.map(x=>+x.low),open=c.map(x=>+x.open),i=n-1;
 const e20=ema(close,20),e50=ema(close,50),rr=rsi(close),vol=atr(c),mom=rr[i];
 if(!vol||!Number.isFinite(mom))return {signal:"WAIT",reason:"Indicators are not ready."};
 const up=e20[i]>e50[i]&&close[i]>e20[i],down=e20[i]<e50[i]&&close[i]<e20[i],bull=close[i]>open[i],bear=close[i]<open[i];
 const priorHigh=Math.max(...high.slice(-11,-1)),priorLow=Math.min(...low.slice(-11,-1));
 const avg=close.slice(-20).reduce((a,b)=>a+b,0)/20,sd=Math.sqrt(close.slice(-20).reduce((a,b)=>a+(b-avg)**2,0)/20),upper=avg+2*sd,lower=avg-2*sd;
 const mf=ema(close,12),ms=ema(close,26),ml=mf.map((v,j)=>v-ms[j]),mSig=ema(ml,9);
 const votes:{side:string,name:string}[]=[];
 const add=(side:string|null,name:string)=>{if(side)votes.push({side,name});};
 add(up&&bull&&low[i]<=e20[i]&&close[i]>e20[i]?"BUY":down&&bear&&high[i]>=e20[i]&&close[i]<e20[i]?"SELL":null,"EMA trend pullback");
 add(close[i]>priorHigh&&bull?"BUY":close[i]<priorLow&&bear?"SELL":null,"10-candle range breakout");
 add(low[i]<Math.min(...low.slice(-21,-1))&&close[i]>Math.min(...low.slice(-21,-1))&&bull?"BUY":high[i]>Math.max(...high.slice(-21,-1))&&close[i]<Math.max(...high.slice(-21,-1))&&bear?"SELL":null,"Support/resistance rejection");
 add(up&&mom>=50&&mom<=68&&mom>rr[i-1]?"BUY":down&&mom<=50&&mom>=32&&mom<rr[i-1]?"SELL":null,"RSI momentum");
 add(up&&ml[i]>mSig[i]&&ml[i-1]<=mSig[i-1]?"BUY":down&&ml[i]<mSig[i]&&ml[i-1]>=mSig[i-1]?"SELL":null,"MACD confirmation");
 add(low[i]<=lower&&close[i]>lower&&bull&&mom<45?"BUY":high[i]>=upper&&close[i]<upper&&bear&&mom>55?"SELL":null,"Bollinger reversal");
 const buys=votes.filter(x=>x.side==="BUY"),sells=votes.filter(x=>x.side==="SELL");
 const side=buys.length>sells.length?"BUY":sells.length>buys.length?"SELL":null;
 let signal="WAIT",reason="No M5 setup has enough agreement.",strategy="No setup";
 if(side){const selected=side==="BUY"?buys:sells;strategy=selected.slice(0,3).map(x=>x.name).join(" + ");signal=selected.length>=2?"CONFIRMED "+side:"POTENTIAL "+side;reason=selected.length+" independent checks: "+strategy+".";}
 let entry=close[i],sl=null,tp1=null,tp2=null,rrValue=null;
 if(signal.startsWith("CONFIRMED")&&vol>0){const distance=Math.max(vol*1.35,Math.abs(entry-(side==="BUY"?Math.min(...low.slice(-6,-1)):Math.max(...high.slice(-6,-1))))+vol*.1);sl=side==="BUY"?entry-distance:entry+distance;tp1=side==="BUY"?entry+distance:entry-distance;tp2=side==="BUY"?entry+distance*2:entry-distance*2;rrValue=Math.abs(tp2-entry)/Math.abs(entry-sl);if(!Number.isFinite(rrValue)||rrValue<1.8){signal="WAIT";reason="Risk/reward filter failed; no confirmed alert.";sl=tp1=tp2=rrValue=null;}}
 return {signal,reason,strategy,entry,sl,tp1,tp2,rr:rrValue,candleTime:c[i].time,indicators:{ema20:e20[i],ema50:e50[i],rsi:mom,atr:vol},votes};
}
Deno.serve(async(req:Request)=>{
 if(req.method==="OPTIONS")return new Response("ok",{headers:cors});
 if(req.method!=="POST")return Response.json({status:"method_not_allowed"},{status:405,headers:cors});
 const secret=Deno.env.get("CRON_SECRET");if(!secret||req.headers.get("authorization")!=="Bearer "+secret)return Response.json({status:"unauthorized"},{status:401,headers:cors});
 const url=Deno.env.get("SUPABASE_URL"),key=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY"),pushSecret=Deno.env.get("PUSH_SENDER_SECRET");
 if(!url||!key||!pushSecret)return Response.json({status:"not_configured"},{status:503,headers:cors});
 try{
  const feedRes=await fetch(MARKET_DATA_URL,{headers:{"Cache-Control":"no-store"},signal:AbortSignal.timeout(15000)});
  if(!feedRes.ok)return Response.json({status:"market_data_error",http_status:feedRes.status},{status:502,headers:cors});
  const feed=await feedRes.json(),candles=Array.isArray(feed.candles)?feed.candles.filter((x:any)=>x.complete===true&&[x.open,x.high,x.low,x.close].every((v:any)=>Number.isFinite(Number(v)))):[];
  if(feed.status!=="ok"||candles.length<60)return Response.json({status:"wait",reason:"Insufficient completed M5 candles.",candles:candles.length},{headers:cors});
  const latest=candles[candles.length-1],age=Date.now()-Date.parse(latest.time);
  if(!Number.isFinite(age)||age<0||age>10*60*1000)return Response.json({status:"wait",reason:"Latest completed M5 candle is stale.",age_ms:age},{headers:cors});
  const result=evaluate(candles);
  if(result.signal==="WAIT")return Response.json({status:"wait",...result},{headers:cors});
  const side=result.signal.endsWith("BUY")?"BUY":"SELL",signal=result.signal.startsWith("POTENTIAL")?"POTENTIAL "+side:side;
  const eventId="XAUUSD|M5|"+result.candleTime+"|"+signal;
  const saved=await fetch(url+"/rest/v1/signal_events",{method:"POST",headers:{apikey:key,Authorization:"Bearer "+key,"Content-Type":"application/json",Prefer:"return=representation"},body:JSON.stringify({event_id:eventId,symbol:"XAUUSD",timeframe:"M5",candle_time:result.candleTime,signal,reason:result.reason,strategy:result.strategy,entry:result.entry,sl:result.sl,tp1:result.tp1,tp2:result.tp2,rr:result.rr})});
  if(saved.status===409)return Response.json({status:"duplicate_suppressed",event_id:eventId,signal},{headers:cors});
  if(!saved.ok){console.error("signal event storage failed",saved.status,(await saved.text()).slice(0,250));return Response.json({status:"storage_error"},{status:502,headers:cors});}
  if(!signal.startsWith("CONFIRMED"))return Response.json({status:"potential_saved_no_push",signal,event_id:eventId,reason:result.reason},{headers:cors});
  const push=await fetch(url+"/functions/v1/send-push",{method:"POST",headers:{"Content-Type":"application/json",Authorization:"Bearer "+pushSecret},body:JSON.stringify({action:"signal",signal,candleTime:result.candleTime,reason:result.reason,entry:result.entry,sl:result.sl,tp2:result.tp2})});
  const pushResult=await push.json().catch(()=>({}));
  return Response.json({status:"evaluated",signal,event_id:eventId,push_http_status:push.status,push:pushResult,analysis:result},{headers:cors});
 }catch(error){console.error("signal checker error",error instanceof Error?error.message:String(error));return Response.json({status:"checker_error"},{status:500,headers:cors});}
});