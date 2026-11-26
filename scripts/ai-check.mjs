// npm run ai:check — is "ask anything" really answering? Tries every service of your deployed server once
// (/health?deep=1: ok / fail / off, never a key) and asks a few real questions in Telugu, English and Hindi,
// printing the answers exactly as the phone gets them. Run it after `npm run ai:deploy:free`.
import { readFileSync } from 'node:fs';
const cfg = readFileSync(new URL('../src/app/core/ai-config.ts', import.meta.url), 'utf8');
const ask = (process.argv[2] || (cfg.match(/AI_SERVER\s*=\s*'([^']*)'/) || [])[1] || '').trim();
if (!ask) { console.error('No server address in src/app/core/ai-config.ts — run npm run ai:deploy:free first.'); process.exit(1); }
const base = ask.replace(/\/ask$/, '');
// The owner token for /health?deep=1 (made by ai:deploy:free; never printed).
let token = ''; try { token = readFileSync(new URL('../cloud/svara-ask/.health-token', import.meta.url), 'utf8').trim(); } catch {}
const get = async (u, ms = 25000) => { const r = await fetch(u, { headers: { Accept: 'application/json', ...(token && u.includes('/health') ? { Authorization: 'Bearer ' + token } : {}) }, signal: AbortSignal.timeout(ms) }); return { status: r.status, body: await r.json().catch(() => null) }; };
console.log('Server:', base);
const h = await get(base + '/health?deep=1&fresh=1').catch(e => ({ status: 0, body: { error: e.message } }));
console.log('\nServices (ok = answered now, busy = overloaded right now, fail = set but not answering, off = not set / not free):');
if (h.status === 401) console.log('  ✗ the server wants the owner token: run  npm run ai:deploy:free -- --skip-deploy --skip-keys --health-token');
const { why = {}, checkedAt, cached, usage = {}, ...status } = h.body ?? {};
for (const [name, u] of Object.entries(usage)) console.log(`  · ${name}: ${u.used} of ${u.limit} ${u.unit} used this ${u.period}`);
console.log(status);
const tips = { gemini: 'Gemini key wrong/expired or the free daily limit is used up → new key at aistudio.google.com, then npm run ai:deploy:free -- --only GEMINI_KEY',
  liveSearch: 'Live Google Search needs Gemini 2.5 Flash, which Google no longer gives some new projects — answers still come, today\'s facts from the web-search notes instead',
  gemma: 'Gemma not answering with this Gemini key — try again later (it shares the Gemini key)',
  mistral: 'Mistral not answering with this key (free mode) → new key at admin.mistral.ai → API → API Keys, then npm run ai:deploy:free -- --skip-deploy --only MISTRAL_KEY',
  sambanova: 'SambaNova key wrong or its free models changed → npm run ai:deploy:free -- --skip-deploy --only SAMBANOVA_KEY',
  groq: 'Groq key wrong or today\'s free limit used → new key at console.groq.com/keys, then npm run ai:deploy:free -- --skip-deploy --only GROQ_KEY',
  requesty: 'Requesty key wrong or today\'s 200 free requests used → npm run ai:deploy:free -- --skip-deploy --only REQUESTY_KEY',
  openrouter: 'OpenRouter key wrong or today\'s 50 free requests used → new key at openrouter.ai/keys, then npm run ai:deploy:free -- --skip-deploy --only OPENROUTER_KEY',
  zai: 'Z.ai key wrong, or busy (its free models take one request at a time) → new key at z.ai, then npm run ai:deploy:free -- --skip-deploy --only ZAI_KEY',
  exa: 'Exa key wrong or this month\'s free credit used → new key at dashboard.exa.ai/api-keys, then npm run ai:deploy:free -- --skip-deploy --only EXA_KEY',
  tavily: 'Tavily key wrong or monthly free credits used → npm run ai:deploy:free -- --only TAVILY_KEY (Firecrawl takes over meanwhile)',
  wikipedia: 'Wikipedia did not answer from Cloudflare just now — try again in a minute', database: 'D1 database missing → npm run ai:deploy:free', backupAI: 'Workers AI not bound → npm run ai:deploy:free' };
// The service's own reason (HTTP code + its message, never a key) and what that code means.
const meaning = w => /HTTP 402/.test(w) ? 'no plan on this account — switch on the free plan (no card), the key can stay'
  : /not available|subscription tier/i.test(w) ? 'this model is not in your free plan — Svara skips it and uses the next one'
  : /HTTP 40[13]/.test(w) ? 'the key is wrong / revoked, or its free plan is not switched on'
  : /HTTP 404/.test(w) ? 'this model is retired for your key — Svara tries the next one; send this line to update the list'
  : /HTTP 429/.test(w) ? 'today\'s free limit is used up — it comes back by itself'
  : /HTTP 50[0-9]/.test(w) ? 'the service is busy on its side (temporary) — Svara uses the next writer meanwhile; run ai:check later'
  : /HTTP 400/.test(w) ? 'the service refused the request format — send this line'
  : /timeout|network/.test(w) ? 'the service was slow or unreachable just now — run ai:check again' : '';
for (const [k, v] of Object.entries(status)) if ((v === 'off' || v === 'busy') && why[k]) console.log('  ·', k + ':', why[k]);
for (const [k, v] of Object.entries(status)) if (v === 'fail' && tips[k]) {
  console.log('  ✗', k + ':', tips[k]);
  if (why[k]) console.log('      reason:', why[k] + (meaning(why[k]) ? '  → ' + meaning(why[k]) : ''));
}
const questions = [['Tirupati gurinchi chepu', 'te'], ['ఒంగోలు గురించి చెప్పు', 'te'], ['who is the chief minister of Andhra Pradesh', 'en'], ['gold rate today', 'en'], ['ताजमहल के बारे में बताओ', 'hi'], ['who sang Bomb Diggy song', 'en'], ['Hyderabad to Vizag train vs bus which is better', 'en']];
for (const [q, lang] of questions) {
  const t = Date.now();
  const r = await get(`${ask}?q=${encodeURIComponent(q)}&lang=${lang}&city=Nellore`).catch(e => ({ status: 0, body: { error: e.message } }));
  console.log(`\n? ${q}  (${lang}, ${((Date.now() - t) / 1000).toFixed(1)} s, HTTP ${r.status})`);
  console.log(r.body?.blocked ? '  → refused (adult / crime)' : r.body?.spoken ? '  → ' + r.body.spoken : '  → no answer: ' + JSON.stringify(r.body));
}

// A conversation, like the phone: the follow-up must stay on Tirupati and come back in Telugu.
const post = async (q, history) => { const r = await fetch(ask, { method: 'POST', headers: { Accept: 'application/json', 'Content-Type': 'application/json' }, body: JSON.stringify({ q, lang: 'en', history }), signal: AbortSignal.timeout(30000) }); return r.json().catch(() => null); };
const first = await post('Tirupati gurinchi chepu', []).catch(() => null);
const second = await post('Telugulo chepu', [{ q: 'Tirupati gurinchi chepu', a: String(first?.spoken ?? '').slice(0, 300) }]).catch(() => null);
console.log('\n? Tirupati gurinchi chepu  →  ' + (first?.spoken ?? JSON.stringify(first)));
console.log('? Telugulo chepu (follow-up) →  ' + (second?.spoken ?? JSON.stringify(second)));
console.log(/తిరుపతి/.test(String(second?.spoken)) ? '  ✔ conversation memory works' : '  ✗ the follow-up did not continue Tirupati — check the Gemini / Groq keys');
