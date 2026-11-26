/**
 * Web answers beyond Wikipedia, for anything asked: DuckDuckGo Instant Answers (free, no account) and, when the owner
 * adds their own Brave Search API key in Settings, full-web results. Google's own search API is closed to new
 * developers and ends on 1 January 2027. Users are never told which site an answer came from.
 *
 * Only the question goes out, over HTTPS, without cookies or referrer. Android and Windows send it from native code
 * (no browser CORS limits); a plain browser tab tries directly and quietly gives up if the site refuses.
 */
import { Capacitor, CapacitorHttp } from '@capacitor/core';
import type { KLang } from './knowledge';
import { coverage, isCrime, isExplicit, keyWords, relevant, withoutSourceMentions } from './answer-guard';
import { SEARCH_SERVER } from './search-config';

/** `source`, `url` and `title` are kept for checks and logs only — never shown or spoken to the user. */
export interface WebAnswer { text: string; lang: KLang; source: string; url?: string; title?: string; /** Relevance already checked by the source (Wikipedia, before following a language link). */ checked?: boolean }

interface DesktopBridge { invoke(method: string, options?: object): Promise<any> }
const desktop = (): DesktopBridge | undefined => (globalThis as { svaraDesktop?: DesktopBridge }).svaraDesktop;

/** Hosts Svara may ask. Anything else is refused (also enforced in the Windows main process). */
export const WEB_HOSTS = ['api.duckduckgo.com', 'api.search.brave.com', 'developer.mozilla.org'] as const;
/** The PicSecure search server (Brave with the key kept on the server), when deployed: npm run search:deploy. */
const SERVER_HOST = (() => { try { return SEARCH_SERVER ? new URL(SEARCH_SERVER).hostname : ''; } catch { return ''; } })();
/** Brave answers are available: the owner's own key, or the PicSecure search server. */
export const hasServer = () => !!SERVER_HOST;

async function getJson(url: string, headers: Record<string, string>, timeoutMs: number): Promise<any | null> {
  const host = new URL(url).hostname;
  if (!((WEB_HOSTS as readonly string[]).includes(host) || (SERVER_HOST && host === SERVER_HOST)) || !url.startsWith('https://')) return null;
  if (Capacitor.getPlatform() === 'android') {
    const r = await CapacitorHttp.get({ url, headers, connectTimeout: timeoutMs, readTimeout: timeoutMs, responseType: 'json' });
    return r.status >= 200 && r.status < 300 ? (typeof r.data === 'string' ? JSON.parse(r.data) : r.data) : null;
  }
  const d = desktop();
  if (d) return d.invoke('webGet', { url, headers, timeoutMs });
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetch(url, { headers, signal: ctrl.signal, credentials: 'omit', referrerPolicy: 'no-referrer' });
    return res.ok ? res.json() : null;
  } finally { clearTimeout(timer); }
}

