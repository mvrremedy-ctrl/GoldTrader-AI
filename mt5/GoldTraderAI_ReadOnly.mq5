//+------------------------------------------------------------------+
//| GoldTrader AI - read-only MT5 bridge (demo testing only)          |
//| Sends account summary, XAUUSD quote and completed M5 candles.     |
//| Contains NO order placement or trade-management functions.       |
//+------------------------------------------------------------------+
#property strict
#property version   "1.02"
#property description "GoldTrader AI read-only multi-timeframe demo telemetry connector with UTC-normalized candle timestamps"

input string BridgeUrl = "https://szuwxrfwlbzbpmyngqnq.supabase.co/functions/v1/mt5-bridge";
input string PairingCode = ""; // Generate in GoldTrader AI, then enter once here
input string SymbolToSend = "XAUUSDs";
input int HeartbeatSeconds = 15;

string accessToken = "";
string tokenFile = "GoldTraderAI_bridge_token.txt";

string JsonEscape(string value)
{
   StringReplace(value, "\\", "\\\\");
   StringReplace(value, "\"", "\\\"");
   StringReplace(value, "\r", "");
   StringReplace(value, "\n", " ");
   return value;
}

string LoadToken()
{
   int handle = FileOpen(tokenFile, FILE_READ|FILE_TXT|FILE_ANSI);
   if(handle == INVALID_HANDLE) return "";
   string value = FileReadString(handle);
   FileClose(handle);
   StringTrimLeft(value);
   StringTrimRight(value);
   return value;
}

void SaveToken(string value)
{
   int handle = FileOpen(tokenFile, FILE_WRITE|FILE_TXT|FILE_ANSI);
   if(handle == INVALID_HANDLE) { Print("GoldTrader: could not save bridge token in this terminal's Files folder."); return; }
   FileWriteString(handle, value);
   FileClose(handle);
}

bool PostJson(string body, string bearer, string &responseText)
{
   char data[], result[];
   string resultHeaders;
   StringToCharArray(body, data, 0, WHOLE_ARRAY, CP_UTF8);
   if(ArraySize(data) > 0) ArrayResize(data, ArraySize(data)-1);
   string headers = "Content-Type: application/json\r\n";
   if(bearer != "") headers += "Authorization: Bearer " + bearer + "\r\n";
   ResetLastError();
   int code = WebRequest("POST", BridgeUrl, headers, 10000, data, result, resultHeaders);
   if(code == -1)
   {
      Print("GoldTrader: WebRequest failed. Add the BridgeUrl host under MT5 Tools > Options > Expert Advisors > Allow WebRequest.");
      Print("MT5 error: ", GetLastError());
      return false;
   }
   responseText = CharArrayToString(result, 0, -1, CP_UTF8);
   if(code < 200 || code >= 300)
   {
      Print("GoldTrader: bridge HTTP ", code, " response: ", responseText);
      return false;
   }
   return true;
}

string JsonValue(string source, string key)
{
   string marker = "\"" + key + "\":\"";
   int start = StringFind(source, marker);
   if(start < 0) return "";
   start += StringLen(marker);
   int finish = StringFind(source, "\"", start);
   if(finish < 0) return "";
   return StringSubstr(source, start, finish-start);
}

bool ClaimPairing()
{
   string server = JsonEscape(AccountInfoString(ACCOUNT_SERVER));
   string login = IntegerToString((long)AccountInfoInteger(ACCOUNT_LOGIN));
   string body = "{\"action\":\"claim\",\"pairing_code\":\"" + JsonEscape(PairingCode) +
      "\",\"broker_server\":\"" + server + "\",\"account_login\":\"" + login + "\"}";
   string response;
   if(!PostJson(body, "", response)) return false;
   string token = JsonValue(response, "access_token");
   if(token == "") { Print("GoldTrader: pairing rejected: ", response); return false; }
   SaveToken(token);
   accessToken = token;
   Print("GoldTrader: read-only connector paired successfully. No trading permissions are used.");
   return true;
}

