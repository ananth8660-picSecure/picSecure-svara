import { normalize } from './patterns.js';

/**
 * Sound-alike matching for speech. Speech engines often write the same words differently: "who founded you" heard by a
 * Telugu recogniser comes out as "హూ ఫౌండెడ్ యు", "time entha aindi" as "టైం ఎంత అయింది", and slow or accented speech
 * drops letters. Each word is reduced to a consonant skeleton in Latin letters (Telugu and Devanagari transliterated),
 * so these spellings meet. Used only when no pattern matches exactly.
 */

const TE: Record<string, string> = {
  'అ': 'a', 'ఆ': 'a', 'ఇ': 'i', 'ఈ': 'i', 'ఉ': 'u', 'ఊ': 'u', 'ఋ': 'r', 'ఎ': 'e', 'ఏ': 'e', 'ఐ': 'ai', 'ఒ': 'o', 'ఓ': 'o', 'ఔ': 'au',
  'క': 'k', 'ఖ': 'k', 'గ': 'g', 'ఘ': 'g', 'ఙ': 'n', 'చ': 'ch', 'ఛ': 'ch', 'జ': 'j', 'ఝ': 'j', 'ఞ': 'n', 'ట': 't', 'ఠ': 't', 'డ': 'd', 'ఢ': 'd', 'ణ': 'n',
  'త': 't', 'థ': 't', 'ద': 'd', 'ధ': 'd', 'న': 'n', 'ప': 'p', 'ఫ': 'f', 'బ': 'b', 'భ': 'b', 'మ': 'm', 'య': 'y', 'ర': 'r', 'ఱ': 'r', 'ల': 'l', 'ళ': 'l',
  'వ': 'v', 'శ': 's', 'ష': 's', 'స': 's', 'హ': 'h',
  'ా': 'a', 'ి': 'i', 'ీ': 'i', 'ు': 'u', 'ూ': 'u', 'ృ': 'r', 'ె': 'e', 'ే': 'e', 'ై': 'ai', 'ొ': 'o', 'ో': 'o', 'ౌ': 'au', 'ం': 'n', 'ఁ': 'n', 'ః': 'h', '్': ''
};
const HI: Record<string, string> = {
  'अ': 'a', 'आ': 'a', 'इ': 'i', 'ई': 'i', 'उ': 'u', 'ऊ': 'u', 'ऋ': 'r', 'ए': 'e', 'ऐ': 'ai', 'ओ': 'o', 'औ': 'au', 'ऑ': 'o',
  'क': 'k', 'ख': 'k', 'ग': 'g', 'घ': 'g', 'ङ': 'n', 'च': 'ch', 'छ': 'ch', 'ज': 'j', 'झ': 'j', 'ञ': 'n', 'ट': 't', 'ठ': 't', 'ड': 'd', 'ढ': 'd', 'ण': 'n',
  'त': 't', 'थ': 't', 'द': 'd', 'ध': 'd', 'न': 'n', 'प': 'p', 'फ': 'f', 'ब': 'b', 'भ': 'b', 'म': 'm', 'य': 'y', 'र': 'r', 'ल': 'l', 'व': 'v',
  'श': 's', 'ष': 's', 'स': 's', 'ह': 'h', 'ज़': 'j', 'फ़': 'f', 'ड़': 'd', 'ढ़': 'd', 'क़': 'k', 'ख़': 'k', 'ग़': 'g',
  'ा': 'a', 'ि': 'i', 'ी': 'i', 'ु': 'u', 'ू': 'u', 'ृ': 'r', 'े': 'e', 'ै': 'ai', 'ो': 'o', 'ौ': 'au', 'ॉ': 'o', 'ं': 'n', 'ँ': 'n', 'ः': 'h', '्': '', '़': ''
};

/** Telugu / Devanagari → rough Latin; Latin passes through. */
export function toLatin(text: string): string {
  let out = '';
  for (const ch of text.normalize('NFC')) out += TE[ch] ?? HI[ch] ?? ch;
  return out;
}

function consonants(word: string): string {
  return toLatin(word).replace(/[^A-Za-z0-9]/g, '').toLowerCase()
    .replace(/ch/g, 'C').replace(/ph/g, 'f').replace(/ck/g, 'k').replace(/q/g, 'k').replace(/x/g, 'ks').replace(/z/g, 'j').replace(/c(?=[eiy])/g, 's').replace(/c/g, 'k').replace(/C/g, 'c')
    .replace(/m/g, 'n').replace(/[hwvy]/g, '');
}

