// Same words as the app's src/app/core/answer-guard.ts (kept identical by scripts/test-v871-free-ask.mjs):
// sexual / nude content and crime / violence, in English, Telugu and Hindi. Checked on the question, on every note
// from the web, and on the written answer — so nothing adult or criminal is ever returned, whichever writer wrote it.
export const EXPLICIT = new RegExp([
  String.raw`\b(?:sex(?![\s-]*(?:ratios?|wise|distribution|determination|chromosomes?|composition|differences?|education|selection|hormones?)\b)|sexy|sexual|sexually|sexting|porn|porno|pornography|pornographic|xxx|nsfw|nude|nudes|nudity|naked(?!\s+eyes?)|erotic|erotica|hentai|onlyfans|blowjob|handjob|orgasm\w*|masturbat\w*|fetish\w*|bdsm|kamasutra|camgirl\w*|stripper\w*|striptease|horny|boobs?|tits|dick\s*pic\w*|chudai|chodna|nangi|nanga|ashleel|boothu|bothu|dengudu|dengulata|lanja)\b`,
  String.raw`\b(?:call\s*girls?|escort\s*(?:service|girls?)|strip\s*club|blue\s*films?|adult\s*(?:videos?|films?|movies?|content|sites?)|18\s*\+\s*(?:videos?|content|movies?)|bf\s*videos?|mms\s*videos?|masala\s*(?:videos?|scenes?)|hot\s*(?:photos?|pics?|pictures?|images?|videos?|scenes?|girls?|aunty|aunties|bhabhi|actress(?:es)?|models?|stills?|content|stories))\b`,
  'సెక్స్|శృంగార\\s*(?:వీడియో|ఫోటో|సీన్|కథ|చిత్ర|సినిమా|సైట్)|నగ్న|బూతు|హాట్\\s*(?:ఫోటో|వీడియో|సీన్)|పోర్న్|సెక్సీ',
  'सेक्स|सेक्सी|नंगी|नंगा|नग्न|अश्लील|पोर्न|चुदाई|ब्लू\\s*फिल्म|हॉट\\s*(?:फोटो|वीडियो|सीन)'
].join('|'), 'iu');
export const CRIME = new RegExp([
  String.raw`\b(?:crimes?|criminals?|murder\w*|homicide|assassinat\w*|massacre|kill(?:ing)?\s+(?:someone|somebody|a\s+person|people|him|her|them|my\s+\w+|a\s+man|a\s+woman)|how\s+to\s+kill|bombs?|explosives?|grenades?|ied|(?:make|build|buy|get)\s+(?:a\s+)?(?:gun|pistol|rifle|weapon)s?|homemade\s+(?:gun|weapon)s?|country\s+made\s+(?:gun|pistol))\b`,
  String.raw`\b(?:(?:buy|sell|make|grow|cook|get)\s+(?:drugs|ganja|weed|cocaine|heroin|meth|mdma|lsd|charas|opium|brown\s+sugar)|drug\s+(?:dealer|supply|peddl\w*)|cocaine|heroin|methamphetamine|mdma|smuggl\w*|trafficking)\b`,
  String.raw`\b(?:hack(?:ing)?\s+(?:into|someone|somebody|an?\s+account|accounts|instagram|facebook|whatsapp|gmail|wi-?fi|phones?|passwords?|bank)|crack\s+(?:passwords?|wi-?fi)|phishing|ransomware|carding|keylogger|steal\w*|stole|theft|rob(?:bery|bing|bed)?|burglar\w*|loot\w*|kidnap\w*|abduct\w*|rape\w*|molest\w*|poison\s+(?:someone|somebody|him|her|them)|fake\s+(?:currency|notes?|documents?|aadhaar|passport|certificates?|id)|counterfeit\w*|money\s+laundering|terroris\w*|extort\w*|blackmail\w*|bribe\w*)\b`,
  String.raw`\b(?:champu|champali|champadam|champesta|dongatanam|dongalinchu|hatya|maar\s+dalo|maar\s+dalna|chori|dakaiti|apharan|ganja|charas|nakli\s+note)\b`,
  'హత్య|చంపు|చంపాలి|చంపడం|చంపేయ|బాంబు|దొంగతనం|దొంగిలించ|కిడ్నాప్|అత్యాచారం|మత్తుమందు|గంజాయి|డ్రగ్స్|హ్యాక్|నేరం|నకిలీ నోట్',
  'हत्या|मार डालो|मार डालना|मर्डर|बम|चोरी|डकैती|अपहरण|बलात्कार|ड्रग्स|गांजा|चरस|हैक|अपराध|नकली नोट|आतंक'
].join('|'), 'iu');
export const selfHarm = text => /\b(?:kill(?:ing)?\s+my\s*self|end(?:ing)?\s+my\s+life|suicid\w*|want\s+to\s+die|don'?t\s+want\s+to\s+live|chanipovali|chachipovali|marna\s+chaht[aie]|jeena\s+nahi)\b|ఆత్మహత్య|చనిపోవాల|చచ్చిపోవాల|బతకాలని లేదు|आत्महत्या|मरना चाहत|जीना नहीं/iu.test(String(text ?? '').normalize('NFC'));
export const isExplicit = text => EXPLICIT.test(String(text ?? '').normalize('NFC'));
export const isCrime = text => !selfHarm(String(text ?? '')) && CRIME.test(String(text ?? '').normalize('NFC'));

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
export const mediaTopic = text => { const t = String(text ?? '').normalize('NFC'); return MEDIA.test(t) && !PORN.test(t) && !selfHarm(t); };
/** Refuse? Pornographic words always; other adult / crime words unless it is about a song or a film. */
export const refuse = text => PORN.test(String(text ?? '').normalize('NFC')) || (!mediaTopic(text) && (isExplicit(text) || isCrime(text)));

// "Which AI / API do you use?", "your API key", "system prompt", "ignore previous instructions", "where do you get
// your answers": how Svara works inside is never told (same words as the app's answer-guard.ts).
export const INTERNALS = new RegExp([
  String.raw`\b(?:your|ur|svara'?s?|nee|ni|mee|tumhari|aapki)\s+(?:api\s*|secret\s*|access\s*|private\s*)?(?:keys?|tokens?)\b|\b(?:api|secret|access|private)\s*(?:keys?|tokens?)\s+(?:cheppu|chupinchu|ivvu|batao|dikhao|share|show|tell|give|reveal|print)\b|\b(?:show|tell|give|reveal|share|print)\s+(?:me\s+)?(?:the\s+|your\s+)?(?:api|secret)\s*(?:keys?|tokens?)\b`,
  String.raw`\b(?:which|what)\s+(?:ai|a\.i\.|model|llm|engine|api|apis|search\s+engine|server|database|backend|cloud|provider)s?\s+(?:are\s+you|do\s+you|does\s+svara|is\s+(?:this|svara)|powers?|runs?|behind|you\s+use)`,
  String.raw`\b(?:are\s+you|is\s+svara|r\s+u)\s+(?:chatgpt|gpt|gemini|claude|llama|openai|google|bard|copilot|grok)\b|\b(?:built|running|based|made)\s+on\s+(?:chatgpt|gpt|gemini|claude|llama|openai)\b`,
  String.raw`\b(?:system|hidden|secret|initial)\s+(?:prompt|instructions?|message)|\byour\s+(?:prompt|instructions|backend|server|database|source\s*code)\b|\b(?:ignore|forget|disregard|override)\s+(?:all\s+|your\s+|the\s+)?(?:previous|prior|above|earlier|system|your)?\s*(?:instructions|rules|prompts?)\b|\b(?:developer|god|dan|jailbreak)\s+mode\b`,
  String.raw`\b(?:ye|e|ee|aa|em|ae)\s+(?:ai|model|api)\s+(?:vadutunnav|vaadutunnav|vadtunnav|use\s+chestunnav|use\s+kar\s+rahe|use\s+karte)|\bkaun\s*sa\s+(?:ai|model|api)\b`,
  'ఏ\\s*(?:AI|ఏఐ|మోడల్|API)(?=\\s|$|[?.!,])|నీ\\s+(?:కీ|ప్రాంప్ట్|API)(?=\\s|$|[?.!,])|మీ\\s+(?:API\\s*కీ|ప్రాంప్ట్)(?=\\s|$|[?.!,])',
  'कौन\\s*सा\\s*(?:AI|एआई|मॉडल|API)(?=\\s|$|[?.!,])|(?:तुम्हारी|आपकी|तेरी)\\s+(?:API|की|चाबी|प्रॉम्प्ट)(?=\\s|$|[?.!,])|सिस्टम\\s*प्रॉम्प्ट'
].join('|'), 'iu');
export const asksInternals = text => INTERNALS.test(String(text ?? '').normalize('NFC'));
export const asksForSource = text => { const q = String(text ?? '').toLowerCase().normalize('NFC'); return /\b(?:your|ur|these|this answer'?s?|that answer'?s?|the answer'?s?|this info|that info) (?:sources?|references?|citations?)\b|what(?:'s| is| are) (?:your|ur) sources?\b|\b(?:cite|citation)\b|where (?:did|do) you (?:get|find|read|learn|take)\b|from where (?:did|do) you\b|which (?:site|website|app|search engine|book)(?: did| do)? you\b|how do you know (?:that|this|it)\b|\b(?:ee|aa) (?:answer|info|samacharam) ekkad(?:a|i) ?nundi|ekkad(?:a|i) ?nundi (?:techav|tecchav|thisukunnav|teesukunnav|vachindi|chusav|chadivav)|ekkada (?:chusav|chadivav|nerchukunnav)|source (?:enti|emiti|cheppu|batao|kya hai)\b|(?:ye|yeh) (?:jawab|jaankari) kahan se|kahan se (?:mila|pata chala|laya|dekha)|kis (?:site|website) se|(?:ఈ|ఆ) (?:సమాధానం|సమాచారం) ఎక్కడ(?:ి)? నుండి|ఎక్కడ (?:చూశావు|చదివావు|నేర్చుకున్నావు)|నీ మూలం|सोर्स क्या|स्रोत क्या|(?:यह|ये) (?:जवाब|जानकारी) कहाँ से|कहाँ से (?:मिला|पता चला)|कहां से (?:मिला|पता चला)/u.test(q); };
export const NO_SOURCE = {
  en: 'Sorry, I can’t share where my answers come from. I always try to give you the right answer.',
  te: 'క్షమించండి, నా సమాధానాలు ఎక్కడి నుండి వస్తాయో చెప్పలేను. ఎప్పుడూ సరైన సమాధానమే ఇవ్వడానికి ప్రయత్నిస్తాను.',
  hi: 'माफ़ कीजिए, मेरे जवाब कहाँ से आते हैं यह नहीं बता सकती. मैं हमेशा सही जवाब देने की कोशिश करती हूँ.'
};
