//+------------------------------------------------------------------+
//| GOLDTRADER AI - Auto Trade 1.0 DEMO connector (SAFE TEST BUILD)  |
//| Polls the server command queue. This build DOES NOT place orders. |
//| It is intentionally read-only until the command path is verified. |
//+------------------------------------------------------------------+
#property strict
#property version   "1.00"
#property description "Auto Trade 1.0 demo queue connectivity test; no order execution"

input string ControlUrl = "https://szuwxrfwlbzbpmyngqnq.supabase.co/functions/v1/autotrade-control";
input string SymbolToTrade = "XAUUSDs";
input int PollSeconds = 5;

string accessToken = "";
string tokenFile = "GoldTraderAI_bridge_token.txt";
datetime lastLog = 0;

string LoadToken()
{
   int h=FileOpen(tokenFile,FILE_READ|FILE_TXT|FILE_ANSI);
   if(h==INVALID_HANDLE) return "";
   string value=FileReadString(h);
   FileClose(h);
   StringTrimLeft(value); StringTrimRight(value);
   return value;
}

bool PostJson(string body,string &responseText)
{
   char data[],result[];
   string resultHeaders;
   StringToCharArray(body,data,0,WHOLE_ARRAY,CP_UTF8);
   if(ArraySize(data)>0) ArrayResize(data,ArraySize(data)-1);
   string headers="Content-Type: application/json\r\nAuthorization: Bearer "+accessToken+"\r\n";
   ResetLastError();
   int code=WebRequest("POST",ControlUrl,headers,10000,data,result,resultHeaders);
   if(code==-1)
   {
      Print("GOLDTRADER AutoTrade: WebRequest failed. Add https://szuwxrfwlbzbpmyngqnq.supabase.co under MT5 Tools > Options > Expert Advisors > Allow WebRequest. Error ",GetLastError());
      return false;
   }
   responseText=CharArrayToString(result,0,-1,CP_UTF8);
   if(code<200 || code>=300)
   {
      Print("GOLDTRADER AutoTrade: HTTP ",code," response: ",responseText);
      return false;
   }
   return true;
}

string GetStringField(string json,string key)
{
   string marker="\""+key+"\":\"";
   int p=StringFind(json,marker);
   if(p<0) return "";
   p+=StringLen(marker);
   int e=StringFind(json,"\"",p);
   if(e<0) return "";
   return StringSubstr(json,p,e-p);
}

bool IsDemoAccount()
{
   long mode=AccountInfoInteger(ACCOUNT_TRADE_MODE);
   return mode==ACCOUNT_TRADE_MODE_DEMO;
}

void PollQueue()
{
   if(!TerminalInfoInteger(TERMINAL_CONNECTED)) return;
   if(!IsDemoAccount())
   {
      if(TimeCurrent()-lastLog>60)
      {
         Print("GOLDTRADER AutoTrade: BLOCKED. This build accepts DEMO accounts only.");
         lastLog=TimeCurrent();
      }
      return;
   }
   string response;
   if(!PostJson("{\"action\":\"poll\"}",response)) return;

   string status=GetStringField(response,"status");
   if(status=="paused")
   {
      if(TimeCurrent()-lastLog>60)
      {
         Print("GOLDTRADER AutoTrade: connected; server setting is PAUSED. No orders can be placed.");
         lastLog=TimeCurrent();
      }
      return;
   }
   if(status=="idle")
   {
      if(TimeCurrent()-lastLog>60)
      {
         Print("GOLDTRADER AutoTrade: connected; queue is empty. No orders can be placed.");
         lastLog=TimeCurrent();
      }
      return;
   }
   if(status=="command")
   {
      // Deliberately do not acknowledge or execute claimed commands in this
      // connectivity build. This prevents a test attachment from consuming
      // a real command before the execution module is installed and verified.
      Print("GOLDTRADER AutoTrade: command received but NOT executed. Install the verified execution build before enabling trading. Response: ",response);
      return;
   }
   Print("GOLDTRADER AutoTrade: unexpected server response: ",response);
}

int OnInit()
{
   if(!IsDemoAccount())
   {
      Print("GOLDTRADER AutoTrade: initialization blocked. Log in to a DEMO account only.");
      return INIT_FAILED;
   }
   if(!SymbolSelect(SymbolToTrade,true))
   {
      Print("GOLDTRADER AutoTrade: symbol unavailable: ",SymbolToTrade);
      return INIT_FAILED;
   }
   accessToken=LoadToken();
   if(StringLen(accessToken)!=64)
   {
      Print("GOLDTRADER AutoTrade: bridge token not found. Pair the read-only connector first; token file must be in this MT5 terminal's MQL5/Files folder.");
      return INIT_FAILED;
   }
   EventSetTimer(MathMax(5,PollSeconds));
   Print("GOLDTRADER AutoTrade 1.0 SAFE TEST initialized. DEMO account confirmed. Queue polling only; order execution is DISABLED.");
   PollQueue();
   return INIT_SUCCEEDED;
}

void OnTimer()
{
   PollQueue();
}

void OnDeinit(const int reason)
{
   EventKillTimer();
}
//+------------------------------------------------------------------+
