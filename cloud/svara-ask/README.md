# Svara ask-anything server (free)

A Cloudflare Worker on the **free plan**. With no card on any account, nothing can ever be charged — a used-up free
allowance only makes Svara fall back (next model → Workers AI → best note → the app's own free sources).

| Part | Free allowance |
|---|---|
| Cloudflare Workers | 100,000 requests / day |
| D1 (SQL answer store) | 5 M rows read, 100,000 written / day, 500 MB |
| Workers AI (backup writer) | 10,000 neurons / day |
| Gemini (AI Studio key, billing OFF) | free-tier daily limits |
| Tavily / Firecrawl (web search, optional) | 1,000 credits / month each |

Same question → answered once, then from the SQL store for everybody (settled facts 7 days, current ones 1 hour).
Panchangam is not asked here: the phone calculates it offline.

## Deploy (once)
1. Free keys: https://aistudio.google.com/apikey (do **not** turn on billing), https://app.tavily.com, https://firecrawl.dev
2. `npm run ai:deploy:free` — signs in to Cloudflare in the browser, creates the D1 database, deploys, asks for the keys.
3. Rebuild the app: `npm run android:apk` (or `npm run release:live`).

Redeploy code only: `npm run ai:deploy:free -- --skip-keys`. Tests: `npm run test:ask-server`.
