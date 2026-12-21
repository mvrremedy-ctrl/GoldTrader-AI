//+------------------------------------------------------------------+
//| GOLDTRADER AI - Auto Trade 1.3 DEMO EXECUTION (LOCKED BY DEFAULT) |
//| Demo account only. Two explicit switches required for execution.  |
//+------------------------------------------------------------------+
#property strict
#property version "1.30"
#property description "Demo execution engine; explicit two-switch safety lock"

input string ControlUrl="https://szuwxrfwlbzbpmyngqnq.supabase.co/functions/v1/autotrade-control";
input string SymbolAllowed="XAUUSDs";
input string AllowedDemoServer="CXMDirect-Demo";
input int PollSeconds=5;
input bool DryRunOnly=true;
input bool ConfirmDemoExecution=false;
input bool RunLocalSafetySelfTest=true;
input int MaxDeviationPoints=30;

string accessToken="";
string tokenFile="GoldTraderAI_bridge_token.txt";
datetime lastLog=0;
double riskPercent=0.5;
double dailyLossPercent=2.0;
int maxOpenPositions=1;
int maxSpreadPoints=80;
long magicNumber=6212101;

string LoadToken()
{
 int h=FileOpen(tokenFile,FILE_READ|FILE_TXT|FILE_ANSI);
 if(h==INVALID_HANDLE)return "";
 string v=FileReadString(h);FileClose(h);StringTrimLeft(v);StringTrimRight(v);return v;
}
bool PostJson(string body,string &out)
{
 char data[],result[];string rh;
 StringToCharArray(body,data,0,WHOLE_ARRAY,CP_UTF8);
 if(ArraySize(data)>0)ArrayResize(data,ArraySize(data)-1);
 string headers="Content-Type: application/json\r\nAuthorization: Bearer "+accessToken+"\r\n";
 ResetLastError();int code=WebRequest("POST",ControlUrl,headers,10000,data,result,rh);
 if(code==-1){Print("AutoTrade WebRequest failed. Add https://szuwxrfwlbzbpmyngqnq.supabase.co in MT5 WebRequest allowlist. Error=",GetLastError());return false;}
 out=CharArrayToString(result,0,-1,CP_UTF8);
 if(code<200||code>=300){Print("AutoTrade HTTP ",code,": ",out);return false;}
 return true;
}
string JsonString(string s,string key)
{
 string m="\""+key+"\":\"";int p=StringFind(s,m);if(p<0)return "";
 p+=StringLen(m);int e=StringFind(s,"\"",p);if(e<0)return "";
 return StringSubstr(s,p,e-p);
}
double JsonNumber(string s,string key,double fallback=0)
{
 string m="\""+key+"\":";int p=StringFind(s,m);if(p<0)return fallback;p+=StringLen(m);
 while(p<StringLen(s)&&(StringGetCharacter(s,p)==' '||StringGetCharacter(s,p)=='\t'))p++;
 int e=p;while(e<StringLen(s)){ushort c=StringGetCharacter(s,e);if((c>='0'&&c<='9')||c=='-'||c=='.')e++;else break;}
 if(e==p)return fallback;return StringToDouble(StringSubstr(s,p,e-p));
}
int JsonInt(string s,string key,int fallback)
{
 return (int)JsonNumber(s,key,(double)fallback);
}
void AckOutcome(string id,string outcome,int code,string msg,string ticket="")
{
 string safe=msg;StringReplace(safe,"\"","'");
 string safeTicket=ticket;StringReplace(safeTicket,"\"","");
 string body=StringFormat("{\"action\":\"ack\",\"command_id\":\"%s\",\"outcome\":\"%s\",\"result_code\":%d,\"message\":\"%s\",\"ticket\":\"%s\"}",id,outcome,code,safe,safeTicket);
 string r;if(PostJson(body,r))Print("AutoTrade acknowledgement: ",r);else Print("AutoTrade acknowledgement failed for ",id);
}
void Ack(string id,int code,string msg){AckOutcome(id,"REJECTED",code,msg,"");}
string CommandTag(string id){return "GT"+StringSubstr(id,0,10);}
bool CommandAlreadyExecuted(string symbol,string tag)
{
 if(GlobalVariableCheck("GT_DONE_"+tag))return true;
 for(int i=PositionsTotal()-1;i>=0;i--)
 {
  ulong p=PositionGetTicket(i);if(p==0)continue;
  if(PositionGetString(POSITION_SYMBOL)==symbol && PositionGetInteger(POSITION_MAGIC)==magicNumber && PositionGetString(POSITION_COMMENT)==tag)return true;
 }
 if(!HistorySelect(TimeCurrent()-86400*7,TimeCurrent()))return false;
 for(int i=HistoryDealsTotal()-1;i>=0;i--)
 {
  ulong d=HistoryDealGetTicket(i);if(d==0)continue;
  if(HistoryDealGetString(d,DEAL_SYMBOL)==symbol && HistoryDealGetInteger(d,DEAL_MAGIC)==magicNumber && HistoryDealGetString(d,DEAL_COMMENT)==tag)return true;
 }
 return false;
}
bool SendDemoMarketOrder(string id,string symbol,string side,double volume,double sl,double tp,ulong &ticket,string &why)
{
 string tag=CommandTag(id);
 if(CommandAlreadyExecuted(symbol,tag)){why="Duplicate command found in MT5 positions/history; no repeat sent.";return false;}
 MqlTick tick;if(!SymbolInfoTick(symbol,tick)){why="Fresh market quote unavailable.";return false;}
 MqlTradeRequest req={};MqlTradeResult res={};
 req.action=TRADE_ACTION_DEAL;req.symbol=symbol;req.magic=magicNumber;req.volume=volume;
 req.type=(side=="BUY"?ORDER_TYPE_BUY:ORDER_TYPE_SELL);
 req.price=(side=="BUY"?tick.ask:tick.bid);req.sl=sl;req.tp=tp;
 req.deviation=MaxDeviationPoints;req.comment=tag;req.type_time=ORDER_TIME_GTC;
 long fm=SymbolInfoInteger(symbol,SYMBOL_FILLING_MODE);
 if((fm & SYMBOL_FILLING_IOC)==SYMBOL_FILLING_IOC)req.type_filling=ORDER_FILLING_IOC;
 else if((fm & SYMBOL_FILLING_FOK)==SYMBOL_FILLING_FOK)req.type_filling=ORDER_FILLING_FOK;
 else req.type_filling=ORDER_FILLING_RETURN;
 MqlTradeCheckResult check={};
 ResetLastError();
 if(!OrderCheck(req,check)){why=StringFormat("OrderCheck failed. LastError=%d; retcode=%u; %s",GetLastError(),check.retcode,check.comment);return false;}
 ResetLastError();
 if(!OrderSend(req,res)){why=StringFormat("OrderSend failed. LastError=%d; retcode=%u",GetLastError(),res.retcode);return false;}
 if(res.retcode==TRADE_RETCODE_DONE||res.retcode==TRADE_RETCODE_DONE_PARTIAL||res.retcode==TRADE_RETCODE_PLACED)
 {ticket=(res.deal>0?res.deal:res.order);GlobalVariableSet("GT_DONE_"+tag,(double)TimeCurrent());return true;}
 why=StringFormat("Broker rejected order. Retcode=%u; %s",res.retcode,res.comment);return false;
}
int CountAllPositions()
{
 int count=0;
 for(int i=PositionsTotal()-1;i>=0;i--){ulong ticket=PositionGetTicket(i);if(ticket>0)count++;}
 return count;
}
string DayKey()
{
 MqlDateTime t;TimeToStruct(TimeTradeServer(),t);
 return StringFormat("GT1_DAY_%I64d_%04d%02d%02d",(long)AccountInfoInteger(ACCOUNT_LOGIN),t.year,t.mon,t.day);
}
double DayStartEquity()
{
 // Keep the daily loss baseline consistent when a demo deposit/withdrawal
 // changes ACCOUNT_BALANCE during the same broker-server day.
 string key=DayKey();
 string balanceKey=key+"_BAL";
 double equity=AccountInfoDouble(ACCOUNT_EQUITY);
 double balance=AccountInfoDouble(ACCOUNT_BALANCE);

 if(!GlobalVariableCheck(key)||!GlobalVariableCheck(balanceKey))
 {
  GlobalVariableSet(key,equity);
  GlobalVariableSet(balanceKey,balance);
  Print("AutoTrade daily baseline initialized. Equity=",DoubleToString(equity,2),
        " ",AccountInfoString(ACCOUNT_CURRENCY),
        "; balance=",DoubleToString(balance,2)," ",AccountInfoString(ACCOUNT_CURRENCY));
  return equity;
 }

 double baseline=GlobalVariableGet(key);
 double previousBalance=GlobalVariableGet(balanceKey);
 double balanceChange=balance-previousBalance;

 // Adjust the baseline by the external cash movement, not by current equity.
 // This prevents a demo deposit from being counted as trading profit/loss.
 if(MathAbs(balanceChange)>0.01)
 {
  baseline+=balanceChange;
  GlobalVariableSet(key,baseline);
  GlobalVariableSet(balanceKey,balance);
  Print("AutoTrade daily baseline adjusted for balance change: ",
        DoubleToString(balanceChange,2)," ",AccountInfoString(ACCOUNT_CURRENCY),
        "; adjusted baseline=",DoubleToString(baseline,2)," ",
        AccountInfoString(ACCOUNT_CURRENCY));
 }
 return baseline;
}
bool CalculateRiskVolume(string symbol,string side,double entry,double sl,double &volume,double &riskMoney,string &why)
{
 double equity=AccountInfoDouble(ACCOUNT_EQUITY);
 if(equity<=0){why="Account equity unavailable.";return false;}
 riskMoney=equity*riskPercent/100.0;
 ENUM_ORDER_TYPE type=(side=="BUY"?ORDER_TYPE_BUY:ORDER_TYPE_SELL);
 double pnl=0;
 if(!OrderCalcProfit(type,symbol,1.0,entry,sl,pnl)){why="OrderCalcProfit failed; cannot calculate risk.";return false;}
 double lossPerLot=MathAbs(pnl);
 if(lossPerLot<=0){why="Calculated stop-loss risk is invalid.";return false;}
 double raw=riskMoney/lossPerLot;
 double vmin=SymbolInfoDouble(symbol,SYMBOL_VOLUME_MIN);
 double vmax=SymbolInfoDouble(symbol,SYMBOL_VOLUME_MAX);
 double step=SymbolInfoDouble(symbol,SYMBOL_VOLUME_STEP);
 if(step<=0||vmin<=0||vmax<vmin){why="Broker volume specifications unavailable.";return false;}
 double candidate=MathFloor(raw/step+1e-9)*step;
 int vd=2;if(step<0.01)vd=3;if(step<0.001)vd=4;
 candidate=NormalizeDouble(candidate,vd);
 if(candidate<vmin){
  double minLotPnl=0;
  bool minLotCalc=OrderCalcProfit(type,symbol,vmin,entry,sl,minLotPnl);
  double minLotRisk=(minLotCalc?MathAbs(minLotPnl):0);
  why=StringFormat("Minimum lot is too risky: equity=%.2f %s; risk budget=%.2f %s (%.2f%%); loss per 1.0 lot=%.2f %s; raw size=%.6f lots; broker minimum=%.4f lots; minimum-lot risk=%.2f %s. No safe lot is available at this risk cap.",
       equity,AccountInfoString(ACCOUNT_CURRENCY),equity*riskPercent/100.0,AccountInfoString(ACCOUNT_CURRENCY),riskPercent,
       lossPerLot,AccountInfoString(ACCOUNT_CURRENCY),raw,vmin,minLotRisk,AccountInfoString(ACCOUNT_CURRENCY));
  return false;
 }
 volume=MathMin(candidate,vmax);
 double actual=0;
 if(!OrderCalcProfit(type,symbol,volume,entry,sl,actual)){why="Final risk calculation failed.";return false;}
 if(MathAbs(actual)>riskMoney+0.01){why="Rounded lot size exceeds risk budget.";return false;}
 riskMoney=MathAbs(actual);
 return true;
}
bool RefreshSettings(string response)
{
 double rp=JsonNumber(response,"max_risk_percent",0.5);
 double dp=JsonNumber(response,"max_daily_loss_percent",2.0);
 int mp=JsonInt(response,"max_open_positions",1);
 int sp=JsonInt(response,"max_spread_points",80);
 if(rp<=0||rp>1||dp<=0||dp>3||mp<1||mp>2||sp<1||sp>500)return false;
 riskPercent=rp;dailyLossPercent=dp;maxOpenPositions=mp;maxSpreadPoints=sp;
 return true;
}
bool GetSignalStyleTestStops(string symbol,double &entry,double &buySL,double &sellSL,string &why)
{
 MqlRates rates[];
 ArraySetAsSeries(rates,true);
 int copied=CopyRates(symbol,PERIOD_M5,1,20,rates);
 if(copied<14){why="Need at least 14 completed M5 candles for realistic stop test.";return false;}
 int atrHandle=iATR(symbol,PERIOD_M5,14);
 if(atrHandle==INVALID_HANDLE){why="Could not create M5 ATR(14) handle.";return false;}
 double atrBuffer[];
 ArraySetAsSeries(atrBuffer,true);
 int got=CopyBuffer(atrHandle,0,1,1,atrBuffer);
 IndicatorRelease(atrHandle);
 if(got!=1||atrBuffer[0]<=0){why="Could not read completed-candle ATR(14).";return false;}
 double swingLow=rates[0].low,swingHigh=rates[0].high;
 for(int i=1;i<7;i++){swingLow=MathMin(swingLow,rates[i].low);swingHigh=MathMax(swingHigh,rates[i].high);}
 entry=rates[0].close;
 double atr=atrBuffer[0];
 double buyDistance=MathMax(atr*1.25,MathAbs(entry-swingLow)+atr*0.15);
 double sellDistance=MathMax(atr*1.25,MathAbs(swingHigh-entry)+atr*0.15);
 int digits=(int)SymbolInfoInteger(symbol,SYMBOL_DIGITS);
 buySL=NormalizeDouble(entry-buyDistance,digits);
 sellSL=NormalizeDouble(entry+sellDistance,digits);
 return true;
}

