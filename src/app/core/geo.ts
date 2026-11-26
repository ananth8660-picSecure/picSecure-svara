/**
 * "Hyderabad nundi Vizag ki entha duram?", "distance from Pune to Mumbai", "दिल्ली से आगरा कितनी दूर है": an
 * approximate road distance and drive time, worked out on the device from a built-in list of Indian cities and
 * towns (no internet, no API). Buttons then open the exact route, buses/trains, flights and hotels.
 * The place list is loaded only when a distance is asked (separate file), so the app stays small and fast.
 */
type Lang = 'en' | 'te' | 'hi';
export interface Place { name: string; lat: number; lng: number; state: string }
export interface Trip { from: string | null; to: string; how: boolean }

/** Old and short names people still say. */
const ALIASES: Record<string, string> = {
  vizag: 'Visakhapatnam', vishakapatnam: 'Visakhapatnam', vishakhapatnam: 'Visakhapatnam', bombay: 'Mumbai', madras: 'Chennai', calcutta: 'Kolkata',
  bangalore: 'Bengaluru', banglore: 'Bengaluru', trivandrum: 'Thiruvananthapuram', pondicherry: 'Puducherry', pondy: 'Puducherry', gurgaon: 'Gurugram',
  allahabad: 'Prayagraj', benares: 'Varanasi', banaras: 'Varanasi', kashi: 'Varanasi', baroda: 'Vadodara', poona: 'Pune', mysore: 'Mysuru',
  mangalore: 'Mangaluru', cochin: 'Kochi', calicut: 'Kozhikode', rajahmundry: 'Rajamahendravaram', rajamundry: 'Rajamahendravaram', hyd: 'Hyderabad',
  secunderabad: 'Secunderabad', delhi: 'New Delhi', 'new delhi': 'New Delhi', bezawada: 'Vijayawada', vja: 'Vijayawada', ooty: 'Udagamandalam',
  tirupathi: 'Tirupati', dilli: 'New Delhi', dillii: 'New Delhi', 'nayi dilli': 'New Delhi', dhilli: 'New Delhi', 'dhillii': 'New Delhi', tirumala: 'Tirupati', guntakal: 'Guntakal', simla: 'Shimla', cuttack: 'Cuttack', gauhati: 'Guwahati'
};

/** Big cities win a tie between similar names ("Jaipur" over "Jajpur", "Delhi" over "Dhali"). */
const MAJOR = new Set(['new delhi', 'delhi', 'mumbai', 'kolkata', 'chennai', 'bengaluru', 'hyderabad', 'ahmedabad', 'pune', 'surat', 'jaipur', 'lucknow', 'kanpur',
  'nagpur', 'indore', 'thane', 'bhopal', 'visakhapatnam', 'patna', 'vadodara', 'ghaziabad', 'ludhiana', 'agra', 'nashik', 'faridabad', 'meerut', 'rajkot',
  'varanasi', 'srinagar', 'aurangabad', 'dhanbad', 'amritsar', 'prayagraj', 'ranchi', 'howrah', 'coimbatore', 'jabalpur', 'gwalior', 'vijayawada', 'jodhpur',
  'madurai', 'raipur', 'kota', 'guwahati', 'chandigarh', 'solapur', 'tiruchirappalli', 'bareilly', 'mysuru', 'tiruppur', 'gurugram', 'aligarh', 'jalandhar',
  'bhubaneswar', 'salem', 'warangal', 'guntur', 'bhiwandi', 'saharanpur', 'gorakhpur', 'bikaner', 'amravati', 'noida', 'jamshedpur', 'bhilai', 'cuttack',
  'firozabad', 'kochi', 'nellore', 'bhavnagar', 'dehradun', 'durgapur', 'asansol', 'rourkela', 'nanded', 'kolhapur', 'ajmer', 'jamnagar', 'ujjain', 'siliguri',
  'jhansi', 'jammu', 'mangaluru', 'erode', 'belgaum', 'tirunelveli', 'gaya', 'udaipur', 'kakinada', 'davanagere', 'kozhikode', 'akola', 'kurnool',
  'rajamahendravaram', 'bokaro', 'bellary', 'patiala', 'agartala', 'bhagalpur', 'latur', 'dhule', 'korba', 'bhilwara', 'brahmapur', 'muzaffarpur', 'ahmednagar',
  'kollam', 'bilaspur', 'shahjahanpur', 'thrissur', 'alwar', 'kadapa', 'karimnagar', 'nizamabad', 'khammam', 'tirupati', 'anantapur', 'ongole', 'eluru',
  'srikakulam', 'vizianagaram', 'chittoor', 'machilipatnam', 'thiruvananthapuram', 'puducherry', 'shimla', 'panaji', 'gangtok', 'shillong', 'imphal', 'aizawl',
  'kohima', 'itanagar', 'leh', 'secunderabad', 'mahbubnagar', 'nalgonda', 'adilabad', 'siddipet', 'hanamkonda']);

