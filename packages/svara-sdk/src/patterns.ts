import type { Lang } from './types.js';

const WAKE = /^(?:(?:hey|hi|ok|okay)\s+)?(?:svara|swara|svaraa)\s+|^(?:హే|హాయ్)?\s*స్వరా?\s+|^(?:हे|हाय)?\s*स्वरा?\s+/u;
// Politeness and casual address at the end (“ela unnav ra”, “kaise ho bhai”, “time cheppandi please”).
const FILLER_END = /\s+(?:please|pls|ప్లీజ్|प्लीज़?|कृपया|ra|raa|andi|bhai|yaar|yar|ji|re|bro|dude|రా|అండి|భాయ్|यार|भाई|जी)$/u;
const FILLER_START = /^(?:please|pls|ప్లీజ్|प्लीज़?|कृपया)\s+/u;

/** Lower-case, Unicode-normalise, drop punctuation (keeping Indic vowel signs), remove the wake phrase and politeness filler. */
export function normalize(input: string): string {
  let s = spokenMath(input.normalize('NFKC').toLowerCase())
    .replace(/[‘’‛′`']/g, '')
    .replace(/[^\p{L}\p{M}\p{N}\s]+/gu, ' ')
    .replace(/\s+/g, ' ').trim();
  for (let i = 0; i < 2; i++) s = s.replace(WAKE, '').replace(FILLER_START, '').replace(FILLER_END, '').trim();
  return s;
}

/** Keep typed arithmetic meaningful after punctuation is dropped: "2.5", "1,000", "3+4", "12%", "8/2", "6 - 2", "2^3". */
function spokenMath(s: string): string {
  return s
    .replace(/(\d),(?=\d{2,3}\b)/g, '$1')
    .replace(/(\d)\.(\d)/g, '$1 point $2')
    .replace(/(\d)\s*%/g, '$1 percent ')
    .replace(/(\d)\s*\+\s*(?=\d)/g, '$1 plus ')
    .replace(/(\d)\s*[×*]\s*(?=\d)/g, '$1 times ')
    .replace(/(\d)\s*[÷/]\s*(?=\d)/g, '$1 divided by ')
    .replace(/(\d)\s*\^\s*(?=\d)/g, '$1 power ')
    .replace(/(\d)\s+[-−]\s+(?=\d)/g, '$1 minus ')
    .replace(/(^|\s)[-−](?=\d)/g, '$1minus ');
}

/** True when the text is only the wake phrase ("Hey Svara"). */
export function isWakeOnly(input: string): boolean {
  const s = input.normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{M}\p{N}\s]+/gu, ' ').replace(/\s+/g, ' ').trim();
  return /^(?:(?:hey|hi|ok|okay)\s+)?(?:svara|swara|svaraa)$|^(?:హే|హాయ్)?\s*స్వరా?$|^(?:हे|हाय)?\s*स्वरा?$/u.test(s);
}

const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const literal = (s: string) => normalize(s).split(' ').filter(Boolean).map(escape).join('\\s+');

interface Part { re: string; optional: boolean; literalChars: number }

export interface CompiledPattern { lang: Lang; source: string; regex: RegExp; specificity: number; slots: string[] }

/** Compile `send {message} to {name}`, `(read|show) [my] messages` into an anchored regex. Throws on malformed patterns. */
export function compilePattern(source: string, lang: Lang): CompiledPattern {
  const parts: Part[] = [];
  const slots: string[] = [];
  let i = 0;
  const s = source.trim();
  while (i < s.length) {
    const ch = s[i];
    if (/\s/.test(ch)) { i++; continue; }
    if (ch === '{') {
      const end = s.indexOf('}', i);
      if (end < 0) throw new Error(`Unclosed slot in pattern "${source}"`);
      const name = s.slice(i + 1, end).trim();
      if (!/^[A-Za-z_]\w*$/.test(name)) throw new Error(`Invalid slot name "${name}" in "${source}"`);
      if (slots.includes(name)) throw new Error(`Duplicate slot "${name}" in "${source}"`);
      slots.push(name);
      parts.push({ re: `(?<${name}>.+?)`, optional: false, literalChars: 0 });
      i = end + 1; continue;
    }
    if (ch === '(' || ch === '[') {
      const close = ch === '(' ? ')' : ']';
      const end = s.indexOf(close, i);
      if (end < 0) throw new Error(`Unclosed "${ch}" in pattern "${source}"`);
      const inner = s.slice(i + 1, end);
      if (/[{}()[\]]/.test(inner)) throw new Error(`Nested groups are not supported in "${source}"`);
      const options = inner.split('|').map(o => literal(o)).filter(Boolean);
      if (!options.length) throw new Error(`Empty group in "${source}"`);
      const shortest = Math.min(...options.map(o => o.replace(/\\s\+/g, ' ').length));
      parts.push({ re: `(?:${options.join('|')})`, optional: ch === '[', literalChars: ch === '[' ? 0 : shortest });
      i = end + 1; continue;
    }
    let j = i;
    while (j < s.length && !/[\s{([]/.test(s[j])) j++;
    const word = literal(s.slice(i, j));
    if (word) parts.push({ re: word, optional: false, literalChars: word.replace(/\\s\+/g, ' ').length });
    i = j;
  }
  if (!parts.length) throw new Error(`Empty pattern "${source}"`);
  // Optional words before the first required word carry their own trailing space; later ones their leading space.
  let re = '';
  let started = false;
  for (const p of parts) {
    if (p.optional) { re += started ? `(?:\\s+${p.re})?` : `(?:${p.re}\\s+)?`; continue; }
    re += (started ? '\\s+' : '') + p.re;
    started = true;
  }
  return { lang, source, regex: new RegExp(`^${re}$`, 'u'), specificity: parts.reduce((n, p) => n + p.literalChars, 0), slots };
}

export interface PatternMatch { slots: Record<string, string>; specificity: number; slotChars: number }

export function matchPattern(p: CompiledPattern, normalized: string): PatternMatch | null {
  const m = p.regex.exec(normalized);
  if (!m) return null;
  const slots: Record<string, string> = {};
  let slotChars = 0;
  for (const name of p.slots) {
    const v = (m.groups?.[name] ?? '').trim();
    if (!v) return null;
    slots[name] = v;
    slotChars += v.length;
  }
  return { slots, specificity: p.specificity, slotChars };
}
