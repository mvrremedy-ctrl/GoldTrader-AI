export type Side = "BUY" | "SELL";
export type Candle = { time: string; open: number; high: number; low: number; close: number; tick_volume?: number };
export type StrategyVote = { side: Side; name: string; family: string; detail?: string };
export type StrategyResult = {
  votes: StrategyVote[];
  volatility: { atr: number | null; percentile: number | null; regime: "QUIET" | "NORMAL" | "EXPANDED" | "UNKNOWN" };
  zones: Array<{ type: "SUPPLY" | "DEMAND"; low: number; high: number; state: "FRESH" | "REVISITED" | "INVALIDATED"; baseTime: string }>;
  levels: Record<string, number | null>;
  patterns: string[];
};

const num = (v: unknown) => Number(v);
const valid = (c: Candle) => [c.open,c.high,c.low,c.close].every(Number.isFinite) && c.high >= Math.max(c.open,c.close,c.low) && c.low <= Math.min(c.open,c.close,c.high);
const mean = (v: number[]) => v.length ? v.reduce((a,b)=>a+b,0)/v.length : 0;
function trueRanges(c: Candle[]) {
  return c.slice(1).map((x,i)=>Math.max(x.high-x.low,Math.abs(x.high-c[i].close),Math.abs(x.low-c[i].close)));
}
function atrSeries(c: Candle[], period=14) {
  const tr=trueRanges(c), out:Array<number|null>=Array(c.length).fill(null);
  if(tr.length<period)return out;
  let a=mean(tr.slice(0,period));out[period]=a;
  for(let i=period+1;i<c.length;i++){a=(a*(period-1)+tr[i-1])/period;out[i]=a;}
  return out;
}
function percentile(current:number, history:number[]) {
  if(!history.length)return null;
  return 100*history.filter(x=>x<current).length/history.length;
}
function pivots(c:Candle[], side:"high"|"low", left=5, right=5) {
  const out:number[]=[];
  for(let i=left;i<c.length-right;i++){
    const v=side==="high"?c[i].high:c[i].low;
    let ok=true;
    for(let j=i-left;j<=i+right;j++){if(j===i)continue;const x=side==="high"?c[j].high:c[j].low;if(side==="high"?x>=v:x<=v){ok=false;break;}}
    if(ok)out.push(i);
  }
  return out;
}
function near(a:number,b:number,tol:number){return Math.abs(a-b)<=tol;}
function detectSupplyDemand(c:Candle[], atr:number) {
  const zones:StrategyResult["zones"]=[];
  const atrs=atrSeries(c),start=Math.max(20,c.length-180);
  for(let i=start;i<c.length-1;i++){
    const referenceAtr=atrs[i-1]??atr;
    for(let len=2;len<=5;len++){
      const end=i+len-1, base=c.slice(i,end+1), next=c[end+1];
      if(end+1>=c.length)continue;
      const highs=base.map(x=>x.high),lows=base.map(x=>x.low);
      const zHigh=Math.max(...highs),zLow=Math.min(...lows),height=zHigh-zLow;
      const bodies=base.map(x=>Math.abs(x.close-x.open));
      const avgBody=mean(bodies), overlap=base.slice(1).filter((x,k)=>x.low<=base[k].high&&x.high>=base[k].low).length/(len-1);
      if(height>referenceAtr*1.15||avgBody>referenceAtr*.42||overlap<.65)continue;
      const range=Math.max(next.high-next.low,1e-9),body=Math.abs(next.close-next.open);
      const bullish=next.close>next.open&&body>=referenceAtr*1.15&&next.close>zHigh&&((next.high-next.close)/range)<=.25;
      const bearish=next.close<next.open&&body>=referenceAtr*1.15&&next.close<zLow&&((next.close-next.low)/range)<=.25;
      if(!bullish&&!bearish)continue;
      // Zone becomes available only on the bar after the departure candle.
      const type=bullish?"DEMAND":"SUPPLY";
      let state:"FRESH"|"REVISITED"|"INVALIDATED"="FRESH";
      for(let k=end+2;k<c.length;k++){
        const bar=c[k];
        if(type==="DEMAND"&&bar.close<zLow){state="INVALIDATED";break;}
        if(type==="SUPPLY"&&bar.close>zHigh){state="INVALIDATED";break;}
        if(bar.low<=zHigh&&bar.high>=zLow)state="REVISITED";
      }
      zones.push({type,low:zLow,high:zHigh,state,baseTime:c[i].time});
      break;
    }
  }
  return zones.slice(-12);
}
function isoWeekKey(value:string) {
  const d=new Date(value);if(!Number.isFinite(d.getTime()))return "";
  const date=new Date(Date.UTC(d.getUTCFullYear(),d.getUTCMonth(),d.getUTCDate()));
  const day=date.getUTCDay()||7;date.setUTCDate(date.getUTCDate()+4-day);
  const year=date.getUTCFullYear(),yearStart=new Date(Date.UTC(year,0,1));
  const week=Math.ceil((((date.getTime()-yearStart.getTime())/86400000)+1)/7);
  return year+"-"+String(week).padStart(2,"0");
}
function previousLevels(d1:Candle[]) {
  if(d1.length<6)return {pdh:null,pdl:null,pdc:null,open:null,pwh:null,pwl:null};
  const prev=d1[d1.length-2],groups=new Map<string,Candle[]>();
  for(const bar of d1){const key=isoWeekKey(bar.time);if(!key)continue;const rows=groups.get(key)||[];rows.push(bar);groups.set(key,rows);}
  const keys=[...groups.keys()].sort();
  const week=keys.length>=2?groups.get(keys[keys.length-2])||[]:[];
  return {pdh:prev.high,pdl:prev.low,pdc:prev.close,open:d1[d1.length-1].open,pwh:week.length?Math.max(...week.map(x=>x.high)):null,pwl:week.length?Math.min(...week.map(x=>x.low)):null};
}
function trendlineBreak(c:Candle[], atr:number):StrategyVote|null {
  const highs=pivots(c,"high"),lows=pivots(c,"low"),last=c.length-1;
  const inspect=(a:number,b:number,side:Side,anchor:number):boolean=>{
    const firstPoint=side==="BUY"?c[a].high:c[a].low;
    const slope=(anchor-firstPoint)/(b-a);
    const lineAt=(i:number)=>anchor+slope*(i-b);
    // Reject a candidate if price had already closed through the line before its second pivot.
    for(let k=a+1;k<b;k++){
      if(side==="BUY"&&c[k].close>lineAt(k)+atr*.05)return false;
      if(side==="SELL"&&c[k].close<lineAt(k)-atr*.05)return false;
    }
    let touches=0,lastTouch=-99;
    for(let k=a+1;k<last;k++){
      const point=side==="BUY"?c[k].high:c[k].low;
      if(Math.abs(point-lineAt(k))<=atr*.15&&k-lastTouch>=3){touches++;lastTouch=k;}
    }
    if(touches<3)return false;
    let breakIndex=-1;
    for(let k=b+1;k<last;k++){
      if(side==="BUY"?c[k].close>lineAt(k)+atr*.25:c[k].close<lineAt(k)-atr*.25){breakIndex=k;break;}
    }
    if(breakIndex<0)return false;
    const current=c[last],line=lineAt(last);
    const retested=side==="BUY"?Math.abs(current.low-line)<=atr*.30&&current.close>line:
      Math.abs(current.high-line)<=atr*.30&&current.close<line;
    return retested&&last-breakIndex<=15;
  };
  if(highs.length>=2){
    const b=highs[highs.length-1],a=[...highs.slice(0,-1)].reverse().find(x=>b-x<=120&&c[x].high>c[b].high);
    if(a!==undefined&&inspect(a,b,"BUY",c[b].high))return {side:"BUY",name:"Down-trendline break + retest",family:"structure",detail:"Confirmed pivot line; 3+ spaced touches and post-break retest."};
  }
  if(lows.length>=2){
    const b=lows[lows.length-1],a=[...lows.slice(0,-1)].reverse().find(x=>b-x<=120&&c[x].low<c[b].low);
    if(a!==undefined&&inspect(a,b,"SELL",c[b].low))return {side:"SELL",name:"Up-trendline break + retest",family:"structure",detail:"Confirmed pivot line; 3+ spaced touches and post-break retest."};
  }
  return null;
}
function goldenZone(c:Candle[], atr:number):StrategyVote|null {
  const hs=pivots(c,"high"),ls=pivots(c,"low"),last=c.length-1;
  const candidates:Array<{side:Side;start:number;end:number;low:number;high:number}>=[];
  for(const h of hs.slice(-8))for(const l of ls.slice(-8)){
    if(Math.abs(h-l)>30||Math.abs(h-l)<2)continue;
    const start=Math.min(h,l),end=Math.max(h,l);
    if(end!==Math.max(...[h,l])||last-end>40)continue;
    const lo=Math.min(c[h].high,c[l].low),hi=Math.max(c[h].high,c[l].low),move=hi-lo;
    if(move<3*atr)continue;
    if(l<h)candidates.push({side:"BUY",start:l,end:h,low:c[l].low,high:c[h].high});
    else candidates.push({side:"SELL",start:h,end:l,low:c[l].low,high:c[h].high});
  }
  for(const x of candidates.sort((a,b)=>b.end-a.end)){
    const span=x.high-x.low;if(span<=0)continue;
    const z50=x.side==="BUY"?x.high-span*.5:x.low+span*.5;
    const z618=x.side==="BUY"?x.high-span*.618:x.low+span*.618;
    const invalid=x.side==="BUY"?x.high-span*.786:x.low+span*.786;
    const bar=c[last],inside=x.side==="BUY"?bar.low<=z50&&bar.low>=z618&&bar.close>z50&&bar.close>(bar.high+bar.low)/2:bar.high>=z50&&bar.high<=z618&&bar.close<z50&&bar.close<(bar.high+bar.low)/2;
    const invalidated=x.side==="BUY"?bar.close<invalid:bar.close>invalid;
    if(!invalidated&&inside)return {side:x.side,name:"Golden Zone 50–61.8% pullback",family:"pullback",detail:"3 ATR+ impulse; 78.6% invalidation; 40-bar expiry."};
  }
  return null;
}
function smc(c:Candle[], atr:number) {
  const out:StrategyVote[]=[];const i=c.length-1,bar=c[i],prev=c.slice(-21,-1);
  if(prev.length<10)return out;
  const swingHighs=pivots(c,"high"),swingLows=pivots(c,"low");
  if(swingHighs.length>=2&&swingLows.length>=2){
    const h0=c[swingHighs[swingHighs.length-2]].high,h1=c[swingHighs[swingHighs.length-1]].high;
    const l0=c[swingLows[swingLows.length-2]].low,l1=c[swingLows[swingLows.length-1]].low;
    if(h1<h0&&l1<l0&&bar.close>h1&&bar.close>bar.open)out.push({side:"BUY",name:"Bullish CHoCH",family:"smc"});
    if(h1>h0&&l1>l0&&bar.close<l1&&bar.close<bar.open)out.push({side:"SELL",name:"Bearish CHoCH",family:"smc"});
  }
  const ph=Math.max(...prev.map(x=>x.high)),pl=Math.min(...prev.map(x=>x.low));
  const body=Math.abs(bar.close-bar.open),range=Math.max(bar.high-bar.low,1e-9);
  const displacement=body>=atr*1.2&&body/range>=.65;
  if(bar.close>ph&&displacement)out.push({side:"BUY",name:"SMC bullish BOS / displacement",family:"smc"});
  if(bar.close<pl&&displacement)out.push({side:"SELL",name:"SMC bearish BOS / displacement",family:"smc"});
  const recent=c.slice(-8,-1),rh=Math.max(...recent.map(x=>x.high)),rl=Math.min(...recent.map(x=>x.low));
  if(bar.low<rl&&bar.close>rl&&bar.close>bar.open)out.push({side:"BUY",name:"Sell-side liquidity sweep",family:"smc"});
  if(bar.high>rh&&bar.close<rh&&bar.close<bar.open)out.push({side:"SELL",name:"Buy-side liquidity sweep",family:"smc"});
  // Fair value gap: three-candle imbalance, only when current candle is the third leg.
  const a=c[i-2],b=c[i-1];
  if(bar.low>a.high&&bar.close>bar.open&&bar.low-a.high>=atr*.1)out.push({side:"BUY",name:"Bullish fair value gap",family:"smc"});
  if(bar.high<a.low&&bar.close<bar.open&&a.low-bar.high>=atr*.1)out.push({side:"SELL",name:"Bearish fair value gap",family:"smc"});
  // Order-block retest: displacement occurred within the last 8 bars,
  // then price revisits the last opposing candle and closes away from it.
  for(let impulse=i-2;impulse>=Math.max(2,i-8);impulse--){
    const impulseBar=c[impulse],impulseBody=Math.abs(impulseBar.close-impulseBar.open);
    if(impulseBody<atr*1.2)continue;
    const bullishImpulse=impulseBar.close>impulseBar.open;
    const opposing=c.slice(Math.max(0,impulse-5),impulse).reverse().find(x=>bullishImpulse?x.close<x.open:x.close>x.open);
    if(!opposing)continue;
    const touched=bar.low<=opposing.high&&bar.high>=opposing.low;
    if(touched&&bullishImpulse&&bar.close>opposing.high&&bar.close>bar.open)out.push({side:"BUY",name:"Bullish order-block retest",family:"smc"});
    if(touched&&!bullishImpulse&&bar.close<opposing.low&&bar.close<bar.open)out.push({side:"SELL",name:"Bearish order-block retest",family:"smc"});
    break;
  }
  return out;
}
export function evaluateAdvanced(candles:Candle[], h1:Candle[]=[], h4:Candle[]=[], d1:Candle[]=[]):StrategyResult {
  const c=candles.filter(valid).slice(-600), votes:StrategyVote[]=[],patterns:string[]=[];
  const ats=atrSeries(c),currentAtr=ats[ats.length-1]??null;
  const hist=ats.slice(-101,-1).filter((x):x is number=>x!==null);
  const rank=currentAtr===null?null:percentile(currentAtr,hist);
  const regime=rank===null?"UNKNOWN":rank<20?"QUIET":rank>=80?"EXPANDED":"NORMAL";
  const zones=currentAtr?detectSupplyDemand(c,currentAtr):[];
  const levels=previousLevels(d1);
  if(currentAtr&&c.length>=40){
    const last=c[c.length-1],prev=c[c.length-2];
    const zone=zones.slice().reverse().find(z=>z.state==="REVISITED"&&last.low<=z.high&&last.high>=z.low);
    if(zone&&zone.type==="DEMAND"&&last.close>last.open&&last.close>prev.close)votes.push({side:"BUY",name:"Demand-zone revisit rejection",family:"zone"});
    if(zone&&zone.type==="SUPPLY"&&last.close<last.open&&last.close<prev.close)votes.push({side:"SELL",name:"Supply-zone revisit rejection",family:"zone"});
    const atr=currentAtr;
    const levelPairs:[string,number|null][]=[["PDH",levels.pdh],["PDL",levels.pdl],["PDC",levels.pdc],["Daily open",levels.open],["PWH",levels.pwh],["PWL",levels.pwl]];
    for(const [name,value] of levelPairs){
      if(value===null)continue;
      const push=atr*.05;
      const rejection=last.high>=value+push&&last.close<value&&last.close<last.open;
      const support=last.low<=value-push&&last.close>value&&last.close>last.open;
      const prior=c[c.length-2],before=c[c.length-3];
      const acceptedAbove=before.close<=value&&prior.close>value&&last.close>value&&Math.abs(last.close-last.open)>=atr*.40;
      const acceptedBelow=before.close>=value&&prior.close<value&&last.close<value&&Math.abs(last.close-last.open)>=atr*.40;
      if(rejection)votes.push({side:"SELL",name:name+" rejection",family:"levels"});
      if(support)votes.push({side:"BUY",name:name+" rejection",family:"levels"});
      if(acceptedAbove)votes.push({side:"BUY",name:name+" acceptance",family:"levels"});
      if(acceptedBelow)votes.push({side:"SELL",name:name+" acceptance",family:"levels"});
    }
    const tr=trendlineBreak(c,atr);if(tr)votes.push(tr);
    const gz=goldenZone(c,atr);if(gz)votes.push(gz);
    votes.push(...smc(c,atr));
    const recentContext=c.slice(-20,-1),ctxHigh=recentContext.map(x=>x.high),ctxLow=recentContext.map(x=>x.low);
    const hasEqualPair=(values:number[])=>values.some((v,i)=>values.slice(i+1).some(other=>Math.abs(v-other)<=atr*.12));
    if(hasEqualPair(ctxHigh))patterns.push("Equal-high liquidity pool (EQH)");
    if(hasEqualPair(ctxLow))patterns.push("Equal-low liquidity pool (EQL)");
    // H1/H4 directional context; a gate/context label only, never a standalone vote.
    const trend=(rows:Candle[])=>{if(rows.length<55)return 0;const closes=rows.map(x=>x.close),fast=closes.slice(-20).reduce((a,b)=>a+b,0)/20,slow=closes.slice(-50).reduce((a,b)=>a+b,0)/50;return fast>slow?1:fast<slow?-1:0;};
    const h1Trend=trend(h1),h4Trend=trend(h4);
    if(h1Trend===1&&h4Trend===1)patterns.push("H1/H4 bullish alignment");
    if(h1Trend===-1&&h4Trend===-1)patterns.push("H1/H4 bearish alignment");
    if(regime==="QUIET")patterns.push("Low volatility: breakout setups filtered");
    if(regime==="EXPANDED")patterns.push("Expanded volatility: widen risk buffer / avoid chasing");
  }
  return {votes,volatility:{atr:currentAtr,percentile:rank,regime},zones,levels,patterns};
}
