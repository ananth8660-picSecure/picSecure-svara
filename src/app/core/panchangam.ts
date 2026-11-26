/**
 * Panchangam on the phone — no internet, no website: the Sun and Moon positions are computed here (Meeus,
 * "Astronomical Algorithms": Sun ch. 25, Moon ch. 47 full series; Lahiri ayanamsa), for the person's town.
 * Tithi, nakshatra, yoga, karana with their end times, vaaram, masam, paksham, samvatsaram, sunrise / sunset,
 * rahu kalam, yamagandam, gulika kalam, abhijit muhurtham; next amavasya / pournami / ekadashi.
 * Checked against an independent ephemeris (tools/panchangam/check.py): Moon within ~0.01°, end times within ~2 min.
 * Times are India Standard Time.
 */
import type { PanchangamAsk } from './panchangam-ask';
export type { PanchangamAsk } from './panchangam-ask';
export type PLang = 'en' | 'te' | 'hi';
const RAD = Math.PI / 180, DAY = 86_400_000, IST = 5.5 * 3_600_000;
const norm = (d: number) => ((d % 360) + 360) % 360;
const sin = (d: number) => Math.sin(d * RAD), cos = (d: number) => Math.cos(d * RAD);
const jd = (ms: number) => ms / DAY + 2440587.5;
/** Julian centuries (TT; ΔT ≈ 69 s) from J2000. */
const cent = (ms: number) => (jd(ms + 69_000) - 2451545) / 36525;

/** Apparent geocentric longitude of the Sun (degrees, tropical). */
export function sunLon(ms: number): number {
  const T = cent(ms);
  const L0 = 280.46646 + 36000.76983 * T + 0.0003032 * T * T;
  const M = 357.52911 + 35999.05029 * T - 0.0001537 * T * T;
  const C = (1.914602 - 0.004817 * T - 0.000014 * T * T) * sin(M) + (0.019993 - 0.000101 * T) * sin(2 * M) + 0.000289 * sin(3 * M);
  const om = 125.04 - 1934.136 * T;
  return norm(L0 + C - 0.00569 - 0.00478 * sin(om));
}

// Meeus table 47.A (longitude): D, M, M', F, coefficient (1e-6 degree).
const ML: number[][] = [
  [0,0,1,0,6288774],[2,0,-1,0,1274027],[2,0,0,0,658314],[0,0,2,0,213618],[0,1,0,0,-185116],[0,0,0,2,-114332],[2,0,-2,0,58793],
  [2,-1,-1,0,57066],[2,0,1,0,53322],[2,-1,0,0,45758],[0,1,-1,0,-40923],[1,0,0,0,-34720],[0,1,1,0,-30383],[2,0,0,-2,15327],
  [0,0,1,2,-12528],[0,0,1,-2,10980],[4,0,-1,0,10675],[0,0,3,0,10034],[4,0,-2,0,8548],[2,1,-1,0,-7888],[2,1,0,0,-6766],
  [1,0,-1,0,-5163],[1,1,0,0,4987],[2,-1,1,0,4036],[2,0,2,0,3994],[4,0,0,0,3861],[2,0,-3,0,3665],[0,1,-2,0,-2689],
  [2,0,-1,2,-2602],[2,-1,-2,0,2390],[1,0,1,0,-2348],[2,-2,0,0,2236],[0,1,2,0,-2120],[0,2,0,0,-2069],[2,-2,-1,0,2048],
  [2,0,1,-2,-1773],[2,0,0,2,-1595],[4,-1,-1,0,1215],[0,0,2,2,-1110],[3,0,-1,0,-892],[2,1,1,0,-810],[4,-1,-2,0,759],
  [0,2,-1,0,-713],[2,2,-1,0,-700],[2,1,-2,0,691],[2,-1,0,-2,596],[4,0,1,0,549],[0,0,4,0,537],[4,-1,0,0,520],
  [1,0,-2,0,-487],[2,1,0,-2,-399],[0,0,2,-2,-381],[1,1,1,0,351],[3,0,-2,0,-340],[4,0,-3,0,330],[2,-1,2,0,327],
  [0,2,1,0,-323],[1,1,-1,0,299],[2,0,3,0,294]
];
/** Apparent geocentric longitude of the Moon (degrees, tropical). */
export function moonLon(ms: number): number {
  const T = cent(ms), T2 = T * T, T3 = T2 * T, T4 = T3 * T;
  const Lp = 218.3164477 + 481267.88123421 * T - 0.0015786 * T2 + T3 / 538841 - T4 / 65194000;
  const D = 297.8501921 + 445267.1114034 * T - 0.0018819 * T2 + T3 / 545868 - T4 / 113065000;
  const M = 357.5291092 + 35999.0502909 * T - 0.0001536 * T2 + T3 / 24490000;
  const Mp = 134.9633964 + 477198.8675055 * T + 0.0087414 * T2 + T3 / 69699 - T4 / 14712000;
  const F = 93.272095 + 483202.0175233 * T - 0.0036539 * T2 - T3 / 3526000 + T4 / 863310000;
  const E = 1 - 0.002516 * T - 0.0000074 * T2;
  let s = 0;
  for (const [d, m, mp, f, c] of ML) s += c * (Math.abs(m) === 1 ? E : m ? E * E : 1) * sin(d * D + m * M + mp * Mp + f * F);
  s += 3958 * sin(119.75 + 131.849 * T) + 1962 * sin(Lp - F) + 318 * sin(53.09 + 479264.29 * T);
  const om = 125.04452 - 1934.136261 * T;
  return norm(Lp + s / 1e6 - 0.004778 * sin(om));
}
/** Lahiri (Chitrapaksha) ayanamsa, degrees. */
export const ayanamsa = (ms: number) => { const T = cent(ms); return 23.85709 + 1.396971 * T + 0.000308 * T * T; };

