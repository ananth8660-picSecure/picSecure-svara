// Pure request handling for the Svara search server (no Firebase imports, so it is tested directly).
// The Brave key lives only here (Secret Manager); phones never see it. Safe search is always strict.
'use strict';

const BRAVE = 'https://api.search.brave.com/res/v1';
const MAX_Q = 200;

/** Small in-memory cache (per server instance): the same question within minutes costs one Brave call. */
class Cache {
  constructor(max = 2000) { this.max = max; this.map = new Map(); }
  get(k, now) { const e = this.map.get(k); if (!e) return undefined; if (e.until < now) { this.map.delete(k); return undefined; } this.map.delete(k); this.map.set(k, e); return e.value; }
  set(k, value, ttlMs, now) { this.map.set(k, { value, until: now + ttlMs }); while (this.map.size > this.max) this.map.delete(this.map.keys().next().value); }
}

/** Per-address limit (per instance): stops one phone or script from burning the monthly Brave quota. */
class Limiter {
  constructor(perMinute = 30) { this.per = perMinute; this.hits = new Map(); }
  allow(ip, now) {
    const w = Math.floor(now / 60000), e = this.hits.get(ip);
    if (!e || e.w !== w) { this.hits.set(ip, { w, n: 1 }); if (this.hits.size > 50000) this.hits.clear(); return true; }
    return ++e.n <= this.per;
  }
}

const CURRENT = /\b(today|now|current|latest|live|price|rate|score|news|weather|tonight|tomorrow)\b|ఈరోజు|ధర|आज|कीमत/iu;
const clean = s => String(s ?? '').replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim().slice(0, 600);

/** Keeps only what Svara reads (titles, descriptions, links, thumbnails). */
function trim(type, j) {
  if (type === 'images') return { results: (Array.isArray(j?.results) ? j.results : []).slice(0, 8).map(r => ({ title: clean(r?.title), thumbnail: { src: String(r?.thumbnail?.src ?? '') } })).filter(r => r.thumbnail.src.startsWith('https://')) };
  const box = j?.infobox?.results?.[0];
  return {
    infobox: box ? { results: [{ title: clean(box.title), description: clean(box.description), long_desc: clean(box.long_desc), url: String(box.url ?? '') }] } : undefined,
    web: { results: (Array.isArray(j?.web?.results) ? j.web.results : []).slice(0, 6).map(r => ({ title: clean(r?.title), description: clean(r?.description), url: String(r?.url ?? '') })) }
  };
}

/**
 * Handles GET ?q=…&type=web|images[&site=angular.dev]. Returns { status, headers, body }.
 * deps: { key, fetch, now, cache, limiter, origins, store? } — injected so it is testable.
 */
async function handle(req, deps) {
  const now = deps.now();
  const origin = String(req.headers?.origin ?? '');
  const cors = deps.origins.includes(origin) ? { 'Access-Control-Allow-Origin': origin, 'Vary': 'Origin' } : {};
  const reply = (status, body, extra = {}) => ({ status, headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', ...cors, ...extra }, body: JSON.stringify(body) });
  if (req.method === 'OPTIONS') return reply(204, {}, { 'Access-Control-Allow-Methods': 'GET', 'Access-Control-Allow-Headers': 'Accept', 'Access-Control-Max-Age': '3600' });
  if (req.method !== 'GET') return reply(405, { error: 'method' });
  const q = String(req.query?.q ?? '').trim();
  const type = req.query?.type === 'images' ? 'images' : 'web';
  const site = String(req.query?.site ?? '').trim().toLowerCase();
  if (!q || q.length > MAX_Q) return reply(400, { error: 'q' });
  if (site && !/^[a-z0-9-]+(\.[a-z0-9-]+)+$/.test(site)) return reply(400, { error: 'site' });
  if (!deps.key) return reply(503, { error: 'not_configured' });
  if (!deps.limiter.allow(String(req.ip ?? 'unknown'), now)) return reply(429, { error: 'slow_down' }, { 'Retry-After': '60' });
  const query = site ? `${q} site:${site}` : q;
  const cacheKey = type + '|' + query.toLowerCase();
  const hit = deps.cache.get(cacheKey, now);
  if (hit) return reply(200, hit, { 'X-Cache': 'hit' });
  // Shared cache (Firestore) across all server instances: a question any user asked recently costs no Brave call.
  const shared = deps.store ? await deps.store.get(cacheKey, now).catch(() => null) : null;
  if (shared) { deps.cache.set(cacheKey, shared, 10 * 60000, now); return reply(200, shared, { 'X-Cache': 'shared' }); }
  const url = type === 'images'
    ? `${BRAVE}/images/search?q=${encodeURIComponent(query)}&count=8&safesearch=strict&country=IN`
    : `${BRAVE}/web/search?q=${encodeURIComponent(query)}&count=6&country=IN&safesearch=strict&text_decorations=false`;
  let res;
  try { res = await deps.fetch(url, { headers: { Accept: 'application/json', 'X-Subscription-Token': deps.key } }); }
  catch { return reply(502, { error: 'upstream' }); }
  if (!res.ok) return reply(res.status === 429 ? 429 : 502, { error: res.status === 429 ? 'quota' : 'upstream' });
  const body = trim(type, await res.json());
  const ttl = CURRENT.test(q) ? 30 * 60000 : 7 * 86400000;
  deps.cache.set(cacheKey, body, Math.min(ttl, 6 * 3600000), now);
  if (deps.store) await deps.store.set(cacheKey, body, ttl, now).catch(() => undefined);
  return reply(200, body);
}

module.exports = { handle, Cache, Limiter, trim };
