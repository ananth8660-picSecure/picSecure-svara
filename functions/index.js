// Svara search server (Firebase Cloud Functions, Mumbai region). Deploy: npm run search:deploy -- --project <id>
'use strict';
const { onRequest } = require('firebase-functions/v2/https');
const { defineSecret } = require('firebase-functions/params');
const { createHash } = require('node:crypto');
const { initializeApp } = require('firebase-admin/app');
const { getFirestore, Timestamp } = require('firebase-admin/firestore');
const { handle, Cache, Limiter } = require('./search-core');
const { handleAsk } = require('./ai-core');

initializeApp();
/**
 * Shared answer cache in Firestore (collection "searchCache", document id = SHA-256 of the question, so questions are
 * not readable as ids). Turn on Firestore's TTL policy on the field "expireAt" so old answers delete themselves.
 */
const store = {
  async get(key, now) {
    const doc = await getFirestore().collection('searchCache').doc(createHash('sha256').update(key).digest('hex')).get();
    const d = doc.exists ? doc.data() : null;
    return d && d.expireAt.toMillis() > now ? JSON.parse(d.body) : null;
  },
  async set(key, body, ttlMs, now) {
    await getFirestore().collection('searchCache').doc(createHash('sha256').update(key).digest('hex'))
      .set({ body: JSON.stringify(body), expireAt: Timestamp.fromMillis(now + ttlMs) });
  }
};

const BRAVE_KEY = defineSecret('BRAVE_KEY');
const cache = new Cache(2000);
const limiter = new Limiter(30);
// Browser origins allowed to call this (the Android and Windows apps call it natively, without CORS).
const ORIGINS = String(process.env.SVARA_WEB_ORIGINS || '').split(',').map(s => s.trim()).filter(Boolean);

exports.search = onRequest({ region: 'asia-south1', secrets: [BRAVE_KEY], maxInstances: 20, concurrency: 80, memory: '256MiB', timeoutSeconds: 15, invoker: 'public' }, async (req, res) => {
  const out = await handle(req, { key: BRAVE_KEY.value(), fetch, now: Date.now, cache, limiter, origins: ORIGINS, store });
  res.status(out.status).set(out.headers).send(out.status === 204 ? '' : out.body);
});

// "Ask anything": Gemini with web search, answers combined from several sources in the user's language (ai-core.js).
// Deploy: npm run ai:deploy -- --project <id>. Model: SVARA_AI_MODEL in functions/.env (default gemini-flash-latest).
const GEMINI_KEY = defineSecret('GEMINI_KEY');
const aiCache = new Cache(2000);
const aiLimiter = new Limiter(20);
exports.ask = onRequest({ region: 'asia-south1', secrets: [GEMINI_KEY], maxInstances: 30, concurrency: 40, memory: '256MiB', timeoutSeconds: 40, invoker: 'public' }, async (req, res) => {
  const out = await handleAsk(req, { key: GEMINI_KEY.value(), model: process.env.SVARA_AI_MODEL || 'gemini-flash-latest', fetch, now: Date.now, cache: aiCache, limiter: aiLimiter, origins: ORIGINS, store });
  res.status(out.status).set(out.headers).send(out.status === 204 ? '' : out.body);
});