/** Sunrise / sunset (upper limb, refraction) for a date (IST calendar day) at lat/lon. */
export function sunTimes(utcMidnightOfDate: number, lat: number, lon: number): { rise: number; set: number } {
  const event = (sign: -1 | 1) => {
    let t = utcMidnightOfDate + 12 * 3_600_000 - (lon / 15) * 3_600_000;   // local solar noon (UTC ms)
    for (let i = 0; i < 5; i++) {
      const T = cent(t), lam = sunLon(t), eps = 23.439291 - 0.0130042 * T + 0.00256 * cos(125.04 - 1934.136 * T);
      const ra = norm(Math.atan2(cos(eps) * sin(lam), cos(lam)) / RAD), dec = Math.asin(sin(eps) * sin(lam)) / RAD;
      const gmst = norm(280.46061837 + 360.98564736629 * (jd(t) - 2451545));
      const cosH = (sin(-0.833) - sin(lat) * sin(dec)) / (cos(lat) * cos(dec));
      const H0 = Math.acos(Math.max(-1, Math.min(1, cosH))) / RAD;
      const H = norm(gmst + lon - ra + 180) - 180;                          // hour angle now, −180…180
      t += ((sign * H0 - H) / 360.98564736629) * DAY;
    }
    return t;
  };
  return { rise: event(-1), set: event(1) };
}

const diff = (ms: number) => norm(moonLon(ms) - sunLon(ms));
const nak = (ms: number) => norm(moonLon(ms) - ayanamsa(ms));
const yog = (ms: number) => norm(moonLon(ms) + sunLon(ms) - 2 * ayanamsa(ms));
/** When f(t) (growing ~rate°/day) next reaches `target` (mod 360) after t0. */
function reach(f: (ms: number) => number, t0: number, target: number, rate: number): number {
  let t = t0 + (norm(target - f(t0)) / rate) * DAY;
  for (let i = 0; i < 8; i++) {
    let delta = norm(target - f(t)); if (delta > 180) delta -= 360;
    if (Math.abs(delta) < 1e-5) break;
    t += (delta / rate) * DAY;
  }
  return t;
}