bool ExecuteLocalSafetySelfTest()
{
 string symbol=SymbolAllowed;
 if(!SymbolSelect(symbol,true)){Print("SELF-TEST FAIL | allowed symbol unavailable.");return false;}
 double point=SymbolInfoDouble(symbol,SYMBOL_POINT);
 double bid=SymbolInfoDouble(symbol,SYMBOL_BID),ask=SymbolInfoDouble(symbol,SYMBOL_ASK);
 if(point<=0||bid<=0||ask<bid||ask<=0){Print("SELF-TEST FAIL | valid bid/ask quote unavailable.");return false;}
 bool all=true;
 double spread=(ask-bid)/point;
 bool spreadOk=(spread<=maxSpreadPoints);
 Print("SELF-TEST ",(spreadOk?"PASS":"FAIL")," | spread limit | current=",DoubleToString(spread,1)," points; max=",maxSpreadPoints);
 if(!spreadOk)all=false;

 int positions=CountAllPositions();
 bool positionsOk=(positions<maxOpenPositions);
 Print("SELF-TEST ",(positionsOk?"PASS":"FAIL")," | open-position limit | current=",positions,"; max=",maxOpenPositions);
 if(!positionsOk)all=false;

 double startEquity=DayStartEquity(),equity=AccountInfoDouble(ACCOUNT_EQUITY);
 double drawdown=(startEquity>0?(startEquity-equity)/startEquity*100.0:999.0);
 bool dailyOk=(startEquity>0&&equity>0&&drawdown<dailyLossPercent);
 Print("SELF-TEST ",(dailyOk?"PASS":"FAIL")," | daily equity-loss limit | drawdown=",DoubleToString(drawdown,2),"%; max=",DoubleToString(dailyLossPercent,2),"%");
 if(!dailyOk)all=false;

 double signalEntry=0,buySL=0,sellSL=0;string stopWhy="";
 bool stopsLoaded=GetSignalStyleTestStops(symbol,signalEntry,buySL,sellSL,stopWhy);
 int stops=(int)SymbolInfoInteger(symbol,SYMBOL_TRADE_STOPS_LEVEL);
 int freeze=(int)SymbolInfoInteger(symbol,SYMBOL_TRADE_FREEZE_LEVEL);
 double minStopDistance=MathMax(stops,freeze)*point;
 bool buyDistanceOk=stopsLoaded&&buySL>0&&ask>buySL&&ask-buySL>minStopDistance;
 bool sellDistanceOk=stopsLoaded&&sellSL>bid&&sellSL-bid>minStopDistance;
 Print("SELF-TEST ",(buyDistanceOk&&sellDistanceOk?"PASS":"FAIL")," | signal-style M5 ATR/swing stop distance | ",(stopsLoaded?"entry="+DoubleToString(signalEntry,(int)SymbolInfoInteger(symbol,SYMBOL_DIGITS))+"; BUY SL="+DoubleToString(buySL,(int)SymbolInfoInteger(symbol,SYMBOL_DIGITS))+"; SELL SL="+DoubleToString(sellSL,(int)SymbolInfoInteger(symbol,SYMBOL_DIGITS)):"unavailable: "+stopWhy)," | broker stops=",stops,"; freeze=",freeze," points");
 if(!buyDistanceOk||!sellDistanceOk)all=false;

 double buyVolume=0,buyRisk=0,sellVolume=0,sellRisk=0;
 string buyWhy="",sellWhy="";
 bool buySizingCalculated=buyDistanceOk&&CalculateRiskVolume(symbol,"BUY",ask,buySL,buyVolume,buyRisk,buyWhy);
 bool sellSizingCalculated=sellDistanceOk&&CalculateRiskVolume(symbol,"SELL",bid,sellSL,sellVolume,sellRisk,sellWhy);
 // Refusing a setup because the broker minimum lot exceeds the risk budget is a PASS.
 bool buyRejectedSafely=buyDistanceOk&&!buySizingCalculated&&StringFind(buyWhy,"Minimum lot is too risky")>=0;
 bool sellRejectedSafely=sellDistanceOk&&!sellSizingCalculated&&StringFind(sellWhy,"Minimum lot is too risky")>=0;
 bool buyRiskOk=buySizingCalculated||buyRejectedSafely;
 bool sellRiskOk=sellSizingCalculated||sellRejectedSafely;
 if(buySizingCalculated)
  Print("SELF-TEST PASS | BUY risk sizing | lot=",DoubleToString(buyVolume,3)," risk=",DoubleToString(buyRisk,2)," ",AccountInfoString(ACCOUNT_CURRENCY));
 else
  Print("SELF-TEST ",(buyRejectedSafely?"PASS":"FAIL")," | BUY risk-cap enforcement | safely rejected: ",buyWhy);
 if(sellSizingCalculated)
  Print("SELF-TEST PASS | SELL risk sizing | lot=",DoubleToString(sellVolume,3)," risk=",DoubleToString(sellRisk,2)," ",AccountInfoString(ACCOUNT_CURRENCY));
 else
  Print("SELF-TEST ",(sellRejectedSafely?"PASS":"FAIL")," | SELL risk-cap enforcement | safely rejected: ",sellWhy);
 Print("SELF-TEST RISK DETAIL | account equity=",DoubleToString(AccountInfoDouble(ACCOUNT_EQUITY),2)," ",AccountInfoString(ACCOUNT_CURRENCY),
       " | risk cap=",DoubleToString(riskPercent,2),"% | budget=",DoubleToString(AccountInfoDouble(ACCOUNT_EQUITY)*riskPercent/100.0,2)," ",AccountInfoString(ACCOUNT_CURRENCY),
       " | broker min lot=",DoubleToString(SymbolInfoDouble(symbol,SYMBOL_VOLUME_MIN),4),
       " | lot step=",DoubleToString(SymbolInfoDouble(symbol,SYMBOL_VOLUME_STEP),4),
       " | contract size=",DoubleToString(SymbolInfoDouble(symbol,SYMBOL_TRADE_CONTRACT_SIZE),2)); 
 if(!buyRiskOk||!sellRiskOk)all=false;

 Print("SELF-TEST RESULT: ",(all?"ALL LOCAL CHECKS PASSED":"ONE OR MORE CHECKS FAILED"),". Signal-style M5 ATR/swing test only; no command submitted and no broker order can be placed.");
 return all;
}