const plain = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z ]/g, ' ').replace(/\s+/g, ' ').trim();

// Telugu and Devanagari → Latin letters, enough to match a spoken place name to its English spelling.
const TE: Record<string, string> = { 'అ': 'a', 'ఆ': 'aa', 'ఇ': 'i', 'ఈ': 'ii', 'ఉ': 'u', 'ఊ': 'uu', 'ఋ': 'ru', 'ఎ': 'e', 'ఏ': 'e', 'ఐ': 'ai', 'ఒ': 'o', 'ఓ': 'o', 'ఔ': 'au',
  'క': 'k', 'ఖ': 'kh', 'గ': 'g', 'ఘ': 'gh', 'ఙ': 'n', 'చ': 'ch', 'ఛ': 'chh', 'జ': 'j', 'ఝ': 'jh', 'ఞ': 'n', 'ట': 't', 'ఠ': 'th', 'డ': 'd', 'ఢ': 'dh', 'ణ': 'n',
  'త': 't', 'థ': 'th', 'ద': 'd', 'ధ': 'dh', 'న': 'n', 'ప': 'p', 'ఫ': 'ph', 'బ': 'b', 'భ': 'bh', 'మ': 'm', 'య': 'y', 'ర': 'r', 'ఱ': 'r', 'ల': 'l', 'ళ': 'l', 'వ': 'v',
  'శ': 'sh', 'ష': 'sh', 'స': 's', 'హ': 'h', 'ా': 'aa', 'ి': 'i', 'ీ': 'ii', 'ు': 'u', 'ూ': 'uu', 'ృ': 'ru', 'ె': 'e', 'ే': 'e', 'ై': 'ai', 'ొ': 'o', 'ో': 'o', 'ౌ': 'au',
  'ం': 'm', 'ః': 'h', '్': '' };
const HI: Record<string, string> = { 'अ': 'a', 'आ': 'aa', 'इ': 'i', 'ई': 'ii', 'उ': 'u', 'ऊ': 'uu', 'ऋ': 'ri', 'ए': 'e', 'ऐ': 'ai', 'ओ': 'o', 'औ': 'au',
  'क': 'k', 'ख': 'kh', 'ग': 'g', 'घ': 'gh', 'ङ': 'n', 'च': 'ch', 'छ': 'chh', 'ज': 'j', 'झ': 'jh', 'ञ': 'n', 'ट': 't', 'ठ': 'th', 'ड': 'd', 'ढ': 'dh', 'ण': 'n',
  'त': 't', 'थ': 'th', 'द': 'd', 'ध': 'dh', 'न': 'n', 'प': 'p', 'फ': 'ph', 'ब': 'b', 'भ': 'bh', 'म': 'm', 'य': 'y', 'र': 'r', 'ल': 'l', 'व': 'v', 'श': 'sh', 'ष': 'sh',
  'स': 's', 'ह': 'h', 'ा': 'aa', 'ि': 'i', 'ी': 'ii', 'ु': 'u', 'ू': 'uu', 'ृ': 'ri', 'े': 'e', 'ै': 'ai', 'ो': 'o', 'ौ': 'au', 'ं': 'n', 'ँ': 'n', 'ः': 'h', '्': '', '़': '' };
