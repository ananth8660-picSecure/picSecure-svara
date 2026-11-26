/**
 * Telugu / Hindi speech recognisers write English words in their own letters: "open the YouTube" comes back as
 * "ఓపెన్ ది యూట్యూబ్", "switch on the torch light" as "స్విచ్ ఆన్ ది టార్చ్ లైట్", "Flipkart" as "ఫ్లిప్‌కార్ట్".
 * romanize() turns such words back into English letters (known command words exactly, anything else letter by
 * letter), so the same command parsers understand them. Network-free.
 * Kept identical to packages/svara-voice/.../Romanize.kt (checked by scripts/test-v877-assistant.mjs).
 */
const INDIC = /[ऀ-ॿఀ-౿]/u;
export const hasIndic = (s: string) => INDIC.test(s);

const PHRASES: [string, string][] = [
  ['టార్చ్ లైట్', 'torch'], ['టార్చ్‌లైట్', 'torch'], ['టార్చి లైట్', 'torch'], ['टॉर्च लाइट', 'torch'], ['टार्च लाइट', 'torch'],
  ['ఫ్లాష్ లైట్', 'flashlight'], ['ఫ్లాష్‌లైట్', 'flashlight'], ['फ्लैश लाइट', 'flashlight'],
  ['హే స్వర', 'hey svara'], ['హే స్వరా', 'hey svara'], ['हे स्वरा', 'hey svara'], ['हे स्वर', 'hey svara'],
];
const WORDS: Record<string, string> = {
  'ఓపెన్': 'open', 'ఒపెన్': 'open', 'ओपन': 'open', 'ओपेन': 'open',
  'క్లోజ్': 'close', 'क्लोज़': 'close', 'क्लोज': 'close',
  'స్విచ్': 'switch', 'स्विच': 'switch', 'టర్న్': 'turn', 'टर्न': 'turn',
  'ఆన్': 'on', 'ऑन': 'on', 'ఆఫ్': 'off', 'ऑफ': 'off', 'ऑफ़': 'off',
  'ది': 'the', 'द': 'the', 'दि': 'the',
  'టార్చ్': 'torch', 'टॉर्च': 'torch', 'टार्च': 'torch', 'లైట్': 'light', 'लाइट': 'light',
  'స్టాప్': 'stop', 'स्टॉप': 'stop', 'स्टाप': 'stop',
  'లిజనింగ్': 'listening', 'లిసనింగ్': 'listening', 'लिसनिंग': 'listening', 'लिस्निंग': 'listening',
  'ప్లే': 'play', 'प्ले': 'play', 'సాంగ్': 'song', 'సాంగ్స్': 'songs', 'सॉन्ग': 'song',
  'మ్యూజిక్': 'music', 'म्यूजिक': 'music', 'म्यूज़िक': 'music',
  'నెక్స్ట్': 'next', 'नेक्स्ट': 'next', 'పాజ్': 'pause', 'पॉज़': 'pause', 'पॉज': 'pause',
  'వాల్యూమ్': 'volume', 'वॉल्यूम': 'volume', 'అప్': 'up', 'अप': 'up', 'డౌన్': 'down', 'डाउन': 'down',
  'మ్యూట్': 'mute', 'म्यूट': 'mute', 'బ్యాటరీ': 'battery', 'बैटरी': 'battery',
  'టైం': 'time', 'టైమ్': 'time', 'टाइम': 'time',
  'నోటిఫికేషన్స్': 'notifications', 'నోటిఫికేషన్': 'notification', 'नोटिफिकेशन': 'notification',
  'नोटिफिकेशंस': 'notifications', 'नोटिफिकेशन्स': 'notifications',
  'కాల్': 'call', 'कॉल': 'call', 'మెసేజ్': 'message', 'मैसेज': 'message',
  'ప్లీజ్': 'please', 'प्लीज': 'please', 'प्लीज़': 'please', 'యాప్': 'app', 'ऐप': 'app',
  'చెయ్': 'cheyi', 'చేయి': 'cheyi', 'చెయ్యి': 'cheyi', 'చేయ్': 'cheyi', 'చై': 'cheyi', 'చేయండి': 'cheyandi',
  'करो': 'karo', 'कर': 'kar', 'दो': 'do',
};
const TE_CONS: Record<string, string> = { 'క': 'k', 'ఖ': 'kh', 'గ': 'g', 'ఘ': 'gh', 'ఙ': 'n', 'చ': 'ch', 'ఛ': 'chh', 'జ': 'j', 'ఝ': 'jh',
  'ఞ': 'n', 'ట': 't', 'ఠ': 'th', 'డ': 'd', 'ఢ': 'dh', 'ణ': 'n', 'త': 't', 'థ': 'th', 'ద': 'd', 'ధ': 'dh', 'న': 'n',
  'ప': 'p', 'ఫ': 'ph', 'బ': 'b', 'భ': 'bh', 'మ': 'm', 'య': 'y', 'ర': 'r', 'ఱ': 'r', 'ల': 'l', 'ళ': 'l', 'వ': 'v',
  'శ': 'sh', 'ష': 'sh', 'స': 's', 'హ': 'h' };