const N = {
  tithi: {
    en: ['Pratipada','Dwitiya','Tritiya','Chaturthi','Panchami','Shashthi','Saptami','Ashtami','Navami','Dashami','Ekadashi','Dwadashi','Trayodashi','Chaturdashi','Purnima','Amavasya'],
    te: ['పాడ్యమి','విదియ','తదియ','చవితి','పంచమి','షష్ఠి','సప్తమి','అష్టమి','నవమి','దశమి','ఏకాదశి','ద్వాదశి','త్రయోదశి','చతుర్దశి','పౌర్ణమి','అమావాస్య'],
    hi: ['प्रतिपदा','द्वितीया','तृतीया','चतुर्थी','पंचमी','षष्ठी','सप्तमी','अष्टमी','नवमी','दशमी','एकादशी','द्वादशी','त्रयोदशी','चतुर्दशी','पूर्णिमा','अमावस्या']
  },
  paksha: { en: ['Shukla Paksha', 'Krishna Paksha'], te: ['శుక్ల పక్షం', 'కృష్ణ పక్షం'], hi: ['शुक्ल पक्ष', 'कृष्ण पक्ष'] },
  nak: {
    en: ['Ashwini','Bharani','Krittika','Rohini','Mrigashira','Ardra','Punarvasu','Pushya','Ashlesha','Magha','Purva Phalguni','Uttara Phalguni','Hasta','Chitra','Swati','Vishakha','Anuradha','Jyeshtha','Mula','Purva Ashadha','Uttara Ashadha','Shravana','Dhanishta','Shatabhisha','Purva Bhadrapada','Uttara Bhadrapada','Revati'],
    te: ['అశ్విని','భరణి','కృత్తిక','రోహిణి','మృగశిర','ఆర్ద్ర','పునర్వసు','పుష్యమి','ఆశ్లేష','మఖ','పుబ్బ','ఉత్తర','హస్త','చిత్త','స్వాతి','విశాఖ','అనూరాధ','జ్యేష్ఠ','మూల','పూర్వాషాఢ','ఉత్తరాషాఢ','శ్రవణం','ధనిష్ఠ','శతభిషం','పూర్వాభాద్ర','ఉత్తరాభాద్ర','రేవతి'],
    hi: ['अश्विनी','भरणी','कृत्तिका','रोहिणी','मृगशिरा','आर्द्रा','पुनर्वसु','पुष्य','आश्लेषा','मघा','पूर्वा फाल्गुनी','उत्तरा फाल्गुनी','हस्त','चित्रा','स्वाती','विशाखा','अनुराधा','ज्येष्ठा','मूल','पूर्वाषाढ़ा','उत्तराषाढ़ा','श्रवण','धनिष्ठा','शतभिषा','पूर्वा भाद्रपद','उत्तरा भाद्रपद','रेवती']
  },
  yoga: {
    en: ['Vishkambha','Priti','Ayushman','Saubhagya','Shobhana','Atiganda','Sukarma','Dhriti','Shula','Ganda','Vriddhi','Dhruva','Vyaghata','Harshana','Vajra','Siddhi','Vyatipata','Variyan','Parigha','Shiva','Siddha','Sadhya','Shubha','Shukla','Brahma','Indra','Vaidhriti'],
    te: ['విష్కంభం','ప్రీతి','ఆయుష్మాన్','సౌభాగ్యం','శోభనం','అతిగండం','సుకర్మ','ధృతి','శూలం','గండం','వృద్ధి','ధ్రువం','వ్యాఘాతం','హర్షణం','వజ్రం','సిద్ధి','వ్యతీపాతం','వరీయాన్','పరిఘం','శివం','సిద్ధం','సాధ్యం','శుభం','శుక్లం','బ్రహ్మ','ఐంద్రం','వైధృతి'],
    hi: ['विष्कुम्भ','प्रीति','आयुष्मान','सौभाग्य','शोभन','अतिगण्ड','सुकर्मा','धृति','शूल','गण्ड','वृद्धि','ध्रुव','व्याघात','हर्षण','वज्र','सिद्धि','व्यतीपात','वरीयान','परिघ','शिव','सिद्ध','साध्य','शुभ','शुक्ल','ब्रह्म','इन्द्र','वैधृति']
  },
  karana: {
    en: ['Bava','Balava','Kaulava','Taitila','Gara','Vanija','Vishti','Shakuni','Chatushpada','Naga','Kimstughna'],
    te: ['బవ','బాలవ','కౌలవ','తైతుల','గరజ','వణిజ','విష్టి','శకుని','చతుష్పాత్','నాగవం','కింస్తుఘ్నం'],
    hi: ['बव','बालव','कौलव','तैतिल','गर','वणिज','विष्टि','शकुनि','चतुष्पद','नाग','किंस्तुघ्न']
  },
  masa: {
    en: ['Chaitra','Vaishakha','Jyeshtha','Ashadha','Shravana','Bhadrapada','Ashwayuja','Kartika','Margashira','Pushya','Magha','Phalguna'],
    te: ['చైత్రం','వైశాఖం','జ్యేష్ఠం','ఆషాఢం','శ్రావణం','భాద్రపదం','ఆశ్వయుజం','కార్తీకం','మార్గశిరం','పుష్యం','మాఘం','ఫాల్గుణం'],
    hi: ['चैत्र','वैशाख','ज्येष्ठ','आषाढ़','श्रावण','भाद्रपद','आश्विन','कार्तिक','मार्गशीर्ष','पौष','माघ','फाल्गुन']
  },
  vaara: {
    en: ['Sunday','Monday','Tuesday','Wednesday','Thursday','Friday','Saturday'],
    te: ['ఆదివారం','సోమవారం','మంగళవారం','బుధవారం','గురువారం','శుక్రవారం','శనివారం'],
    hi: ['रविवार','सोमवार','मंगलवार','बुधवार','गुरुवार','शुक्रवार','शनिवार']
  },
  samvat: {
    en: ['Prabhava','Vibhava','Shukla','Pramoduta','Prajotpatti','Angirasa','Shrimukha','Bhava','Yuva','Dhatu','Ishvara','Bahudhanya','Pramathi','Vikrama','Vrisha','Chitrabhanu','Svabhanu','Tarana','Parthiva','Vyaya','Sarvajit','Sarvadhari','Virodhi','Vikriti','Khara','Nandana','Vijaya','Jaya','Manmatha','Durmukhi','Hevilambi','Vilambi','Vikari','Sharvari','Plava','Shubhakrit','Shobhakrit','Krodhi','Vishvavasu','Parabhava','Plavanga','Kilaka','Saumya','Sadharana','Virodhikrit','Paridhavi','Pramadicha','Ananda','Rakshasa','Nala','Pingala','Kalayukti','Siddharthi','Raudri','Durmati','Dundubhi','Rudhirodgari','Raktakshi','Krodhana','Akshaya'],
    te: ['ప్రభవ','విభవ','శుక్ల','ప్రమోదూత','ప్రజోత్పత్తి','ఆంగీరస','శ్రీముఖ','భావ','యువ','ధాత','ఈశ్వర','బహుధాన్య','ప్రమాది','విక్రమ','వృష','చిత్రభాను','స్వభాను','తారణ','పార్థివ','వ్యయ','సర్వజిత్','సర్వధారి','విరోధి','వికృతి','ఖర','నందన','విజయ','జయ','మన్మథ','దుర్ముఖి','హేవిళంబి','విళంబి','వికారి','శార్వరి','ప్లవ','శుభకృత్','శోభకృత్','క్రోధి','విశ్వావసు','పరాభవ','ప్లవంగ','కీలక','సౌమ్య','సాధారణ','విరోధికృత్','పరీధావి','ప్రమాదీచ','ఆనంద','రాక్షస','నల','పింగళ','కాళయుక్తి','సిద్ధార్థి','రౌద్రి','దుర్మతి','దుందుభి','రుధిరోద్గారి','రక్తాక్షి','క్రోధన','అక్షయ']
  }
};
// Which eighth of the daytime: rahu kalam, yamagandam, gulika kalam (Sunday … Saturday).
const RAHU = [8, 2, 7, 5, 6, 4, 3], YAMA = [5, 4, 3, 2, 1, 7, 6], GULIKA = [7, 6, 5, 4, 3, 2, 1];

