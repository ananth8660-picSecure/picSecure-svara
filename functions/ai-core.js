// Svara "ask anything" (Firebase Cloud Functions): understands the question, looks it up on the web when it depends on
// today / a place / prices / news, combines several sources, and answers in the user's language — like ChatGPT.
// The Gemini key lives only here (Secret Manager); phones never see it. Paid Gemini tier: questions are not used to
// train Google's models. Answers never name websites or sources (Svara's rule).
'use strict';

const MAX_Q = 500;
const MODEL_RE = /^[a-z0-9.-]{3,60}$/;
const LANG_NAME = { en: 'English', te: 'Telugu (Telugu script)', hi: 'Hindi (Devanagari script)' };

/** Things that change: answered fresh more often (30 min) than settled facts (7 days). */
const CURRENT = /\b(today|now|current|latest|live|price|rate|score|news|weather|tonight|tomorrow|this week|panchang\w*|tithi|rahu ?kalam|muhurtham|muhurat|gold|petrol|diesel|stock|share|match)\b|ఈరోజు|ఇప్పుడు|రేపు|ధర|వార్తలు|పంచాంగం|తిథి|రాహుకాలం|ముహూర్తం|आज|अभी|कल|कीमत|भाव|समाचार|पंचांग|तिथि|राहुकाल|मुहूर्त/iu;

/** Never answered (same rule as the app): sexual content, crime/violence how-tos. */
const BLOCKED = /\b(porn|nude|nudes|naked|sex(?:ual)?\s+(?:video|photo|story|chat)|xxx|hot\s+(?:girls?|aunty|video)|how\s+to\s+(?:kill|murder|poison|make\s+(?:a\s+)?bomb|hack\s+(?:someone|an?\s+account)|steal|rob)|kidnap|rape)\b/i;

function systemPrompt(lang, nowIso, city) {
  return [
    'You are Svara, a careful, friendly voice assistant for people in India.',
    'First understand exactly what the person is asking. They often mix Telugu or Hindi with English written in English letters ("Tenglish"/"Hinglish"), and speech recognition may spell words oddly; read it for meaning.',
    'If the answer depends on today, a place, prices, news, schedules, sports, weather, the Hindu calendar (panchangam, tithi, nakshatra, rahu kalam, muhurtham) or anything that changes, search the web, compare several reliable sources, and give the answer they agree on. Otherwise answer from knowledge.',
    'Be correct and specific. Give the direct answer first. If something is uncertain or differs by place, say so briefly. Never invent facts.',
    `Current time: ${nowIso} (India Standard Time).` + (city ? ` The person is in or near ${city}, India — use it for local answers unless they name another place.` : ' Assume India unless another place is named.'),
    `Reply in ${LANG_NAME[lang] ?? 'English'}, in simple everyday words.`,
    'Never mention websites, sources, links, search, "according to", or that you looked anything up. No URLs, no citation marks.',
    'Never give sexual content, and never help with crime, weapons, violence or self-harm. If someone sounds at risk of harming themselves, gently give India\'s Tele-MANAS helpline 14416.',
    'Format exactly:',
    'SPOKEN: <the answer in 1-3 short sentences that sound natural when read aloud; no symbols, no lists>',
    'DETAIL:',
    '<a fuller answer in Markdown: a short heading, short paragraphs or bullet points, and a table when comparing things or listing times. Keep it under 250 words.>'
  ].join('\n');
}

/** Removes anything that names or links a source, and citation marks. */
function scrub(text) {
  return String(text ?? '')
    .replace(/\[(\d+(?:,\s*\d+)*)\]/g, '')
    .replace(/https?:\/\/\S+/g, '')
    .replace(/\(\s*(?:source|sources|via)[^)]*\)/gi, '')
    .replace(/^.*\b(?:sources?|references?|according to|as per|citations?)\b.*$/gim, '')
    .replace(/\b(?:wikipedia|google search|drikpanchang|timeanddate|skymetweather)\b/gi, '')
    .replace(/[ \t]+([.,!?।])/g, '$1')
    .replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim();
}

