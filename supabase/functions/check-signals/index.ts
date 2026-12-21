const cors={"Access-Control-Allow-Origin":"https://mvrremedy-ctrl.github.io","Access-Control-Allow-Headers":"authorization, content-type","Access-Control-Allow-Methods":"POST, OPTIONS","Vary":"Origin"};
const ema=(v:number[],p:number)=>{const k=2/(p+1),o:number[]=[];v.forEach((x,i)=>o.push(i?x*k+o[i-1]*(1-k):x));return o;};
function rsi(v:number[],p=14){let g=0,l=0;for(let i=1;i<=p;i++){const d=v[i]-v[i-1];g+=Math.max(d,0);l+=Math.max(-d,0);}let ag=g/p,al=l/p;const out=Array(v.length).fill(null);for(let i=p;i<v.length;i++){if(i>p){const d=v[i]-v[i-1];ag=(ag*(p-1)+Math.max(d,0))/p;al=(al*(p-1)+Math.max(-d,0))/p;}out[i]=al===0?100:100-100/(1+ag/al);}return out;}
function atr(c:any[],p=14){const tr:number[]=[];for(let i=1;i<c.length;i++)tr.push(Math.max(c[i].high-c[i].low,Math.abs(c[i].high-c[i-1].close),Math.abs(c[i].low-c[i-1].close)));if(tr.length<p)return null;let a=tr.slice(0,p).reduce((x,y)=>x+y,0)/p;for(let i=p;i<tr.length;i++)a=(a*(p-1)+tr[i])/p;return a;}
function evaluate(rows:any[]){
 const c=rows.slice(-250),n=c.length;if(n<60)return {signal:"WAIT",reason:"Need at least 60 completed M5 candles."};
 const close=c.map(x=>+x.close),high=c.map(x=>+x.high),low=c.map(x=>+x.low),open=c.map(x=>+x.open),i=n-1;
 const e20=ema(close,20),e50=ema(close,50),rv=rsi(close),vol=atr(c),mom=rv[i];
 if(!vol||!Number.isFinite(mom)||vol<=0)return {signal:"WAIT",reason:"Indicators are not ready."};
 const bull=close[i]>open[i],bear=close[i]<open[i],up=e20[i]>e50[i]&&close[i]>e20[i],down=e20[i]<e50[i]&&close[i]<e20[i];
 const priorHigh=Math.max(...high.slice(-13,-1)),priorLow=Math.min(...low.slice(-13,-1));
 const recentHigh=Math.max(...high.slice(-7,-1)),recentLow=Math.min(...low.slice(-7,-1));
 const body=Math.abs(close[i]-open[i]),range=Math.max(high[i]-low[i],0.000001);
 const bodyStrong=body/range>=0.45;
 const avg=close.slice(-20).reduce((a,b)=>a+b,0)/20,sd=Math.sqrt(close.slice(-20).reduce((a,b)=>a+(b-avg)**2,0)/20),upper=avg+2*sd,lower=avg-2*sd;
 const mf=ema(close,12),ms=ema(close,26),macd=mf.map((v,j)=>v-ms[j]),sig=ema(macd,9);
 const votes:{side:"BUY"|"SELL",name:string,family:string}[]=[];
 const add=(side:"BUY"|"SELL"|null,name:string,family:string)=>{if(side)votes.push({side,name,family});};
 // Trend-following family
 add(up&&bull&&low[i]<=e20[i]&&close[i]>e20[i]&&mom>50&&mom<70?"BUY":down&&bear&&high[i]>=e20[i]&&close[i]<e20[i]&&mom<50&&mom>30?"SELL":null,"EMA pullback + RSI","trend");
 add(up&&macd[i]>sig[i]&&macd[i-1]<=sig[i-1]&&bull?"BUY":down&&macd[i]<sig[i]&&macd[i-1]>=sig[i-1]&&bear?"SELL":null,"MACD trend continuation","trend");
 // Breakout / retest family
 add(close[i]>priorHigh&&bull&&bodyStrong&&close[i]>e20[i]?"BUY":close[i]<priorLow&&bear&&bodyStrong&&close[i]<e20[i]?"SELL":null,"Range breakout close","breakout");
 add(low[i]<=priorHigh&&close[i]>priorHigh&&bull&&up?"BUY":high[i]>=priorLow&&close[i]<priorLow&&bear&&down?"SELL":null,"Breakout retest","breakout");
 // Liquidity sweep / rejection family
 add(low[i]<recentLow&&close[i]>recentLow&&bull&&close[i]>open[i]+body*.25?"BUY":high[i]>recentHigh&&close[i]<recentHigh&&bear&&close[i]<open[i]-body*.25?"SELL":null,"Liquidity sweep reversal","liquidity");
 // Volatility / mean-reversion family
 add(low[i]<=lower&&close[i]>lower&&bull&&mom<42?"BUY":high[i]>=upper&&close[i]<upper&&bear&&mom>58?"SELL":null,"Bollinger band rejection","reversal");
 const buys=votes.filter(x=>x.side==="BUY"),sells=votes.filter(x=>x.side==="SELL");
 const side=buys.length>sells.length?"BUY":sells.length>buys.length?"SELL":null;
 if(!side)return {signal:"WAIT",reason:"No directional agreement between strategy checks.",votes};
 const selected=side==="BUY"?buys:sells;
 const families=new Set(selected.map(x=>x.family));
 const aligned=side==="BUY"?up&&mom>=52&&mom<=72:down&&mom<=48&&mom>=28;
 const confirmed=selected.length>=3&&families.size>=2&&aligned&&bodyStrong;
 const signal=(confirmed?"CONFIRMED ":"POTENTIAL ")+side;
 const names=selected.map(x=>x.name);
 const entry=close[i],swing=side==="BUY"?Math.min(...low.slice(-7)):Math.max(...high.slice(-7));
 const structural=Math.abs(entry-swing)+vol*.15;
 const distance=Math.max(vol*1.25,structural);
 let sl:number|null=null,tp1:number|null=null,tp2:number|null=null,rrValue:number|null=null;
 let finalSignal=signal,reason=selected.length+" checks across "+families.size+" strategy groups: "+names.join(", ")+".";
 if(confirmed){
   sl=side==="BUY"?entry-distance:entry+distance;
   const risk=Math.abs(entry-sl);
   tp1=side==="BUY"?entry+risk*1.2:entry-risk*1.2;
   tp2=side==="BUY"?entry+risk*2:entry-risk*2;
   rrValue=Math.abs(tp2-entry)/risk;
   if(!Number.isFinite(rrValue)||rrValue<1.8){finalSignal="WAIT";reason="Risk/reward below 1:1.8; setup rejected.";sl=tp1=tp2=rrValue=null;}
 }else{
   reason="Potential only: "+reason+" Needs 3 checks from 2 groups, aligned trend and strong candle to confirm.";
 }
 return {signal:finalSignal,reason,strategy:names.join(" + "),entry,sl,tp1,tp2,rr:rrValue,candleTime:c[i].time,indicators:{ema20:e20[i],ema50:e50[i],rsi:mom,atr:vol},votes,confirmation:{checks:selected.length,independent_groups:families.size,trend_aligned:aligned,strong_candle:bodyStrong}};
}
Deno.serve(async(req:Request)=>{
 if(req.method==="OPTIONS")return new Response("ok",{headers:cors});
 if(req.method!=="POST")return Response.json({status:"method_not_allowed"},{status:405,headers:cors});
 const secret=Deno.env.get("CRON_SECRET");if(!secret||req.headers.get("authorization")!=="Bearer "+secret)return Response.json({status:"unauthorized"},{status:401,headers:cors});
 const url=Deno.env.get("SUPABASE_URL"),key=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY"),pushSecret=Deno.env.get("PUSH_SENDER_SECRET");
 if(!url||!key||!pushSecret)return Response.json({status:"not_configured"},{status:503,headers:cors});
 try{
  const freshSince=new Date(Date.now()-45000).toISOString();
  const deviceRes=await fetch(url+"/rest/v1/mt5_bridge_devices?select=id,broker_server,symbol,bid,ask,candles,last_seen&last_seen=gte."+encodeURIComponent(freshSince)+"&order=last_seen.desc&limit=1",{headers:{apikey:key,Authorization:"Bearer "+key,Accept:"application/json"},signal:AbortSignal.timeout(15000)});
  if(!deviceRes.ok)return Response.json({status:"mt5_status_error",http_status:deviceRes.status},{status:502,headers:cors});
  const devices=await deviceRes.json(),device=Array.isArray(devices)?devices[0]:null;
  if(!device)return Response.json({status:"wait",reason:"No MT5 bridge heartbeat received in the last 45 seconds. Signal generation is paused.",source:"CXM MT5"},{headers:cors});
  const brokerSymbol=String(device.symbol||"");
  if(!/^XAUUSD/i.test(brokerSymbol))return Response.json({status:"wait",reason:"Connected MT5 symbol is not XAUUSD.",broker_symbol:brokerSymbol},{headers:cors});
  const candles=(Array.isArray(device.candles)?device.candles:[]).map((x:any)=>({
   time:x.time,open:Number(x.open),high:Number(x.high),low:Number(x.low),close:Number(x.close),tick_volume:Number(x.tick_volume||0)
  })).filter((x:any)=>typeof x.time==="string"&&Number.isFinite(Date.parse(x.time))&&[x.open,x.high,x.low,x.close].every(Number.isFinite)&&x.high>=Math.max(x.open,x.close,x.low)&&x.low<=Math.min(x.open,x.close,x.high)).sort((a:any,b:any)=>Date.parse(a.time)-Date.parse(b.time));
  if(candles.length<60)return Response.json({status:"wait",reason:"Need at least 60 valid completed M5 candles from CXM MT5.",candles:candles.length,source:"CXM MT5",broker_symbol:brokerSymbol},{headers:cors});
  if(candles.some((c:any,i:number)=>i>0&&Date.parse(c.time)<=Date.parse(candles[i-1].time)))return Response.json({status:"wait",reason:"MT5 candle timestamps are duplicated or invalid.",source:"CXM MT5"},{headers:cors});
  const latest=candles[candles.length-1],age=Date.now()-Date.parse(latest.time);
  if(!Number.isFinite(age)||age<0||age>10*60*1000)return Response.json({status:"wait",reason:"Latest completed CXM MT5 M5 candle is stale.",age_ms:age,source:"CXM MT5",broker_symbol:brokerSymbol},{headers:cors});
  const result=evaluate(candles);
  if(result.signal==="WAIT")return Response.json({status:"wait",...result},{headers:cors});
  const signal=result.signal,side=signal.endsWith("BUY")?"BUY":"SELL";
  const eventId="XAUUSD|M5|"+result.candleTime+"|"+signal;
  const saved=await fetch(url+"/rest/v1/signal_events",{method:"POST",headers:{apikey:key,Authorization:"Bearer "+key,"Content-Type":"application/json",Prefer:"return=representation"},body:JSON.stringify({event_id:eventId,symbol:"XAUUSD",timeframe:"M5",candle_time:result.candleTime,signal,reason:result.reason,strategy:result.strategy,entry:result.entry,sl:result.sl,tp1:result.tp1,tp2:result.tp2,rr:result.rr})});
  if(saved.status===409)return Response.json({status:"duplicate_suppressed",event_id:eventId,signal,source:"CXM MT5",broker_symbol:brokerSymbol},{headers:cors});
  if(!saved.ok){console.error("signal event storage failed",saved.status,(await saved.text()).slice(0,250));return Response.json({status:"storage_error"},{status:502,headers:cors});}
  if(!signal.startsWith("CONFIRMED"))return Response.json({status:"potential_saved_no_push",signal,event_id:eventId,reason:result.reason,source:"CXM MT5",broker_symbol:brokerSymbol},{headers:cors});
  // Auto Trade 1.0: only confirmed setups may enter the queue, and only when
  // the device's server-side setting is explicitly enabled. Lot size is left
  // null for the MT5 EA to calculate from live broker contract specifications.
  let autoTrade={status:"not_queued",reason:"Signal is not eligible for automatic execution."};
  if(signal.startsWith("CONFIRMED")&&result.sl!==null&&result.tp2!==null){
    const settingsRes=await fetch(url+"/rest/v1/mt5_autotrade_settings?select=enabled,environment&device_id=eq."+encodeURIComponent(device.id)+"&limit=1",{
      headers:{apikey:key,Authorization:"Bearer "+key,Accept:"application/json"},signal:AbortSignal.timeout(10000)
    });
    if(!settingsRes.ok){
      autoTrade={status:"queue_check_failed",reason:"Could not verify Auto Trade settings."};
    }else{
      const settingsRows=await settingsRes.json(),settings=Array.isArray(settingsRows)?settingsRows[0]:null;
      if(!settings||settings.enabled!==true||settings.environment!=="DEMO"){
        autoTrade={status:"paused",reason:"Auto Trade is disabled or not configured for DEMO."};
      }else{
        const queued=await fetch(url+"/rest/v1/mt5_trade_commands?on_conflict=device_id,signal_event_id",{
          method:"POST",
          headers:{apikey:key,Authorization:"Bearer "+key,"Content-Type":"application/json",Prefer:"resolution=ignore-duplicates,return=representation"},
          body:JSON.stringify({device_id:device.id,signal_event_id:eventId,symbol:brokerSymbol,side,volume:null,stop_loss:result.sl,take_profit:result.tp2}),
          signal:AbortSignal.timeout(10000)
        });
        const queuedRows=await queued.json().catch(()=>[]);
        autoTrade=queued.ok
          ? {status:Array.isArray(queuedRows)&&queuedRows.length?"queued":"duplicate_suppressed",command_id:Array.isArray(queuedRows)&&queuedRows[0]?.id||null}
          : {status:"queue_error",http_status:queued.status};
      }
    }
  }
  const push=await fetch(url+"/functions/v1/send-push",{method:"POST",headers:{"Content-Type":"application/json",Authorization:"Bearer "+pushSecret},body:JSON.stringify({action:"signal",signal,candleTime:result.candleTime,reason:result.reason,entry:result.entry,sl:result.sl,tp2:result.tp2,brokerSymbol})});
  const pushResult=await push.json().catch(()=>({}));
  return Response.json({status:"evaluated",signal,event_id:eventId,source:"CXM MT5",broker_symbol:brokerSymbol,auto_trade:autoTrade,push_http_status:push.status,push:pushResult,analysis:result},{headers:cors});
 }catch(error){console.error("signal checker error",error instanceof Error?error.message:String(error));return Response.json({status:"checker_error"},{status:500,headers:cors});}
});
