/**
 * General questions ("who is APJ Abdul Kalam", "what is photosynthesis", "Hyderabad ante enti", "ताजमहल क्या है")
 * answered from Wikipedia when the device is online and the owner allows it (Settings → Online answers).
 * Only the topic words go to Wikipedia over HTTPS — no account, no voice, no history. Telugu/Hindi questions are looked
 * up on Telugu/Hindi Wikipedia first, then English.
 */
import { isExplicit, relevant, withoutSourceMentions } from './answer-guard';
import { skeleton } from './geo';

export type KLang = 'en' | 'te' | 'hi';

const FRAMES: RegExp[] = [
  // English
  /^(?:can you |please )?(?:tell me |say )?(?:what|who|where|which|when) (?:is|are|was|were)(?: the| a| an)? (.+)$/i,
  /^(?:what's|whats|who's|whos|where's|wheres)(?: the| a| an)? (.+)$/i,
  /^(?:tell me|teach me|explain|say something|give me information) (?:about|on) (?:the )?(.+)$/i,
  /^(?:define|explain|describe)(?: the| a| an)? (.+)$/i,
  /^(?:meaning of|definition of|information about|info about|facts about|details of) (?:the )?(.+)$/i,
  /^(?:do you know|you know) (?:about |who |what )?(?:is )?(?:the )?(.+)$/i,
  // Telugu (script and romanised)
  /^(.+?)\s*(?:అంటే|అనగా)\s*(?:ఏమిటి|ఏంటి|ఎవరు|ఏమి)$/u,
  /^(.+?)\s*(?:ఎవరు|ఏమిటి|ఎక్కడ ఉంది|ఎక్కడ)$/u,
  /^(.+?)\s*(?:గురించి)\s*(?:చెప్పు|చెప్పండి|చెప్పగలవా|తెలుసా)$/u,
  /^(.+?)\s+(?:ante|antey)\s+(?:enti|emiti|evaru|emi)$/i,
  /^(.+?)\s+(?:gurinchi|guruchi)\s+(?:cheppu|cheppandi|chepu|telusa)$/i,
  /^(.+?)\s+(?:evaru|ekkada undi)$/i,
  // Hindi (script and romanised)
  /^(.+?)\s*(?:क्या|कौन|कहाँ|कहां)\s*(?:है|हैं|था|थे|थी)$/u,
  /^(.+?)\s*(?:के बारे में|की जानकारी)\s*(?:बताओ|बताइए|बताएँ|बताएं|दो)$/u,
  /^(.+?)\s+(?:kya|kaun|kahan)\s+(?:hai|hain|tha|the|thi)$/i,
  /^(.+?)\s+(?:ke bare me|ke baare mein|ke baare me)\s+(?:batao|bataiye|bataao)$/i
];

/** The subject of a general question, or null when the sentence isn't one. */
export function topicOf(question: string): string | null {
  const q = question.trim().replace(/[?？!।.]+$/u, '').replace(/^(?:hey |hi |ok )?(?:svara|swara)[, ]+/i, '').trim();
  for (const re of FRAMES) {
    const m = q.match(re);
    const topic = m?.[1]?.trim().replace(/^(?:the|a|an)\s+/i, '');
    if (topic && topic.length >= 2 && topic.length <= 80 && !/^(?:you|your name|this|that|it|time|the time|date|today|my )/i.test(topic)) return topic;
  }
  return null;
}

/** What to search for: the subject of a framed question, else the whole question minus wake words and politeness. */
export function queryOf(question: string): string | null {
  const framed = topicOf(question);
  if (framed) return framed;
  const q = question.trim().replace(/[?？!।.]+$/u, '')
    .replace(/^(?:hey |hi |ok )?(?:svara|swara)[, ]+/i, '')
    .replace(/^(?:please |can you |could you |tell me |do you know )+/i, '')
    .replace(/\s+(?:please|pls|cheppu|cheppandi|batao|bataiye|చెప్పు|చెప్పండి|बताओ|बताइए)$/iu, '').trim();
  const words = q.split(/\s+/).filter(Boolean);
  if (!/\p{L}{2,}/u.test(q) || words.length > 16 || q.length > 120) return null;
  // A bare word or two ("hello", "Ramayana") is not a question: Svara asks what they want to know (bareSubject).
  if (words.length <= 2) return null;
  return q;
}

/** The word(s) of an unframed one- or two-word input ("Ramayana", "gold rate"), so Svara can ask instead of guessing. */
export function bareSubject(question: string): string | null {
  if (topicOf(question)) return null;
  const q = question.trim().replace(/[?？!।.]+$/u, '').replace(/^(?:hey |hi |ok )?(?:svara|swara)[, ]+/i, '').trim();
  const words = q.split(/\s+/).filter(Boolean);
  return words.length >= 1 && words.length <= 2 && /\p{L}{2,}/u.test(q) && q.length <= 40 ? q : null;
}

interface WikiPage { title: string; extract?: string; index?: number; langlinks?: { lang: string; '*': string }[]; coordinates?: { lat: number; lon: number }[] }

const API = (host: KLang, props = 'extracts') => `https://${host}.wikipedia.org/w/api.php?action=query&format=json&origin=*&redirects=1&prop=${props}&exintro=1&explaintext=1`;

function clean(extract: string | undefined): string | null {
  const text = (extract ?? '')
    .replace(/\s*\([^()]*\)/g, '').replace(/\s*\([^()]*\)/g, '')   // pronunciations, dates in brackets (nested once)
    .replace(/\s*\[[^\]]*\]/g, '')
    .replace(/\s+/g, ' ').trim();
  if (!text || /may refer to:?$|refers? to:?$|ఈ క్రింది వాటిని సూచించవచ్చు|का उल्लेख हो सकता है/i.test(text)) return null;
  if (text.length <= 1500) return withoutSourceMentions(text);
  // Whole sentences only, up to ~1500 characters, so it reads naturally aloud.
  const cut = text.slice(0, 1500), end = Math.max(cut.lastIndexOf('. '), cut.lastIndexOf('। '));
  return withoutSourceMentions(end > 200 ? cut.slice(0, end + 1) : cut.slice(0, cut.lastIndexOf(' ')) + '…');
}

