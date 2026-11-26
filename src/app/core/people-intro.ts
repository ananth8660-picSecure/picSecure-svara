/**
 * "Hey Svara, this is Ananth" / "nenu Ananth" / "నా పేరు అనంత్" / "मेरा नाम अनंत है": a person introducing themselves,
 * so Svara learns their voice and greets them by name next time. Pure (tested without a phone).
 */

/** Words that follow "I am" / "nenu" / "main" but are not names ("I am hungry", "nenu ready", "main theek hoon"). */
const NOT_NAMES = new Set(('hungry tired fine ok okay good bad sad happy bored busy free back home here there ready done sick sorry '
  + 'going coming leaving late early sure not very so just also the a an your you me alone outside inside driving riding sleeping '
  + 'eating working listening waiting talking speaking calling asking thinking looking trying '
  + 'bagunna bagunnanu baagunnanu vastunna velthunna ready ikkada akkada intlo office lo '
  + 'theek thik thikh aa gaya ja raha raha hoon hun from at in on with to for of by near ghar par pe yahan wahan thak thaka bhookha bimar khush udaas '
  + 'market shop school college hospital road bus train bike car evaru evarini emi em enti kaun kya').split(' '));
/** Telugu/Hindi verb or case endings: "nenu market ki veltunna" is not a name. */
const VERBISH = /(?:unna|tunna|nnanu|anu|tanu|nanu|aali|ali|ledu|chanu|ochanu|ki|ku|lo|ga|kosam|raha|rahi|gaya|gayi)$/i;

const WAKE = /^(?:(?:hey|hi|hello|ok|okay)\s+)?(?:svara|swara|sara)[,\s]+/i;

const PATTERNS: RegExp[] = [
  // English
  /^(?:this is|it'?s|it is|my name is|my name'?s|call me|i am|i'?m)\s+(.+?)(?:\s+here|\s+speaking)?$/i,
  /^(?:remember|learn)\s+my\s+voice[,\s]+(?:i am|i'?m|my name is|this is)\s+(.+)$/i,
  // Telugu (romanised and script)
  /^(?:na|naa|naku|naaku)\s+peru\s+(.+?)(?:\s+(?:andi|anna))?$/i,
  /^(?:nenu|nen)\s+(.+?)(?:\s+(?:ni|nu|andi|ni andi|ninu))?$/i,
  /^నా\s*పేరు\s+(.+?)(?:\s+(?:అండి|అన్న))?$/u,
  /^నేను\s+(.+?)(?:\s+(?:ని|ను|అండి))?$/u,
  // Hindi (romanised and script)
  /^(?:mera|meraa)\s+naam\s+(.+?)(?:\s+(?:hai|he))?$/i,
  /^(?:main|mai|mein)\s+(.+?)\s+(?:hoon|hun|hu)$/i,
  /^मेरा\s+नाम\s+(.+?)(?:\s+है)?$/u,
  /^मैं\s+(.+?)\s+(?:हूँ|हूं|हु)$/u,
];

/** The introduced name ("Ananth"), or null when the sentence is not an introduction. */
export function introName(text: string): string | null {
  const q = text.trim().replace(/[.!?।]+$/u, '').replace(WAKE, '').trim();
  for (const re of PATTERNS) {
    const m = q.match(re);
    if (!m) continue;
    const name = m[1].trim().replace(/[^\p{L}\p{M} .'-]/gu, '').replace(/\s+/g, ' ').trim();
    const words = name.split(' ').filter(Boolean);
    // A name is one to three words, none of them a feeling/state/filler ("I am very tired").
    if (!words.length || words.length > 3 || name.length > 40) return null;
    if (words.some(w => NOT_NAMES.has(w.toLowerCase()))) return null;
    if (re.source.startsWith('^(?:nenu') || re.source.startsWith('^(?:main')) { if (words.length > 2 || words.some(w => VERBISH.test(w))) return null; }
    return words.map(w => w.charAt(0).toUpperCase() + w.slice(1)).join(' ');
  }
  return null;
}

/** "Who am I?" / "nenu evaru" / "main kaun hoon" / "నేను ఎవరు" / "मैं कौन हूँ". */
export function asksWhoIAm(text: string): boolean {
  const q = text.trim().toLowerCase().replace(/[.!?।]+$/u, '').replace(WAKE, '');
  return /^(?:who am i|do you know (?:me|who i am)|do you recognise me|do you recognize me|nenu evaru|nenu evarini|nenevaru|main kaun hoon|main kaun hu|నేను ఎవరు|నేను ఎవరిని|मैं कौन हूँ|मैं कौन हूं)$/u.test(q);
}