const HI_CONS: Record<string, string> = { 'क': 'k', 'ख': 'kh', 'ग': 'g', 'घ': 'gh', 'ङ': 'n', 'च': 'ch', 'छ': 'chh', 'ज': 'j', 'झ': 'jh',
  'ञ': 'n', 'ट': 't', 'ठ': 'th', 'ड': 'd', 'ढ': 'dh', 'ण': 'n', 'त': 't', 'थ': 'th', 'द': 'd', 'ध': 'dh', 'न': 'n',
  'प': 'p', 'फ': 'ph', 'ब': 'b', 'भ': 'bh', 'म': 'm', 'य': 'y', 'र': 'r', 'ल': 'l', 'ळ': 'l', 'व': 'v',
  'श': 'sh', 'ष': 'sh', 'स': 's', 'ह': 'h' };
const SIGNS: Record<string, string> = { 'ా': 'aa', 'ి': 'i', 'ీ': 'ee', 'ు': 'u', 'ూ': 'oo', 'ృ': 'ru', 'ె': 'e', 'ే': 'e', 'ై': 'ai',
  'ొ': 'o', 'ో': 'o', 'ౌ': 'au', 'ा': 'aa', 'ि': 'i', 'ी': 'ee', 'ु': 'u', 'ू': 'oo', 'ृ': 'ri', 'े': 'e', 'ै': 'ai',
  'ो': 'o', 'ौ': 'au', 'ॉ': 'o', 'ॅ': 'e' };
const VOWELS: Record<string, string> = { 'అ': 'a', 'ఆ': 'aa', 'ఇ': 'i', 'ఈ': 'ee', 'ఉ': 'u', 'ఊ': 'oo', 'ఋ': 'ru', 'ఎ': 'e', 'ఏ': 'e',
  'ఐ': 'ai', 'ఒ': 'o', 'ఓ': 'o', 'ఔ': 'au', 'अ': 'a', 'आ': 'aa', 'इ': 'i', 'ई': 'ee', 'उ': 'u', 'ऊ': 'oo', 'ऋ': 'ri',
  'ए': 'e', 'ऐ': 'ai', 'ओ': 'o', 'औ': 'au', 'ऑ': 'o' };
const VIRAMA = new Set(['్', '्']);
const NUKTA = '़';
const NUKTA_CONS: Record<string, string> = { 'ज': 'z', 'फ': 'f', 'ड': 'r', 'ढ': 'r', 'क': 'q', 'ख': 'kh', 'ग': 'g' };

/** One word, letter by letter ("ఫ్లిప్‌కార్ట్" → "phlipkaart"). */
export function letters(word: string): string {
  const w = [...word.replace(/[‌‍]/g, '')];
  let out = '';
  let hindiInherent = false;
  for (let i = 0; i < w.length;) {
    const c = w[i];
    const cons = TE_CONS[c] ?? HI_CONS[c];
    if (cons !== undefined) {
      let base = cons;
      let j = i + 1;
      if (w[j] === NUKTA) { base = NUKTA_CONS[c] ?? base; j++; }
      out += base;
      hindiInherent = false;
      if (j < w.length && VIRAMA.has(w[j])) j++;
      else if (j < w.length && SIGNS[w[j]] !== undefined) { out += SIGNS[w[j]]; j++; }
      else { out += 'a'; hindiInherent = HI_CONS[c] !== undefined; }
      i = j;
      continue;
    }
    if (VOWELS[c] !== undefined) { out += VOWELS[c]; hindiInherent = false; }
    else if (c === 'ం' || c === 'ं' || c === 'ँ') out += 'n';
    else if (c === 'ః' || c === 'ः') out += 'h';
    else if (SIGNS[c] !== undefined) out += SIGNS[c];
    else if (VIRAMA.has(c) || c === NUKTA) { /* nothing */ }
    else { out += c; hindiInherent = false; }
    i++;
  }
  if (hindiInherent && out.length > 2 && out.endsWith('a')) out = out.slice(0, -1);
  return out;
}

/** The whole sentence: known command words exactly, every other Telugu / Hindi word letter by letter. */
export function romanize(s: string): string {
  let t = s.toLowerCase().replace(/[‌‍]/g, '');
  for (const [a, b] of PHRASES) t = t.split(a).join(b);
  return t.split(/\s+/).filter(Boolean).map(w => WORDS[w] ?? (hasIndic(w) ? letters(w) : w)).join(' ');
}