const CONSONANT = /[క-హ]|[क-ह]/u;
const SIGN = /[ా-్ౕౖ]|[ा-्ँंः़]/u; // vowel signs, anusvara, virama
export function toLatin(s: string): string {
  const chars = [...s.normalize('NFC')];
  let out = '';
  chars.forEach((c, i) => {
    const m = TE[c] ?? HI[c];
    if (m === undefined) { out += c; return; }
    out += m;
    if (!CONSONANT.test(c)) return;
    const next = chars[i + 1];
    // Inherent "a" after a consonant, unless a vowel sign or virama follows; Hindi drops it at the end of a word.
    if (next && SIGN.test(next) && next !== 'ం' && next !== 'ं' && next !== 'ँ' && next !== 'ः' && next !== 'ః') return;
    if (HI[c] && (!next || /\s/.test(next))) return;
    out += 'a';
  });
  return out;
}

/** Spelling-proof key: consonants only (y counted as a vowel), v≈w, s≈sh, doubles collapsed. */
export function skeleton(s: string): string {
  return plain(toLatin(s)).replace(/\s/g, '').replace(/w/g, 'v').replace(/z/g, 'j').replace(/q/g, 'k').replace(/ph/g, 'f').replace(/h/g, '')
    .replace(/m/g, 'n').replace(/[aeiouy]/g, '').replace(/(.)\1+/g, '$1');
}

export interface Airport { code: string; name: string; city: string; lat: number; lng: number }
let airports: Airport[] = [];
/** Airports with scheduled flights near a point (nearest first), within `maxKm`. Call loadPlaces() first. */
export function nearAirports(p: { lat: number; lng: number }, maxKm = 150, n = 1): (Airport & { km: number })[] {
  return airports.map(a => ({ ...a, km: Math.round(crowKm(p, a) * 1.2) })).filter(a => a.km <= maxKm).sort((a, b) => a.km - b.km).slice(0, n);
}

let places: Place[] | null = null;
let byName: Map<string, Place[]> | null = null;
let bySkel: Map<string, Place[]> | null = null;
/** Loads the built-in place list once (a separate, lazily loaded file). */
export async function loadPlaces(): Promise<Place[]> {
  if (places) return places;
  const { PLACES, STATES, AIRPORTS } = await import('./geo-data');
  places = PLACES.map(([name, lat, lng, st]) => ({ name, lat, lng, state: STATES[st] ?? '' }));
  airports = AIRPORTS.map(([code, name, city, lat, lng]) => ({ code, name, city, lat, lng }));
  byName = new Map(); bySkel = new Map();
  for (const p of places) {
    const n = plain(p.name), k = skeleton(p.name);
    (byName.get(n) ?? byName.set(n, []).get(n)!).push(p);
    (bySkel.get(k) ?? bySkel.set(k, []).get(k)!).push(p);
  }
  return places;
}

const edit = (a: string, b: string) => {
  const d = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) { let prev = d[0]; d[0] = i; for (let j = 1; j <= b.length; j++) { const t = d[j]; d[j] = Math.min(d[j] + 1, d[j - 1] + 1, prev + (a[i - 1] === b[j - 1] ? 0 : 1)); prev = t; } }
  return d[b.length];
};

/** The place a spoken name means ("Vizag", "విశాఖపట్నం", "दिल्ली"), or null. Call loadPlaces() first. */
export function findPlace(said: string): Place | null {
  if (!byName || !bySkel) return null;
  const raw = said.trim().replace(/\s+(?:city|town|nagaram|పట్టణం|నగరం|शहर)$/iu, '');
  const latin = plain(toLatin(raw));
  const alias = ALIASES[latin] ?? ALIASES[latin.replace(/\s/g, '')];
  if (alias) return byName.get(plain(alias))?.[0] ?? null;
  const exact = byName.get(latin);
  if (exact?.length) return exact[0];
  // Major cities by sound even when not spelled the same way ("dillii" → Delhi, "jayapur" → Jaipur).
  const options = bySkel.get(skeleton(raw)) ?? [];
  if (!options.length) return null;
  const score = (p: Place) => edit(plain(p.name), latin) - (MAJOR.has(plain(p.name)) ? 2.5 : 0);
  return options.slice().sort((a, b) => score(a) - score(b))[0];
}