export interface Part { index: number; name: string; ends: number }
export interface Panchangam {
  day: number; vaara: string; sunrise: number; sunset: number;
  tithi: Part & { paksha: string; next: string }; nakshatra: Part & { next: string }; yoga: Part; karana: Part;
  masa: string; adhika: boolean; samvatsara: string; vikramSamvat: number;
  rahu: [number, number]; yama: [number, number]; gulika: [number, number]; abhijit: [number, number] | null;
}

const tithiName = (i: number, l: PLang) => i === 14 ? N.tithi[l][14] : i === 29 ? N.tithi[l][15] : N.tithi[l][i % 15];
const karanaName = (k: number, l: PLang) => k === 0 ? N.karana[l][10] : k >= 57 ? N.karana[l][7 + k - 57] : N.karana[l][(k - 1) % 7];
/** The new moon (start of the lunar month) at or before t. */
function newMoonBefore(t: number): number {
  const nm = reach(diff, t - (diff(t) / 12.19 + 2) * DAY, 0, 12.19);
  return nm <= t ? nm : reach(diff, t - 33 * DAY, 0, 12.19);
}

/** Panchangam of a calendar day (IST) at a place. `dayMs`: any moment of that day. */
export function panchangam(dayMs: number, lat: number, lon: number, l: PLang = 'en'): Panchangam {
  const day = Math.floor((dayMs + IST) / DAY) * DAY - IST;            // 00:00 IST
  const { rise, set } = sunTimes(day + IST, lat, lon);
  const d = diff(rise), ti = Math.floor(d / 12), ni = Math.floor(nak(rise) / (360 / 27)), yi = Math.floor(yog(rise) / (360 / 27)), ki = Math.floor(d / 6);
  const nm = newMoonBefore(rise), nmNext = reach(diff, nm + 2 * DAY, 0, 12.19);
  const sign = (t: number) => Math.floor(norm(sunLon(t) - ayanamsa(t)) / 30);
  let masa = (sign(nm) + 1) % 12;
  const adhika = sign(nm) === sign(nmNext);
  if (l === 'hi' && ti >= 15) masa = (masa + 1) % 12;                 // North India: month ends on the full moon
  const chaitraStart = nm - ((sign(nm) + 1) % 12) * 29.53 * DAY;
  const lunarYear = new Date(chaitraStart + 20 * DAY).getUTCFullYear();
  const wd = new Date(day + IST).getUTCDay();
  const eighth = (set - rise) / 8, seg = (n: number): [number, number] => [rise + (n - 1) * eighth, rise + n * eighth];
  const noon = (rise + set) / 2, muhurta = (set - rise) / 15;
  return {
    day, vaara: N.vaara[l][wd], sunrise: rise, sunset: set,
    tithi: { index: ti, name: tithiName(ti, l), ends: reach(diff, rise, (ti + 1) * 12 % 360, 12.19), paksha: N.paksha[l][ti < 15 ? 0 : 1], next: tithiName((ti + 1) % 30, l) },
    nakshatra: { index: ni, name: N.nak[l][ni], ends: reach(nak, rise, ((ni + 1) * 360 / 27) % 360, 13.18), next: N.nak[l][(ni + 1) % 27] },
    yoga: { index: yi, name: N.yoga[l][yi], ends: reach(yog, rise, ((yi + 1) * 360 / 27) % 360, 14.18) },
    karana: { index: ki, name: karanaName(ki, l), ends: reach(diff, rise, ((ki + 1) * 6) % 360, 12.19) },
    masa: N.masa[l][masa], adhika,
    samvatsara: (l === 'te' ? N.samvat.te : N.samvat.en)[((lunarYear - 1987) % 60 + 60) % 60], vikramSamvat: lunarYear + 57,
    rahu: seg(RAHU[wd]), yama: seg(YAMA[wd]), gulika: seg(GULIKA[wd]),
    abhijit: wd === 3 ? null : [noon - muhurta / 2, noon + muhurta / 2]
  };
}

