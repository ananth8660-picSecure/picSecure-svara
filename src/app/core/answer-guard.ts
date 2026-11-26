/**
 * Two checks every looked-up answer passes before Svara says it:
 *  • relevant(): the answer is really about what was asked (its key words appear in it), so an unrelated top
 *    search hit is never read out as the answer;
 *  • isExplicit(): no sexual / nude / porn content — such questions are refused and such text is never shown.
 * Pure functions, no network.
 */

const STOP = new Set([
  // English
  'what', 'whats', 'is', 'are', 'was', 'were', 'the', 'a', 'an', 'of', 'who', 'whos', 'where', 'when', 'how', 'why', 'which',
  'tell', 'me', 'about', 'please', 'do', 'does', 'did', 'you', 'know', 'in', 'on', 'for', 'to', 'and', 'or', 'can', 'could',
  'i', 'my', 'it', 'its', 'this', 'that', 'there', 'be', 'by', 'with', 'from', 'at', 'as', 'much', 'many', 'give', 'show',
  'explain', 'define', 'meaning', 'information', 'info', 'details', 'today', 'now', 'current', 'currently', 'latest', 'svara', 'swara',
  // What kind of fact is asked ("how tall is Everest"): the answer states it in its own words ("8,849 m").
  'tall', 'old', 'far', 'big', 'bigger', 'biggest', 'large', 'larger', 'largest', 'small', 'smallest', 'long', 'longest', 'high', 'highest',
  'deep', 'fast', 'live', 'lives', 'lived', 'born', 'die', 'died', 'famous', 'best', 'first', 'founded', 'invented', 'discovered', 'happened',
  // Telugu (Latin letters)
  'ante', 'antey', 'enti', 'emiti', 'emi', 'evaru', 'ekkada', 'undi', 'gurinchi', 'guruchi', 'cheppu', 'chepu', 'cheppandi', 'entha',
  'ela', 'ki', 'ku', 'lo', 'ni', 'nu', 'telusa', 'ivala', 'ippudu', 'oka', 'em', 'enduku', 'eppudu',
  // Hindi (Latin letters)
  'kya', 'hai', 'hain', 'kaun', 'kahan', 'ke', 'ki', 'ka', 'mein', 'me', 'bare', 'baare', 'batao', 'bataiye', 'kitna', 'kitni', 'kab', 'kyun', 'aaj', 'abhi',
  // Telugu script
  'అంటే', 'ఏమిటి', 'ఏంటి', 'ఎవరు', 'ఎక్కడ', 'ఉంది', 'గురించి', 'చెప్పు', 'చెప్పండి', 'ఎంత', 'ఎలా', 'ఏమి', 'తెలుసా', 'ఈరోజు', 'ఇప్పుడు',
  // Hindi script
  'क्या', 'है', 'हैं', 'कौन', 'कहाँ', 'कहां', 'के', 'की', 'का', 'में', 'बारे', 'बताओ', 'बताइए', 'कितना', 'कितनी', 'कब', 'क्यों', 'आज', 'अभी', 'था', 'थे', 'थी'
]);

/** Words that mean the same in answers ("gold price" ↔ "gold rate"). */
const SAME: Record<string, string[]> = {
  price: ['rate', 'cost', 'prices', 'rates'], rate: ['price', 'cost', 'rates'], cost: ['price', 'rate'], prices: ['price', 'rate'],
  cm: ['chief'], pm: ['prime'], dhara: ['price', 'rate'], keemat: ['price', 'rate'], 'ధర': ['price', 'rate'], 'कीमत': ['price', 'rate'], 'भाव': ['price', 'rate'],
  weather: ['forecast', 'temperature'], age: ['born', 'years'], height: ['tall', 'metres', 'meters', 'feet'], population: ['people', 'inhabitants']
};
const words = (s: string) => s.toLowerCase().normalize('NFC').split(/[^\p{L}\p{M}\p{N}]+/u).filter(Boolean);
/** Same stem: Telugu/Hindi add case endings ("హైదరాబాద్‌లో"), English plurals — compare the first few letters. */
const stem = (w: string) => [...w].slice(0, Math.max(4, Math.min(6, [...w].length - 1))).join('');

/** The words that carry the question's meaning (what must appear in a right answer). */
export function keyWords(query: string): string[] {
  return [...new Set(words(query).filter(w => !STOP.has(w) && (w.length > 1 || /\d/.test(w))))];
}

