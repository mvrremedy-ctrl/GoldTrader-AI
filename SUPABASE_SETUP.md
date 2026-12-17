# Supabase backend setup

This adds a server-side read-only MarketAPI proxy for GoldTrader AI. It does **not** connect to CXM MT5, place orders, or generate trade entries. The app must continue to show WAIT until the feed is tested and the data source is verified against CXM.

## What this backend does

- Keeps `MARKETAPI_API_KEY` in Supabase Edge Function secrets, never in browser code or GitHub source.
- Fetches XAUUSD M5 OHLC bars from MarketAPI on request.
- Returns provider, timestamp, price basis, completed-candle flags, and an explicit `cxm_match_verified: false` marker.
- Returns a safe unavailable/error state rather than inventing prices.

## Required setup from the project owner

1. Create a Supabase account and a new project at https://supabase.com/dashboard.
2. Choose a project name such as `goldtrader-ai` and save the database password somewhere private. GoldTrader AI does not need that database password.
3. In Project Settings, copy the project reference (the short project ID) and Project URL. Do not post private keys or passwords in chat.
4. In **Edge Functions → Secrets**, add:
   - Name: `MARKETAPI_API_KEY`
   - Value: the existing MarketAPI API key
5. Deploy the function from this repository using the Supabase CLI:

   ```sh
   supabase login
   supabase link --project-ref YOUR_PROJECT_REF
   supabase functions deploy market-data
   ```

6. Test the deployed function using the Supabase Function URL:
   `https://YOUR_PROJECT_REF.supabase.co/functions/v1/market-data`
   It should return JSON with `provider: "MarketAPI"`, `timeframe: "M5"`, and a candle array.

## Important security and data notes

- The function is read-only. It has no broker credentials and no order endpoint.
- The function is callable without a user login so the public GitHub Pages prototype can request market data. CORS is limited to the GoldTrader AI GitHub Pages origin, but CORS is not authentication and does not prevent non-browser callers. Before public launch, add server-side rate limiting or authenticated access to prevent unwanted API-credit use.
- Never put the MarketAPI key, Supabase service-role key, or database password in `site/`, HTML, JavaScript, screenshots, or chat.
- MarketAPI is not confirmed to match CXM MT5 bid/ask or candle construction. This endpoint must not be described as CXM live data until a direct comparison has been completed.
- Supabase project creation and deployment are not performed by this repository commit. The function is only a scaffold until deployed and tested.
