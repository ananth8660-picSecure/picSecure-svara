/**
 * Telugu / Devanagari → Latin letters, the way names are usually typed in a phone book (రవి → ravi, అమ్మ → amma,
 * श्रीनिवास → shrinivas). The voice recogniser writes Telugu/Hindi in their own script, contacts are mostly in English:
 * this lets "అమ్మకి కాల్ చెయ్యి" find "Amma". Plus a sound key so spellings that sound the same compare equal
 * (Srinu / Sreenu / Shrinu, Lakshmi / Laxmi, Venkatesh / Wenkatesh).
 */
const TE_V: Record<string, string> = { 'అ': 'a', 'ఆ': 'aa', 'ఇ': 'i', 'ఈ': 'ee', 'ఉ': 'u', 'ఊ': 'oo', 'ఋ': 'ru', 'ఎ': 'e', 'ఏ': 'e', 'ఐ': 'ai', 'ఒ': 'o', 'ఓ': 'o', 'ఔ': 'au' };
const TE_S: Record<string, string> = { 'ా': 'aa', 'ి': 'i', 'ీ': 'ee', 'ు': 'u', 'ూ': 'oo', 'ృ': 'ru', 'ె': 'e', 'ే': 'e', 'ై': 'ai', 'ొ': 'o', 'ో': 'o', 'ౌ': 'au' };
const TE_C: Record<string, string> = {
  'క': 'k', 'ఖ': 'kh', 'గ': 'g', 'ఘ': 'gh', 'ఙ': 'n', 'చ': 'ch', 'ఛ': 'chh', 'జ': 'j', 'ఝ': 'jh', 'ఞ': 'n', 'ట': 't', 'ఠ': 'th', 'డ': 'd', 'ఢ': 'dh', 'ణ': 'n',
  'త': 't', 'థ': 'th', 'ద': 'd', 'ధ': 'dh', 'న': 'n', 'ప': 'p', 'ఫ': 'ph', 'బ': 'b', 'భ': 'bh', 'మ': 'm', 'య': 'y', 'ర': 'r', 'ఱ': 'r', 'ల': 'l', 'ళ': 'l',
  'వ': 'v', 'శ': 'sh', 'ష': 'sh', 'స': 's', 'హ': 'h'
};
const HI_V: Record<string, string> = { 'अ': 'a', 'आ': 'aa', 'इ': 'i', 'ई': 'ee', 'उ': 'u', 'ऊ': 'oo', 'ऋ': 'ri', 'ए': 'e', 'ऐ': 'ai', 'ओ': 'o', 'औ': 'au', 'ऑ': 'o' };
const HI_S: Record<string, string> = { 'ा': 'aa', 'ि': 'i', 'ी': 'ee', 'ु': 'u', 'ू': 'oo', 'ृ': 'ri', 'े': 'e', 'ै': 'ai', 'ो': 'o', 'ौ': 'au', 'ॉ': 'o' };
const HI_C: Record<string, string> = {
  'क': 'k', 'ख': 'kh', 'ग': 'g', 'घ': 'gh', 'ङ': 'n', 'च': 'ch', 'छ': 'chh', 'ज': 'j', 'झ': 'jh', 'ञ': 'n', 'ट': 't', 'ठ': 'th', 'ड': 'd', 'ढ': 'dh', 'ण': 'n',
  'त': 't', 'थ': 'th', 'द': 'd', 'ध': 'dh', 'न': 'n', 'प': 'p', 'फ': 'f', 'ब': 'b', 'भ': 'bh', 'म': 'm', 'य': 'y', 'र': 'r', 'ल': 'l', 'व': 'v', 'श': 'sh', 'ष': 'sh',
  'स': 's', 'ह': 'h', 'ज़': 'z', 'फ़': 'f', 'ड़': 'r', 'ढ़': 'rh', 'क़': 'k', 'ख़': 'kh', 'ग़': 'g'
};
const VIRAMA = /[్्]/u, ANUSVARA = /[ంंँ]/u, VISARGA = /[ఃः]/u, NUKTA = '़';

/** Romanises Telugu and Devanagari letters; other characters (Latin, digits) pass through. */
export function romanize(text: string): string {
  let out = '';
  const chars = [...text.normalize('NFC')];
  for (let i = 0; i < chars.length; i++) {
    let ch = chars[i];
    if (chars[i + 1] === NUKTA) { ch += NUKTA; i++; }
    const cons = TE_C[ch] ?? HI_C[ch];
    if (cons !== undefined) {
      const next = chars[i + 1];
      const sign = next ? (TE_S[next] ?? HI_S[next]) : undefined;
      if (sign !== undefined) { out += cons + sign; i++; }
      else if (next && VIRAMA.test(next)) { out += cons; i++; }
      else {
        // Hindi drops the inherent "a" at the end of a word (राम → ram); Telugu keeps it (రామ → rama).
        const hindi = HI_C[ch] !== undefined;
        const wordEnd = !next || /[\s\p{P}]/u.test(next);
        out += cons + (hindi && wordEnd ? '' : 'a');
      }
      continue;
    }
    const v = TE_V[ch] ?? HI_V[ch];
    if (v !== undefined) { out += v; continue; }
    if (ANUSVARA.test(ch)) { out += /[పబమ]|[पबम]/u.test(chars[i + 1] ?? '') ? 'm' : 'n'; continue; }
    if (VISARGA.test(ch)) { out += 'h'; continue; }
    if (TE_S[ch] !== undefined || HI_S[ch] !== undefined || VIRAMA.test(ch)) continue;
    out += ch;
  }
  return out;
}