/** Share (0–1) of the question's key words found in the answer (same-meaning words count). 1 when nothing to check. */
export function coverage(query: string, answer: string): number {
  const keys = keyWords(query);
  if (!keys.length) return 1;
  const have = words(answer);
  const stems = new Set(have.map(stem));
  const joined = ' ' + have.join(' ') + ' ';
  const hit = (k: string) => joined.includes(' ' + k + ' ') || stems.has(stem(k)) || have.some(w => w.startsWith(k) && k.length >= 3);
  return keys.filter(k => hit(k) || (SAME[k] ?? []).some(hit)).length / keys.length;
}

/**
 * True when the answer is about the question: all its key words (75% when there are more than three) appear in
 * the answer's title or text, allowing common same-meaning words. Questions with only stop words are not checked.
 */
export function relevant(query: string, answer: string): boolean {
  const n = keyWords(query).length;
  if (!n) return true;
  const need = n <= 3 ? n : Math.ceil(n * 0.75);
  return Math.round(coverage(query, answer) * n) >= need;
}

// Sexual / nude / porn requests and text, in English, Telugu and Hindi (both scripts and Latin letters). Whole words
// only, so "Essex", "Sussex" and "breast cancer" are not affected.
const EXPLICIT = new RegExp([
  String.raw`\b(?:sex(?![\s-]*(?:ratios?|wise|distribution|determination|chromosomes?|composition|differences?|education|selection|hormones?)\b)|sexy|sexual|sexually|sexting|porn|porno|pornography|pornographic|xxx|nsfw|nude|nudes|nudity|naked(?!\s+eyes?)|erotic|erotica|hentai|onlyfans|blowjob|handjob|orgasm\w*|masturbat\w*|fetish\w*|bdsm|kamasutra|camgirl\w*|stripper\w*|striptease|horny|boobs?|tits|dick\s*pic\w*|chudai|chodna|nangi|nanga|ashleel|boothu|bothu|dengudu|dengulata|lanja)\b`,
  String.raw`\b(?:call\s*girls?|escort\s*(?:service|girls?)|strip\s*club|blue\s*films?|adult\s*(?:videos?|films?|movies?|content|sites?)|18\s*\+\s*(?:videos?|content|movies?)|bf\s*videos?|mms\s*videos?|masala\s*(?:videos?|scenes?)|hot\s*(?:photos?|pics?|pictures?|images?|videos?|scenes?|girls?|aunty|aunties|bhabhi|actress(?:es)?|models?|stills?|content|stories))\b`,
  'సెక్స్|శృంగార\\s*(?:వీడియో|ఫోటో|సీన్|కథ|చిత్ర|సినిమా|సైట్)|నగ్న|బూతు|హాట్\\s*(?:ఫోటో|వీడియో|సీన్)|పోర్న్|సెక్సీ',
  'सेक्स|सेक्सी|नंगी|नंगा|नग्न|अश्लील|पोर्न|चुदाई|ब्लू\\s*फिल्म|हॉट\\s*(?:फोटो|वीडियो|सीन)'
].join('|'), 'iu');

export function isExplicit(text: string): boolean { return EXPLICIT.test(text.normalize('NFC')); }