/** Next amavasya / pournami / ekadashi (shukla or krishna) after `from`: the moment the tithi starts. */
export function nextTithi(from: number, kind: 'amavasya' | 'purnima' | 'ekadashi'): number {
  if (kind === 'amavasya') return reach(diff, from, 348, 12.19);
  if (kind === 'purnima') return reach(diff, from, 168, 12.19);
  return Math.min(reach(diff, from, 120, 12.19), reach(diff, from, 300, 12.19));
}

// ---- Places: towns of Andhra Pradesh and Telangana, and big cities (names in English / Telugu / Hindi). ----
const PLACES: [string[], number, number][] = [
  [['nellore','నెల్లూరు'],14.443,79.987],[['tirupati','తిరుపతి','तिरुपति'],13.629,79.419],[['chittoor','చిత్తూరు'],13.217,79.1],
  [['kadapa','cuddapah','కడప'],14.467,78.824],[['kurnool','కర్నూలు'],15.828,78.037],[['anantapur','anantapuram','అనంతపురం'],14.681,77.6],
  [['ongole','ఒంగోలు'],15.506,80.049],[['guntur','గుంటూరు'],16.307,80.436],[['vijayawada','bezawada','విజయవాడ'],16.506,80.648],
  [['amaravati','అమరావతి'],16.573,80.358],[['eluru','ఏలూరు'],16.711,81.095],[['machilipatnam','మచిలీపట్నం'],16.187,81.138],
  [['rajahmundry','rajamahendravaram','రాజమండ్రి','రాజమహేంద్రవరం'],17.0,81.804],[['kakinada','కాకినాడ'],16.989,82.247],
  [['visakhapatnam','vizag','విశాఖపట్నం','వైజాగ్'],17.687,83.218],[['vizianagaram','విజయనగరం'],18.106,83.396],[['srikakulam','శ్రీకాకుళం'],18.296,83.897],
  [['bhimavaram','భీమవరం'],16.544,81.522],[['tenali','తెనాలి'],16.243,80.64],[['proddatur','ప్రొద్దుటూరు'],14.75,78.548],
  [['nandyal','నంద్యాల'],15.478,78.484],[['hindupur','హిందూపురం'],13.829,77.491],[['madanapalle','మదనపల్లె'],13.551,78.503],
  [['srikalahasti','శ్రీకాళహస్తి'],13.75,79.698],[['kavali','కావలి'],14.913,79.993],[['gudur','గూడూరు'],14.146,79.85],
  [['hyderabad','హైదరాబాద్','हैदराबाद'],17.385,78.487],[['secunderabad','సికింద్రాబాద్'],17.44,78.498],[['warangal','వరంగల్'],17.968,79.594],
  [['karimnagar','కరీంనగర్'],18.439,79.129],[['nizamabad','నిజామాబాద్'],18.673,78.094],[['khammam','ఖమ్మం'],17.247,80.151],
  [['nalgonda','నల్గొండ'],17.057,79.268],[['mahbubnagar','mahabubnagar','మహబూబ్‌నగర్'],16.737,77.985],[['adilabad','ఆదిలాబాద్'],19.664,78.532],
  [['siddipet','సిద్దిపేట'],18.102,78.852],[['suryapet','సూర్యాపేట'],17.14,79.623],[['ramagundam','రామగుండం'],18.756,79.474],
  [['chennai','madras','చెన్నై','चेन्नई'],13.083,80.271],[['bengaluru','bangalore','బెంగళూరు','बेंगलुरु'],12.972,77.594],
  [['mumbai','bombay','ముంబై','मुंबई'],19.076,72.878],[['delhi','new delhi','ఢిల్లీ','दिल्ली'],28.614,77.209],[['kolkata','calcutta','కోల్‌కతా','कोलकाता'],22.573,88.364],
  [['pune','పూణే','पुणे'],18.52,73.857],[['ahmedabad','अहमदाबाद'],23.023,72.571],[['jaipur','जयपुर'],26.912,75.787],[['lucknow','लखनऊ'],26.847,80.947],
  [['varanasi','kashi','banaras','వారణాసి','काशी','वाराणसी'],25.318,82.974],[['patna','पटना'],25.594,85.138],[['bhubaneswar','भुवनेश्वर'],20.296,85.825],
  [['kochi','cochin'],9.931,76.267],[['thiruvananthapuram','trivandrum'],8.524,76.937],[['madurai','మదురై'],9.925,78.12],[['coimbatore'],11.017,76.956],
  [['mysuru','mysore'],12.296,76.639],[['nagpur','नागपुर'],21.146,79.088],[['bhopal','भोपाल'],23.26,77.413],[['chandigarh','चंडीगढ़'],30.733,76.779],
  [['panaji','goa'],15.491,73.828],[['guwahati','गुवाहाटी'],26.144,91.736],[['indore','इंदौर'],22.719,75.857],[['surat','सूरत'],21.17,72.831]
];
export const DEFAULT_PLACE = { name: 'Hyderabad', lat: 17.385, lon: 78.487 };
/** Said under the panchangam when no home town is set (Hyderabad times). */
export const PLACE_NOTE: Record<PLang, string> = {en:'Times are for Hyderabad. Add your town in Settings → Your town for exact times.',te:'సమయాలు హైదరాబాద్‌వి. ఖచ్చితమైన సమయాల కోసం Settings → మీ ఊరు లో మీ ఊరు పెట్టండి.',hi:'समय हैदराबाद के हैं. सही समय के लिए Settings → आपका शहर में अपना शहर डालें.'};
/** A town named in the question, or the person's home town; null if unknown (the caller may look it up online). */
export function findPlace(...texts: (string | undefined)[]): { name: string; lat: number; lon: number } | null {
  for (const t of texts) {
    const s = (t ?? '').toLowerCase();
    if (!s) continue;
    for (const [names, lat, lon] of PLACES) if (names.some(n => new RegExp(`(^|[^\\p{L}\\p{M}])${n}`, 'u').test(s))) return { name: names[0][0].toUpperCase() + names[0].slice(1), lat, lon };
  }
  return null;
}

