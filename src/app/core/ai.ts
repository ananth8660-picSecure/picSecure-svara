import { Capacitor, CapacitorHttp } from '@capacitor/core';
import { AI_SERVER } from './ai-config';

interface DesktopBridge { invoke(method: string, options?: object): Promise<any> }
const desktop = (): DesktopBridge | undefined => (globalThis as { svaraDesktop?: DesktopBridge }).svaraDesktop;

/**
 * "Ask anything" like ChatGPT: the question goes to Svara's own free server (cloud/svara-ask: Wikipedia, DuckDuckGo
 * and, for current / local questions, web search reading several websites; Gemini free tier writes one answer in
 * Telugu / Hindi / English; answers kept in its SQL store for everybody). Keys stay on the server, never in the app.
 * Not configured or offline → null, and Svara uses its free sources as before.
 */
export interface AiAnswer { spoken: string; detail: string }
export const hasAi = () => !!AI_SERVER;
/** Questions where the town matters (today, prices, weather, timings, "near me"): only these carry it. */
const LOCAL = /\b(today|now|tonight|tomorrow|current|latest|price|rate|weather|rain|temperature|news|panchang\w*|tithi|rahu ?kalam|muhurtham|muhurat|sunrise|sunset|timings?|near|nearby|here|ikkada|ekkada|show ?times?|traffic|gold|petrol)\b|ఈరోజు|ఇప్పుడు|రేపు|ధర|వాతావరణం|వర్షం|పంచాంగం|తిథి|రాహుకాలం|ముహూర్తం|ఇక్కడ|దగ్గర|आज|अभी|कल|भाव|कीमत|मौसम|बारिश|पंचांग|तिथि|राहुकाल|मुहूर्त|यहाँ|पास/iu;


// --- Same as the answer server (cloud/svara-ask/src/core.js; kept identical by scripts/test-v875-answers.mjs) ---
/** Reply language: asked for ("Telugulo cheppu"), else Telugu / Hindi written in English letters → that language. */
export function answerLang(q: string, lang: 'en' | 'te' | 'hi'): 'en' | 'te' | 'hi' {
  const t = String(q ?? '').toLowerCase();
  if (/\b(?:telugu ?lo|telugulo|in telugu|telugu mein|telugu me)\b|తెలుగులో/u.test(t)) return 'te';
  if (/\b(?:hindi ?lo|hindilo|in hindi|hindi mein|hindi me)\b|हिंदी में|हिन्दी में|హిందీలో/u.test(t)) return 'hi';
  if (/\b(?:english ?lo|englishlo|in english|english mein|english me)\b|ఇంగ్లీష్‌?లో|अंग्रेज़ी में|अंग्रेजी में/u.test(t)) return 'en';
  if (lang !== 'en') return lang;
  const te = (t.match(/\b(?:gurinchi|gurunchi|cheppu|chepu|cheppandi|chepandi|enti|emiti|ante|eppudu|epudu|ekkada|evaru|entha|enta|ela|undi|unnayi|ledu|kavali|nundi|ki|lo|ni|naku|naaku|cheyi|cheyyi|chey|cheyaku|ayindi|avutundi|vachindi|emaina)\b/g) || []).length;
  const hi = (t.match(/\b(?:kya|hai|hain|kab|kaise|kaun|kahan|kitna|kitni|batao|bataiye|mein|ka|ki|ke|se|ko|chahiye|kijiye|karo|tha|thi|bana|bani|hua|hui|raha|rahi|mujhe|aap|tum|kitne|kyun|kyon)\b/g) || []).length;
  return te >= 2 && te >= hi ? 'te' : hi >= 2 ? 'hi' : 'en';
}

/** A follow-up that needs the question before it ("Telugulo cheppu", "inka cheppu", "adi ekkada"). */
export const FOLLOW_UP = /^(?:\S+\s*){1,3}$|\b(?:telugu ?lo|telugulo|in telugu|hindi ?lo|in hindi|english ?lo|in english|inka|inkaa|mari|also|what about|how about|adi|adhi|ade|daani|dani|danni|vaallu|vallu|it|its|that|this|those|they|he|she|him|her|uska|uski|iska|iski|woh|wahi|same|previous|above|more|details|elaborate|akkada|akkade|there|wahan|waha|aa ooru|aa place)\b|తెలుగులో|ఇంకా|అది|దాని|ఆయన|ఆమె|అక్కడ|वह|उसका|उसकी|इसका|वहाँ|वहां|और बताओ|हिंदी में/iu;

/** One earlier question and Svara's short answer, for the conversation memory (the last 4 go with each question). */
export interface PrevTurn { q: string; a: string }

