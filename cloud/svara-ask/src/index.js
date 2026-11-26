// Cloudflare Worker entry: npm run ai:deploy:free (scripts/ai-cloudflare.mjs) deploys it on the free plan.
import { handle, Limiter, Store } from './core.js';

const limiter = new Limiter(20);
let store = null;

export default {
  async fetch(request, env, ctx) {
    store ??= new Store(env.DB);
    try {
      return await handle(request, {
        env, fetch: (u, i) => fetch(u, i), now: () => Date.now(), limiter, store,
        ip: request.headers.get('CF-Connecting-IP') || '', waitUntil: p => ctx.waitUntil(p)
      });
    } catch {
      return new Response(JSON.stringify({ error: 'busy' }), { status: 503, headers: { 'Content-Type': 'application/json', 'Retry-After': '30' } });
    }
  }
};