/** Sound key: Srinu = Sreenu = Shrinu, Laxmi = Lakshmi, Venkat = Wenkat, Kiran = Kirann. */
export function soundKey(text: string): string {
  return romanize(text).toLowerCase()
    .replace(/[^a-z]/g, '')
    .replace(/x/g, 'ks').replace(/q/g, 'k').replace(/ck/g, 'k').replace(/ph/g, 'f').replace(/w/g, 'v').replace(/z/g, 'j')
    .replace(/([kgcjtdpb])h/g, '$1').replace(/sh/g, 's').replace(/chh?/g, 'c')
    .replace(/ee|ii|ie|ea/g, 'i').replace(/oo|uu|ou/g, 'u').replace(/aa/g, 'a').replace(/ai|ay|ei/g, 'e').replace(/au|ow/g, 'o')
    .replace(/y(?=[^aeiou]|$)/g, 'i')
    .replace(/(.)\1+/g, '$1');
}

/** Relationship words people say → what the contact is often saved as. */
const RELATIONS: [RegExp, string[]][] = [
  [/^(?:amma|ammaa|mummy|mumma|mom|mommy|mother|maa|ma|mata|ammi|అమ్మ|माँ|मां|मम्मी|माता)$/u, ['amma', 'mom', 'mummy', 'mother', 'maa', 'ammi']],
  [/^(?:nanna|naana|nannagaru|daddy|dad|papa|pappa|father|baba|abba|నాన్న|నాన్నగారు|पापा|पिताजी|पिता)$/u, ['nanna', 'dad', 'daddy', 'papa', 'father', 'nannagaru']],
  [/^(?:anna|annayya|brother|bro|bhaiya|bhai|అన్న|అన్నయ్య|भैया|भाई)$/u, ['anna', 'annayya', 'brother', 'bhaiya', 'bro']],
  [/^(?:akka|sister|didi|sis|అక్క|दीदी|बहन)$/u, ['akka', 'sister', 'didi']],
  [/^(?:thammudu|tammudu|chinna|younger brother|తమ్ముడు|छोटा भाई)$/u, ['thammudu', 'tammudu']],
  [/^(?:chelli|chellelu|younger sister|చెల్లి|చెల్లెలు|छोटी बहन)$/u, ['chelli', 'chellelu']],
  [/^(?:wife|bharya|bhaarya|bhaarya|bhaaryaa|bangaram|biwi|భార్య|पत्नी|बीवी)$/u, ['wife', 'bharya', 'home']],
  [/^(?:husband|bharta|aayana|bhartha|pati|భర్త|ఆయన|पति)$/u, ['husband', 'bharta', 'home']],
  [/^(?:thatha|tatha|grandpa|grandfather|dada|nana|తాత|दादा|नाना)$/u, ['thatha', 'tatha', 'grandpa', 'dada']],
  [/^(?:ammamma|nanamma|grandma|grandmother|dadi|nani|అమ్మమ్మ|నానమ్మ|दादी|नानी)$/u, ['ammamma', 'nanamma', 'grandma', 'dadi', 'nani']]
];

/** Names to search the phone book for: as heard, in Latin letters, and what a relationship is usually saved as. */
export function contactQueries(name: string): string[] {
  const clean = name.trim().toLowerCase();
  const out = new Set<string>([clean]);
  const latin = romanize(clean).trim();
  if (latin) out.add(latin);
  for (const [re, words] of RELATIONS) if (re.test(clean) || re.test(latin)) words.forEach(w => out.add(w));
  return [...out].filter(q => q.length >= 2).slice(0, 8);
}

/** 0–1: how alike two names sound (whole name or any one word of the contact's name). */
export function nameMatch(heard: string, contact: string): number {
  const a = soundKey(heard);
  if (!a) return 0;
  const words = [contact, ...contact.split(/[\s.,_-]+/)].map(soundKey).filter(Boolean);
  let best = 0;
  for (const b of words) {
    if (a === b) return 1;
    const d = lev(a, b);
    best = Math.max(best, 1 - d / Math.max(a.length, b.length), b.startsWith(a) && a.length >= 3 ? 0.85 : 0);
  }
  return best;
}

function lev(a: string, b: string): number {
  const m = a.length, n = b.length;
  let prev = Array.from({ length: n + 1 }, (_, j) => j);
  for (let i = 1; i <= m; i++) {
    const cur = [i];
    for (let j = 1; j <= n; j++) cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    prev = cur;
  }
  return prev[n];
}