export async function askAi(q: string, lang: 'en' | 'te' | 'hi', city?: string, timeoutMs = 30000, history: PrevTurn[] = []): Promise<AiAnswer | 'blocked' | null> {
  if (!AI_SERVER || !q.trim() || (typeof navigator !== 'undefined' && navigator.onLine === false)) return null;
  // POST: the question, the reply language, the town only when it matters, and the conversation so far (words only).
  const body = { q: q.slice(0, 500), lang, ...(city && LOCAL.test(q) ? { city } : {}), ...(history.length ? { history: history.slice(-4).map(h => ({ q: h.q.slice(0, 300), a: h.a.slice(0, 500) })) } : {}) };
  let j: any = null;
  try {
    if (Capacitor.getPlatform() === 'android') {
      const r = await CapacitorHttp.post({ url: AI_SERVER, headers: { Accept: 'application/json', 'Content-Type': 'application/json' }, data: body, connectTimeout: timeoutMs, readTimeout: timeoutMs, responseType: 'json' });
      j = r.status >= 200 && r.status < 300 ? (typeof r.data === 'string' ? JSON.parse(r.data) : r.data) : null;
    } else if (desktop()) {
      j = await desktop()!.invoke('webPost', { url: AI_SERVER, body: JSON.stringify(body), headers: { Accept: 'application/json', 'Content-Type': 'application/json' }, timeoutMs }).catch(() => null)
        ?? await desktop()!.invoke('webGet', { url: `${AI_SERVER}?q=${encodeURIComponent(body.q)}&lang=${lang}`, headers: { Accept: 'application/json' }, timeoutMs });
    } else {
      const ctrl = new AbortController(); const timer = setTimeout(() => ctrl.abort(), timeoutMs);
      try { const res = await fetch(AI_SERVER, { method: 'POST', headers: { Accept: 'application/json', 'Content-Type': 'application/json' }, body: JSON.stringify(body), signal: ctrl.signal, credentials: 'omit', referrerPolicy: 'no-referrer' }); j = res.ok ? await res.json() : null; }
      finally { clearTimeout(timer); }
    }
  } catch { return null; }
  if (j?.blocked) return 'blocked';
  const spoken = typeof j?.spoken === 'string' ? j.spoken.trim() : '', detail = typeof j?.detail === 'string' ? j.detail.trim() : '';
  return spoken || detail ? { spoken: spoken || plainText(detail).slice(0, 400), detail: detail || spoken } : null;
}

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const inline = (s: string) => esc(s).replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>').replace(/(^|[^*])\*(?!\s)(.+?)\*(?!\*)/g, '$1<em>$2</em>');

/** Small, safe Markdown → HTML (headings, bold, lists, tables, paragraphs). Everything is escaped first. */
export function markdownHtml(md: string): string {
  const lines = md.replace(/\r/g, '').split('\n');
  const out: string[] = [];
  let list: 'ul' | 'ol' | null = null;
  const close = () => { if (list) { out.push(`</${list}>`); list = null; } };
  for (let i = 0; i < lines.length; i++) {
    const l = lines[i].trim();
    if (!l) { close(); continue; }
    const h = l.match(/^(#{1,4})\s+(.+)$/);
    if (h) { close(); out.push(`<h${Math.min(4, h[1].length + 2)}>${inline(h[2])}</h${Math.min(4, h[1].length + 2)}>`); continue; }
    if (/^\|.*\|$/.test(l) && /^\|?\s*:?-{2,}/.test(lines[i + 1]?.trim() ?? '')) {
      close();
      const cells = (row: string) => row.replace(/^\||\|$/g, '').split('|').map(c => inline(c.trim()));
      const head = cells(l); i++;
      const rows: string[][] = [];
      while (i + 1 < lines.length && /^\|.*\|$/.test(lines[i + 1].trim())) { rows.push(cells(lines[++i].trim())); }
      out.push(`<div class="md-table"><table><thead><tr>${head.map(c => `<th>${c}</th>`).join('')}</tr></thead><tbody>${rows.map(r => `<tr>${r.map(c => `<td>${c}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`);
      continue;
    }
    const ul = l.match(/^[-*•]\s+(.+)$/), ol = l.match(/^\d+[.)]\s+(.+)$/);
    if (ul || ol) { const kind = ul ? 'ul' : 'ol'; if (list !== kind) { close(); out.push(`<${kind}>`); list = kind; } out.push(`<li>${inline((ul ?? ol)![1])}</li>`); continue; }
    close(); out.push(`<p>${inline(l)}</p>`);
  }
  close();
  return out.join('');
}

/** Markdown → plain sentences (for speaking and the small card). */
export function plainText(md: string): string {
  return md.replace(/^#{1,4}\s+/gm, '').replace(/^\|?\s*:?-{2,}.*$/gm, '').replace(/\|/g, ' ').replace(/\*\*|__|`/g, '').replace(/^[-*•]\s+/gm, '').replace(/\s+/g, ' ').trim();
}

/** Does this reply carry Markdown structure (so the bubble renders it)? */
export const isMarkdown = (s: string) => /(^|\n)(#{1,4}\s|\|.*\|\s*\n\|?\s*:?-{2,}|[-*•]\s|\d+[.)]\s)|\*\*[^*]+\*\*/.test(s);
