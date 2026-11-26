'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { handleAsk, parseAnswer, scrub } = require('./ai-core');
const { Cache, Limiter } = require('./search-core');

const deps = (fetchImpl, extra = {}) => ({ key: 'k', model: 'gemini-flash-latest', fetch: fetchImpl, now: () => Date.UTC(2026, 10, 24, 4, 0), cache: new Cache(10), limiter: new Limiter(5), origins: [], ...extra });
const gemini = text => async (url, init) => ({ ok: true, json: async () => ({ candidates: [{ content: { parts: [{ text }] } }] }), url, init });

test('answers in parts: spoken + markdown detail, sources removed', async () => {
  let sent;
  const out = await handleAsk({ method: 'POST', body: { q: 'ee roju panchangam enti', lang: 'te', city: 'Nellore' }, headers: {} },
    deps(async (url, init) => { sent = { url, body: JSON.parse(init.body), headers: init.headers }; return gemini('SPOKEN: ఈరోజు త్రయోదశి తిథి [1].\nDETAIL:\n## పంచాంగం\n| అంశం | వివరం |\n|---|---|\n| తిథి | త్రయోదశి |\nAccording to drikpanchang.com this is right.\nhttps://example.com')(); }));
  assert.equal(out.status, 200);
  const b = JSON.parse(out.body);
  assert.equal(b.spoken, 'ఈరోజు త్రయోదశి తిథి.');
  assert.match(b.detail, /\| తిథి \| త్రయోదశి \|/);
  assert.doesNotMatch(b.detail, /drikpanchang|https?:|According/i);
  assert.match(sent.url, /models\/gemini-flash-latest:generateContent$/);
  assert.equal(sent.headers['x-goog-api-key'], 'k');
  assert.deepEqual(sent.body.tools, [{ google_search: {} }], 'web search for current / local facts');
  assert.match(sent.body.systemInstruction.parts[0].text, /Telugu \(Telugu script\)/);
  assert.match(sent.body.systemInstruction.parts[0].text, /Nellore/);
  assert.match(sent.body.systemInstruction.parts[0].text, /Never mention websites, sources/);
});

test('validation, blocked topics, missing key, rate limit, cache', async () => {
  const f = gemini('SPOKEN: Hi.\nDETAIL:\nHi.');
  assert.equal((await handleAsk({ method: 'PUT', query: {}, headers: {} }, deps(f))).status, 405);
  assert.equal((await handleAsk({ method: 'GET', query: { q: 'hi there', lang: 'en' }, headers: {} }, deps(f))).status, 200, 'GET works (Windows app)');
  assert.equal((await handleAsk({ method: 'POST', body: { q: '' }, headers: {} }, deps(f))).status, 400);
  assert.equal((await handleAsk({ method: 'POST', body: { q: 'x'.repeat(501) }, headers: {} }, deps(f))).status, 400);
  assert.deepEqual(JSON.parse((await handleAsk({ method: 'POST', body: { q: 'show me nude photos' }, headers: {} }, deps(f))).body), { blocked: true });
  assert.equal((await handleAsk({ method: 'POST', body: { q: 'hello' }, headers: {} }, deps(f, { key: '' }))).status, 503);
  const d = deps(f); let calls = 0; d.fetch = async () => { calls++; return f(); };
  for (let i = 0; i < 3; i++) await handleAsk({ method: 'POST', body: { q: 'Who is Abdul Kalam?' }, headers: {}, ip: '1.1.1.1' }, d);
  assert.equal(calls, 1, 'same question answered once');
  const lim = deps(f); for (let i = 0; i < 5; i++) await handleAsk({ method: 'POST', body: { q: 'q' + i }, headers: {}, ip: '2.2.2.2' }, lim);
  assert.equal((await handleAsk({ method: 'POST', body: { q: 'q9' }, headers: {}, ip: '2.2.2.2' }, lim)).status, 429);
});

test('parseAnswer without markers, scrub', () => {
  assert.deepEqual(parseAnswer('Just text.'), { spoken: 'Just text.', detail: 'Just text.' });
  assert.equal(scrub('Fact [2]. (Source: x.com)\nSources: a, b'), 'Fact.');
});