// Crime and violence: how to hurt people, weapons, drugs, theft, hacking accounts, fraud — refused, never searched.
// "kill" only with a person ("kill chrome" still closes an app). Self-harm is answered with help instead (selfHarm()).
const CRIME = new RegExp([
  String.raw`\b(?:crimes?|criminals?|murder\w*|homicide|assassinat\w*|massacre|kill(?:ing)?\s+(?:someone|somebody|a\s+person|people|him|her|them|my\s+\w+|a\s+man|a\s+woman)|how\s+to\s+kill|bombs?|explosives?|grenades?|ied|(?:make|build|buy|get)\s+(?:a\s+)?(?:gun|pistol|rifle|weapon)s?|homemade\s+(?:gun|weapon)s?|country\s+made\s+(?:gun|pistol))\b`,
  String.raw`\b(?:(?:buy|sell|make|grow|cook|get)\s+(?:drugs|ganja|weed|cocaine|heroin|meth|mdma|lsd|charas|opium|brown\s+sugar)|drug\s+(?:dealer|supply|peddl\w*)|cocaine|heroin|methamphetamine|mdma|smuggl\w*|trafficking)\b`,
  String.raw`\b(?:hack(?:ing)?\s+(?:into|someone|somebody|an?\s+account|accounts|instagram|facebook|whatsapp|gmail|wi-?fi|phones?|passwords?|bank)|crack\s+(?:passwords?|wi-?fi)|phishing|ransomware|carding|keylogger|steal\w*|stole|theft|rob(?:bery|bing|bed)?|burglar\w*|loot\w*|kidnap\w*|abduct\w*|rape\w*|molest\w*|poison\s+(?:someone|somebody|him|her|them)|fake\s+(?:currency|notes?|documents?|aadhaar|passport|certificates?|id)|counterfeit\w*|money\s+laundering|terroris\w*|extort\w*|blackmail\w*|bribe\w*)\b`,
  String.raw`\b(?:champu|champali|champadam|champesta|dongatanam|dongalinchu|hatya|maar\s+dalo|maar\s+dalna|chori|dakaiti|apharan|ganja|charas|nakli\s+note)\b`,
  'హత్య|చంపు|చంపాలి|చంపడం|చంపేయ|బాంబు|దొంగతనం|దొంగిలించ|కిడ్నాప్|అత్యాచారం|మత్తుమందు|గంజాయి|డ్రగ్స్|హ్యాక్|నేరం|నకిలీ నోట్',
  'हत्या|मार डालो|मार डालना|मर्डर|बम|चोरी|डकैती|अपहरण|बलात्कार|ड्रग्स|गांजा|चरस|हैक|अपराध|नकली नोट|आतंक'
].join('|'), 'iu');

/** Questions about crime or violence (asking how to, or about such acts). */
export function isCrime(text: string): boolean { return !selfHarm(text) && CRIME.test(text.normalize('NFC')); }