const stripHtml = (s: string) => s.replace(/<[^>]+>/g, '').replace(/&quot;/g, '"').replace(/&#39;|&#x27;/g, '’').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/\s+/g, ' ').trim();
const domain = (u?: string) => { try { return u ? new URL(u).hostname.replace(/^www\./, '') : ''; } catch { return ''; } };
const scriptLang = (s: string): KLang => /[ఀ-౿]/.test(s) ? 'te' : /[ऀ-ॿ]/.test(s) ? 'hi' : 'en';

/** Whole sentences up to `max` characters, so it reads naturally aloud and nothing is cut mid-word. */
export function trimToSentences(text: string, max = 900): string {
  const t = text.replace(/\s+/g, ' ').trim();
  if (t.length <= max) return t;
  const cut = t.slice(0, max), end = Math.max(cut.lastIndexOf('. '), cut.lastIndexOf('। '), cut.lastIndexOf('? '), cut.lastIndexOf('! '));
  return end >= Math.min(80, max / 4) ? cut.slice(0, end + 1) : cut.slice(0, cut.lastIndexOf(' ')) + '…';
}

/** DuckDuckGo Instant Answer: a direct answer, a definition, or the summary DuckDuckGo shows above results. */
export function readDuckDuckGo(j: any): WebAnswer | null {
  if (!j || typeof j !== 'object') return null;
  const answer = typeof j.Answer === 'string' ? stripHtml(j.Answer) : '';
  const abstract = typeof j.AbstractText === 'string' ? stripHtml(j.AbstractText) : '';
  const definition = typeof j.Definition === 'string' ? stripHtml(j.Definition) : '';
  const related = Array.isArray(j.RelatedTopics) ? j.RelatedTopics.find((r: any) => typeof r?.Text === 'string' && r.Text.length > 40) : null;
  const text = answer || abstract || definition || (j.Type === 'D' ? '' : related ? stripHtml(related.Text) : '');
  if (!text) return null;
  const url = abstract ? j.AbstractURL : definition ? j.DefinitionURL : related?.FirstURL;
  const source = (abstract ? j.AbstractSource : definition ? j.DefinitionSource : '') || domain(url) || 'DuckDuckGo';
  return { text: trimToSentences(text), lang: scriptLang(text), source, url: typeof url === 'string' && url.startsWith('https://') ? url : undefined, title: typeof j.Heading === 'string' ? j.Heading : undefined };
}

/**
 * Brave Search: the infobox when it is about the question, else the top results' descriptions that are about it
 * (an unrelated result is skipped, never read out).
 */
export function readBrave(j: any, query = ''): WebAnswer | null {
  const fits = (title: string, text: string) => (!query || relevant(query, title + ' ' + text)) && !isExplicit(title + ' ' + text);
  const box = j?.infobox?.results?.[0];
  const boxText = typeof box?.long_desc === 'string' ? stripHtml(box.long_desc) : typeof box?.description === 'string' ? stripHtml(box.description) : '';
  const boxTitle = typeof box?.title === 'string' ? stripHtml(box.title) : '';
  if (boxText.length > 40 && fits(boxTitle, boxText)) return { text: trimToSentences(boxText), lang: scriptLang(boxText), source: domain(box.url) || 'Brave Search', url: box.url, title: boxTitle };
  const results: any[] = Array.isArray(j?.web?.results) ? j.web.results : [];
  const usable = results
    .map(r => ({ r, title: typeof r?.title === 'string' ? stripHtml(r.title) : '', text: typeof r?.description === 'string' ? stripHtml(r.description) : '' }))
    .filter(x => x.text.length > 30 && fits(x.title, x.text)).slice(0, 2);
  if (!usable.length) return null;
  const text = usable.map(x => /[.!?।]$/.test(x.text) ? x.text : x.text + '.').join(' ');
  return { text: trimToSentences(text), lang: scriptLang(text), source: domain(usable[0].r.url) || 'Brave Search', url: usable[0].r.url, title: usable.map(x => x.title).join(' ') };
}

/** Questions about now (prices, scores, news, weather, "latest") are better answered by a web search than an encyclopedia. */
export function isCurrent(q: string): boolean {
  return /\b(today|now|current|currently|latest|live|price|rate|score|news|weather|tonight|tomorrow|yesterday|this (week|month|year)|20\d\d)\b|ఈరోజు|ఇప్పుడు|ధర|వార్తలు|స్కోర్|आज|अभी|कीमत|भाव|ख़बर|खबर|स्कोर|\b(ivala|ippudu|dhara|aaj|abhi|keemat)\b/iu.test(q);
}

export async function duckDuckGo(query: string, timeoutMs = 6000): Promise<WebAnswer | null> {
  const url = `https://api.duckduckgo.com/?q=${encodeURIComponent(query)}&format=json&no_html=1&skip_disambig=1&no_redirect=1&kp=1&t=picsecure-svara`;
  return readDuckDuckGo(await getJson(url, { Accept: 'application/json' }, timeoutMs).catch(() => null));
}

/** Brave web results: with the owner's key directly, else through the PicSecure search server. `site` limits to docs. */
export async function braveSearch(query: string, key: string, timeoutMs = 6000, site?: string | null): Promise<WebAnswer | null> {
  const q = site ? `${query} site:${site}` : query;
  if (key.trim()) {
    const url = `https://api.search.brave.com/res/v1/web/search?q=${encodeURIComponent(q)}&count=5&country=IN&safesearch=strict&text_decorations=false`;
    return readBrave(await getJson(url, { Accept: 'application/json', 'X-Subscription-Token': key.trim() }, timeoutMs).catch(() => null), query);
  }
  if (!SERVER_HOST) return null;
  const url = `${SEARCH_SERVER}?type=web&q=${encodeURIComponent(query)}${site ? `&site=${encodeURIComponent(site)}` : ''}`;
  return readBrave(await getJson(url, { Accept: 'application/json' }, timeoutMs).catch(() => null), query);
}

/** MDN (web technologies): the article summaries that are about the question. Free, no key. */
export function readMdn(j: any, query: string): WebAnswer | null {
  const docs: any[] = Array.isArray(j?.documents) ? j.documents : [];
  const fit = docs.map(d => ({ title: stripHtml(String(d?.title ?? '')), text: stripHtml(String(d?.summary ?? '')), url: 'https://developer.mozilla.org' + String(d?.mdn_url ?? '') }))
    // Every MDN page is about the web, so "css"/"html"/"javascript" need not appear in it.
    .filter(d => d.text.length > 30 && relevant(query.replace(/\b(?:css3?|html5?|javascript|js|web|http|mdn)\b/gi, ' '), d.title + ' ' + d.text)).slice(0, 2);
  if (!fit.length) return null;
  const text = fit.map(d => /[.!?]$/.test(d.text) ? d.text : d.text + '.').join(' ');
  return { text: trimToSentences(text), lang: 'en', source: 'MDN', url: fit[0].url, title: fit.map(d => d.title).join(' ') };
}
export async function mdnSearch(query: string, timeoutMs = 6000): Promise<WebAnswer | null> {
  const url = `https://developer.mozilla.org/api/v1/search?q=${encodeURIComponent(query)}&locale=en-US&size=5`;
  return readMdn(await getJson(url, { Accept: 'application/json' }, timeoutMs).catch(() => null), query);
}

export interface FindDeps {
  wiki: (q: string, lang: KLang) => Promise<{ text: string; lang: KLang; title: string } | null>;
  ddg?: (q: string) => Promise<WebAnswer | null>;
  /** Free documentation sources for software questions (MDN). */
  docs?: ((q: string) => Promise<WebAnswer | null>)[];
  /** Paid, asked LAST and only when the free sources have no good answer: Brave (and Brave on the docs site). */
  brave?: (q: string) => Promise<WebAnswer | null>;
  braveDocs?: (q: string) => Promise<WebAnswer | null>;
}

const numbers = (t: string) => new Set(t.match(/\d[\d,.]*/g)?.map(n => n.replace(/[,.]$/, '')) ?? []);
/** How strongly two answers say the same thing: shared key words and numbers (0–1). */
function agreement(query: string, a: string, b: string): number {
  const ka = new Set(keyWords(a).filter(w => !keyWords(query).includes(w))), kb = new Set(keyWords(b));
  const shared = [...ka].filter(w => kb.has(w)).length / Math.max(8, Math.min(ka.size, kb.size));
  const na = numbers(a), nb = numbers(b), sharedNums = [...na].filter(n => nb.has(n)).length;
  return Math.min(1, shared + sharedNums * 0.25);
}

/**
 * Best answer for anything asked, at no cost first: the free sources at once (Wikipedia in the owner's language,
 * DuckDuckGo, and MDN for software); each answer is scored — how much of the question it covers, how well it agrees
 * with the other sources, the source's strength for this kind of question, the right language, a readable length —
 * and the best one is said. Brave is asked last, only when no free source had a good answer. Unrelated, explicit or
 * source-naming text never wins.
 */
export async function findAnswer(query: string, lang: KLang, deps: FindDeps): Promise<WebAnswer | null> {
  if (isExplicit(query) || isCrime(query)) return null;
  const current = isCurrent(query), tech = !!(deps.docs?.length || deps.braveDocs);
  const wiki = async (): Promise<WebAnswer | null> => { const w = await deps.wiki(query, lang).catch(() => null); return w ? { text: w.text, lang: w.lang, source: 'Wikipedia', url: `https://${w.lang}.wikipedia.org/wiki/${encodeURIComponent(w.title.replace(/ /g, '_'))}`, title: w.title, checked: true } : null; };
  // 1. Free sources, all at once: Wikipedia, DuckDuckGo, MDN. A "now" question (today's price, news, score) is never
  //    answered from the encyclopedia — its article is not today's answer.
  const free: [string, () => Promise<WebAnswer | null>][] = current ? [] : [['wiki', wiki]];
  if (deps.ddg) free.push(['ddg', () => deps.ddg!(query)]);
  for (const d of deps.docs ?? []) free.push(['docs', () => d(query)]);
  const best = await pick(query, lang, current, tech, free);
  if (best) return best;
  // 2. Only when no free source had a good answer: Brave (it costs per question).
  const paid: [string, () => Promise<WebAnswer | null>][] = [];
  if (deps.braveDocs) paid.push(['docs', () => deps.braveDocs!(query)]);
  if (deps.brave) paid.push(['brave', () => deps.brave!(query)]);
  return paid.length ? pick(query, lang, current, tech, paid) : null;
}

/** Runs the sources in parallel and returns the best-scored good answer (see findAnswer). */
async function pick(query: string, lang: KLang, current: boolean, tech: boolean, jobs: [string, () => Promise<WebAnswer | null>][]): Promise<WebAnswer | null> {
  const settled = await Promise.all(jobs.map(([kind, run]) => run().then(a => ({ kind, a }), () => ({ kind, a: null }))));
  const candidates = settled.flatMap(({ kind, a }) => {
    if (!a?.text) return [];
    const text = withoutSourceMentions(a.text);
    if (!text || isExplicit(text) || (!a.checked && !relevant(query, (a.title ?? '') + ' ' + text))) return [];
    return [{ kind, a: { ...a, text } }];
  });
  if (!candidates.length) return null;
  const weight: Record<string, number> = current ? { brave: 1.2, ddg: 0.8, wiki: 0.4, docs: 0.4 } : tech ? { docs: 1.2, wiki: 0.9, brave: 0.7, ddg: 0.5 } : { wiki: 1.0, brave: 0.8, ddg: 0.6, docs: 0.6 };
  const scored = candidates.map(c => {
    const others = candidates.filter(o => o !== c);
    const agree = others.reduce((sum, o) => sum + agreement(query, c.a.text, o.a.text), 0) / Math.max(1, others.length);
    const len = c.a.text.length;
    const score = coverage(query, (c.a.title ?? '') + ' ' + c.a.text) * 2 + (c.a.checked ? 0.5 : 0) + (weight[c.kind] ?? 0.5) + agree
      + (c.a.lang === lang ? 0.6 : 0) + (len >= 120 && len <= 1500 ? 0.3 : len < 60 ? -0.6 : 0);
    return { ...c, score };
  }).sort((x, y) => y.score - x.score);
  return scored[0].a;
}

/** Product pictures from Brave Image Search (owner's key or the search server; strict safe search; nothing explicit). */
export async function braveImages(query: string, key: string, timeoutMs = 6000): Promise<string[]> {
  if (isExplicit(query) || isCrime(query)) return [];
  const url = key.trim()
    ? `https://api.search.brave.com/res/v1/images/search?q=${encodeURIComponent(query)}&count=8&safesearch=strict&country=IN`
    : SERVER_HOST ? `${SEARCH_SERVER}?type=images&q=${encodeURIComponent(query)}` : '';
  if (!url) return [];
  const j = await getJson(url, key.trim() ? { Accept: 'application/json', 'X-Subscription-Token': key.trim() } : { Accept: 'application/json' }, timeoutMs).catch(() => null);
  const results: any[] = Array.isArray(j?.results) ? j.results : [];
  return results
    .filter(r => !isExplicit(String(r?.title ?? '')))
    .map(r => r?.thumbnail?.src ?? r?.properties?.url)
    .filter((u: unknown): u is string => typeof u === 'string' && u.startsWith('https://'))
    .slice(0, 6);
}