/** Short words keep their vowel shape: "how"/"హౌ" → "a", "are"/"ఆర్" → "ar", "hello"/"హలో" → "al". For phrases with too few consonants. */
export function shortKey(word: string): string {
  if (/^\d+$/.test(word)) return word;
  const w = consonants(word).replace(/[aeiou]+/g, 'a').replace(/(.)\1+/g, '$1');
  return w.length > 1 ? w.replace(/a$/, '') : w;
}

/** Consonant skeleton of one word: "founded" / "ఫౌండెడ్" → "fnd", "time" / "టైం" → "tn", "entha" / "ఎంత" → "nt". */
export function soundKey(word: string): string {
  let w = toLatin(word).replace(/[^A-Za-z0-9]/g, '').toLowerCase();
  if (/^\d+$/.test(w)) return w;
  w = w.replace(/ch/g, 'C').replace(/ph/g, 'f').replace(/ck/g, 'k').replace(/q/g, 'k').replace(/x/g, 'ks').replace(/z/g, 'j').replace(/c(?=[eiy])/g, 's').replace(/c/g, 'k').replace(/C/g, 'c')
    .replace(/m/g, 'n').replace(/[hwvy]/g, '').replace(/[aeiou]/g, '').replace(/(.)\1+/g, '$1');
  return w;
}

function editDistance(a: string, b: string): number {
  const prev = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    let diag = prev[0]; prev[0] = i;
    for (let j = 1; j <= b.length; j++) { const tmp = prev[j]; prev[j] = Math.min(prev[j] + 1, prev[j - 1] + 1, diag + (a[i - 1] === b[j - 1] ? 0 : 1)); diag = tmp; }
  }
  return prev[b.length];
}

const near = (a: string, b: string) => a === b || (a.length >= 4 && b.length >= 4 && editDistance(a, b) <= 1);
const weight = (k: string) => Math.min(k.length, 4);

export interface SoundForm { keys: string[]; short: string; total: number }

export function soundForm(text: string): SoundForm {
  const words = normalize(text).split(' ').filter(Boolean);
  const keys = words.map(soundKey);
  return { keys, short: words.map(shortKey).join(' '), total: keys.reduce((s, k) => s + k.length, 0) };
}

/**
 * Weighted F1 over words that sound alike, 0..1. Short skeletons ("hi", "who") never decide a match on their own:
 * a form needs at least 3 consonants of evidence.
 */
export function soundScore(said: SoundForm, pattern: SoundForm): number {
  // Few consonants ("how are you", "hi"): only an exact vowel-shape match counts.
  if (pattern.total < 3) return pattern.keys.length >= 1 && said.short === pattern.short && pattern.short.replace(/ /g, '').length >= 2 ? 1 : 0;
  if ( !said.keys.length || said.keys.length > pattern.keys.length + 3) return 0;
  const used = new Array(said.keys.length).fill(false);
  let matched = 0, patternW = 0;
  for (const k of pattern.keys) {
    const w = weight(k); patternW += w;
    const i = said.keys.findIndex((s, idx) => !used[idx] && near(s, k));
    if (i >= 0) { used[i] = true; matched += w; }
  }
  const saidW = said.keys.reduce((s, k) => s + weight(k), 0);
  const saidMatched = said.keys.reduce((s, k, i) => s + (used[i] ? weight(k) : 0), 0);
  const recall = matched / patternW, precision = saidMatched / saidW;
  return recall + precision ? (2 * recall * precision) / (recall + precision) : 0;
}

/** Every literal sentence a slot-free pattern can produce: "[the] time [now]" → "time", "the time", "time now", … (capped). */
export function expandPattern(source: string, cap = 48): string[] | null {
  if (source.includes('{')) return null;
  let out = [''];
  const re = /\(([^)]*)\)|\[([^\]]*)\]|([^\s([]+)/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(source))) {
    const opts = m[1] !== undefined ? m[1].split('|') : m[2] !== undefined ? ['', ...m[2].split('|')] : [m[3]];
    const next: string[] = [];
    for (const o of out) for (const p of opts) { next.push((o + ' ' + p).trim()); if (next.length >= cap) break; }
    out = next;
  }
  return out.filter(Boolean);
}