const STRIP = /^(?:(?:hey|hi|ok)\s+)?(?:svara|swara)[,\s]+/i;
/**
 * A distance / "how do I get there" question: from (null = where I am now) and to. Null when it isn't one.
 */
export function parseTrip(input: string): Trip | null {
  // "… ikkade chepu, maps open cheyaku" / "just tell me here, don't open maps": instructions about how to answer
  // (Svara answers right here anyway), not part of the places.
  const q = input.trim().replace(/[?？!।.]+$/u, '').replace(STRIP, '').trim()
    .replace(/[,\s]+(?:(?:ikkade|ikkada|ikade|here|ide)\s*(?:chepu|cheppu|cheppandi|chepandi|only|matrame)?|(?:maps?|google maps?)\s*(?:open\s*)?(?:cheyaku|cheyyaku|cheyakandi|vaddu|mat kholo|mat kholna)|(?:don'?t|do not|dont)\s+open\s+(?:the\s+)?maps?|(?:just\s+)?tell me here|ఇక్కడే\s*చెప్పు|మ్యాప్స్?\s*(?:ఓపెన్\s*)?చేయకు|मैप\s*मत\s*खोलो|यहीं\s*बताओ)(?=[,\s]|$)/giu, ' ')
    .replace(/[,\s]+(?:(?:ikkade|ikkada|ikade|here|ide)\s*(?:chepu|cheppu|cheppandi|chepandi|only|matrame)?|(?:maps?|google maps?)\s*(?:open\s*)?(?:cheyaku|cheyyaku|cheyakandi|vaddu|mat kholo|mat kholna)|(?:don'?t|do not|dont)\s+open\s+(?:the\s+)?maps?)(?=[,\s]|$)/giu, ' ')
    .replace(/\s+/g, ' ').trim();
  const how = /\b(?:how (?:to|do i|can i|should i) (?:go|get|reach|travel)|ela (?:vellali|velali|vellaali|vellochu|reach avvali)|kaise (?:jaye|jaaye|jaayen|jaun|pahunche|pahuchen))\b|ఎలా (?:వెళ్ళాలి|వెళ్లాలి|వెళ్ళొచ్చు)|कैसे (?:जाएं|जाएँ|जाऊं|जाऊँ|पहुंचे|पहुँचें)/iu.test(q);
  const pairs: [RegExp, boolean][] = [
    [/^(?:what(?:'s| is) the )?distance (?:from|between) (.+?) (?:to|and) (.+?)(?: by road| by car)?$/i, false],
    [/^how (?:far|many (?:km|kilometers|kilometres)) is (.+?) from (.+)$/i, true],
    [/^how (?:far|many (?:km|kilometers|kilometres)) (?:is it )?(?:from )?(.+?) to (.+)$/i, false],
    [/^how (?:to|do i|can i) (?:go|get|reach|travel) (?:from )?(.+?) to (.+)$/i, false],
    [/^(.+?) (?:to|2) (.+?) (?:distance|how far|kitna door|kitni door|entha duram|enta duram|ela vellali|km)$/i, false],
    [/^(.+?) (?:nundi|nunchi|nuchi|ninchi) (.+?)(?: ki| ku| varaku)? (?:entha|enta|enni) (?:duram|dooram|distance|km|kilometers)$/i, false],
    [/^(.+?) (?:nundi|nunchi|nuchi) (.+?)(?: ki| ku)? ela (?:vellali|velali|vellaali|vellochu)$/i, false],
    [/^(.+?)\s*(?:నుండి|నుంచి)\s+(.+?)\s*(?:కి|కు|వరకు)?\s*(?:ఎంత|ఎన్ని)\s*(?:దూరం|కిలోమీటర్లు|కి\.మీ)$/u, false],
    [/^(.+?)\s*(?:నుండి|నుంచి)\s+(.+?)\s*(?:కి|కు)?\s*ఎలా\s*(?:వెళ్ళాలి|వెళ్లాలి)$/u, false],
    [/^(.+?) se (.+?) (?:kitni|kitna) (?:door|dur|doori|duri|distance|km)(?: hai)?$/i, false],
    [/^(.+?) se (.+?) kaise (?:jaye|jaaye|jaayen|jaun|pahunche)$/i, false],
    [/^(.+?)\s+से\s+(.+?)\s+(?:कितनी|कितना)\s+(?:दूर|दूरी|किलोमीटर)(?:\s+है)?$/u, false],
    [/^(.+?)\s+से\s+(.+?)\s+(?:की दूरी|कैसे जाएं|कैसे जाएँ|कैसे पहुंचे)(?:\s+(?:क्या है|बताओ))?$/u, false]
  ];
  for (const [re, swapped] of pairs) {
    const m = q.match(re);
    if (m?.[1] && m[2]) return swapped ? { from: clean(m[2]), to: clean(m[1]), how } : { from: clean(m[1]), to: clean(m[2]), how };
  }
  const one =
    q.match(/^how far is (.+?)(?: from here)?$/i) ?? q.match(/^how (?:to|do i|can i) (?:go|get|reach) (?:to )?(.+)$/i) ??
    q.match(/^(.+?) (?:ki|ku) (?:entha|enta) (?:duram|dooram|distance)$/i) ?? q.match(/^(.+?) (?:ki|ku) ela (?:vellali|velali|vellochu)$/i) ??
    q.match(/^(.+?)\s*(?:కి|కు)\s*(?:ఎంత దూరం|ఎలా వెళ్ళాలి|ఎలా వెళ్లాలి)$/u) ??
    q.match(/^(.+?) (?:kitni|kitna) (?:door|dur) hai$/i) ?? q.match(/^(.+?) kaise (?:jaye|jaaye|jaun|pahunche)$/i) ??
    q.match(/^(.+?)\s+(?:कितनी दूर है|कैसे जाएं|कैसे जाएँ|कैसे पहुंचे)$/u);
  return one?.[1] ? { from: null, to: clean(one[1]), how } : null;
}
const clean = (s: string) => s.trim().replace(/^(?:the|from|to)\s+/i, '').replace(/\s+(?:ki|ku|ko|ke|tak|varaku)$/i, '').replace(/\s*(?:కి|కు|వరకు)$/u, '').trim();

/** Great-circle distance in km. */
export function crowKm(a: { lat: number; lng: number }, b: { lat: number; lng: number }): number {
  const r = (d: number) => d * Math.PI / 180, R = 6371;
  const h = Math.sin(r(b.lat - a.lat) / 2) ** 2 + Math.cos(r(a.lat)) * Math.cos(r(b.lat)) * Math.sin(r(b.lng - a.lng) / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

/**
 * Road distance from the straight line, calibrated on real Indian routes (Guntur–Hyderabad ≈ 270 km, Ongole–Hyderabad
 * ≈ 315, Pune–Mumbai ≈ 150, Delhi–Jaipur ≈ 280, Hyderabad–Bengaluru ≈ 570): towns wind more, highways less.
 * Average speed ~40 km/h for short trips, ~55 km/h on highways.
 */
export function estimate(crow: number): { roadKm: number; minutes: number } {
  const road = crow * (crow < 30 ? 1.4 : crow < 150 ? 1.25 : 1.17);
  const roadKm = road < 20 ? Math.max(1, Math.round(road)) : road < 100 ? Math.round(road / 5) * 5 : Math.round(road / 10) * 10;
  const minutes = Math.round((road / (road < 60 ? 40 : 55)) * 60 / 5) * 5 || 5;
  return { roadKm, minutes };
}

export function duration(min: number, lang: Lang): string {
  const h = Math.floor(min / 60), m = min % 60;
  if (lang === 'te') return [h ? `${h} గంట${h > 1 ? 'లు' : ''}` : '', m ? `${m} నిమిషాలు` : ''].filter(Boolean).join(' ');
  if (lang === 'hi') return [h ? `${h} घंटे` : '', m ? `${m} मिनट` : ''].filter(Boolean).join(' ');
  return [h ? `${h} hour${h > 1 ? 's' : ''}` : '', m ? `${m} min` : ''].filter(Boolean).join(' ');
}

const LABELS: Record<string, Record<Lang, string>> = {
  route: { en: 'Exact route', te: 'సరైన రూట్', hi: 'सही रास्ता' },
  transit: { en: 'Bus / train', te: 'బస్ / ట్రైన్', hi: 'बस / ट्रेन' },
  trains: { en: 'Trains', te: 'ట్రైన్లు', hi: 'ट्रेनें' },
  buses: { en: 'Buses', te: 'బస్సులు', hi: 'बसें' },
  flights: { en: 'Flights', te: 'ఫ్లైట్లు', hi: 'फ़्लाइट' },
  hotels: { en: 'Hotels in {p}', te: '{p}లో హోటళ్లు', hi: '{p} में होटल' },
  booking: { en: 'Book a hotel', te: 'హోటల్ బుక్ చేయండి', hi: 'होटल बुक करें' }
};

/** Buttons for a trip: exact route by car, buses/trains, flights for long trips, and hotels at the destination. */
export function tripActions(from: string | null, to: string, km: number | null, lang: Lang): { label: string; url: string }[] {
  const e = encodeURIComponent, origin = from ? `&origin=${e(from)}` : '';
  const out = [
    { label: LABELS['route'][lang], url: `https://www.google.com/maps/dir/?api=1${origin}&destination=${e(to)}&travelmode=driving` },
    { label: LABELS['transit'][lang], url: `https://www.google.com/maps/dir/?api=1${origin}&destination=${e(to)}&travelmode=transit` }
  ];
  if (from) {
    out.push({ label: LABELS['trains'][lang], url: `https://www.google.com/search?q=${e(`trains from ${from} to ${to}`)}` });
    out.push({ label: LABELS['buses'][lang], url: `https://www.redbus.in/search?fromCityName=${e(from)}&toCityName=${e(to)}` });
    if (km === null || km >= 350) out.push({ label: LABELS['flights'][lang], url: `https://www.google.com/travel/flights?q=${e(`flights from ${from} to ${to}`)}` });
  }
  out.push({ label: LABELS['hotels'][lang].replace('{p}', to), url: `https://www.google.com/maps/search/?api=1&query=${e('hotels in ' + to)}` });
  out.push({ label: LABELS['booking'][lang], url: `https://www.booking.com/searchresults.html?ss=${e(to)}` });
  return out;
}

/** "How to get there" lines: by train (main stations) and by air (nearest airports, long trips only). */
export const TRAVEL_TEXT: Record<'train' | 'flight' | 'noFlight' | 'road', Record<Lang, string>> = {
  road: { en: 'By road: car, or a bus from {a} to {b}.', te: 'రోడ్డు మార్గం: కారు, లేదా {a} నుండి {b} కి బస్సు.', hi: 'सड़क से: कार, या {a} से {b} की बस.' },
  train: { en: 'By train: from {s1} to {s2}.', te: 'ట్రైన్‌లో: {s1} నుండి {s2} కి.', hi: 'ट्रेन से: {s1} से {s2} तक.' },
  flight: { en: 'By air: fly from {p1} ({c1}, {k1} km from {a}) to {p2} ({c2}, {k2} km from {b}).', te: 'విమానంలో: {p1} ({c1}, {a} నుండి {k1} కి.మీ.) నుండి {p2} ({c2}, {b} నుండి {k2} కి.మీ.) కి.', hi: 'हवाई जहाज़ से: {p1} ({c1}, {a} से {k1} किमी) से {p2} ({c2}, {b} से {k2} किमी) तक.' },
  noFlight: { en: 'Flights don’t make sense for this distance.', te: 'ఈ దూరానికి ఫ్లైట్ అవసరం లేదు.', hi: 'इतनी दूरी के लिए फ़्लाइट की ज़रूरत नहीं.' }
};

/** The travel lines for a trip; stations come from the caller (looked up online), airports from the built-in list. */
export function travelLines(a: { name: string; lat: number; lng: number }, b: { name: string; lat: number; lng: number }, roadKm: number,
  stations: { from: string | null; to: string | null }, lang: Lang): string[] {
  const lines = [TRAVEL_TEXT.road[lang].replace('{a}', a.name).replace('{b}', b.name)];
  if (stations.from && stations.to && stations.from !== stations.to) lines.push(TRAVEL_TEXT.train[lang].replace('{s1}', stations.from).replace('{s2}', stations.to));
  if (roadKm >= 350) {
    const [p1] = nearAirports(a), [p2] = nearAirports(b);
    if (p1 && p2 && p1.code !== p2.code) lines.push(TRAVEL_TEXT.flight[lang].replace('{p1}', p1.name).replace('{c1}', p1.code).replace('{k1}', String(p1.km)).replace('{a}', a.name)
      .replace('{p2}', p2.name).replace('{c2}', p2.code).replace('{k2}', String(p2.km)).replace('{b}', b.name));
  }
  return lines;
}

export const TRIP_TEXT: Record<'distance' | 'distanceHere' | 'unknown' | 'noLocation', Record<Lang, string>> = {
  distance: {
    en: '{a} to {b} is about {km} km by road. By car it takes about {t}. Tap “Exact route” for the live route and traffic.',
    te: '{a} నుండి {b} కి రోడ్డు మీద దాదాపు {km} కి.మీ. కారులో దాదాపు {t} పడుతుంది. లైవ్ రూట్, ట్రాఫిక్ కోసం “సరైన రూట్” నొక్కండి.',
    hi: '{a} से {b} सड़क से लगभग {km} किमी है. कार से लगभग {t} लगते हैं. लाइव रास्ते और ट्रैफ़िक के लिए “सही रास्ता” दबाएँ.'
  },
  distanceHere: {
    en: '{b} is about {km} km by road from where you are. By car it takes about {t}.',
    te: 'మీరు ఉన్న చోటు నుండి {b} రోడ్డు మీద దాదాపు {km} కి.మీ. కారులో దాదాపు {t} పడుతుంది.',
    hi: 'आप जहाँ हैं वहाँ से {b} सड़क से लगभग {km} किमी है. कार से लगभग {t} लगते हैं.'
  },
  unknown: {
    en: 'I couldn’t find “{p}” in my list of places. Tap “Exact route” to see it on the map.',
    te: 'నా ఊళ్ల జాబితాలో “{p}” దొరకలేదు. మ్యాప్‌లో చూడటానికి “సరైన రూట్” నొక్కండి.',
    hi: 'मेरी जगहों की सूची में “{p}” नहीं मिला. नक्शे पर देखने के लिए “सही रास्ता” दबाएँ.'
  },
  noLocation: {
    en: 'I need to know where you are for that. Allow location, or say both places, like “Hyderabad to {b} distance”.',
    te: 'దానికి మీరు ఎక్కడ ఉన్నారో తెలియాలి. లొకేషన్ అనుమతి ఇవ్వండి, లేదా “హైదరాబాద్ నుండి {b} కి ఎంత దూరం” అని రెండు ఊళ్లూ చెప్పండి.',
    hi: 'इसके लिए आपकी जगह पता होनी चाहिए. लोकेशन की अनुमति दें, या “हैदराबाद से {b} कितनी दूर” जैसे दोनों जगहें बोलें.'
  }
};