const hm = (ms: number, l: PLang) => {
  const d = new Date(ms + IST); let h = d.getUTCHours(); const m = d.getUTCMinutes();
  const pm = h >= 12; const h12 = h % 12 || 12;
  const mm = String(m).padStart(2, '0');
  return l === 'te' ? `${h < 4 ? 'తెల్లవారుజామున' : h < 12 ? 'ఉదయం' : h < 16 ? 'మధ్యాహ్నం' : h < 19 ? 'సాయంత్రం' : 'రాత్రి'} ${h12}:${mm}`
    : l === 'hi' ? `${h < 4 ? 'भोर' : h < 12 ? 'सुबह' : h < 16 ? 'दोपहर' : h < 19 ? 'शाम' : 'रात'} ${h12}:${mm}`
    : `${h12}:${mm} ${pm ? 'PM' : 'AM'}`;
};
const dateText = (ms: number, l: PLang) => new Date(ms + IST).toLocaleDateString(l === 'te' ? 'te-IN' : l === 'hi' ? 'hi-IN' : 'en-IN', { timeZone: 'UTC', day: 'numeric', month: 'long', year: 'numeric', weekday: 'long' });
/** "same day" or the next day, for an end time. */
const until = (end: number, day: number, l: PLang) => {
  const next = end - day >= DAY;
  return (next ? (l === 'te' ? 'మరుసటి రోజు ' : l === 'hi' ? 'अगले दिन ' : 'next day ') : '') + hm(end, l);
};
const span = (a: [number, number], l: PLang) => `${hm(a[0], l)} – ${hm(a[1], l)}`;

