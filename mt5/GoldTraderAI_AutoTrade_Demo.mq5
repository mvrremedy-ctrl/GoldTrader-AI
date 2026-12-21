//+------------------------------------------------------------------+
//| GOLDTRADER AI - Auto Trade 1.0 DEMO DRY-RUN                       |
//| Receives and validates commands. NEVER places broker orders.      |
//+------------------------------------------------------------------+
#property strict
#property version "1.01"
#property description "Auto Trade demo dry-run queue validator; no order execution"

input string ControlUrl="https://szuwxrfwlbzbpmyngqnq.supabase.co/functions/v1/autotrade-control";
input string SymbolAllowed="XAUUSDs";
input int PollSeconds=5;
input bool DryRunOnly=true;

string accessToken="";
string tokenFile="GoldTraderAI_bridge_token.txt";
datetime lastLog=0;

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
 while(p<StringLen(s)&&StringGetCharacter(s,p)==' ')p++;
 int e=p;while(e<StringLen(s)){ushort c=StringGetCharacter(s,e);if((c>='0'&&c<='9')||c=='-'||c=='.')e++;else break;}
 if(e==p)return fallback;return StringToDouble(StringSubstr(s,p,e-p));
}
void Ack(string id,int code,string msg)
{
 string body=StringFormat("{\"action\":\"ack\",\"command_id\":\"%s\",\"outcome\":\"REJECTED\",\"result_code\":%d,\"message\":\"%s\",\"ticket\":\"\"}",id,code,msg);
 string r;if(PostJson(body,r))Print("AutoTrade acknowledgement: ",r);else Print("AutoTrade acknowledgement failed for ",id);
}
void PollQueue()
{
 if(!TerminalInfoInteger(TERMINAL_CONNECTED))return;
 if(AccountInfoInteger(ACCOUNT_TRADE_MODE)!=ACCOUNT_TRADE_MODE_DEMO){if(TimeCurrent()-lastLog>60){Print("AutoTrade BLOCKED: DEMO account required.");lastLog=TimeCurrent();}return;}
 string r;if(!PostJson("{\"action\":\"poll\"}",r))return;
 string status=JsonString(r,"status");
 if(status=="paused"||status=="idle"){if(TimeCurrent()-lastLog>60){Print("AutoTrade connected; queue ",status,". No order action.");lastLog=TimeCurrent();}return;}
 if(status!="command"){Print("AutoTrade unexpected poll response: ",r);return;}
 string id=JsonString(r,"id"),symbol=JsonString(r,"symbol"),side=JsonString(r,"side");
 double sl=JsonNumber(r,"stop_loss"),tp=JsonNumber(r,"take_profit");
 if(id==""){Print("AutoTrade: command id missing; response: ",r);return;}
 if(symbol!=SymbolAllowed||!SymbolSelect(symbol,true)){Ack(id,1002,"Safety lock: symbol is not the allowed broker symbol.");return;}
 if(side!="BUY"&&side!="SELL"){Ack(id,1003,"Invalid trade direction.");return;}
 if(sl<=0||tp<=0){Ack(id,1004,"Stop loss and take profit are required.");return;}
 int digits=(int)SymbolInfoInteger(symbol,SYMBOL_DIGITS);
 double bid=SymbolInfoDouble(symbol,SYMBOL_BID),ask=SymbolInfoDouble(symbol,SYMBOL_ASK);
 if(bid<=0||ask<=0||ask<bid){Ack(id,1005,"Broker quote unavailable or invalid.");return;}
 if(side=="BUY"&&!(sl<ask&&tp>ask)){Ack(id,1006,"BUY stop loss or take profit is on the wrong side.");return;}
 if(side=="SELL"&&!(sl>bid&&tp<bid)){Ack(id,1007,"SELL stop loss or take profit is on the wrong side.");return;}
 Print("AutoTrade DRY RUN VALIDATED | ",id," | ",side," ",symbol,
       " | SL=",DoubleToString(sl,digits)," | TP=",DoubleToString(tp,digits),
       " | server=",AccountInfoString(ACCOUNT_SERVER),
       " | login=",AccountInfoInteger(ACCOUNT_LOGIN),
       " | bid=",DoubleToString(bid,digits)," | ask=",DoubleToString(ask,digits));
 if(DryRunOnly){Ack(id,1100,"DRY_RUN_ONLY: validated successfully; no broker order was sent.");return;}
 Ack(id,1101,"Execution is disabled in this build.");
}
int OnInit()
{
 if(AccountInfoInteger(ACCOUNT_TRADE_MODE)!=ACCOUNT_TRADE_MODE_DEMO){Print("AutoTrade initialization blocked: DEMO account only.");return INIT_FAILED;}
 if(!SymbolSelect(SymbolAllowed,true)){Print("AutoTrade symbol unavailable: ",SymbolAllowed);return INIT_FAILED;}
 accessToken=LoadToken();
 if(StringLen(accessToken)!=64){Print("AutoTrade bridge token missing/invalid in terminal MQL5/Files folder: ",tokenFile);return INIT_FAILED;}
 if(!DryRunOnly){Print("AutoTrade refuses startup: this source is dry-run only. Keep DryRunOnly=true.");return INIT_PARAMETERS_INCORRECT;}
 EventSetTimer(MathMax(5,PollSeconds));
 Print("AutoTrade 1.0 DRY RUN started. Account=",AccountInfoInteger(ACCOUNT_LOGIN),
       " Server=",AccountInfoString(ACCOUNT_SERVER),". NO ORDERS CAN BE PLACED.");
 PollQueue();return INIT_SUCCEEDED;
}
void OnTimer(){PollQueue();}
void OnDeinit(const int reason){EventKillTimer();Print("AutoTrade dry-run stopped.");}
//+------------------------------------------------------------------+
