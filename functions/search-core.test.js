'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { handle, Cache, Limiter } = require('./search-core');

const braveWeb = { infobox: { results: [{ title: 'Angular', long_desc: '<b>Angular</b> is a web framework.', url: 'https://angular.dev' }] }, web: { results: [{ title: 'A', description: 'd', url: 'https://x', extra: 'dropped' }] } };
function deps(over = {}) {
  const calls = [];
  return { calls, d: { key: 'k123', now: () => 1_000_000, cache: new Cache(), limiter: new Limiter(3), origins: ['https://svara.web.app'],
    fetch: async (url, init) => { calls.push({ url, init }); return { ok: true, status: 200, json: async () => braveWeb }; }, ...over } };
}
const get = (query, extra = {}) => ({ method: 'GET', query, headers: {}, ip: '1.2.3.4', ...extra });

test('forwards with the secret key, strict safe search, India; trims the reply', async () => {
  const { d, calls } = deps();
  const r = await handle(get({ q: 'what is angular' }), d);
  assert.equal(r.status, 200);
  assert.match(calls[0].url, /web\/search\?q=what%20is%20angular&count=6&country=IN&safesearch=strict/);
  assert.equal(calls[0].init.headers['X-Subscription-Token'], 'k123');
  const body = JSON.parse(r.body);
  assert.equal(body.infobox.results[0].long_desc, 'Angular is a web framework.');
  assert.equal(body.web.results[0].extra, undefined);
});

test('site search for documentation, validated', async () => {
  const { d, calls } = deps();
  await handle(get({ q: 'component', site: 'angular.dev' }), d);
  assert.match(calls[0].url, /q=component%20site%3Aangular\.dev/);
  assert.equal((await handle(get({ q: 'x', site: 'bad site' }), d)).status, 400);
});

test('cache: same question twice = one Brave call', async () => {
  const { d, calls } = deps();
  await handle(get({ q: 'Hyderabad' }), d); const r = await handle(get({ q: 'hyderabad' }), d);
  assert.equal(calls.length, 1); assert.equal(r.headers['X-Cache'], 'hit');
});

test('rate limit per address, bad input, missing key, other methods', async () => {
  const { d } = deps();
  for (let i = 0; i < 3; i++) assert.equal((await handle(get({ q: 'q' + i }), d)).status, 200);
  assert.equal((await handle(get({ q: 'q9' }), d)).status, 429);
  assert.equal((await handle(get({ q: '' }), deps().d)).status, 400);
  assert.equal((await handle(get({ q: 'x'.repeat(201) }), deps().d)).status, 400);
  assert.equal((await handle(get({ q: 'x' }), deps({ key: '' }).d)).status, 503);
  assert.equal((await handle({ method: 'POST', query: {}, headers: {} }, deps().d)).status, 405);
});

test('CORS only for listed web origins; Brave errors are not passed through', async () => {
  const ok = await handle(get({ q: 'a' }, { headers: { origin: 'https://svara.web.app' } }), deps().d);
  assert.equal(ok.headers['Access-Control-Allow-Origin'], 'https://svara.web.app');
  const other = await handle(get({ q: 'a' }, { headers: { origin: 'https://evil.example' } }), deps().d);
  assert.equal(other.headers['Access-Control-Allow-Origin'], undefined);
  const quota = await handle(get({ q: 'a' }), deps({ fetch: async () => ({ ok: false, status: 429 }) }).d);
  assert.equal(quota.status, 429); assert.deepEqual(JSON.parse(quota.body), { error: 'quota' });
});

test('images: https thumbnails only', async () => {
  const { d } = deps({ fetch: async () => ({ ok: true, status: 200, json: async () => ({ results: [{ title: 't', thumbnail: { src: 'https://img/1' } }, { thumbnail: { src: 'http://img/2' } }] }) }) });
  const body = JSON.parse((await handle(get({ q: 'iphone', type: 'images' }), d)).body);
  assert.deepEqual(body.results.map(r => r.thumbnail.src), ['https://img/1']);
});

test('shared cache: a question another user asked costs no Brave call', async () => {
  const saved = new Map();
  const store = { get: async (k, now) => { const e = saved.get(k); return e && e.until > now ? e.body : null; }, set: async (k, body, ttl, now) => { saved.set(k, { body, until: now + ttl }); } };
  const a = deps({ store }); await handle(get({ q: 'Charminar' }), a.d);
  const b = deps({ store }); const r = await handle(get({ q: 'charminar' }), b.d);
  assert.equal(a.calls.length, 1); assert.equal(b.calls.length, 0); assert.equal(r.headers['X-Cache'], 'shared');
});