async function getJson(url: string, signal: AbortSignal): Promise<{ query?: { pages?: Record<string, WikiPage> } } | null> {
  const res = await fetch(url, { signal, credentials: 'omit', referrerPolicy: 'no-referrer' });
  return res.ok ? res.json() : null;
}

/**
 * Best article for the query: the top few search hits, in Wikipedia's order, and the first one that is really about
 * the question (relevant()) — never an unrelated article. Its intro, and its title in `other` if asked.
 */
async function search(host: KLang, query: string, signal: AbortSignal, other?: KLang): Promise<{ title: string; text: string | null; link?: string } | null> {
  const url = API(host, other ? 'extracts%7Clanglinks' : 'extracts') + `&generator=search&gsrlimit=3&exlimit=3&gsrsearch=${encodeURIComponent(query)}` + (other ? `&lllang=${other}&lllimit=max` : '');
  const pages = Object.values((await getJson(url, signal))?.query?.pages ?? {}).sort((a, b) => (a.index ?? 0) - (b.index ?? 0));
  for (const page of pages) {
    const text = clean(page.extract);
    if (!text || !relevant(query, page.title + ' ' + text) || isExplicit(page.title + ' ' + text)) continue;
    return { title: page.title, text, link: page.langlinks?.[0]?.['*'] };
  }
  return null;
}

async function byTitle(host: KLang, title: string, signal: AbortSignal): Promise<string | null> {
  const page = Object.values((await getJson(API(host) + `&titles=${encodeURIComponent(title)}`, signal))?.query?.pages ?? {})[0];
  const text = clean(page?.extract);
  return text && !isExplicit(text) ? text : null;
}

/**
 * Answer from Wikipedia in the owner's language when that article exists: a Telugu/Hindi question searches that
 * Wikipedia; an English-script question with Telugu/Hindi chosen finds the English article, then its Telugu/Hindi
 * version. Null when offline, nothing found or slow. Never throws.
 */
export async function lookUp(query: string, lang: KLang, timeoutMs = 8000): Promise<{ text: string; lang: KLang; title: string } | null> {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return null;
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const script: KLang | null = /[ఀ-౿]/.test(query) ? 'te' : /[ऀ-ॿ]/.test(query) ? 'hi' : null;
    if (script) {
      const hit = await search(script, query, ctrl.signal).catch(() => null);
      if (hit?.text) return { text: hit.text, lang: script, title: hit.title };
    }
    const want = script ?? lang;
    const en = await search('en', query, ctrl.signal, want !== 'en' ? want : undefined).catch(() => null);
    if (!en) return null;
    if (want !== 'en' && en.link) {
      const local = await byTitle(want, en.link, ctrl.signal).catch(() => null);
      if (local) return { text: local, lang: want, title: en.link };
    }
    return en.text ? { text: en.text, lang: 'en', title: en.title } : null;
  } finally { clearTimeout(timer); }
}

