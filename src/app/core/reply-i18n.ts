/**
 * Device-chain replies (alarms, dialer, maps, call control) are composed in English. When the chosen voice language
 * is Telugu or Hindi, they are shown and spoken in that language. Variable parts (names, numbers, dates) are kept.
 * Replies that are already Telugu/Hindi, or that no rule knows, pass through unchanged.
 */
type L = 'te' | 'hi';
type Rule = [RegExp, Record<L, (m: RegExpMatchArray) => string>];

const RULES: Rule[] = [
  [/^Alarm saved for (.+?)\. Keep Svara open.*$/s, { te: m => `${m[1]}కి అలారం సేవ్ చేశాను. బ్రౌజర్‌లో యాప్ తెరిచి ఉంచండి, మూసేస్తే అలారం మోగకపోవచ్చు.`, hi: m => `${m[1]} का अलार्म सेव कर दिया. ब्राउज़र में ऐप खुला रखें, बंद होने पर अलार्म नहीं बज सकता.` }],
  [/^Android reminder #\d+ scheduled for (.+?)\..*$/s, { te: m => `${m[1]}కి రిమైండర్ పెట్టాను.`, hi: m => `${m[1]} का रिमाइंडर लगा दिया.` }],
  [/^Cancelled your next alarm: (.*?) at (.+?)\.$/s, { te: m => `మీ తదుపరి అలారం (${m[1]}, ${m[2]}) రద్దు చేశాను.`, hi: m => `आपका अगला अलार्म (${m[1]}, ${m[2]}) रद्द कर दिया.` }],
  [/^Cancelled next Android reminder: (.+)$/s, { te: m => `తదుపరి రిమైండర్ రద్దు చేశాను: ${m[1]}`, hi: m => `अगला रिमाइंडर रद्द कर दिया: ${m[1]}` }],
  [/^(?:You have no upcoming alarms to cancel\.|No upcoming saved Android reminders(?: to cancel)?\.)$/, { te: () => 'రాబోయే అలారాలు ఏవీ లేవు.', hi: () => 'कोई आने वाला अलार्म नहीं है.' }],
  [/^What time should I set the alarm\?.*$/s, { te: () => 'అలారం ఏ సమయానికి పెట్టాలి? ఉదాహరణకు “రేపు ఉదయం 7:30” అని చెప్పండి.', hi: () => 'अलार्म किस समय का लगाऊँ? जैसे “कल सुबह 7:30” बोलिए.' }],
  [/^For which date\?.*$/s, { te: () => 'ఏ రోజుకి? ఈ రోజు, రేపు, లేదా తేదీ చెప్పండి.', hi: () => 'किस दिन के लिए? आज, कल, या तारीख बोलिए.' }],
  [/^That calendar date is invalid.*$/s, { te: () => 'ఆ తేదీ సరైనది కాదు. మళ్లీ చెప్పండి.', hi: () => 'वह तारीख सही नहीं है. फिर से बोलिए.' }],
  [/^That time has passed.*$/s, { te: () => 'ఆ సమయం అయిపోయింది. ముందు రాబోయే సమయం చెప్పండి.', hi: () => 'वह समय निकल गया. आगे का समय बोलिए.' }],
  [/^I could not save the alarm.*$/s, { te: () => 'అలారం సేవ్ చేయలేకపోయాను. సమయం మళ్లీ చెప్పండి.', hi: () => 'अलार्म सेव नहीं हो सका. समय फिर से बताइए.' }],
  [/^Opening the phone dialer for (.+?)\..*$/s, { te: m => `${m[1]} కోసం డయలర్ తెరుస్తున్నాను. కాల్ మీరే నొక్కండి.`, hi: m => `${m[1]} के लिए डायलर खोल रही हूँ. कॉल आप खुद दबाएँ.` }],
  [/^Opening dialer for (.+?)\..*$/s, { te: m => `${m[1]} కోసం డయలర్ తెరుస్తున్నాను. కాల్ మీరే నొక్కండి.`, hi: m => `${m[1]} के लिए डायलर खोल रही हूँ. कॉल आप खुद दबाएँ.` }],
  [/^Which phone number should I dial\?.*$/s, { te: () => 'ఏ నంబర్‌కి కాల్ చేయాలి? నంబర్ చెప్పండి.', hi: () => 'किस नंबर पर कॉल करूँ? नंबर बोलिए.' }],
  [/^Opening maps for (.+?)\..*$/s, { te: m => `${m[1]} కోసం మ్యాప్స్ తెరుస్తున్నాను.`, hi: m => `${m[1]} के लिए मैप्स खोल रही हूँ.` }],
  [/^Tell me a destination.*$/s, { te: () => 'ఎక్కడికి వెళ్లాలో చెప్పండి, ఉదాహరణకు: హైదరాబాద్ రైల్వే స్టేషన్‌కి దారి.', hi: () => 'कहाँ जाना है बताइए, जैसे: हैदराबाद रेलवे स्टेशन का रास्ता.' }],
  [/^Call request cancelled\..*$/s, { te: () => 'కాల్ రద్దు చేశాను.', hi: () => 'कॉल रद्द कर दी.' }],
  [/^Contact selection cancelled\..*$/s, { te: () => 'కాంటాక్ట్ ఎంపిక రద్దు అయింది.', hi: () => 'संपर्क चुनना रद्द हुआ.' }],
  [/^Incoming call answered\.$/, { te: () => 'కాల్ ఎత్తాను.', hi: () => 'कॉल उठा ली.' }],
  [/^Incoming call rejected\.$/, { te: () => 'కాల్ కట్ చేశాను.', hi: () => 'कॉल काट दी.' }],
  [/^No ringing call was available\.$/, { te: () => 'ఇప్పుడు ఏ కాల్ రావడం లేదు.', hi: () => 'अभी कोई कॉल नहीं आ रही.' }],
  [/^Opening SMS draft\..*$/s, { te: () => 'SMS డ్రాఫ్ట్ తెరుస్తున్నాను. చూసి మీరే Send నొక్కండి.', hi: () => 'SMS ड्राफ़्ट खोल रही हूँ. देखकर Send आप खुद दबाएँ.' }],
  [/^Listening stopped\.$/, { te: () => 'వినడం ఆపేశాను.', hi: () => 'सुनना बंद कर दिया.' }],
  [/^No speech detected.*$/s, { te: () => 'ఏమీ వినిపించలేదు. మైక్ చూసి మళ్లీ ప్రయత్నించండి.', hi: () => 'कुछ सुनाई नहीं दिया. माइक देखकर फिर कोशिश करें.' }],
  [/^(?:.*(?:is|are) only available (?:on|in the) Android(?: app)?\.?|.*requires Android\.?|.*Android-only\..*)$/s, { te: () => 'ఇది Svara Android యాప్‌లో మాత్రమే పనిచేస్తుంది.', hi: () => 'यह सिर्फ़ Svara Android ऐप में काम करता है.' }],
  [/^Battery percentage requires.*$/s, { te: () => 'ఇక్కడ బ్యాటరీ చదవలేను. Android యాప్‌లో “బ్యాటరీ ఎంత” అని అడగండి.', hi: () => 'यहाँ बैटरी नहीं पढ़ सकती. Android ऐप में “बैटरी कितनी है” पूछें.' }],
  [/^This system control requires.*$/s, { te: () => 'ఈ సెట్టింగ్ ఇక్కడ మార్చలేను. Android యాప్‌లో ప్రయత్నించండి.', hi: () => 'यह सेटिंग यहाँ नहीं बदल सकती. Android ऐप में आज़माएँ.' }],
  [/^Browsers cannot force-close.*$/s, { te: () => 'బ్రౌజర్ ఇతర యాప్‌లను మూసేయలేదు. నేను ఏదీ మూసేయలేదు.', hi: () => 'ब्राउज़र दूसरे ऐप बंद नहीं कर सकता. मैंने कुछ बंद नहीं किया.' }],
  [/^I can: .*$/s, { te: () => 'నేను సమయం, తేదీ, లెక్కలు, అలారాలు, కాల్స్, మ్యాప్స్, మ్యూజిక్, వాల్యూమ్, Wi-Fi, టార్చ్, సాధారణ ప్రశ్నలు చేయగలను. పూర్తి జాబితా “Capabilities”లో ఉంది.', hi: () => 'मैं समय, तारीख, हिसाब, अलार्म, कॉल, मैप्स, म्यूज़िक, वॉल्यूम, Wi-Fi, टॉर्च और सामान्य सवाल कर सकती हूँ. पूरी सूची “Capabilities” में है.' }]
];

export function localizeReply(text: string, lang: 'en' | 'te' | 'hi'): string {
  if (lang === 'en' || !text || /[ఀ-౿ऀ-ॿ]/.test(text)) return text;
  for (const [re, out] of RULES) { const m = text.match(re); if (m) return out[lang](m); }
  return text;
}