string BuildCandlesFor(ENUM_TIMEFRAMES timeframe, int count, int startPosition=1)
{
   MqlRates rates[];
   ArraySetAsSeries(rates, true);
   int copied = CopyRates(SymbolToSend, timeframe, startPosition, count, rates);
   if(copied <= 0) return "[]";
   // Convert broker-server candle times to UTC before upload.
   long brokerUtcOffsetSeconds = (long)(TimeTradeServer() - TimeGMT());
   if(MathAbs((double)brokerUtcOffsetSeconds) > 14 * 60 * 60)
   {
      Print("GoldTrader: abnormal broker/UTC clock offset; candle upload skipped.");
      return "[]";
   }
   string output = "[";
   for(int i=copied-1; i>=0; i--)
   {
      if(i != copied-1) output += ",";
      long candleUtc = (long)rates[i].time - brokerUtcOffsetSeconds;
      output += StringFormat("{\\"time\\":%I64d,\\"open\\":%.8f,\\"high\\":%.8f,\\"low\\":%.8f,\\"close\\":%.8f,\\"tick_volume\\":%I64d}",
         candleUtc, rates[i].open, rates[i].high, rates[i].low, rates[i].close, (long)rates[i].tick_volume);
   }
   return output + "]";
}

void SendHeartbeat()
{
   MqlTick tick;
   double bid = 0, ask = 0;
   if(SymbolInfoTick(SymbolToSend, tick)) { bid = tick.bid; ask = tick.ask; }
   string body = StringFormat(
      "{\"action\":\"heartbeat\",\"broker_server\":\"%s\",\"account_login\":\"%I64d\",\"account_currency\":\"%s\",\"balance\":%.2f,\"equity\":%.2f,\"free_margin\":%.2f,\"open_positions\":%d,\"symbol\":\"%s\",\"bid\":%.8f,\"ask\":%.8f,\"candles\":%s,\"h1_candles\":%s,\"h4_candles\":%s,\"d1_candles\":%s}",
      JsonEscape(AccountInfoString(ACCOUNT_SERVER)), (long)AccountInfoInteger(ACCOUNT_LOGIN),
      JsonEscape(AccountInfoString(ACCOUNT_CURRENCY)), AccountInfoDouble(ACCOUNT_BALANCE),
      AccountInfoDouble(ACCOUNT_EQUITY), AccountInfoDouble(ACCOUNT_MARGIN_FREE),
      PositionsTotal(), JsonEscape(SymbolToSend), bid, ask, BuildCandlesFor(PERIOD_M5, 600), BuildCandlesFor(PERIOD_H1, 120), BuildCandlesFor(PERIOD_H4, 60), BuildCandlesFor(PERIOD_D1, 20, 0)
   );
   string response;
   if(PostJson(body, accessToken, response))
      Print("GoldTrader: read-only heartbeat sent. ", response);
}

int OnInit()
{
   if(!TerminalInfoInteger(TERMINAL_CONNECTED))
   {
      Print("GoldTrader: MT5 terminal is not connected to the broker yet.");
      return INIT_FAILED;
   }
   if(!SymbolSelect(SymbolToSend, true))
      Print("GoldTrader: could not select ", SymbolToSend, ". Check the broker's exact gold symbol.");
   accessToken = LoadToken();
   if(accessToken == "")
   {
      if(StringLen(PairingCode) != 10)
      {
         Print("GoldTrader: create a pairing code in the web app and enter its 10 characters in PairingCode.");
         return INIT_PARAMETERS_INCORRECT;
      }
      if(!ClaimPairing()) return INIT_FAILED;
   }
   EventSetTimer(MathMax(5, HeartbeatSeconds));
   SendHeartbeat();
   return INIT_SUCCEEDED;
}

void OnTimer()
{
   if(!TerminalInfoInteger(TERMINAL_CONNECTED)) return;
   SendHeartbeat();
}

void OnDeinit(const int reason)
{
   EventKillTimer();
}
//+------------------------------------------------------------------+