/** The spoken line and the full panchangam card (Markdown table) for a question. */
export function panchangamAnswer(ask: PanchangamAsk, now: number, place: { name: string; lat: number; lon: number }, l: PLang, q = ''): { spoken: string; detail: string } {
  if (ask.kind === 'next') {
    const t = nextTithi(now, ask.what);
    const name = ask.what === 'amavasya' ? tithiName(29, l) : ask.what === 'purnima' ? tithiName(14, l) : tithiName(10, l);
    const when = `${dateText(t, l)}, ${hm(t, l)}`;
    const spoken = l === 'te' ? `తర్వాతి ${name} ${when} నుంచి మొదలవుతుంది.` : l === 'hi' ? `अगली ${name} ${when} से शुरू होगी.` : `The next ${name} begins on ${when}.`;
    return { spoken, detail: `## ${name}\n${spoken}` };
  }
  const p = panchangam(now + ask.offset * DAY, place.lat, place.lon, l);
  const s = /rahu|రాహు|राहु/iu.test(q) ? 'rahu' : /yama|యమ|यम/iu.test(q) ? 'yama' : /gulika|గుళిక|गुलिक/iu.test(q) ? 'gulika' : /abhijit|అభిజిత్|अभिजीत/iu.test(q) ? 'abhijit'
    : /nakshat|నక్షత్ర|नक्षत्र/iu.test(q) ? 'nak' : /sunrise|సూర్యోదయ|सूर्योदय/iu.test(q) ? 'rise' : /sunset|సూర్యాస్త|सूर्यास्त/iu.test(q) ? 'set' : 'tithi';
  const T = {
    en: { tithi: 'Tithi', nak: 'Nakshatra', yoga: 'Yoga', karana: 'Karana', vaara: 'Day', masa: 'Month', samvat: 'Samvatsara', rise: 'Sunrise', set: 'Sunset', rahu: 'Rahu kalam', yama: 'Yamagandam', gulika: 'Gulika kalam', abhijit: 'Abhijit muhurtham', till: 'till', then: 'then', adhika: 'Adhika ', title: 'Panchangam' },
    te: { tithi: 'తిథి', nak: 'నక్షత్రం', yoga: 'యోగం', karana: 'కరణం', vaara: 'వారం', masa: 'మాసం', samvat: 'సంవత్సరం', rise: 'సూర్యోదయం', set: 'సూర్యాస్తమయం', rahu: 'రాహుకాలం', yama: 'యమగండం', gulika: 'గుళిక కాలం', abhijit: 'అభిజిత్ ముహూర్తం', till: 'వరకు', then: 'తర్వాత', adhika: 'అధిక ', title: 'పంచాంగం' },
    hi: { tithi: 'तिथि', nak: 'नक्षत्र', yoga: 'योग', karana: 'करण', vaara: 'वार', masa: 'मास', samvat: 'संवत', rise: 'सूर्योदय', set: 'सूर्यास्त', rahu: 'राहुकाल', yama: 'यमगंड', gulika: 'गुलिक काल', abhijit: 'अभिजीत मुहूर्त', till: 'तक', then: 'फिर', adhika: 'अधिक ', title: 'पंचांग' }
  }[l];
  const tillText = (end: number) => l === 'en' ? `${T.till} ${until(end, p.day, l)}` : `${until(end, p.day, l)} ${T.till}`;
  const masa = `${p.adhika ? T.adhika : ''}${p.masa}`;
  const samvat = l === 'hi' ? `विक्रम संवत ${p.vikramSamvat}` : p.samvatsara;
  const dayWord = ask.offset === 1 ? (l === 'te' ? 'రేపు' : l === 'hi' ? 'कल' : 'Tomorrow') : ask.offset === -1 ? (l === 'te' ? 'నిన్న' : l === 'hi' ? 'कल (बीता)' : 'Yesterday') : ask.offset === 2 ? (l === 'te' ? 'ఎల్లుండి' : l === 'hi' ? 'परसों' : 'Day after tomorrow') : (l === 'te' ? 'ఈరోజు' : l === 'hi' ? 'आज' : 'Today');
  const line: Record<string, string> = {
    tithi: l === 'te' ? `${dayWord} ${p.vaara}, ${masa} ${p.tithi.paksha} ${p.tithi.name}, ${tillText(p.tithi.ends)}, ${T.then} ${p.tithi.next}. ${T.nak} ${p.nakshatra.name}.`
      : l === 'hi' ? `${dayWord} ${p.vaara}, ${masa} ${p.tithi.paksha} ${p.tithi.name}, ${tillText(p.tithi.ends)}, ${T.then} ${p.tithi.next}. ${T.nak} ${p.nakshatra.name}.`
      : `${dayWord} is ${p.vaara}, ${masa} ${p.tithi.paksha} ${p.tithi.name} ${tillText(p.tithi.ends)}, then ${p.tithi.next}. Nakshatra ${p.nakshatra.name}.`,
    nak: `${dayWord} ${T.nak}: ${p.nakshatra.name}, ${tillText(p.nakshatra.ends)}, ${T.then} ${p.nakshatra.next}.`,
    rahu: `${dayWord} ${T.rahu}: ${span(p.rahu, l)}.`, yama: `${dayWord} ${T.yama}: ${span(p.yama, l)}.`, gulika: `${dayWord} ${T.gulika}: ${span(p.gulika, l)}.`,
    abhijit: p.abhijit ? `${dayWord} ${T.abhijit}: ${span(p.abhijit, l)}.` : `${dayWord} ${T.abhijit}: —`,
    rise: `${dayWord} ${T.rise}: ${hm(p.sunrise, l)}.`, set: `${dayWord} ${T.set}: ${hm(p.sunset, l)}.`
  };
  const rows: [string, string][] = [
    [T.vaara, p.vaara], [T.samvat, samvat], [T.masa, `${masa}, ${p.tithi.paksha}`],
    [T.tithi, `${p.tithi.name} ${tillText(p.tithi.ends)}, ${T.then} ${p.tithi.next}`],
    [T.nak, `${p.nakshatra.name} ${tillText(p.nakshatra.ends)}, ${T.then} ${p.nakshatra.next}`],
    [T.yoga, `${p.yoga.name} ${tillText(p.yoga.ends)}`], [T.karana, `${p.karana.name} ${tillText(p.karana.ends)}`],
    [T.rise, hm(p.sunrise, l)], [T.set, hm(p.sunset, l)], [T.rahu, span(p.rahu, l)], [T.yama, span(p.yama, l)], [T.gulika, span(p.gulika, l)],
    ...(p.abhijit ? [[T.abhijit, span(p.abhijit, l)] as [string, string]] : [])
  ];
  const detail = `## ${T.title} · ${place.name}\n${dateText(p.day, l)}\n\n| | |\n|---|---|\n${rows.map(([a, b]) => `| ${a} | ${b} |`).join('\n')}`;
  return { spoken: line[s], detail };
}
