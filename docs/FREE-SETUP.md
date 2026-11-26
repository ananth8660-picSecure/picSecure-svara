# Svara — free ask-anything setup (₹0, no card anywhere)

Golden rule: **never add a card / payment method on any of these sites.** Without a card nothing can be charged;
when a free limit is used up Svara just falls back to its other sources.

## 1. Gemini key (required) — Google AI Studio
1. Open https://aistudio.google.com/apikey and sign in with your Google account.
2. Tap **Create API key** → pick (or create) a project → **copy** the key (starts with `AIza…`).
3. Do **not** tap "Set up billing" / "Upgrade".

## 1b. Groq key (optional, recommended) — second brain when Gemini's free limit is used up
1. Open https://console.groq.com → **Sign up** (Google sign-in is fine). Stay on the **Free** plan.
2. Left menu **API Keys** → **Create API Key** → name `svara` → **copy** (starts with `gsk_…`; shown only once).
3. Do **not** open Billing / Upgrade to Developer. Free: about 1,000 answers a day per model (gpt-oss-120b, Kimi K2).

## 1d. Mistral — skip unless its API is free on your account
Mistral's Free mode (late 2026) gives API chat models only with pay-as-you-go turned on (billing): Mistral Small
answers HTTP 402 "You need a subscription", Large 403 "not in your subscription tier". Never turn on pay-as-you-go.
If `npm run ai:check` ever shows `mistral: ok` with your key, Svara uses it; otherwise it is skipped automatically
(a 402/403 model is not asked again for 6 hours, so it costs no time).

## 1e. SambaNova — skip (needs a card now)
Since August 2026 SambaNova Cloud asks for a payment method and bought credits before any request, so it breaks the
"no card, ₹0" rule. Leave `SAMBANOVA_KEY` empty: Svara simply skips SambaNova. If it ever becomes card-free again,
https://cloud.sambanova.ai → **APIs → Create API key**, then `npm run ai:deploy:free -- --skip-deploy --only SAMBANOVA_KEY`.

Gemma needs no key: it uses your Gemini key.

## 1c. Requesty key (optional) — third brain, free models only
1. Open https://app.requesty.ai → **Sign up**. Do not add credits or a card.
2. **API Keys** → **Create** → **copy**. Svara asks only its free models (200 a day in all).

## 1f. OpenRouter key (optional) — one more free writer
1. Open https://openrouter.ai → **Sign in** (Google is fine). **Never buy credits / add a card.**
2. https://openrouter.ai/keys → **Create Key** → name `svara`, leave **Credit limit** empty or 0 → **copy** (starts with `sk-or-v1-`).
3. `npm run ai:deploy:free -- --skip-deploy --only OPENROUTER_KEY`
Svara only ever asks `openrouter/free` (free models, 50 a day): with no credits on the account nothing can be billed.

## 1g. Z.ai key (optional) — free GLM Flash writer
1. https://z.ai → sign up → **API Keys → Create** → copy. **Never top up or add a card.**
2. `npm run ai:deploy:free -- --skip-deploy --only ZAI_KEY`
Svara only ever sends `glm-4.7-flash` / `glm-4.5-flash` (free); one request at a time, so it is a backup writer.

## 1h. Exa key (optional) — one more web search for today's facts
1. https://dashboard.exa.ai → sign up (no card) → **API Keys → Create** → copy. **Never add a card / buy credits.**
2. `npm run ai:deploy:free -- --skip-deploy --only EXA_KEY`
Used after Tavily (and before Firecrawl) when Tavily's monthly credits run out; $10 free each month.
Brave Search API is not used: it needs a card for every plan.

## 2. Tavily key (optional, recommended) — web search over several websites
1. Open https://app.tavily.com → **Sign up** (Google sign-in is fine).
2. The dashboard shows your API key (starts with `tvly-…`) → **copy**. Free: 1,000 credits / month, no card.

## 3. Firecrawl key (optional) — backup web search
1. Open https://www.firecrawl.dev → **Sign up**.
2. Dashboard → **API Keys** → **copy** (starts with `fc-…`). Stay on the Free plan.

## 4. Cloudflare (you already have an account)
1. https://dash.cloudflare.com → **Workers & Pages**. First time: open it once and choose your `workers.dev` name.
2. Check **Plans**: it must say **Free**. Do not add a payment method.

## 5. Deploy (on your PC, inside the project folder; Node.js 20 or newer)
Windows: keep the project in a short folder without spaces and outside Desktop / OneDrive, for example
`C:\Projects\svara` (OneDrive and antivirus lock files while npm installs → "EPERM"). If an install failed before,
delete the `node_modules` folder first. The deploy itself needs no `npm install` — only Node.js.
```
npm install
npm run ai:deploy:free
```
- The browser opens Cloudflare → **Allow**.
- The script creates the database `svara-answers`, deploys the server `svara-ask`, then asks for the keys:
  paste the Gemini key (required); Groq, Requesty, Tavily and Firecrawl — paste, or press Enter to skip.
- Add one key later: `npm run ai:deploy:free -- --skip-deploy --only GROQ_KEY` (or `MISTRAL_KEY`, `SAMBANOVA_KEY`, `REQUESTY_KEY`).
- At the end it prints your address: `https://svara-ask.<your-name>.workers.dev/ask`.

## 6. Check it works
- Open `https://svara-ask.<your-name>.workers.dev/health` in a browser → `{"ok":true,"gemini":true,"groq":true,"requesty":true,"tavily":true,"firecrawl":true,"database":true,"backupAI":true}`. A `false` means that key was skipped or not saved.
- Open `https://svara-ask.<your-name>.workers.dev/ask?q=where is tirupati&lang=te` → a Telugu answer.
- Or on your PC: `npm run ai:check` — tries every service for real (ok / fail / off) and asks sample questions.
- In the **PicSecure Renewal** app (Svara services screen): live status of every service, limits, resets and renew links,
  with a notification when one fails. The deep check needs your owner token, so strangers can't spend your free requests:
  1. `npm run ai:deploy:free -- --skip-deploy --skip-keys` once (makes the token and saves it as a Worker secret),
  2. `npm run ai:token` (copies it to the clipboard — it is never shown),
  3. paste it in Renewal → Svara services → Token → Save. Never paste it into a chat.
  New token any time: `npm run ai:deploy:free -- --skip-deploy --skip-keys --new-health-token`, then steps 2–3 again.

## 7. Rebuild the app
```
npm run android:apk        # or: npm run android:install  (phone connected)
```
In the app: **Settings → Online answers: on**, and **Your town** (for example Nellore).

## Later
- Change code only: `npm run ai:deploy:free -- --skip-keys`
- Change a key: run `npm run ai:deploy:free` again and paste the new key.
- Server tests: `npm run test:ask-server`