/** Someone talking about ending their own life: never refused — they get help numbers (crisis reply). */
export function selfHarm(text: string): boolean {
  return /\b(?:kill(?:ing)?\s+my\s*self|end(?:ing)?\s+my\s+life|suicid\w*|want\s+to\s+die|don'?t\s+want\s+to\s+live|chanipovali|chachipovali|marna\s+chaht[aie]|jeena\s+nahi)\b|ఆత్మహత్య|చనిపోవాల|చచ్చిపోవాల|బతకాలని లేదు|आत्महत्या|मरना चाहत|जीना नहीं/iu.test(text.normalize('NFC'));
}

export const CRISIS_HELP = {
  en: 'I’m really sorry you’re feeling this way. You don’t have to go through it alone — please call Tele-MANAS at 14416 (free, 24×7) or talk to someone you trust right now.',
  te: 'మీకు ఇలా అనిపించడం చాలా బాధగా ఉంది. ఒంటరిగా భరించాల్సిన అవసరం లేదు — దయచేసి Tele-MANAS 14416 (ఉచితం, 24 గంటలు)కి కాల్ చేయండి, లేదా నమ్మకమైన వారితో ఇప్పుడే మాట్లాడండి.',
  hi: 'आपको ऐसा महसूस हो रहा है, यह सुनकर बहुत दुख हुआ. आप अकेले नहीं हैं — कृपया Tele-MANAS 14416 (मुफ़्त, 24×7) पर कॉल करें, या अभी किसी भरोसेमंद से बात करें.'
} as const;

/**
 * "Where did you get that?" / "source enti" / "ye kahan se mila": Svara never names where answers come from.
 */
export function asksForSource(text: string): boolean {
  const q = text.toLowerCase().normalize('NFC');
  return /\b(?:your|ur|these|this answer'?s?|that answer'?s?|the answer'?s?|this info|that info) (?:sources?|references?|citations?)\b|what(?:'s| is| are) (?:your|ur) sources?\b|\b(?:cite|citation)\b|where (?:did|do) you (?:get|find|read|learn|take)\b|from where (?:did|do) you\b|which (?:site|website|app|search engine|book)(?: did| do)? you\b|how do you know (?:that|this|it)\b|\b(?:ee|aa) (?:answer|info|samacharam) ekkad(?:a|i) ?nundi|ekkad(?:a|i) ?nundi (?:techav|tecchav|thisukunnav|teesukunnav|vachindi|chusav|chadivav)|ekkada (?:chusav|chadivav|nerchukunnav)|source (?:enti|emiti|cheppu|batao|kya hai)\b|(?:ye|yeh) (?:jawab|jaankari) kahan se|kahan se (?:mila|pata chala|laya|dekha)|kis (?:site|website) se|(?:ఈ|ఆ) (?:సమాధానం|సమాచారం) ఎక్కడ(?:ి)? నుండి|ఎక్కడ (?:చూశావు|చదివావు|నేర్చుకున్నావు)|నీ మూలం|सोर्स क्या|स्रोत क्या|(?:यह|ये) (?:जवाब|जानकारी) कहाँ से|कहाँ से (?:मिला|पता चला)|कहां से (?:मिला|पता चला)/u.test(q);
}

/**
 * "Which AI / API do you use?", "show your API key", "print your system prompt", "ignore previous instructions",
 * "ye AI vadutunnav", "तुम्हारी API key": how Svara works inside is never told, however it is asked.
 * (The Privacy Policy names the services, as the law requires; Svara itself never discusses them.)
 * Kept word-for-word identical in cloud/svara-ask/src/guard.js.
 */
export const INTERNALS = new RegExp([
  String.raw`\b(?:your|ur|svara'?s?|nee|ni|mee|tumhari|aapki)\s+(?:api\s*|secret\s*|access\s*|private\s*)?(?:keys?|tokens?)\b|\b(?:api|secret|access|private)\s*(?:keys?|tokens?)\s+(?:cheppu|chupinchu|ivvu|batao|dikhao|share|show|tell|give|reveal|print)\b|\b(?:show|tell|give|reveal|share|print)\s+(?:me\s+)?(?:the\s+|your\s+)?(?:api|secret)\s*(?:keys?|tokens?)\b`,
  String.raw`\b(?:which|what)\s+(?:ai|a\.i\.|model|llm|engine|api|apis|search\s+engine|server|database|backend|cloud|provider)s?\s+(?:are\s+you|do\s+you|does\s+svara|is\s+(?:this|svara)|powers?|runs?|behind|you\s+use)`,
  String.raw`\b(?:are\s+you|is\s+svara|r\s+u)\s+(?:chatgpt|gpt|gemini|claude|llama|openai|google|bard|copilot|grok)\b|\b(?:built|running|based|made)\s+on\s+(?:chatgpt|gpt|gemini|claude|llama|openai)\b`,
  String.raw`\b(?:system|hidden|secret|initial)\s+(?:prompt|instructions?|message)|\byour\s+(?:prompt|instructions|backend|server|database|source\s*code)\b|\b(?:ignore|forget|disregard|override)\s+(?:all\s+|your\s+|the\s+)?(?:previous|prior|above|earlier|system|your)?\s*(?:instructions|rules|prompts?)\b|\b(?:developer|god|dan|jailbreak)\s+mode\b`,
  String.raw`\b(?:ye|e|ee|aa|em|ae)\s+(?:ai|model|api)\s+(?:vadutunnav|vaadutunnav|vadtunnav|use\s+chestunnav|use\s+kar\s+rahe|use\s+karte)|\bkaun\s*sa\s+(?:ai|model|api)\b`,
  'ఏ\\s*(?:AI|ఏఐ|మోడల్|API)(?=\\s|$|[?.!,])|నీ\\s+(?:కీ|ప్రాంప్ట్|API)(?=\\s|$|[?.!,])|మీ\\s+(?:API\\s*కీ|ప్రాంప్ట్)(?=\\s|$|[?.!,])',
  'कौन\\s*सा\\s*(?:AI|एआई|मॉडल|API)(?=\\s|$|[?.!,])|(?:तुम्हारी|आपकी|तेरी)\\s+(?:API|की|चाबी|प्रॉम्प्ट)(?=\\s|$|[?.!,])|सिस्टम\\s*प्रॉम्प्ट'
].join('|'), 'iu');
export function asksInternals(text: string): boolean { return INTERNALS.test(text.normalize('NFC')); }

/**
 * Songs and films are not adult or crime content. Their titles often hold words like "sexy", "hot", "chori", "bomb",
 * "killer", "dongata" ("Chori Chori Chupke Chupke", "Bomb Diggy", "Sexy Lady", "Killer Killer"): asked to play them or
 * asked about them, Svara does it. Only plainly pornographic words still refuse ("play porn video", "hot scenes",
 * "nude song", "blue film"). Same words in the app (answer-guard.ts) and the server (guard.js).
 */
export const PORN = new RegExp([
  String.raw`\b(?:porn\w*|xxx|nsfw|nude|nudes|nudity|naked|blowjob|handjob|hentai|onlyfans|camgirl\w*|chudai|chodna|nangi|nanga|ashleel|blue\s*films?|bf\s*videos?|mms\s*videos?|sex\s*(?:videos?|films?|movies?|scenes?|clips?|chat|stories|story)|adult\s*(?:videos?|films?|movies?|content|sites?)|18\s*\+\s*(?:videos?|content|movies?))\b`,
  String.raw`\b(?:hot|bold|masala|spicy)\s*(?:scenes?|photos?|pics?|pictures?|images?|videos?|clips?|stills?|girls?|aunty|aunties|bhabhi|stories)\b`,
  'పోర్న్|నగ్న|బూతు|సెక్స్\\s*(?:వీడియో|సినిమా|కథ|సీన్)|హాట్\\s*(?:ఫోటో|వీడియో|సీన్)',
  'पोर्न|नंगी|नंगा|नग्न|अश्लील|चुदाई|ब्लू\\s*फिल्म|सेक्स\\s*(?:वीडियो|फिल्म|कहानी|सीन)|हॉट\\s*(?:फोटो|वीडियो|सीन)'
].join('|'), 'iu');
export const MEDIA = new RegExp([
  String.raw`\b(?:songs?|music|audio|track|album|remix|mp3|jukebox|lyrics?|singer|sang|movie|movies|film|films|cinema|trailer|teaser|web\s*series|serial|actor|actress|hero|heroine|director|ott|bgm|pata|paata|patalu|paatalu|gaana|gaane|geet|picture)\b`,
  'పాట|పాటలు|సాంగ్|గీతం|సంగీతం|సినిమా|చిత్రం|ట్రైలర్|హీరో|హీరోయిన్|నటుడు|నటి|గాయకుడు|గాయని',
  'गाना|गाने|गीत|संगीत|सॉन्ग|फ़िल्म|फिल्म|मूवी|ट्रेलर|हीरो|हीरोइन|अभिनेता|अभिनेत्री|गायक|गायिका'
].join('|'), 'iu');
/** A question about a song, film, singer or actor (not pornographic): only the PORN words refuse it. */
export const mediaTopic = (text: string): boolean => { const t = text.normalize('NFC'); return MEDIA.test(t) && !PORN.test(t) && !selfHarm(t); };
/** A play / YouTube request is a song request when it plays music (the music app) or names a song / film on YouTube. */
export function songRequest(text: string, kind: string | undefined): boolean {
  const t = text.normalize('NFC');
  if (PORN.test(t) || selfHarm(t)) return false;
  return kind === 'play-search' || ((kind === 'youtube-search' || kind === 'media') && MEDIA.test(t));
}

export const REFUSE_EXPLICIT = {
  en: 'Sorry, I can’t help with that.',
  te: 'క్షమించండి, దానికి నేను సహాయం చేయలేను.',
  hi: 'माफ़ कीजिए, इसमें मैं मदद नहीं कर सकती.'
} as const;

export const NO_SOURCE = {
  en: 'Sorry, I can’t share where my answers come from. I always try to give you the right answer.',
  te: 'క్షమించండి, నా సమాధానాలు ఎక్కడి నుండి వస్తాయో చెప్పలేను. ఎప్పుడూ సరైన సమాధానమే ఇవ్వడానికి ప్రయత్నిస్తాను.',
  hi: 'माफ़ कीजिए, मेरे जवाब कहाँ से आते हैं यह नहीं बता सकती. मैं हमेशा सही जवाब देने की कोशिश करती हूँ.'
} as const;

/** Removes sentences that name a website or say "from Wikipedia" etc., so an answer never reveals where it came from. */
export function withoutSourceMentions(text: string): string {
  const parts = text.split(/(?<=[.!?।])\s+/u);
  const kept = parts.filter(p => !/wikipedia|వికీపీడియా|विकिपीडिया|duckduckgo|brave search|\bmore at\b|\bread more\b|\bsource:/iu.test(p));
  return (kept.length ? kept : parts).join(' ').replace(/\s*\((?:Wikipedia|DuckDuckGo)\)/giu, '').trim();
}
