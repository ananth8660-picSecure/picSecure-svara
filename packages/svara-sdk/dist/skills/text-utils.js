/** Remove Telugu/Hindi case suffixes the speaker attaches to a name ("రవికి" → "రవి"). */
export function cleanName(raw) {
    return raw.trim()
        .replace(/(?:గారికి|కి|కు|కీ|గారు)$/u, '')
        .replace(/\s+(?:ki|ku|ko|garu|gariki|ji|को|जी)$/iu, '')
        .replace(/^(?:to|for)\s+/i, '')
        .trim();
}
// Telugu and Devanagari → Latin, so a name heard as "అమ్మ" or "अमित" matches a contact saved as "Amma" or "Amit".
const TE_CONS = { 'క': 'k', 'ఖ': 'kh', 'గ': 'g', 'ఘ': 'gh', 'ఙ': 'ng', 'చ': 'ch', 'ఛ': 'chh', 'జ': 'j', 'ఝ': 'jh', 'ఞ': 'ny', 'ట': 't', 'ఠ': 'th', 'డ': 'd', 'ఢ': 'dh', 'ణ': 'n', 'త': 't', 'థ': 'th', 'ద': 'd', 'ధ': 'dh', 'న': 'n', 'ప': 'p', 'ఫ': 'ph', 'బ': 'b', 'భ': 'bh', 'మ': 'm', 'య': 'y', 'ర': 'r', 'ఱ': 'r', 'ల': 'l', 'ళ': 'l', 'వ': 'v', 'శ': 'sh', 'ష': 'sh', 'స': 's', 'హ': 'h' };
const TE_VOW = { 'అ': 'a', 'ఆ': 'aa', 'ఇ': 'i', 'ఈ': 'ii', 'ఉ': 'u', 'ఊ': 'uu', 'ఋ': 'ru', 'ఎ': 'e', 'ఏ': 'e', 'ఐ': 'ai', 'ఒ': 'o', 'ఓ': 'o', 'ఔ': 'au' };
const TE_SIGN = { 'ా': 'aa', 'ి': 'i', 'ీ': 'ii', 'ు': 'u', 'ూ': 'uu', 'ృ': 'ru', 'ె': 'e', 'ే': 'e', 'ై': 'ai', 'ొ': 'o', 'ో': 'o', 'ౌ': 'au' };
const HI_CONS = { 'क': 'k', 'ख': 'kh', 'ग': 'g', 'घ': 'gh', 'ङ': 'ng', 'च': 'ch', 'छ': 'chh', 'ज': 'j', 'झ': 'jh', 'ञ': 'ny', 'ट': 't', 'ठ': 'th', 'ड': 'd', 'ढ': 'dh', 'ण': 'n', 'त': 't', 'थ': 'th', 'द': 'd', 'ध': 'dh', 'न': 'n', 'प': 'p', 'फ': 'ph', 'ब': 'b', 'भ': 'bh', 'म': 'm', 'य': 'y', 'र': 'r', 'ल': 'l', 'व': 'v', 'श': 'sh', 'ष': 'sh', 'स': 's', 'ह': 'h', 'ज़': 'z', 'फ़': 'f' };
const HI_VOW = { 'अ': 'a', 'आ': 'aa', 'इ': 'i', 'ई': 'ii', 'उ': 'u', 'ऊ': 'uu', 'ऋ': 'ri', 'ए': 'e', 'ऐ': 'ai', 'ओ': 'o', 'औ': 'au' };
const HI_SIGN = { 'ा': 'aa', 'ि': 'i', 'ी': 'ii', 'ु': 'u', 'ू': 'uu', 'ृ': 'ri', 'े': 'e', 'ै': 'ai', 'ो': 'o', 'ौ': 'au' };
const CONS = { ...TE_CONS, ...HI_CONS }, VOW = { ...TE_VOW, ...HI_VOW }, SIGN = { ...TE_SIGN, ...HI_SIGN };
const VIRAMA = new Set(['్', '्']);
const NASAL = new Set(['ం', 'ं', 'ँ']);
export function romanize(text) {
    let out = '';
    let pendingA = false;
    for (const ch of text.normalize('NFC')) {
        if (ch === '़')
            continue; // nukta
        if (CONS[ch]) {
            if (pendingA)
                out += 'a';
            out += CONS[ch];
            pendingA = true;
            continue;
        }
        if (SIGN[ch]) {
            out += SIGN[ch];
            pendingA = false;
            continue;
        }
        if (VIRAMA.has(ch)) {
            pendingA = false;
            continue;
        }
        if (pendingA) {
            out += 'a';
            pendingA = false;
        }
        if (VOW[ch])
            out += VOW[ch];
        else if (NASAL.has(ch))
            out += 'm';
        else if (ch === 'ః' || ch === 'ः')
            out += 'h';
        else
            out += ch;
    }
    if (pendingA)
        out += 'a';
    return out;
}
const fold = (s) => s.normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{M}\p{N}]+/gu, ' ').trim();
/** Spelling-tolerant phonetic key per word: "Sreeja"/"శ్రీజ" → "srij", "Amma"/"అమ్మ" → "am". */
export function phoneticKey(name) {
    return fold(romanize(fold(name))).split(' ').filter(Boolean).map(w => w
        .replace(/[^a-z]/g, '')
        .replace(/([kgcjtdpbs])h/g, '$1')
        .replace(/ph/g, 'p').replace(/w/g, 'v').replace(/z/g, 'j').replace(/q/g, 'k').replace(/x/g, 'ks')
        .replace(/ee|ii|y$/g, 'i').replace(/oo|uu/g, 'u').replace(/aa/g, 'a')
        .replace(/(.)\1+/g, '$1')
        .replace(/(.{2,})a$/, '$1')).filter(Boolean).join(' ');
}
/** Rank candidates by how well `query` matches their name (exact, word, prefix, substring), across scripts. */
export function findByName(items, query, name) {
    const cleaned = cleanName(query);
    const forms = [fold(cleaned), phoneticKey(cleaned)].filter(Boolean);
    if (!forms.length)
        return [];
    const scored = [];
    for (const item of items) {
        const candidates = [fold(name(item)), phoneticKey(name(item))];
        let score = 0;
        for (let k = 0; k < 2; k++) {
            const q = forms[k], n = candidates[k];
            if (!q || !n)
                continue;
            if (n === q)
                score = Math.max(score, 3);
            else if (n.split(' ').includes(q) || n.startsWith(q + ' '))
                score = Math.max(score, 2);
            else if (q.length >= 3 && n.includes(q))
                score = Math.max(score, 1);
        }
        if (score)
            scored.push({ item, score });
    }
    const top = Math.max(0, ...scored.map(s => s.score));
    return scored.filter(s => s.score === top).map(s => s.item);
}
export function listNames(names, lang, max = 3) {
    const shown = names.slice(0, max);
    const and = lang === 'te' ? ' మరియు ' : lang === 'hi' ? ' और ' : ' and ';
    return shown.length <= 1 ? shown.join('') : shown.slice(0, -1).join(', ') + and + shown[shown.length - 1];
}