void PollQueue()
{
 if(!TerminalInfoInteger(TERMINAL_CONNECTED))return;
 if(AccountInfoInteger(ACCOUNT_TRADE_MODE)!=ACCOUNT_TRADE_MODE_DEMO)return;
 if(AccountInfoString(ACCOUNT_SERVER)!=AllowedDemoServer){
  if(TimeCurrent()-lastLog>60){Print("AutoTrade BLOCKED: server mismatch. Expected ",AllowedDemoServer,"; current ",AccountInfoString(ACCOUNT_SERVER));lastLog=TimeCurrent();}
  return;
 }
 string r;if(!PostJson("{\"action\":\"poll\"}",r))return;
 string status=JsonString(r,"status");
 if(status=="paused"||status=="idle"){
  if(TimeCurrent()-lastLog>60){Print("AutoTrade connected; queue ",status,". No order action.");lastLog=TimeCurrent();}
  return;
 }
 if(status!="command"){Print("AutoTrade unexpected poll response: ",r);return;}
 if(!RefreshSettings(r)){Print("AutoTrade BLOCKED: invalid risk settings in server response.");return;}
 string id=JsonString(r,"id"),symbol=JsonString(r,"symbol"),side=JsonString(r,"side");
 double sl=JsonNumber(r,"stop_loss"),tp=JsonNumber(r,"take_profit");
 if(id==""){Print("AutoTrade: command id missing; response: ",r);return;}
 if(symbol!=SymbolAllowed||!SymbolSelect(symbol,true)){Ack(id,1002,"Safety lock: symbol is not the allowed broker symbol.");return;}
 if(side!="BUY"&&side!="SELL"){Ack(id,1003,"Invalid trade direction.");return;}
 if(sl<=0||tp<=0){Ack(id,1004,"Stop loss and take profit are required.");return;}
 int digits=(int)SymbolInfoInteger(symbol,SYMBOL_DIGITS);
 double point=SymbolInfoDouble(symbol,SYMBOL_POINT);
 double bid=SymbolInfoDouble(symbol,SYMBOL_BID),ask=SymbolInfoDouble(symbol,SYMBOL_ASK);
 if(bid<=0||ask<=0||ask<bid||point<=0){Ack(id,1005,"Broker quote unavailable or invalid.");return;}
 if(side=="BUY"&&!(sl<ask&&tp>ask)){Ack(id,1006,"BUY stop loss or take profit is on the wrong side.");return;}
 if(side=="SELL"&&!(sl>bid&&tp<bid)){Ack(id,1007,"SELL stop loss or take profit is on the wrong side.");return;}
 double spread=(ask-bid)/point;
 if(spread>maxSpreadPoints){Ack(id,1010,"Spread exceeds configured maximum.");return;}
 if(CountAllPositions()>=maxOpenPositions){Ack(id,1011,"Maximum open-position limit reached.");return;}
 double startEquity=DayStartEquity(),equity=AccountInfoDouble(ACCOUNT_EQUITY);
 if(startEquity<=0||equity<=0||equity<=startEquity*(1.0-dailyLossPercent/100.0)){
  Ack(id,1012,"Daily equity-loss limit reached; trading locked for today.");return;
 }
 int stops=(int)SymbolInfoInteger(symbol,SYMBOL_TRADE_STOPS_LEVEL);
 int freeze=(int)SymbolInfoInteger(symbol,SYMBOL_TRADE_FREEZE_LEVEL);
 double minDistance=MathMax(stops,freeze)*point;
 if(side=="BUY"&&(ask-sl<minDistance||tp-ask<minDistance)){Ack(id,1013,"BUY SL/TP violates broker stop or freeze distance.");return;}
 if(side=="SELL"&&(sl-bid<minDistance||bid-tp<minDistance)){Ack(id,1014,"SELL SL/TP violates broker stop or freeze distance.");return;}
 double volume=0,riskMoney=0;string why="";
 if(!CalculateRiskVolume(symbol,side,(side=="BUY"?ask:bid),sl,volume,riskMoney,why)){Ack(id,1015,why);return;}
 if(DryRunOnly)
 {
  Print("AutoTrade DRY RUN SAFETY PASS | ",id," | ",side," ",symbol,
        " | estimated lot=",DoubleToString(volume,3)," | risk=",DoubleToString(riskMoney,2)," ",AccountInfoString(ACCOUNT_CURRENCY),
        " | SL=",DoubleToString(sl,digits)," | TP=",DoubleToString(tp,digits));
  Ack(id,1100,"DRY_RUN_ONLY: safety checks passed; no broker order was sent.");return;
 }
 if(!ConfirmDemoExecution){Ack(id,1190,"Execution confirmation switch is OFF; no order sent.");return;}
 ulong ticket=0;string executionWhy="";
 if(SendDemoMarketOrder(id,symbol,side,volume,sl,tp,ticket,executionWhy))
 {
  Print("AutoTrade DEMO ORDER ACCEPTED | command=",id," | ticket=",ticket," | ",side," ",symbol,
        " | volume=",DoubleToString(volume,3)," | SL=",DoubleToString(sl,digits)," | TP=",DoubleToString(tp,digits));
  AckOutcome(id,"EXECUTED",0,"Demo order accepted; verify position and attached SL/TP in MT5.",(string)ticket);
 }
 else
 {
  Print("AutoTrade DEMO ORDER NOT ACCEPTED | command=",id," | ",executionWhy);
  Ack(id,1191,executionWhy);
 }
}
int OnInit()
{
 if(AccountInfoInteger(ACCOUNT_TRADE_MODE)!=ACCOUNT_TRADE_MODE_DEMO){Print("AutoTrade initialization blocked: DEMO account only.");return INIT_FAILED;}
 if(AccountInfoString(ACCOUNT_SERVER)!=AllowedDemoServer){Print("AutoTrade initialization blocked: unexpected server ",AccountInfoString(ACCOUNT_SERVER));return INIT_FAILED;}
 if(!SymbolSelect(SymbolAllowed,true)){Print("AutoTrade symbol unavailable: ",SymbolAllowed);return INIT_FAILED;}
 accessToken=LoadToken();
 if(StringLen(accessToken)!=64){Print("AutoTrade bridge token missing/invalid in terminal MQL5/Files folder: ",tokenFile);return INIT_FAILED;}
 if(!DryRunOnly&&!ConfirmDemoExecution){Print("AutoTrade locked: set both execution switches only after approval.");return INIT_PARAMETERS_INCORRECT;}
 EventSetTimer(MathMax(5,PollSeconds));
 Print("AutoTrade 1.3 DEMO ENGINE started. DryRunOnly=",DryRunOnly," ConfirmDemoExecution=",ConfirmDemoExecution," Account=",AccountInfoInteger(ACCOUNT_LOGIN),
       " Server=",AccountInfoString(ACCOUNT_SERVER),". ",(DryRunOnly?"DRY RUN: NO ORDERS CAN BE PLACED.":"DEMO EXECUTION UNLOCKED."));
 if(RunLocalSafetySelfTest)ExecuteLocalSafetySelfTest();
 PollQueue();return INIT_SUCCEEDED;
}
void OnTimer(){PollQueue();}
void OnDeinit(const int reason){EventKillTimer();Print("AutoTrade safety dry-run stopped.");}
//+------------------------------------------------------------------+
