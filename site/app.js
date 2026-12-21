const API="https://xaus.com/api/v1";let candleFeed=null;let installPrompt=null;const installButton=document.getElementById("install-app");window.addEventListener("beforeinstallprompt",event=>{event.preventDefault();installPrompt=event;installButton.hidden=false});installButton?.addEventListener("click",async()=>{if(!installPrompt)return;installPrompt.prompt();await installPrompt.userChoice;installPrompt=null;installButton.hidden=true});window.addEventListener("appinstalled",()=>{installButton.hidden=true;});const $=id=>document.getElementById(id);let points=[],price=null;const drawer=$("nav-drawer"),backdrop=$("nav-backdrop");
const MT5_BRIDGE_URL="https://szuwxrfwlbzbpmyngqnq.supabase.co/functions/v1/mt5-bridge";
function mt5BrowserKey(){
 let key=localStorage.getItem("gt-mt5-app-key");
 if(!/^[a-f0-9]{64}$/i.test(key||"")){
  const bytes=crypto.getRandomValues(new Uint8Array(32));
  key=Array.from(bytes,b=>b.toString(16).padStart(2,"0")).join("");
  localStorage.setItem("gt-mt5-app-key",key);
 }
 return key;
}
async function mt5BridgeRequest(action,extra={}){
 const response=await fetch(MT5_BRIDGE_URL,{method:"POST",headers:{"Content-Type":"application/json","x-app-key":mt5BrowserKey()},body:JSON.stringify({action,...extra}),cache:"no-store"});
 const data=await response.json().catch(()=>({status:"invalid_response"}));
 if(!response.ok)throw new Error(data.message||data.status||("Bridge HTTP "+response.status));
 return data;
}
function renderMt5Device(data){
 const title=$("bridge-status-title"),detail=$("bridge-status-detail");
 const marketStatus=$("mt5-market-status");if(marketStatus)marketStatus.textContent=data?.connected?"Connected · read-only":"Not connected";
 if(!data||!data.connected){if(title)title.textContent=data?.status==="stale"?"MT5 connector offline · stale":"Connector not paired";if(detail)detail.textContent=data?.status==="stale"?"Last heartbeat is older than 45 seconds. Check that MT5 desktop and the EA are running.":"Generate a pairing code, then enter it in the Windows MT5 Expert Advisor.";return}
 const d=data.device||{};
 if(title)title.textContent="MT5 connected · Read-only";
 if(detail)detail.textContent=(d.broker_server||"MT5")+" · Demo connection should be verified in your terminal · Last heartbeat "+new Date(d.last_seen).toLocaleTimeString();
 const set=(id,value)=>{const el=$(id);if(el)el.textContent=value};
 set("mt5-balance",d.balance==null?"—":Number(d.balance).toFixed(2)+" "+(d.account_currency||""));
 set("mt5-equity",d.equity==null?"—":Number(d.equity).toFixed(2)+" "+(d.account_currency||""));
 set("mt5-quote",d.bid==null||d.ask==null?"—":Number(d.bid).toFixed(2)+" / "+Number(d.ask).toFixed(2));
 set("mt5-positions",d.open_positions==null?"Not received":String(d.open_positions));
 set("mt5-candles",Array.isArray(d.candles)?String(d.candles.length)+" received":"Not received");set("mt5-market-status","Connected · read-only");
}
async function checkMt5Bridge(){
 const msg=$("mt5-connector-message");
 try{const data=await mt5BridgeRequest("status");renderMt5Device(data);if(msg)msg.textContent=data.connected?"Bridge heartbeat received. Account information is read-only.":data.status==="stale"?"The terminal has stopped sending heartbeats. Check MT5 and the EA.":"No paired MT5 terminal found for this browser.";return data}
 catch(error){if(msg)msg.textContent="Could not reach the bridge backend: "+error.message+". Apply the SQL migration and deploy mt5-bridge first.";throw error}
}
function setupMt5ConnectionPage(){
 const broker=$("broker-select"),environment=$("broker-environment"),server=$("broker-server"),configure=$("broker-configure"),reset=$("broker-reset"),brokerMsg=$("broker-message");
 const bridgeCheck=$("mt5-check-bridge"),pair=$("mt5-generate-pairing"),guide=$("mt5-connector-guide"),bridgeMsg=$("mt5-connector-message");
 if(configure)configure.addEventListener("click",()=>{
  const name=broker.value,env=environment.value,value=server.value.trim();
  if(env!=="Demo"){brokerMsg.textContent="For safety, only demo accounts are enabled during the first integration stage.";return}
  if(!value){brokerMsg.textContent="Enter the exact MT5 demo server name from your broker's account details.";return}
  brokerMsg.textContent=name+" · MT5 · Demo server selected ("+value+"). This label is not proof of connection; the live bridge status below is authoritative.";
  $("broker-status-title").textContent="Waiting for MT5 terminal";
  $("broker-status-detail").textContent=name+" demo · "+value+" · Pair the Windows terminal below";
 });
 if(reset)reset.addEventListener("click",()=>{server.value="";broker.value="CXM";environment.value="Demo";$("broker-status-title").textContent="Broker not connected";$("broker-status-detail").textContent="No broker data session is active.";brokerMsg.textContent="Broker label cleared. No broker credentials are stored."});
 if(pair)pair.addEventListener("click",async()=>{
  pair.disabled=true;pair.textContent="Generating…";
  try{const data=await mt5BridgeRequest("create_pairing");$("mt5-pairing-code").textContent=data.pairing_code;$("mt5-pairing-expiry").textContent="Expires in 10 minutes. Use it once in the MT5 EA Inputs.";if(bridgeMsg)bridgeMsg.textContent="Pairing code created. Keep it private and enter it only in your own Windows MT5 terminal."}
  catch(error){if(bridgeMsg)bridgeMsg.textContent="Pairing service unavailable: "+error.message+". Apply the SQL migration and deploy mt5-bridge before retrying."}
  finally{pair.disabled=false;pair.textContent="Generate pairing code"}
 });
 if(bridgeCheck)bridgeCheck.addEventListener("click",()=>checkMt5Bridge().catch(()=>{}));
 if(guide)guide.addEventListener("click",()=>{if(bridgeMsg)bridgeMsg.textContent="On Windows MT5: open Tools → Options → Expert Advisors, allow WebRequest for https://szuwxrfwlbzbpmyngqnq.supabase.co, compile GoldTraderAI_ReadOnly.mq5 in MetaEditor, attach it to your gold chart, and enter the pairing code. Do not enable DLL imports."});
 if(location.hash==="#connection-page")checkMt5Bridge().catch(()=>{});
}
setupMt5ConnectionPage();
function closeMenu(){if(!drawer||!backdrop)return;drawer.classList.remove("open");drawer.setAttribute("aria-hidden","true");backdrop.hidden=true;document.body.classList.remove("nav-open");$("menu-open")?.setAttribute("aria-expanded","false")}
function openMenu(){if(!drawer||!backdrop)return;drawer.classList.add("open");drawer.setAttribute("aria-hidden","false");backdrop.hidden=false;document.body.classList.add("nav-open");$("menu-open")?.setAttribute("aria-expanded","true")}
function showPage(name,updateHash=true){const valid=["home","market","connection-page","signals","history","risk","strategy","assistant","login","signup","settings"].includes(name)?name:"home";document.querySelectorAll(".page").forEach(p=>p.classList.toggle("active",p.id==="page-"+valid));drawer?.querySelectorAll("a[data-page]").forEach(a=>a.classList.toggle("active",a.dataset.page===valid));const titles={home:"Home",market:"Market analysis","connection-page":"MT5 connection",signals:"AI trading signals",history:"Signal history",risk:"Risk planner",strategy:"Strategy workspace",assistant:"Advanced AI research",login:"Log in",signup:"Create account",settings:"Settings"};document.title="GoldTrader AI · "+titles[valid];if(updateHash&&location.hash!=="#"+valid)history.pushState({page:valid},"","#"+valid);closeMenu();window.scrollTo(0,0);if(valid==="market")load();if(valid==="history")loadSignalHistory();if(valid==="connection-page")checkMt5Bridge().catch(()=>{})}
document.addEventListener("click",event=>{const open=event.target.closest("#menu-open");if(open){event.preventDefault();openMenu();return}if(event.target.closest("#menu-close")||event.target===backdrop){event.preventDefault();closeMenu();return}const link=event.target.closest("a[data-page], a.brand");if(!link)return;event.preventDefault();const page=link.dataset.page||(link.getAttribute("href")||"#home").slice(1)||"home";showPage(page)});
window.addEventListener("popstate",()=>showPage(location.hash.slice(1),false));
document.addEventListener("keydown",event=>{if(event.key==="Escape")closeMenu()});
showPage(location.hash.slice(1)||"home",false);
$("login-form")?.addEventListener("submit",event=>{event.preventDefault();const message=$("login-message");if(message)message.textContent="Login is not available yet. Secure account authentication has not been connected. Your password has not been sent or stored."});
$("signup-form")?.addEventListener("submit",event=>{event.preventDefault();const p=$("signup-password")?.value||"",c=$("signup-confirm")?.value||"",message=$("signup-message");if(!message)return;if(p!==c){message.textContent="The passwords do not match.";return}if(p.length<8){message.textContent="Use a password with at least 8 characters.";return}message.textContent="Registration is not available yet. Secure account authentication has not been connected. Your password has not been sent or stored."});
function applySettings(values){const root=document.documentElement;const accents={gold:"#e9c35b",purple:"#a78bfa",blue:"#60a5fa",green:"#42d6a0"};root.dataset.theme=values.theme==="light"?"light":"dark";root.style.setProperty("--gold",accents[values.accent]||accents.gold);const themeSelect=$("setting-theme"),accentSelect=$("setting-accent"),intervalSelect=$("setting-interval");if(themeSelect)themeSelect.value=values.theme||"dark";if(accentSelect)accentSelect.value=values.accent||"gold";if(intervalSelect)intervalSelect.value=values.interval||"5";if($("interval"))$("interval").value=values.interval||"5"}
function readSettings(){try{return JSON.parse(localStorage.getItem("goldtrader-settings")||"{}")}catch(_){return {}}}
function saveSettings(){const values={theme:$("setting-theme")?.value||"dark",accent:$("setting-accent")?.value||"gold",interval:$("setting-interval")?.value||"5"};try{localStorage.setItem("goldtrader-settings",JSON.stringify(values));applySettings(values);if($("settings-message"))$("settings-message").textContent="Saved on this device."}catch(_){if($("settings-message"))$("settings-message").textContent="Could not save settings in this browser."}}
function setupSettings(){const saved=readSettings();applySettings({theme:saved.theme||"dark",accent:saved.accent||"gold",interval:saved.interval||"5"});$("settings-save")?.addEventListener("click",saveSettings);$("settings-reset")?.addEventListener("click",()=>{try{localStorage.removeItem("goldtrader-settings")}catch(_){}applySettings({theme:"dark",accent:"gold",interval:"5"});if($("settings-message"))$("settings-message").textContent="Settings reset on this device."})}
setupSettings();
function notificationPrefs(){try{return JSON.parse(localStorage.getItem("goldtrader-notifications")||"{}")}catch(_){return {}}}
function saveNotificationPrefs(){const prefs={buy:$("notify-buy")?.checked!==false,sell:$("notify-sell")?.checked!==false,potentialBuy:$("notify-potential-buy")?.checked!==false,potentialSell:$("notify-potential-sell")?.checked!==false,wait:$("notify-wait")?.checked!==false,price:$("notify-price")?.checked===true};try{localStorage.setItem("goldtrader-notifications",JSON.stringify(prefs));if($("notification-status"))$("notification-status").textContent="Notification preferences saved on this device."}catch(_){if($("notification-status"))$("notification-status").textContent="Could not save notification preferences."}}
const PUSH_PUBLIC_KEY="BDCZ_YrD0tnO2lRRpiwAQbsloz6YpeM-XUffrR2XCJJVFmAM_Ilne2AijnCuDEyDX3ACkkw2VDrra3S1zYzdX3U";
const PUSH_REGISTER_URL="https://szuwxrfwlbzbpmyngqnq.supabase.co/functions/v1/register-push";
function vapidKeyBytes(value){const padding="=".repeat((4-value.length%4)%4);const base64=(value+padding).replace(/-/g,"+").replace(/_/g,"/");const raw=atob(base64);return Uint8Array.from(raw,c=>c.charCodeAt(0))}
async function enableBackgroundPush(){
let stage="browser capability check";
try{
if(!("serviceWorker"in navigator)||!("PushManager"in window))throw new Error("This browser does not support the Push API. Try Chrome.");
if(!("Notification"in window))throw new Error("Notifications are not supported by this browser.");
stage="notification permission";
const permission=await Notification.requestPermission();
if(permission!=="granted")throw new Error("Notification permission was not granted.");
stage="service worker registration";
const registration=await navigator.serviceWorker.register("./sw.js");
await navigator.serviceWorker.ready;
if(!registration.active)throw new Error("The service worker is not active yet. Close and reopen GoldTrader AI, then retry.");
stage="existing push subscription";
let subscription=await registration.pushManager.getSubscription();
if(!subscription){
stage="Google/Chrome push subscription";
const key=vapidKeyBytes(PUSH_PUBLIC_KEY);
if(key.length!==65)throw new Error("The public VAPID key has an invalid length ("+key.length+" bytes).");
subscription=await registration.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:key});
}
stage="NEXORA subscription registration";
const response=await fetch(PUSH_REGISTER_URL,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({subscription:subscription.toJSON(),user_agent:navigator.userAgent})});
const data=await response.json().catch(()=>({}));
if(!response.ok||data.status!=="ok")throw new Error("NEXORA returned HTTP "+response.status+": "+(data.message||data.status||"unknown response"));
return subscription;
}catch(error){
const detail=(error&&error.name?error.name+": ":"")+(error&&error.message?error.message:String(error));
throw new Error("Push setup failed during "+stage+". "+detail);
}
}
function setupNotifications(){const prefs=notificationPrefs();["buy","sell","potential-buy","potential-sell","wait","price"].forEach(k=>{const el=$("notify-"+k),prefKey=k==="potential-buy"?"potentialBuy":k==="potential-sell"?"potentialSell":k;if(el)el.checked=prefs[prefKey]!==undefined?Boolean(prefs[prefKey]):k!=="price";el?.addEventListener("change",saveNotificationPrefs)});const status=$("notification-status");if(status&&!("Notification"in window))status.textContent="This browser does not support notifications.";else if(status)status.textContent="Permission: "+Notification.permission+". Background push needs the NEXORA registration function deployed."; $("notification-enable")?.addEventListener("click",async()=>{if(!("Notification"in window)){status.textContent="Notifications are not supported by this browser.";return}status.textContent="Requesting permission and registering this device…";try{await enableBackgroundPush();status.textContent="This device is subscribed for background push. Server-side signal sending is the next step."}catch(error){status.textContent=error.message||"Could not enable background push."}});$("notification-test")?.addEventListener("click",async()=>{if(!("Notification"in window)){status.textContent="This browser does not support notifications.";return}if(Notification.permission!=="granted"){status.textContent="First tap Enable notifications and allow permission.";return}try{const registration=await navigator.serviceWorker.ready;await registration.showNotification("GoldTrader AI · Test",{body:"Notifications are enabled on this device. This is only a local test, not a trading signal.",icon:"./assets/goldtrader-mark.svg",tag:"goldtrader-test"});status.textContent="Local test notification displayed. This does not test server push."}catch(_){status.textContent="Could not send the test notification. Check browser and device notification settings."}})}
setupNotifications();
function syncSignalPage(signal,reason){$("signal-page-value").textContent=signal;$("signal-page-value").style.color=signal==="BUY"?"#55d6a2":signal==="SELL"?"#ff7884":"#e9c35b";$("signal-page-reason").textContent=reason;$("signal-page-price").textContent=price?"$"+fmt(price):"—";$("signal-page-rsi").textContent=$("rsi").textContent;["signal-entry","signal-sl","signal-tp1","signal-tp2","signal-rr","signal-invalidation"].forEach(id=>{const el=$(id);if(el)el.textContent="—"});const source=$("signal-source");if(source)source.textContent="CXM MT5 M5 · unavailable or stale";}
const fmt=n=>Number(n).toLocaleString("en-US",{minimumFractionDigits:2,maximumFractionDigits:2});
function ema(values,period){const k=2/(period+1);let out=[];values.forEach((v,i)=>out.push(i? v*k+out[i-1]*(1-k):v));return out}
function rsi(values,p=14){let gains=0,losses=0;for(let i=1;i<=p;i++){let d=values[i]-values[i-1];gains+=Math.max(d,0);losses+=Math.max(-d,0)}let avgG=gains/p,avgL=losses/p,result=Array(values.length).fill(null);for(let i=p;i<values.length;i++){if(i>p){let d=values[i]-values[i-1];avgG=(avgG*(p-1)+Math.max(d,0))/p;avgL=(avgL*(p-1)+Math.max(-d,0))/p}result[i]=avgL===0?100:100-100/(1+avgG/avgL)}return result}
function bucketize(raw,minutes){const m=minutes*60,map=new Map();raw.forEach(x=>{let t=Math.floor(Number(x.t)/m)*m,p=Number(x.p);if(Number.isFinite(t)&&Number.isFinite(p))map.set(t,{t,p})});return [...map.values()].sort((a,b)=>a.t-b.t)}
function buildChartView(rows){const minutes=Number($("interval")?.value||5),hours=Number($("range")?.value||24),factor=Math.max(1,Math.round(minutes/5)),cutoff=Date.now()-hours*3600000,groups=new Map();for(const c of rows){const t=Date.parse(c.time);if(!Number.isFinite(t)||t<cutoff)continue;const aligned=Math.round(t/300000)*300000;if(Math.abs(t-aligned)>60000)continue;const bucket=Math.floor(aligned/(minutes*60000))*minutes*60000;if(!groups.has(bucket))groups.set(bucket,[]);groups.get(bucket).push({...c,_chartTime:aligned})}const result=[];for(const [bucket,items] of [...groups.entries()].sort((a,b)=>a[0]-b[0])){items.sort((a,b)=>a._chartTime-b._chartTime);if(items.length!==factor)continue;let continuous=true;for(let i=1;i<items.length;i++){if(items[i]._chartTime-items[i-1]._chartTime!==300000){continuous=false;break}}if(!continuous)continue;const first=items[0],last=items[items.length-1];if(Math.abs(first._chartTime-bucket)>60000||Math.abs(last._chartTime-(bucket+(factor-1)*300000))>60000)continue;result.push({time:new Date(bucket).toISOString(),open:Number(first.open),high:Math.max(...items.map(x=>Number(x.high))),low:Math.min(...items.map(x=>Number(x.low))),close:Number(last.close)})}return result}
function drawChart(data,e20,e50){const canvas=$("chart"),ctx=canvas.getContext("2d"),rect=canvas.getBoundingClientRect(),dpr=window.devicePixelRatio||1;canvas.width=rect.width*dpr;canvas.height=rect.height*dpr;ctx.scale(dpr,dpr);ctx.clearRect(0,0,rect.width,rect.height);if(data.length<2)return;let vals=[...data.map(x=>x.p),...e20,...e50].filter(Number.isFinite),lo=Math.min(...vals),hi=Math.max(...vals),pad=(hi-lo)*.12||1;lo-=pad;hi+=pad;let L=8,R=65,T=12,B=20,W=rect.width-L-R,H=rect.height-T-B;ctx.font="10px system-ui";ctx.strokeStyle="#263645";ctx.fillStyle="#91a2b3";ctx.lineWidth=1;for(let i=0;i<5;i++){let y=T+H*i/4,v=hi-(hi-lo)*i/4;ctx.beginPath();ctx.moveTo(L,y);ctx.lineTo(L+W,y);ctx.stroke();ctx.fillText(v.toFixed(2),L+W+7,y+3)}const line=(arr,color,width)=>{ctx.beginPath();arr.forEach((v,i)=>{let x=L+W*i/(arr.length-1),y=T+H*(hi-v)/(hi-lo);i?ctx.lineTo(x,y):ctx.moveTo(x,y)});ctx.strokeStyle=color;ctx.lineWidth=width;ctx.stroke()};line(data.map(x=>x.p),"#4bd5a1",2);line(e20,"#e9c35b",1.4);line(e50,"#65a9ff",1.4)}
function updateRisk(){let d=$("direction").value,e=Number($("entry").value),s=Number($("sl").value),t=Number($("tp").value);if(!e||!s||!t||e===s||e===t){$("risk-result").textContent="Enter valid entry, stop-loss and take-profit levels.";return}let valid=d==="BUY"?s<e&&t>e:s>e&&t<e;if(!valid){$("risk-result").textContent=d==="BUY"?"BUY requires SL below entry and TP above entry.":"SELL requires SL above entry and TP below entry.";return}let rr=Math.abs(t-e)/Math.abs(e-s);$("risk-result").textContent="Risk / reward: 1 : "+rr.toFixed(2)}
let feedError=null;
async function refreshCandleFeed(){
 feedError=null;
 try{
  const bridge=await mt5BridgeRequest("status");
  renderMt5Device(bridge);
  if(!bridge.connected||!bridge.device)throw new Error(bridge.status==="stale"?"CXM MT5 heartbeat is stale.":"CXM MT5 is not paired or connected.");
  const device=bridge.device,symbol=String(device.symbol||"");
  if(!/^XAUUSD/i.test(symbol))throw new Error("Connected MT5 symbol is "+(symbol||"unknown")+", not an XAUUSD instrument.");
  const raw=Array.isArray(device.candles)?device.candles:[];
  const candles=raw.filter(c=>c&&Number.isFinite(Date.parse(c.time))).map(c=>({time:new Date(c.time).toISOString(),open:Number(c.open),high:Number(c.high),low:Number(c.low),close:Number(c.close),tick_volume:Number(c.tick_volume||0),complete:true}))
   .filter(c=>[c.open,c.high,c.low,c.close].every(Number.isFinite)&&c.high>=Math.max(c.open,c.close,c.low)&&c.low<=Math.min(c.open,c.close,c.high))
   .sort((a,b)=>Date.parse(a.time)-Date.parse(b.time));
  if(candles.length<60)throw new Error("MT5 supplied "+candles.length+" valid completed M5 candles; at least 60 are required.");
  const latest=candles[candles.length-1],age=Date.now()-Date.parse(latest.time);
  if(!Number.isFinite(age)||age<0||age>10*60*1000)throw new Error("Latest completed CXM MT5 M5 candle is stale ("+(Number.isFinite(age)?Math.round(age/60000):"unknown")+" minutes old).");
  if(candles.some((c,i)=>i>0&&Date.parse(c.time)<=Date.parse(candles[i-1].time)))throw new Error("MT5 candle timestamps are duplicated or out of order.");
  candleFeed={status:"ok",source:"CXM MT5",symbol,candles,quote:{bid:Number(device.bid),ask:Number(device.ask),status:Number(device.bid)>0&&Number(device.ask)>0?"LIVE":"CANDLE CLOSE",time:device.last_seen}};
  if($("feature-status"))$("feature-status").textContent="DATA STATUS: CONNECTED CXM MT5 · "+symbol+" · "+candles.length+" COMPLETED M5 CANDLES";
  return true;
 }catch(e){
  feedError=e.message||"CXM MT5 data unavailable";
  candleFeed={status:"unavailable",source:"CXM MT5",candles:[]};
  if($("feature-status"))$("feature-status").textContent="DATA STATUS: "+feedError+" · WAIT · NO FALLBACK";
  return false;
 }
}