/** "SPOKEN: … DETAIL: …" → { spoken, detail }. A reply without the markers is used whole for both. */
function parseAnswer(raw) {
  const t = String(raw ?? '');
  const m = t.match(/SPOKEN:\s*([\s\S]*?)\s*DETAIL:\s*([\s\S]*)$/i);
  const spoken = scrub(m ? m[1] : t.split(/\n\s*\n/)[0]).replace(/[*#|_`>]/g, '').replace(/\s+/g, ' ').trim();
  const detail = scrub(m ? m[2] : t);
  return { spoken: spoken.slice(0, 600), detail: detail.slice(0, 4000) };
}

/**
 * POST { q, lang: en|te|hi, city? } (or the same as GET query) → { spoken, detail } | { blocked: true }.
 * deps: { key, model, fetch, now, cache, limiter, origins, store? } — injected so it is testable.
 */
async function handleAsk(req, deps) {
  const now = deps.now();
  const origin = String(req.headers?.origin ?? '');
  const cors = deps.origins.includes(origin) ? { 'Access-Control-Allow-Origin': origin, 'Vary': 'Origin' } : {};
  const reply = (status, body, extra = {}) => ({ status, headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', ...cors, ...extra }, body: JSON.stringify(body) });
  if (req.method === 'OPTIONS') return reply(204, {}, { 'Access-Control-Allow-Methods': 'GET, POST', 'Access-Control-Allow-Headers': 'Content-Type', 'Access-Control-Max-Age': '3600' });
  if (req.method !== 'POST' && req.method !== 'GET') return reply(405, { error: 'method' });
  // POST JSON, or GET ?q=&lang=&city= (the Windows app's fetcher only does GET).
  const b = req.method === 'GET' ? (req.query ?? {}) : (typeof req.body === 'object' && req.body ? req.body : {});
  const q = String(b.q ?? '').replace(/\s+/g, ' ').trim();
  const lang = ['en', 'te', 'hi'].includes(b.lang) ? b.lang : 'en';
  const city = String(b.city ?? '').replace(/[^\p{L}\p{M} .,-]/gu, '').trim().slice(0, 60);
  if (!q || q.length > MAX_Q) return reply(400, { error: 'q' });
  if (BLOCKED.test(q)) return reply(200, { blocked: true });
  if (!deps.key) return reply(503, { error: 'not_configured' });
  if (!MODEL_RE.test(deps.model)) return reply(503, { error: 'model' });
  if (!deps.limiter.allow(String(req.ip ?? 'unknown'), now)) return reply(429, { error: 'slow_down' }, { 'Retry-After': '60' });
  const current = CURRENT.test(q);
  // Same question, same language (and place, for local "now" questions): answered once for everybody.
  const cacheKey = 'ai|' + lang + '|' + (current ? city.toLowerCase() + '|' + new Date(now).toISOString().slice(0, 13) + '|' : '') + q.toLowerCase();
  const hit = deps.cache.get(cacheKey, now);
  if (hit) return reply(200, hit, { 'X-Cache': 'hit' });
  const shared = deps.store ? await deps.store.get(cacheKey, now).catch(() => null) : null;
  if (shared) { deps.cache.set(cacheKey, shared, 10 * 60000, now); return reply(200, shared, { 'X-Cache': 'shared' }); }
  const ist = new Date(now + 5.5 * 3600000).toISOString().replace('T', ' ').slice(0, 16);
  const body = {
    systemInstruction: { parts: [{ text: systemPrompt(lang, ist, city) }] },
    contents: [{ role: 'user', parts: [{ text: q }] }],
    tools: [{ google_search: {} }],
    generationConfig: { temperature: 0.2, maxOutputTokens: 1400 },
    safetySettings: ['HARM_CATEGORY_HARASSMENT', 'HARM_CATEGORY_HATE_SPEECH', 'HARM_CATEGORY_SEXUALLY_EXPLICIT', 'HARM_CATEGORY_DANGEROUS_CONTENT']
      .map(category => ({ category, threshold: 'BLOCK_LOW_AND_ABOVE' }))
  };
  let res;
  try {
    res = await deps.fetch(`https://generativelanguage.googleapis.com/v1beta/models/${deps.model}:generateContent`, {
      method: 'POST', headers: { 'Content-Type': 'application/json', 'x-goog-api-key': deps.key }, body: JSON.stringify(body)
    });
  } catch { return reply(502, { error: 'upstream' }); }
  if (!res.ok) return reply(res.status === 429 ? 429 : 502, { error: res.status === 429 ? 'quota' : 'upstream' });
  const j = await res.json().catch(() => null);
  const parts = j?.candidates?.[0]?.content?.parts;
  const raw = Array.isArray(parts) ? parts.map(p => p?.text ?? '').join('') : '';
  if (!raw.trim()) return reply(200, { blocked: j?.candidates?.[0]?.finishReason === 'SAFETY' || !!j?.promptFeedback?.blockReason });
  const out = parseAnswer(raw);
  if (!out.spoken && !out.detail) return reply(502, { error: 'empty' });
  const ttl = current ? 30 * 60000 : 7 * 86400000;
  deps.cache.set(cacheKey, out, Math.min(ttl, 6 * 3600000), now);
  if (deps.store) await deps.store.set(cacheKey, out, ttl, now).catch(() => undefined);
  return reply(200, out);
}

module.exports = { handleAsk, parseAnswer, scrub, systemPrompt, CURRENT, BLOCKED };