/**
 * Intro of one exact article (software terms: "Angular (web framework)", never "Angular momentum"), in the chosen
 * language when that article exists there, else English. Null when offline or slow. Never throws.
 */
export async function lookUpTitle(title: string, lang: KLang, timeoutMs = 8000): Promise<{ text: string; lang: KLang; title: string } | null> {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return null;
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const url = API('en', lang !== 'en' ? 'extracts%7Clanglinks' : 'extracts') + `&titles=${encodeURIComponent(title)}` + (lang !== 'en' ? `&lllang=${lang}` : '');
    const page = Object.values((await getJson(url, ctrl.signal).catch(() => null))?.query?.pages ?? {})[0];
    if (!page) return null;
    const link = page.langlinks?.[0]?.['*'];
    if (lang !== 'en' && link) {
      const local = await byTitle(lang, link, ctrl.signal).catch(() => null);
      if (local) return { text: local, lang, title: link };
    }
    const text = clean(page.extract);
    return text && !isExplicit(text) ? { text, lang: 'en', title: page.title } : null;
  } finally { clearTimeout(timer); }
}

const IN_INDIA = (lat: number, lng: number) => lat >= 6 && lat <= 37.6 && lng >= 68 && lng <= 97.5;
/**
 * Any village or town in India that is not in the built-in list: its coordinates from its encyclopedia article
 * (English, Telugu and Hindi editions have articles for most villages). Only a place in India whose article title
 * sounds like what was said is accepted. Null when offline or not found. Never throws.
 */
export async function placeFromWiki(name: string, timeoutMs = 7000): Promise<{ name: string; lat: number; lng: number } | null> {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return null;
  const script: KLang | null = /[ఀ-౿]/.test(name) ? 'te' : /[ऀ-ॿ]/.test(name) ? 'hi' : null;
  const hosts: KLang[] = script ? [script, 'en'] : ['en', 'te', 'hi'];
  const want = skeleton(name);
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    for (const host of hosts) {
      const url = `https://${host}.wikipedia.org/w/api.php?action=query&format=json&origin=*&redirects=1&prop=coordinates&colimit=max&generator=search&gsrlimit=6&gsrsearch=${encodeURIComponent(name + (host === 'en' && !script ? ' India' : ''))}`;
      const pages = Object.values((await getJson(url, ctrl.signal).catch(() => null))?.query?.pages ?? {}).sort((a, b) => (a.index ?? 0) - (b.index ?? 0));
      for (const p of pages) {
        const c = p.coordinates?.[0];
        const head = p.title.split(/[,(]/)[0].trim();
        if (c && IN_INDIA(c.lat, c.lon) && want && skeleton(head) === want) return { name: head, lat: c.lat, lng: c.lon };
      }
    }
    return null;
  } finally { clearTimeout(timer); }
}

/**
 * The main railway station of a town or city (its encyclopedia article, e.g. "Guntur Junction railway station"),
 * within 40 km of the place. Null when offline or when the place has no station article. Never throws.
 */
export async function mainStation(place: { name: string; lat: number; lng: number }, timeoutMs = 6000): Promise<string | null> {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return null;
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const url = `https://en.wikipedia.org/w/api.php?action=query&format=json&origin=*&redirects=1&prop=coordinates&colimit=max&generator=search&gsrlimit=8&gsrsearch=${encodeURIComponent(place.name + ' railway station')}`;
    const pages = Object.values((await getJson(url, ctrl.signal).catch(() => null))?.query?.pages ?? {}).sort((a, b) => (a.index ?? 0) - (b.index ?? 0));
    const first = skeleton(place.name.split(' ')[0]);
    for (const p of pages) {
      const c = p.coordinates?.[0];
      if (!c || !/railway station|junction|terminus|terminal/i.test(p.title)) continue;
      const near = Math.hypot((c.lat - place.lat) * 111, (c.lon - place.lng) * 111 * Math.cos(place.lat * Math.PI / 180)) <= 40;
      if (near && skeleton(p.title.split(' ')[0]) === first) return p.title.replace(/\s+railway station$/i, '');
    }
    return null;
  } finally { clearTimeout(timer); }
}