function atr(candles,p=14){const tr=[];for(let i=1;i<candles.length;i++){const c=candles[i],prev=candles[i-1];tr.push(Math.max(c.high-c.low,Math.abs(c.high-prev.close),Math.abs(c.low-prev.close)))}if(tr.length<p)return null;let v=tr.slice(0,p).reduce((a,b)=>a+b,0)/p;for(let i=p;i<tr.length;i++)v=(v*(p-1)+tr[i])/p;return v}
function analyzeM5Feed(){
const rows=(candleFeed?.candles||[]).filter(c=>c.complete===true&&[c.open,c.high,c.low,c.close].every(v=>Number.isFinite(Number(v)))).slice(-250);
if(rows.length<60)return {signal:"WAIT",reason:"Need at least 60 valid completed M5 candles.",rows,strategy:"Data check",setups:[]};
const closes=rows.map(c=>Number(c.close)),highs=rows.map(c=>Number(c.high)),lows=rows.map(c=>Number(c.low)),opens=rows.map(c=>Number(c.open));
const e20=ema(closes,20),e50=ema(closes,50),rs=rsi(closes),vol=atr(rows,14),n=rows.length,i=n-1,last=rows[i],prev=rows[i-1],mom=rs[i];
const trendUp=e20[i]>e50[i]&&closes[i]>e20[i],trendDown=e20[i]<e50[i]&&closes[i]<e20[i];
const priorHigh=Math.max(...highs.slice(-11,-1)),priorLow=Math.min(...lows.slice(-11,-1));
const recentHigh=Math.max(...highs.slice(-21,-1)),recentLow=Math.min(...lows.slice(-21,-1));
const bull=closes[i]>opens[i],bear=closes[i]<opens[i];
const avg=closes.slice(-20).reduce((a,b)=>a+b,0)/20,sd=Math.sqrt(closes.slice(-20).reduce((a,b)=>a+(b-avg)**2,0)/20),upper=avg+2*sd,lower=avg-2*sd;
const macdFast=ema(closes,12),macdSlow=ema(closes,26),macdLine=macdFast.map((v,j)=>v-macdSlow[j]),macdSignal=ema(macdLine,9);
const setups=[];
const add=(name,side,score,why)=>{if(side&&score>=2)setups.push({name,side,score,why})};
// Strategy 1: trend pullback/reclaim
add("EMA trend pullback",trendUp&&bull&&lows[i]<=e20[i]&&closes[i]>e20[i]?"BUY":trendDown&&bear&&highs[i]>=e20[i]&&closes[i]<e20[i]?"SELL":null,3,"M5 trend with EMA20 pullback and candle reclaim");
// Strategy 2: range breakout
add("Range breakout",closes[i]>priorHigh&&bull?"BUY":closes[i]<priorLow&&bear?"SELL":null,3,"Completed M5 candle closed beyond the previous 10-candle range");
// Strategy 3: support/resistance rejection
add("Support/resistance rejection",lows[i]<recentLow&&closes[i]>recentLow&&bull?"BUY":highs[i]>recentHigh&&closes[i]<recentHigh&&bear?"SELL":null,2,"Price rejected a recent 20-candle extreme");
// Strategy 4: RSI momentum continuation
add("RSI momentum",trendUp&&mom>=50&&mom<=68&&mom>rs[i-1]?"BUY":trendDown&&mom<=50&&mom>=32&&mom<rs[i-1]?"SELL":null,2,"Trend-aligned RSI momentum is strengthening");
// Strategy 5: MACD momentum
add("MACD confirmation",trendUp&&macdLine[i]>macdSignal[i]&&macdLine[i-1]<=macdSignal[i-1]?"BUY":trendDown&&macdLine[i]<macdSignal[i]&&macdLine[i-1]>=macdSignal[i-1]?"SELL":null,2,"MACD crossover agrees with the M5 EMA trend");
// Strategy 6: Bollinger reversal at outer band
add("Bollinger reversal",lows[i]<=lower&&closes[i]>lower&&bull&&mom<45?"BUY":highs[i]>=upper&&closes[i]<upper&&bear&&mom>55?"SELL":null,2,"Outer Bollinger Band rejection with RSI exhaustion");

function detectChartPatterns(rows,vol){
const n=rows.length,tail=rows.slice(-60),cl=tail.map(x=>Number(x.close)),hi=tail.map(x=>Number(x.high)),lo=tail.map(x=>Number(x.low));
const last=tail[tail.length-1],prev=tail[tail.length-2],tol=Math.max((vol||0)*.45,Math.abs(last.close)*.00035);
const peaks=[],troughs=[];
for(let i=2;i<tail.length-2;i++){
 if(hi[i]>=hi[i-1]&&hi[i]>=hi[i-2]&&hi[i]>hi[i+1]&&hi[i]>=hi[i+2])peaks.push({i,v:hi[i]});
 if(lo[i]<=lo[i-1]&&lo[i]<=lo[i-2]&&lo[i]<lo[i+1]&&lo[i]<=lo[i+2])troughs.push({i,v:lo[i]});
}
const out=[],push=(name,side,why)=>out.push({name,side,score:2,why,category:"pattern"});
const last3p=peaks.slice(-3),last3t=troughs.slice(-3),last2p=peaks.slice(-2),last2t=troughs.slice(-2);
const near=(arr)=>arr.length>=2&&Math.max(...arr.map(x=>x.v))-Math.min(...arr.map(x=>x.v))<=tol;
const rising=(arr)=>arr.length>=2&&arr[arr.length-1].v>arr[0].v+tol*.25;
const falling=(arr)=>arr.length>=2&&arr[arr.length-1].v<arr[0].v-tol*.25;
const rangeHigh=Math.max(...hi.slice(-18,-1)),rangeLow=Math.min(...lo.slice(-18,-1));
const body=Math.abs(last.close-last.open),prevBody=Math.abs(prev.close-prev.open);
const bull=last.close>last.open,bear=last.close<last.open,prevBull=prev.close>prev.open,prevBear=prev.close<prev.open;
const breakoutUp=last.close>rangeHigh&&bull,breakoutDown=last.close<rangeLow&&bear;
const recent=tail.slice(-24),base=recent[0],mid=recent[11],end=recent[23];
const leftLow=Math.min(...lo.slice(-24,-15)),middleLow=Math.min(...lo.slice(-15,-7)),rightLow=Math.min(...lo.slice(-7));
const leftHigh=Math.max(...hi.slice(-24,-15)),middleHigh=Math.max(...hi.slice(-15,-7)),rightHigh=Math.max(...hi.slice(-7));
const lastHighs=peaks.slice(-3),lastLows=troughs.slice(-3);
const descendingHighs=falling(lastHighs),ascendingLows=rising(lastLows);
const ascendingHighs=rising(lastHighs),descendingLows=falling(lastLows);
const upperFlat=near(lastHighs),lowerFlat=near(lastLows);
// 1–3: double/triple swing reversals, confirmed only by neckline break.
if(near(last2t)&&last.close>Math.max(...last2t.map(x=>x.v))+tol*.1)push("Double bottom","BUY","Two comparable swing lows followed by a bullish close above the intervening reaction high.");
if(near(last3t)&&last.close>Math.max(...last3t.map(x=>x.v))+tol*.1)push("Triple bottom","BUY","Three comparable swing lows with a confirmed bullish recovery.");
if(near(last2p)&&last.close<Math.min(...last2p.map(x=>x.v))-tol*.1)push("Double top","SELL","Two comparable swing highs followed by a bearish close below the intervening reaction low.");
if(near(last3p)&&last.close<Math.min(...last3p.map(x=>x.v))-tol*.1)push("Triple top","SELL","Three comparable swing highs with a confirmed bearish breakdown.");
// 4: head and shoulders / inverse head and shoulders.
if(last3p.length===3&&last3p[1].v>last3p[0].v+tol&&last3p[1].v>last3p[2].v+tol&&Math.abs(last3p[0].v-last3p[2].v)<=tol&&last.close<Math.min(...lo.slice(last3p[0].i,last3p[2].i+1)))push("Head and shoulders","SELL","Middle swing high is higher than the shoulders and neckline has broken.");
if(last3t.length===3&&last3t[1].v<last3t[0].v-tol&&last3t[1].v<last3t[2].v-tol&&Math.abs(last3t[0].v-last3t[2].v)<=tol&&last.close>Math.max(...hi.slice(last3t[0].i,last3t[2].i+1)))push("Inverse head and shoulders","BUY","Middle swing low is lower than the shoulders and neckline has broken.");
// 5–6: triangle structures, including the screenshot's equal-highs/rising-lows formation.
if(upperFlat&&ascendingLows&&last.close>Math.max(...lastHighs.map(x=>x.v))&&bull)push("Ascending triangle breakout","BUY","Flat resistance, rising swing lows and a completed close above resistance.");
if(lowerFlat&&descendingHighs&&last.close<Math.min(...lastLows.map(x=>x.v))&&bear)push("Descending triangle breakdown","SELL","Flat support, falling swing highs and a completed close below support.");
if(ascendingHighs&&descendingLows&&breakoutUp)push("Symmetrical triangle breakout","BUY","Contracting swing highs and lows followed by an upside close.");
if(ascendingHighs&&descendingLows&&breakoutDown)push("Symmetrical triangle breakdown","SELL","Contracting swing highs and lows followed by a downside close.");
// 7–8: wedges.
if(descendingHighs&&descendingLows&&Math.abs((lastHighs.at(-1)?.v-lastHighs[0]?.v)||0)>Math.abs((lastLows.at(-1)?.v-lastLows[0]?.v)||0)&&breakoutUp)push("Falling wedge breakout","BUY","Descending converging boundaries with an upside breakout.");
if(ascendingHighs&&ascendingLows&&Math.abs((lastHighs.at(-1)?.v-lastHighs[0]?.v)||0)>Math.abs((lastLows.at(-1)?.v-lastLows[0]?.v)||0)&&breakoutDown)push("Rising wedge breakdown","SELL","Ascending converging boundaries with a downside breakdown.");
// 9–12: flags, pennants and range breaks.
const impulse=cl.length>=30?cl[cl.length-12]-cl[cl.length-30]:0;
const flagRange=Math.max(...hi.slice(-8))-Math.min(...lo.slice(-8));
if(impulse>tol*4&&flagRange<Math.abs(impulse)*.65&&breakoutUp)push("Bull flag breakout","BUY","Strong prior upward impulse, compact pause and bullish continuation close.");
if(impulse< -tol*4&&flagRange<Math.abs(impulse)*.65&&breakoutDown)push("Bear flag breakdown","SELL","Strong prior downward impulse, compact pause and bearish continuation close.");
if(impulse>tol*4&&descendingHighs&&ascendingLows&&breakoutUp)push("Bull pennant breakout","BUY","Prior bullish impulse, converging pause and upside breakout.");
if(impulse< -tol*4&&descendingHighs&&ascendingLows&&breakoutDown)push("Bear pennant breakdown","SELL","Prior bearish impulse, converging pause and downside breakout.");
if(flagRange>0&&Math.max(...hi.slice(-12,-1))-Math.min(...lo.slice(-12,-1))<tol*5&&breakoutUp)push("Rectangle range breakout","BUY","Price compressed in a horizontal range and closed above its ceiling.");
if(flagRange>0&&Math.max(...hi.slice(-12,-1))-Math.min(...lo.slice(-12,-1))<tol*5&&breakoutDown)push("Rectangle range breakdown","SELL","Price compressed in a horizontal range and closed below its floor.");
// 13–16: rounded formations and engulfing reversals.
if(leftLow>middleLow+tol&&rightLow>middleLow+tol&&rightLow<=leftLow+tol*1.5&&bull&&last.close>Math.max(...hi.slice(-8,-1)))push("Rounding bottom / cup recovery","BUY","Rounded recovery from a central low with a bullish close through nearby resistance.");
if(leftHigh<middleHigh-tol&&rightHigh<middleHigh-tol&&rightHigh>=leftHigh-tol*1.5&&bear&&last.close<Math.min(...lo.slice(-8,-1)))push("Rounding top","SELL","Rounded rollover from a central high with a bearish close through nearby support.");
if(prevBear&&bull&&last.close>prev.open&&last.open<prev.close&&body>prevBody&&lo.slice(-8).includes(Math.min(...lo.slice(-8))))push("Bullish engulfing at support","BUY","Bullish body engulfs the prior bearish body near the recent swing-low area.");
if(prevBull&&bear&&last.close<prev.open&&last.open>prev.close&&body>prevBody&&hi.slice(-8).includes(Math.max(...hi.slice(-8))))push("Bearish engulfing at resistance","SELL","Bearish body engulfs the prior bullish body near the recent swing-high area.");
// 17–24: trendline and channel / retest continuations.
if(ascendingLows&&breakoutUp)push("Higher-low trendline breakout","BUY","Rising swing-low support with a confirmed close above the recent range.");
if(descendingHighs&&breakoutDown)push("Lower-high trendline breakdown","SELL","Falling swing-high resistance with a confirmed close below the recent range.");






return out;
}


function detectAdvancedStrategies(rows,vol,ctx){
const out=[],n=rows.length,i=n-1,c=rows[i],p=rows[i-1],p2=rows[i-2];
const o=rows.map(x=>+x.open),h=rows.map(x=>+x.high),l=rows.map(x=>+x.low),cl=rows.map(x=>+x.close);
const bull=c.close>c.open,bear=c.close<c.open,body=Math.abs(c.close-c.open),range=Math.max(c.high-c.low,1e-9);
const priorH=Math.max(...h.slice(-13,-1)),priorL=Math.min(...l.slice(-13,-1));
const prevH=Math.max(...h.slice(-9,-1)),prevL=Math.min(...l.slice(-9,-1));
const add=(name,side,why)=>out.push({name,side,score:2,why,category:"advanced"});
const trendUp=ctx.trendUp,trendDown=ctx.trendDown,rs=ctx.rsi;
const upperWick=c.high-Math.max(c.open,c.close),lowerWick=Math.min(c.open,c.close)-c.low;
// 1–2. Liquidity sweep: wick takes a prior pool, candle closes back inside.
if(c.low<prevL&&c.close>prevL&&bull&&lowerWick>body*.7)add("Sell-side liquidity sweep","BUY","Price swept recent lows and closed back above the liquidity level.");
if(c.high>prevH&&c.close<prevH&&bear&&upperWick>body*.7)add("Buy-side liquidity sweep","SELL","Price swept recent highs and closed back below the liquidity level.");
// 3–4. Structure breaks / change of character.
if(trendUp&&c.close>priorH&&bull)add("Bullish break of structure (BOS)","BUY","Completed candle closed above the prior swing range in the prevailing uptrend.");
if(trendDown&&c.close<priorL&&bear)add("Bearish break of structure (BOS)","SELL","Completed candle closed below the prior swing range in the prevailing downtrend.");
if(trendDown&&c.close>priorH&&bull)add("Bullish change of character (CHoCH)","BUY","Price closed above a recent swing high against the prior bearish trend.");
if(trendUp&&c.close<priorL&&bear)add("Bearish change of character (CHoCH)","SELL","Price closed below a recent swing low against the prior bullish trend.");
// 5–6. Three-candle fair-value-gap formation.
if(i>=2&&l[i]>h[i-2]&&bull&&c.close>p.high)add("Bullish fair value gap (FVG)","BUY","Three-candle upside imbalance formed; retracement/mitigation is still required.");
if(i>=2&&h[i]<l[i-2]&&bear&&c.close<p.low)add("Bearish fair value gap (FVG)","SELL","Three-candle downside imbalance formed; retracement/mitigation is still required.");
// 7–8. Last opposite candle before displacement, retested by current candle.
if(i>=4&&rows[i-2].close<rows[i-2].open&&rows[i-1].close>rows[i-2].high&&c.low<=rows[i-2].high&&c.close>rows[i-2].open&&bull)add("Bullish order-block retest","BUY","Last bearish candle before an upside displacement is being retested.");
if(i>=4&&rows[i-2].close>rows[i-2].open&&rows[i-1].close<rows[i-2].low&&c.high>=rows[i-2].low&&c.close<rows[i-2].open&&bear)add("Bearish order-block retest","SELL","Last bullish candle before a downside displacement is being retested.");
// 9–10. Fibonacci retracement zone with continuation close.
const swingHi=Math.max(...h.slice(-40,-1)),swingLo=Math.min(...l.slice(-40,-1)),span=swingHi-swingLo;
const fibBuy=swingHi-span*.618,fibBuyTop=swingHi-span*.382;
const fibSell=swingLo+span*.382,fibSellTop=swingLo+span*.618;
if(trendUp&&c.low<=fibBuyTop&&c.low>=fibBuy-vol*.2&&bull&&c.close>p.close)add("Fibonacci 38.2–61.8% bullish pullback","BUY","Uptrend pulls into the Fibonacci retracement zone and prints a bullish continuation candle.");
if(trendDown&&c.high>=fibSell&&c.high<=fibSellTop+vol*.2&&bear&&c.close<p.close)add("Fibonacci 38.2–61.8% bearish pullback","SELL","Downtrend rallies into the Fibonacci retracement zone and prints a bearish continuation candle.");
// 11–12. Inside-bar breakouts.
const inside=p.high<rows[i-2].high&&p.low>rows[i-2].low;
if(inside&&c.close>p.high&&bull)add("Inside-bar bullish breakout","BUY","Price breaks above the prior inside-bar mother range.");
if(inside&&c.close<p.low&&bear)add("Inside-bar bearish breakout","SELL","Price breaks below the prior inside-bar mother range.");
// 13–14. Pin-bar rejection at nearby extremes.
if(lowerWick>=body*2&&lowerWick>=range*.5&&c.close>c.low+range*.65&&c.low<=prevL+vol*.15)add("Bullish pin-bar rejection","BUY","Long lower rejection wick forms at a recent low.");
if(upperWick>=body*2&&upperWick>=range*.5&&c.close<c.low+range*.35&&c.high>=prevH-vol*.15)add("Bearish pin-bar rejection","SELL","Long upper rejection wick forms at a recent high.");
// 15–16. Three-candle reversal.
if(p2.close<p2.open&&Math.abs(p.close-p.open)<Math.abs(p2.close-p2.open)*.55&&bull&&c.close>(p2.open+p2.close)/2)add("Morning-star style reversal","BUY","Three-candle bearish-to-bullish reversal sequence completed.");
if(p2.close>p2.open&&Math.abs(p.close-p.open)<Math.abs(p2.close-p2.open)*.55&&bear&&c.close<(p2.open+p2.close)/2)add("Evening-star style reversal","SELL","Three-candle bullish-to-bearish reversal sequence completed.");
// 17–18. ATR expansion breakout.
const avgRange=rows.slice(-15,-1).reduce((s,x)=>s+(x.high-x.low),0)/14;
if(c.close>priorH&&bull&&range>avgRange*1.35)add("ATR expansion breakout","BUY","Upside range break accompanied by a candle range expansion.");
if(c.close<priorL&&bear&&range>avgRange*1.35)add("ATR expansion breakdown","SELL","Downside range break accompanied by a candle range expansion.");
// 19–20. Tick-volume surge breakout. This is tick volume, not centralized XAUUSD volume.
const vols=rows.slice(-21,-1).map(x=>Number(x.tick_volume??x.volume)).filter(Number.isFinite);
const cv=Number(c.tick_volume??c.volume),vavg=vols.length?vols.reduce((a,b)=>a+b,0)/vols.length:0;
if(vavg>0&&Number.isFinite(cv)&&cv>vavg*1.5&&c.close>priorH&&bull)add("Tick-volume surge breakout","BUY","Breakout candle tick volume exceeds its recent average; spot tick volume is only a proxy.");
if(vavg>0&&Number.isFinite(cv)&&cv>vavg*1.5&&c.close<priorL&&bear)add("Tick-volume surge breakdown","SELL","Breakdown candle tick volume exceeds its recent average; spot tick volume is only a proxy.");
// 21–22. Session VWAP proxy, reset at UTC date; requires feed tick-volume.
let pv=0,vsum=0;for(let j=n-1;j>=0;j--){if(new Date(rows[j].time).toISOString().slice(0,10)!==new Date(c.time).toISOString().slice(0,10))break;const v=Number(rows[j].tick_volume??rows[j].volume);if(Number.isFinite(v)&&v>0){pv+=((rows[j].high+rows[j].low+rows[j].close)/3)*v;vsum+=v}}
const vwap=vsum?pv/vsum:null;
if(vwap&&trendUp&&p.close<=vwap&&c.close>vwap&&bull)add("UTC session VWAP reclaim","BUY","Price reclaims the tick-volume-weighted UTC session average.");
if(vwap&&trendDown&&p.close>=vwap&&c.close<vwap&&bear)add("UTC session VWAP rejection","SELL","Price rejects the tick-volume-weighted UTC session average.");
// 23–24. RSI divergence from recent swing extremes.
if(rs&&i>20){const lowWindow=l.slice(-12,-1),highWindow=h.slice(-12,-1),rsiWindow=rs.slice(-12,-1).filter(Number.isFinite);const lowIdx=l.slice(-12,-1).indexOf(Math.min(...lowWindow)),highIdx=h.slice(-12,-1).indexOf(Math.max(...highWindow));if(c.low<Math.min(...lowWindow)&&rs[i]>rs[i-12+lowIdx]&&bull)add("Bullish RSI divergence","BUY","Price makes a lower low while RSI makes a higher low; candle turns bullish.");if(c.high>Math.max(...highWindow)&&rs[i]<rs[i-12+highIdx]&&bear)add("Bearish RSI divergence","SELL","Price makes a higher high while RSI makes a lower high; candle turns bearish.");}
return out;
}

const detectedPatterns=detectChartPatterns(rows,vol);const patternSetups=[detectedPatterns.find(x=>x.side==="BUY"),detectedPatterns.find(x=>x.side==="SELL")].filter(Boolean);const advancedSetups=detectAdvancedStrategies(rows,vol,{trendUp,trendDown,rsi:rs});const advancedVotes=[advancedSetups.find(x=>x.side==="BUY"),advancedSetups.find(x=>x.side==="SELL")].filter(Boolean);patternSetups.forEach(x=>setups.push(x));advancedVotes.forEach(x=>setups.push(x));
const buys=setups.filter(x=>x.side==="BUY"),sells=setups.filter(x=>x.side==="SELL");
const bestBuy=buys.sort((a,b)=>b.score-a.score)[0],bestSell=sells.sort((a,b)=>b.score-a.score)[0];
let side=bestBuy&&(!bestSell||bestBuy.score>=bestSell.score+1)?"BUY":bestSell&&(!bestBuy||bestSell.score>=bestBuy.score+1)?"SELL":null;
const agreement=side==="BUY"?buys.length:side==="SELL"?sells.length:0;
let signal="WAIT",reason="No strategy has enough agreement yet.",strategy="No setup";
if(side&&agreement>=2){signal=side;strategy=(side==="BUY"?buys:sells).slice(0,3).map(x=>x.name).join(" + ");reason=agreement+" strategies agree: "+strategy+". M5-only confirmation; M1 entry data is not connected."}
else if(side&&agreement===1){signal="POTENTIAL "+side;strategy=(side==="BUY"?buys:sells)[0].name;reason="Early setup from "+strategy+". Waiting for a second independent strategy to confirm."}
else if(buys.length&&sells.length){reason="Mixed conditions: BUY and SELL strategies conflict. Wait for alignment."}
let entry=closes[i],sl=null,tp1=null,tp2=null,rr=null;
if((signal==="BUY"||signal==="SELL")&&vol>0){
const distance=Math.max(vol*1.35,Math.abs(entry-(signal==="BUY"?Math.min(...lows.slice(-6,-1)):Math.max(...highs.slice(-6,-1))))+vol*.1);
sl=signal==="BUY"?entry-distance:entry+distance;tp1=signal==="BUY"?entry+distance:entry-distance;tp2=signal==="BUY"?entry+distance*2:entry-distance*2;rr=Math.abs(tp2-entry)/Math.abs(entry-sl);
if(!Number.isFinite(rr)||rr<1.8){signal="WAIT";reason="Risk/reward check failed; no confirmed setup.";sl=tp1=tp2=rr=null}
}else if(signal==="BUY"||signal==="SELL"){signal="WAIT";reason="ATR unavailable; cannot calculate protective levels."}
return {signal,reason,rows,entry,sl,tp1,tp2,rr,ema20:e20[i],ema50:e50[i],rsi:mom,atr:vol,priorHigh,priorLow,trend:trendUp?"Bullish":trendDown?"Bearish":"Mixed",structure:closes[i]>priorHigh?"Upside breakout":closes[i]<priorLow?"Downside breakout":"No breakout",momentum:mom>=52?"Bullish":mom<=48?"Bearish":"Neutral",strategy,setups,patterns:detectedPatterns,advanced:advancedSetups};
}
function saveSignalHistory(result){
try{
const key="goldtrader-signal-history",history=JSON.parse(localStorage.getItem(key)||"[]"),stamp=result.rows?.at(-1)?.time||"";
if(!stamp)return;
const id="XAUUSD|M5|"+stamp+"|"+result.signal;
if(history.some(x=>x.id===id))return;
history.unshift({id,time:new Date().toISOString(),candleTime:stamp,timeframe:"M5",signal:result.signal,strategy:result.strategy||"—",reason:result.reason,entry:result.entry??null,sl:result.sl??null,tp1:result.tp1??null,tp2:result.tp2??null,rr:result.rr??null});
localStorage.setItem(key,JSON.stringify(history.slice(0,200)));
renderSignalHistory();
}catch(_){}
}
function renderSignalHistory(){
const el=$("signal-history");if(!el)return;
try{const items=JSON.parse(localStorage.getItem("goldtrader-signal-history")||"[]");
el.innerHTML=items.length?items.slice(0,30).map(x=>'<div class="bias-row"><span>'+new Date(x.candleTime).toLocaleString()+' · '+x.timeframe+' · '+x.strategy+'</span><b>'+x.signal+'</b></div><p class="footnote">'+x.reason+'</p>').join(""):'<p class="muted">No evaluations recorded yet. History starts when valid completed candles arrive.</p>';
}catch(_){el.textContent="History is unavailable on this device."}
}
function notifySignal(result){
if(!("Notification"in window)||Notification.permission!=="granted")return;
const prefs={buy:true,sell:true,potentialBuy:true,potentialSell:true,wait:true,price:false,...notificationPrefs()},stamp=result.rows?.at(-1)?.time||"";
if(!stamp)return;
const isPotential=result.signal==="POTENTIAL BUY"||result.signal==="POTENTIAL SELL";
const side=result.signal==="BUY"?"BUY":result.signal==="SELL"?"SELL":result.signal==="POTENTIAL BUY"?"BUY":result.signal==="POTENTIAL SELL"?"SELL":null;
const prefKey=isPotential?(side==="BUY"?"potentialBuy":"potentialSell"):side?side.toLowerCase():result.signal==="WAIT"?"wait":null;
if(!prefKey||!prefs[prefKey])return;
const id="XAUUSD|M5|"+result.signal+"|"+stamp,seenKey="goldtrader-alerts-sent";
let seen={};try{seen=JSON.parse(localStorage.getItem(seenKey)||"{}")}catch(_){}
if(seen[id])return;
const body=isPotential?"NOT CONFIRMED — DO NOT ENTER. "+result.reason:result.signal==="WAIT"?"No confirmed M5 setup. "+result.reason:"Entry "+fmt(result.entry)+" · SL "+fmt(result.sl)+" · TP2 "+fmt(result.tp2)+" · 1:"+result.rr.toFixed(2)+". Based on completed CXM MT5 M5 candles; verify spread and price in MT5.";
const title=isPotential?"GoldTrader AI · "+result.signal+" ⚠":"GoldTrader AI · "+result.signal;
navigator.serviceWorker?.ready.then(reg=>reg.showNotification(title,{body,icon:"./assets/goldtrader-mark.svg",tag:"goldtrader-"+id, data:{url:"./#signals"}})).then(()=>{seen[id]=Date.now();const keys=Object.keys(seen).sort((a,b)=>seen[b]-seen[a]);keys.slice(200).forEach(k=>delete seen[k]);localStorage.setItem(seenKey,JSON.stringify(seen))}).catch(()=>{});
}
async function load(){
$("connection").textContent="Updating";$("chart-empty").style.display="grid";
try{
const feedFresh=await refreshCandleFeed(),analysis=analyzeM5Feed(),rows=analysis.rows;
if(!feedFresh||rows.length<60){const why=!feedFresh?(feedError||"CXM MT5 M5 feed is stale or unavailable."):"Not enough completed MT5 M5 candles."; $("signal").textContent="WAIT";$("signal-reason").textContent=why;$("price").textContent="—";$("ticker-price").textContent="—";$("ticker-state").textContent="MT5 unavailable";$("price-time").textContent="No fresh CXM MT5 quote";$("rsi").textContent="—";$("ema20").textContent="—";$("ema50").textContent="—";$("diag-integrity").textContent=feedFresh?"Insufficient history":"Stale / unavailable";$("diag-readiness").textContent="WAIT";$("diag-summary").textContent=why+" No trade levels generated.";syncSignalPage("WAIT",why);$("connection").textContent="WAIT";$("chart-empty").textContent=why;drawChart([],[],[]);return}
saveSignalHistory(analysis);
const last=rows[rows.length-1],q=candleFeed.quote,quotePrice=q&&Number.isFinite(Number(q.bid))&&Number(q.bid)>0?Number(q.bid):Number(last.close);
price=quotePrice;$("price").textContent="$"+fmt(price);$("ticker-price").textContent="$"+fmt(price);$("ticker-state").textContent="CXM MT5 · "+(q?.status||"CANDLE CLOSE");$("price-time").textContent="CXM MT5 "+(q?.time||last.time)+" · "+(q?.status||"M5 candle close")+" · read-only feed";
$("signal").textContent=analysis.signal;$("signal").style.color=analysis.signal==="BUY"?"#55d6a2":analysis.signal==="SELL"?"#ff7884":"#e9c35b";$("signal-reason").textContent=analysis.reason;
$("rsi").textContent=analysis.rsi.toFixed(1);$("ema20").textContent="$"+fmt(analysis.ema20);$("ema50").textContent="$"+fmt(analysis.ema50);
$("diag-integrity").textContent=rows.length+" valid completed candles";$("diag-trend").textContent=analysis.trend;$("diag-structure").textContent=analysis.structure;$("diag-rsi").textContent=analysis.rsi.toFixed(1);$("diag-atr").textContent=analysis.atr?"$"+fmt(analysis.atr):"Unavailable";$("diag-momentum").textContent=analysis.momentum;$("diag-readiness").textContent=analysis.signal==="WAIT"?"WAIT":analysis.signal.startsWith("POTENTIAL")?analysis.signal:"Confirmed "+analysis.signal;$("diag-summary").textContent=analysis.reason;
syncSignalPage(analysis.signal,analysis.reason);$("signal-entry").textContent=analysis.entry?"$"+fmt(analysis.entry):"—";$("signal-sl").textContent=analysis.sl?"$"+fmt(analysis.sl):"—";$("signal-tp1").textContent=analysis.tp1?"$"+fmt(analysis.tp1):"—";$("signal-tp2").textContent=analysis.tp2?"$"+fmt(analysis.tp2):"—";$("signal-rr").textContent=analysis.rr?"1:"+analysis.rr.toFixed(2):"—";$("signal-invalidation").textContent=analysis.sl?"M5 close beyond stop-loss":"No active setup";$("signal-source").textContent="CXM MT5 "+candleFeed.symbol+" · completed M5 candles";
$("analysis-explain").textContent=analysis.reason+" Indicators use completed CXM MT5 "+candleFeed.symbol+" M5 OHLC candles. The bridge is read-only; no orders can be placed.";
const patternBox=$("pattern-results");if(patternBox){const ps=analysis.patterns||[];patternBox.innerHTML=ps.length?ps.map(x=>`<div class="bias-row"><span>${x.name} · ${x.why}</span><b>${x.side}</b></div>`).join(""):'<p class="muted">No chart pattern has a completed confirmation on the latest M5 candles.</p>';}
const advBox=$("advanced-results");if(advBox){const ds=analysis.advanced||[];advBox.innerHTML=ds.length?ds.map(x=>`<div class="bias-row"><span>${x.name} · ${x.why}</span><b>${x.side}</b></div>`).join(""):'<p class="muted">No advanced setup is confirmed by the latest completed M5 candle.</p>';}
$("feature-status").textContent="DATA STATUS: "+(q?.status==="LIVE"?"LIVE CXM MT5 QUOTE + ":"")+"COMPLETED CXM MT5 M5 CANDLES";
$("data-note").textContent="CXM MT5 "+candleFeed.symbol+" M5 OHLC · "+rows.length+" completed broker candles · read-only.";;
const chartRows=buildChartView(rows),chartCloses=chartRows.map(c=>c.close),chartE20=ema(chartCloses,20),chartE50=ema(chartCloses,50),chartData=chartRows.slice(-100).map(c=>({p:c.close}));drawChart(chartData,chartE20.slice(-100),chartRows.length>=50?chartE50.slice(-100):[]);const ema50Legend=document.querySelector(".legend .legend-ema50")?.parentElement;if(ema50Legend)ema50Legend.hidden=chartRows.length<50;const chartNote=$("data-note");if(chartNote)chartNote.textContent="CXM MT5 "+candleFeed.symbol+" · "+chartRows.length+" complete "+Number($("interval")?.value||5)+"-minute chart candles · signal engine remains M5 · read-only"+(chartRows.length<50?" · EMA50 hidden until 50 chart candles are available.":"");$("chart-empty").style.display=chartData.length>=2?"none":"grid";if(chartData.length<2)$("chart-empty").textContent="Not enough complete candles for this chart interval and range. Signal analysis remains M5.";notifySignal(analysis);$("connection").textContent=q?.status==="LIVE"?"CXM MT5 live quote":"CXM MT5 candles";
}catch(err){$("connection").textContent="Unavailable";$("chart-empty").textContent="Market data unavailable. No price or signal has been invented.";$("price-time").textContent=err.message;$("signal").textContent="WAIT";$("signal-reason").textContent="Live provider data unavailable.";syncSignalPage("WAIT","Live provider data unavailable.")}
}
$("direction").addEventListener("change",updateRisk);["entry","sl","tp"].forEach(id=>$(id).addEventListener("input",updateRisk));$("refresh").addEventListener("click",load);$("range").addEventListener("change",load);$("interval").addEventListener("change",load);window.addEventListener("resize",()=>{if(candleFeed?.candles?.length)load()});if("serviceWorker"in navigator)window.addEventListener("load",()=>navigator.serviceWorker.register("./sw.js").catch(()=>{}));
// Re-check completed M5 candles automatically while the page is open or installed PWA is foregrounded.
let refreshTimer=null;
function startSignalPolling(){if(refreshTimer)clearInterval(refreshTimer);refreshTimer=setInterval(()=>{if(!document.hidden)load()},60000)}
document.addEventListener("visibilitychange",()=>{if(!document.hidden)load()});
startSignalPolling();
load();
let signalHistoryCache=[];
function escapeHistoryText(value){return String(value??"").replace(/[&<>"']/g,ch=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[ch]));}
function historyMoney(value){if(value===null||value===undefined||value==="")return "—";const n=Number(value);return Number.isFinite(n)&&n>0?"$"+n.toLocaleString("en-US",{minimumFractionDigits:2,maximumFractionDigits:2}):"—";}
function renderSignalHistory(){
 const list=$("history-list"),filter=$("history-filter");if(!list)return;
 const mode=filter?.value||"ALL";
 const rows=signalHistoryCache.filter(x=>mode==="ALL"||(mode==="BUY"&&String(x.signal).endsWith("BUY"))||(mode==="SELL"&&String(x.signal).endsWith("SELL"))||(mode==="CONFIRMED"&&!String(x.signal).startsWith("POTENTIAL"))||(mode==="POTENTIAL"&&String(x.signal).startsWith("POTENTIAL")));
 list.innerHTML=rows.length?rows.map(x=>{
  const side=String(x.signal||"").endsWith("BUY")?"BUY":"SELL",potential=String(x.signal||"").startsWith("POTENTIAL"),date=new Date(x.candle_time||x.created_at);
  const stamp=Number.isNaN(date.getTime())?"Time unavailable":date.toLocaleString();
  return '<article class="history-card"><div class="history-card-head"><span class="history-badge '+(side==="BUY"?"buy":"sell")+'">'+escapeHistoryText(x.signal)+'</span><time>'+escapeHistoryText(stamp)+'</time></div><div class="history-meta">XAUUSD · '+escapeHistoryText(x.timeframe||"M5")+' · '+(potential?"Potential setup":"Confirmed setup")+'</div><div class="history-levels"><div><small>Entry</small><b>'+historyMoney(x.entry)+'</b></div><div><small>Stop loss</small><b>'+historyMoney(x.sl)+'</b></div><div><small>TP1</small><b>'+historyMoney(x.tp1)+'</b></div><div><small>TP2</small><b>'+historyMoney(x.tp2)+'</b></div><div><small>Risk / reward</small><b>'+(x.rr!==null&&x.rr!==undefined&&x.rr!==""&&Number.isFinite(Number(x.rr))&&Number(x.rr)>0?"1:"+Number(x.rr).toFixed(2):"—")+'</b></div></div><p class="history-strategy">'+escapeHistoryText(x.strategy||"Strategy not recorded")+'</p><p class="muted history-reason">'+escapeHistoryText(x.reason||"No reason recorded")+'</p></article>';
 }).join(""):'<div class="history-empty">No saved signals match this filter.</div>';
}
async function loadSignalHistory(){
 const status=$("history-status");if(!status)return;
 status.textContent="Loading saved signals from the database…";
 try{
  const response=await fetch("https://szuwxrfwlbzbpmyngqnq.supabase.co/functions/v1/signal-history?limit=100",{cache:"no-store"});
  const data=await response.json().catch(()=>({}));
  if(!response.ok||data.status!=="ok")throw new Error(data.message||"History service returned HTTP "+response.status);
  signalHistoryCache=Array.isArray(data.signals)?data.signals:[];
  const total=signalHistoryCache.length,buy=signalHistoryCache.filter(x=>String(x.signal).endsWith("BUY")).length,sell=signalHistoryCache.filter(x=>String(x.signal).endsWith("SELL")).length;
  if($("history-total"))$("history-total").textContent=String(total);
  if($("history-buy"))$("history-buy").textContent=String(buy);
  if($("history-sell"))$("history-sell").textContent=String(sell);
  status.textContent=total?"Showing the latest "+total+" saved signal events.":"No signal events have been saved yet.";
  renderSignalHistory();
 }catch(error){status.textContent="Could not load signal history: "+(error.message||String(error));$("history-list").innerHTML='<div class="history-empty">History service unavailable. Check that the signal-history Edge Function is deployed.</div>';}
}
$("history-filter")?.addEventListener("change",renderSignalHistory);
$("history-refresh")?.addEventListener("click",loadSignalHistory);
