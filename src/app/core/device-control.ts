/** Spoken device control: alarm, calls, media, volume, closing apps, notification announcements. Network-free parsing. */
export type DeviceCommand =
  | { type: 'alarm-off' } | { type: 'alarm-snooze' }
  | { type: 'end-call' } | { type: 'call-number'; number: string } | { type: 'call-contact'; name: string }
  | { type: 'media'; action: 'pause' | 'play' | 'next' | 'previous' | 'stop' }
  | { type: 'volume'; action: 'up' | 'down' | 'mute' | 'unmute' } | { type: 'volume-set'; percent: number }
  | { type: 'close-app'; app: string }
  | { type: 'announce'; enabled: boolean }
  | { type: 'wifi'; enabled: boolean } | { type: 'bluetooth'; enabled: boolean } | { type: 'flashlight'; enabled: boolean }
  | { type: 'brightness'; action: 'up' | 'down' | 'max' | 'min' } | { type: 'brightness-set'; percent: number }
  | { type: 'dnd'; enabled: boolean } | { type: 'panel'; panel: 'airplane' | 'internet' | 'location' | 'hotspot' | 'battery' }
  | { type: 'battery' }
  | { type: 'call-ask' }
  | { type: 'notifications-clear'; app?: string }
  | { type: 'notifications' } | { type: 'notifications-read'; app: string }
  | { type: 'open-app'; app: string }
  | { type: 'play-search'; query: string } | { type: 'youtube-search'; query: string } | { type: 'navigate'; place: string }
  | { type: 'whatsapp-message'; name: string; text: string };

const OFF = /\b(?:off|disable|turn off|switch off|stop|band|bandh|close)\b|ఆఫ్|ఆపు|ఆపేయి|బంద్|తీసేయి|बंद|बन्द|ऑफ़?|हटाओ/u;
const ON = /\b(?:on|enable|turn on|switch on|start|chalu|open)\b|ఆన్|వేయి|పెట్టు|చాలు|चालू|ऑन|जलाओ|खोलो/u;
/** true = on, false = off, null = neither said ("wifi" alone). Off is checked first: "turn off" contains "turn". */
const onOff = (q: string): boolean | null => OFF.test(q) ? false : ON.test(q) ? true : null;

const WAKE = /^(?:(?:hey|hi|ok|okay)\s+)?(?:svara|swara|svaraa)[,\s]+|^(?:హే\s*)?స్వరా?[,\s]+|^(?:हे\s*)?स्वरा?[,\s]+/i;
const POLITE = /^(?:please|pls|can you|could you|will you)\s+|\s+(?:please|pls|cheyi|chey|cheyyi|cheyandi|cheyyandi|chai|chay|chei|chesey|cheseyi|cheyu|చేయి|చెయ్యి|చెయ్|చేయ్|చేయండి|చేసేయ్|చేసెయ్|చేసేయి|करो|कर दो|दो|कीजिए)$/gi;

/** Telugu/Hindi spellings of common app names → the name the phone's launcher uses. */
export const APP_ALIASES: Record<string, string> = {
  'వాట్సాప్': 'whatsapp', 'వాట్సప్': 'whatsapp', 'వాట్స్ యాప్': 'whatsapp', 'व्हाट्सएप': 'whatsapp', 'वॉट्सऐप': 'whatsapp', 'व्हाट्सऐप': 'whatsapp', 'whats app': 'whatsapp',
  'యూట్యూబ్': 'youtube', 'यूट्यूब': 'youtube', 'you tube': 'youtube', 'లింక్డ్‌ఇన్': 'linkedin', 'లింక్డిన్': 'linkedin', 'लिंक्डइन': 'linkedin', 'linked in': 'linkedin',
  'ఇన్‌స్టాగ్రామ్': 'instagram', 'ఇన్స్టాగ్రామ్': 'instagram', 'इंस्टाग्राम': 'instagram', 'insta': 'instagram', 'ఫేస్‌బుక్': 'facebook', 'ఫేస్బుక్': 'facebook', 'फेसबुक': 'facebook',
  'కెమెరా': 'camera', 'कैमरा': 'camera', 'గూగుల్ మ్యాప్స్': 'maps', 'మ్యాప్స్': 'maps', 'मैप्स': 'maps', 'google maps': 'maps', 'map': 'maps',
  'జీమెయిల్': 'gmail', 'जीमेल': 'gmail', 'g mail': 'gmail', 'టెలిగ్రామ్': 'telegram', 'टेलीग्राम': 'telegram', 'స్పాటిఫై': 'spotify', 'स्पॉटिफाई': 'spotify',
  'ఫోన్ పే': 'phonepe', 'फोनपे': 'phonepe', 'phone pe': 'phonepe', 'పేటీఎం': 'paytm', 'पेटीएम': 'paytm', 'గూగుల్ పే': 'google pay', 'गूगल पे': 'google pay', 'gpay': 'google pay', 'g pay': 'google pay',
  'క్యాలిక్యులేటర్': 'calculator', 'కాలిక్యులేటర్': 'calculator', 'कैलकुलेटर': 'calculator', 'సెట్టింగ్స్': 'settings', 'సెట్టింగులు': 'settings', 'सेटिंग्स': 'settings', 'सेटिंग': 'settings',
  'క్రోమ్': 'chrome', 'क्रोम': 'chrome', 'ప్లే స్టోర్': 'play store', 'प्ले स्टोर': 'play store', 'playstore': 'play store', 'గ్యాలరీ': 'gallery', 'गैलरी': 'gallery', 'photos': 'gallery',
  'క్లాక్': 'clock', 'घड़ी': 'clock', 'కాంటాక్ట్స్': 'contacts', 'संपर्क': 'contacts', 'మెసేజెస్': 'messages', 'मैसेज': 'messages', 'ఫోన్': 'phone', 'फ़ोन': 'phone', 'फोन': 'phone',
  'అమెజాన్': 'amazon', 'अमेज़न': 'amazon', 'ఫ్లిప్‌కార్ట్': 'flipkart', 'फ्लिपकार्ट': 'flipkart', 'నెట్‌ఫ్లిక్స్': 'netflix', 'नेटफ्लिक्स': 'netflix', 'హాట్‌స్టార్': 'hotstar', 'हॉटस्टार': 'hotstar'
};
const appName = (raw: string) => { const a = raw.trim().replace(/^(?:the|my)\s+/, ''); return APP_ALIASES[a] ?? a; };

/** Sites for apps people name, used where an app can't be opened directly (browser tab, Windows without the app). */
export const WEB_APPS: Record<string, string> = {
  youtube: 'https://www.youtube.com', gmail: 'https://mail.google.com', linkedin: 'https://www.linkedin.com', whatsapp: 'https://web.whatsapp.com',
  instagram: 'https://www.instagram.com', facebook: 'https://www.facebook.com', x: 'https://x.com', twitter: 'https://x.com', maps: 'https://www.google.com/maps',
  telegram: 'https://web.telegram.org', spotify: 'https://open.spotify.com', google: 'https://www.google.com', amazon: 'https://www.amazon.in', flipkart: 'https://www.flipkart.com',
  'play store': 'https://play.google.com/store', netflix: 'https://www.netflix.com', hotstar: 'https://www.hotstar.com', 'google drive': 'https://drive.google.com', drive: 'https://drive.google.com',
  'google photos': 'https://photos.google.com', gallery: 'https://photos.google.com', calendar: 'https://calendar.google.com', 'google calendar': 'https://calendar.google.com',
  outlook: 'https://outlook.live.com', teams: 'https://teams.microsoft.com', zoom: 'https://app.zoom.us', github: 'https://github.com', chatgpt: 'https://chatgpt.com', wikipedia: 'https://www.wikipedia.org'
};
/** Windows apps that open through a fixed URI (main process allows exactly these). */
export const WINDOWS_URIS: Record<string, string> = {
  settings: 'ms-settings:', calculator: 'calculator:', camera: 'microsoft.windows.camera:', 'microsoft store': 'ms-windows-store:', store: 'ms-windows-store:',
  whatsapp: 'whatsapp:', spotify: 'spotify:', teams: 'msteams:', clock: 'ms-clock:', mail: 'outlookmail:', photos: 'ms-photos:', gallery: 'ms-photos:'
};

export function parseDeviceCommand(input: string): DeviceCommand | null {
  let q = input.trim().toLowerCase().replace(/[.,!?।]+$/u, '').replace(WAKE, '').trim();
  for (let i = 0; i < 2; i++) q = q.replace(POLITE, '').trim();
  if (!q) return null;

  // Alarm ringing now: stop / snooze (Svara's own saved alarms are "cancel alarm", handled elsewhere).
  if (/\bsnooze\b|స్నూజ్|स्नूज़|स्नूज/u.test(q) && /\balarm\b|అలారం|अलार्म/u.test(q) || /^snooze$/.test(q)) return { type: 'alarm-snooze' };
  if (/^(?:stop|turn off|switch off|dismiss|shut off|silence|off)\s+(?:the\s+)?alarm$|^alarm\s+(?:off|stop|band)$|అలారం\s*(?:ఆపు|ఆపేయి|ఆఫ్|బంద్|ఆపండి)|(?:ఆపు|ఆఫ్ చేయి)\s*అలారం|अलार्म\s*(?:बंद|बन्द|रोको|बंद करो)|alarm\s*(?:aapu|off chey|band karo)/u.test(q)) return { type: 'alarm-off' };

  // Phone controls.
  if (/wi-?fi|వైఫై|వై-ఫై|वाई-?फ़?ाई|वाईफाई/u.test(q)) { const v = onOff(q); return { type: 'wifi', enabled: v ?? true }; }
  if (/bluetooth|blue tooth|బ్లూటూత్|ब्लूटूथ/u.test(q)) { const v = onOff(q); return { type: 'bluetooth', enabled: v ?? true }; }
  if (/torch|flash ?light|టార్చ్|టార్చి|ఫ్లాష్ ?లైట్|टॉर्च|फ्लैश ?लाइट/u.test(q)) { const v = onOff(q); return { type: 'flashlight', enabled: v ?? true }; }
  if (/brightness|bright|screen light|బ్రైట్‌?నెస్|వెలుతురు|ब्राइटनेस|चमक|रोशनी/u.test(q)) {
    const n = q.match(/(\d{1,3})\s*(?:%|percent)?/);
    if (n && Number(n[1]) <= 100) return { type: 'brightness-set', percent: Number(n[1]) };
    if (/\b(?:full|max|maximum|highest)\b|ఫుల్|पूरी|फुल/u.test(q)) return { type: 'brightness', action: 'max' };
    if (/\b(?:min|minimum|lowest)\b/.test(q)) return { type: 'brightness', action: 'min' };
    if (/\b(?:down|decrease|less|low|lower|reduce|dim|tagginchu|takkuva)\b|తగ్గించు|తక్కువ|कम/u.test(q)) return { type: 'brightness', action: 'down' };
    return { type: 'brightness', action: 'up' };
  }
  if (/do not disturb|dont disturb|\bdnd\b|silent mode|డిస్టర్బ్|डिस्टर्ब/u.test(q)) { const v = onOff(q); return { type: 'dnd', enabled: v ?? true }; }
  if (/airplane|aeroplane|flight mode|ఫ్లైట్ మోడ్|ఏరోప్లేన్|फ्लाइट मोड|एयरप्लेन/u.test(q)) return { type: 'panel', panel: 'airplane' };
  if (/mobile data|\bdata (?:on|off)\b|^internet (?:on|off)$|మొబైల్ డేటా|मोबाइल डेटा/u.test(q)) return { type: 'panel', panel: 'internet' };
  if (/\bgps\b|^location (?:on|off)$|(?:turn|switch) (?:on|off) (?:the )?location|లొకేషన్ (?:ఆన్|ఆఫ్)|लोकेशन (?:चालू|बंद)/u.test(q)) return { type: 'panel', panel: 'location' };
  if (/hotspot|హాట్‌?స్పాట్|हॉटस्पॉट/u.test(q)) return { type: 'panel', panel: 'hotspot' };
  if (/battery saver|power saver|బ్యాటరీ సేవర్|बैटरी सेवर/u.test(q)) return { type: 'panel', panel: 'battery' };
  if (/battery|charging|charge (?:level|entha|kitna)|బ్యాటరీ|ఛార్జ్|बैटरी|चार्ज/u.test(q)) return { type: 'battery' };

  // Calls. "cut/end/hang up the call" (no message part: that is reject-and-message).
  if (!/message|sms|text|మెసేజ్|సందేశ|मैसेज|संदेश/u.test(q) &&
    /^(?:end|cut|hang up|disconnect|reject|decline|drop)\s+(?:the\s+|this\s+)?(?:incoming\s+|current\s+)?call$|^call\s+(?:cut|end|reject)$|^hang up$|కాల్\s*(?:కట్|కట్ చేయి|పెట్టేయి|ఆపు|కట్ చెయ్యి)|ఫోన్\s*పెట్టేయి|(?:कॉल|फोन|फ़ोन)\s*(?:काटो|काट दो|रखो|बंद करो)|call\s*cut\s*chey/u.test(q)) return { type: 'end-call' };
  // Calls in any phrasing: "call amma", "amma ki call chai", "అమ్మకి ఫోన్ చెయ్", "రవి కి కాల్ కలుపు", "रवि को फोन लगाओ".
  const call = callIntent(q);
  if (call) return call;

  // Media in whatever app is playing (video, music, podcast) — any language mix: "music off chai", "next song play
  // chai", "పాట ఆపు", "तर्वाता पाट", "अगला गाना चलाओ"; a title means "play this": "naatu naatu song pettu".
  const media = mediaIntent(q);
  if (media) return media;
  const nav = q.match(/^(?:navigate|navigation|directions?|route|take me|drive)\s+(?:me\s+)?(?:to\s+)?(.+)$|^(.+?)\s*(?:\bki\b|\bku\b|కి|కు|को)\s*(?:navigate|navigation|route|dari|daari|map|రూట్|దారి|నావిగేషన్|रास्ता|नेविगेशन)\s*(?:chupinchu|choopinchu|pettu|petti|చూపించు|పెట్టు|दिखाओ|बताओ)?$/u);
  if (nav) { const place = (nav[1] ?? nav[2] ?? '').trim(); if (place && place.length <= 60) return { type: 'navigate', place }; }
  const wa = whatsappIntent(q);
  if (wa) return wa;

  // Volume (media). Android/Windows have no per-app mute, so "mute the app" mutes media sound.
  if (/^unmute|sound on|volume on|సౌండ్ ఆన్|आवाज़ चालू|आवाज चालू/u.test(q)) return { type: 'volume', action: 'unmute' };
  if (/^(?:mute|silence)\b|sound off|volume off|మ్యూట్|సౌండ్ ఆఫ్|म्यूट|आवाज़ बंद|आवाज बंद/u.test(q)) return { type: 'volume', action: 'mute' };
  const pct = q.match(/(?:volume|sound)\s*(?:to|at)?\s*(\d{1,3})\s*(?:%|percent)?$|^set\s+(?:the\s+)?volume\s+(?:to\s+)?(\d{1,3})/);
  if (pct) { const n = Number(pct[1] ?? pct[2]); if (n >= 0 && n <= 100) return { type: 'volume-set', percent: n }; }
  if (/(?:volume|sound)\s*(?:up|increase|louder|high|ekkuva|penchu)|(?:increase|raise|turn up)\s+(?:the\s+)?(?:volume|sound)|^louder$|వాల్యూమ్\s*(?:పెంచు|ఎక్కువ)|आवाज़?\s*(?:बढ़ाओ|तेज़? करो)|वॉल्यूम\s*बढ़ाओ/u.test(q)) return { type: 'volume', action: 'up' };
  if (/(?:volume|sound)\s*(?:down|decrease|lower|low|takkuva|tagginchu)|(?:decrease|lower|reduce|turn down)\s+(?:the\s+)?(?:volume|sound)|^(?:quieter|softer)$|వాల్యూమ్\s*(?:తగ్గించు|తక్కువ)|आवाज़?\s*(?:कम करो|धीमी करो)|वॉल्यूम\s*कम/u.test(q)) return { type: 'volume', action: 'down' };

  // Close an app.
  const close = q.match(/^(?:close|quit|exit|kill|shut down|force stop)\s+(?:the\s+)?(.+?)(?:\s+app(?:lication)?)?$|^(.+?)\s+(?:app\s+)?(?:close|quit|band)\s*(?:chey(?:i|yi|andi)?|chai|karo)?$|^(.+?)\s*(?:యాప్)?\s*(?:క్లోజ్|మూసేయి|మూసివేయి)\s*(?:చేయి|చెయ్యి)?$|^(.+?)\s*(?:ऐप)?\s*(?:बंद(?: करो| कर दो)?|क्लोज़?(?: करो)?)$/u);
  if (close) {
    const app = appName((close[1] ?? close[2] ?? close[3] ?? close[4] ?? '').trim().replace(/\s+(?:యాప్|ऐप)$/u, ''));
    if (app && app.length <= 40 && !/^(?:the\s+)?(?:call|alarm|video|music|song|door|window|it|this|that|svara|you)$/.test(app)) return { type: 'close-app', app };
  }

  // "Any notifications?" → how many from which app. "Read WhatsApp notifications" → that app's, aloud.
  const readApp = q.match(/^(?:read|show|tell me)\s+(?:my\s+|the\s+)?(.+?)\s+notifications?$|^(.+?)\s+notifications?\s+(?:read|chaduvu|chadivi vinipinchu|cheppu|padho|sunao|batao)$|^(.+?)\s*నోటిఫికేషన్లు?\s*(?:చదువు|చదివి వినిపించు|చెప్పు)$|^(.+?)\s*(?:के)?\s*नोटिफ़?िकेशन\s*(?:पढ़ो|सुनाओ|बताओ)$/u);
  if (readApp) {
    const app = (readApp[1] ?? readApp[2] ?? readApp[3] ?? readApp[4] ?? '').trim();
    if (app && app.length <= 30 && !/^(?:new|all|my|the|any|recent|latest|అన్ని|కొత్త|सब|नए)$/u.test(app)) return { type: 'notifications-read', app: appName(app) };
    return { type: 'notifications' };
  }
  if (/^(?:(?:are there|do i have|did i get|i have|any|check|show|read|what are|what)\s+)*(?:my\s+)?(?:any\s+)?(?:new\s+)?notifications?(?:\s+(?:do i have|came|arrived|for me|today|now))?$|^(?:check|show)\s+(?:my\s+)?notifications?$|^notifications?\s+(?:emaina|em|evaina)?\s*(?:vachaya|vachayi|vachai|vacchaya|unnaya|unnayi)$|^(?:emaina|evaina)\s+notifications?\s+(?:vachaya|vachayi|vachai|unnaya)$|(?:ఏమైనా\s*)?నోటిఫికేషన్లు?\s*(?:ఏమైనా\s*)?(?:వచ్చాయా|ఉన్నాయా|వచ్చాయి)|(?:कोई|क्या कोई)\s*(?:नया\s*)?नोटिफ़?िकेशन\s*(?:आया|आए|है|हैं)|^(?:koi|kya koi)\s+notifications?\s+(?:aaya|aaye|hai)$/u.test(q)) return { type: 'notifications' };

  // Open an app by name ("open WhatsApp", "YouTube open cheyi", "వాట్సాప్ తెరువు", "यूट्यूब खोलो").
  const open = q.match(/^(?:open|launch|start|go to)\s+(?:the\s+|my\s+)?(.+?)(?:\s+app(?:lication)?)?$|^(.+?)\s+(?:app\s+)?open\s*(?:chey(?:i|yi|yandi)?|karo|kar do)?$|^(.+?)\s*(?:యాప్)?\s*(?:ఓపెన్ చేయి|ఓపెన్ చెయ్యి|ఓపెన్ చేయండి|తెరువు|తెరవండి|తెరిచి పెట్టు|ఓపెన్)$|^(.+?)\s*(?:ऐप)?\s*(?:खोलो|खोल दो|ओपन करो|चालू करो)$/u);
  if (open) {
    const app = (open[1] ?? open[2] ?? open[3] ?? open[4] ?? '').trim().replace(/\s+(?:app|యాప్|ऐप)$/u, '');
    if (app && app.length <= 40 && !/^(?:the\s+)?(?:door|window|video|music|song|timer|alarm|call|recording|listening|it|this|that|camera flash)$/.test(app)) return { type: 'open-app', app: appName(app) };
  }

  // Notification announcements on/off.
  if (/(?:announce|read out|tell me about)\s+(?:new\s+)?notifications|notifications?\s+(?:announce|chepp|cheppu)|నోటిఫికేషన్లు\s*చెప్పు|नोटिफिकेशन\s*बताओ/u.test(q) && !/stop|off|don.?t|vaddu|వద్దు|बंद|मत/u.test(q)) return { type: 'announce', enabled: true };
  if (/(?:stop|turn off|don.?t)\s+(?:announcing|reading|announce)\s*(?:new\s+)?notifications|notifications?\s+(?:silent|off|vaddu)|నోటిఫికేషన్లు\s*(?:వద్దు|ఆపు)|नोटिफिकेशन\s*(?:बंद|मत बताओ)/u.test(q)) return { type: 'announce', enabled: false };

  // "Clear notifications", "notification clear chey mobile lo", "WhatsApp notifications clear cheyyi", "नोटिफिकेशन हटाओ".
  if (/notification|notifs?\b|నోటిఫికేష|नोटिफ़?िकेश/u.test(q) && /\b(?:clear|clean|remove|delete|dismiss|hatao|hata do|saaf)\b|తీసేయ|తొలగించ|క్లియర్|हटा|साफ़|साफ|क्लियर/u.test(q)) {
    const names = [...Object.keys(APP_ALIASES), ...new Set(Object.values(APP_ALIASES))].sort((x, y) => y.length - x.length);
    const named = names.find(k => new RegExp(`(?:^|\\s)${k.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?:\\s|$|lo\\b|లో|में)`, 'u').test(q));
    const app = named ? (APP_ALIASES[named] ?? named) : undefined;
    return app && !['phone', 'settings', 'clock', 'camera', 'calculator'].includes(app) ? { type: 'notifications-clear', app } : { type: 'notifications-clear' };
  }
  // Natural phrasings the patterns above miss ("is there any notifications", "naaku emaina notifications vachaya",
  // "whatsapp lo emaina vachaya"): any sentence about notifications is a notification request; an app named in it
  // means that app's.
  if (/notification|notifs?\b|నోటిఫికేష|नोटिफ़?िकेश/u.test(q) && !/announce|silent|vaddu|వద్దు|बंद|मत|turn off|stop/u.test(q)) {
    const names = [...Object.keys(APP_ALIASES), ...new Set(Object.values(APP_ALIASES))].sort((x, y) => y.length - x.length);
    const named = names.find(k => new RegExp(`(?:^|\\s)${k.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?:\\s|$|lo\\b|లో|में)`, 'u').test(q));
    return named && !['phone', 'settings', 'clock', 'camera', 'calculator'].includes(APP_ALIASES[named] ?? named) ? { type: 'notifications-read', app: APP_ALIASES[named] ?? named } : { type: 'notifications' };
  }
  return null;
}

/** Windows process names for apps people usually name by voice (closed gracefully, like clicking ✕). */
/** A bare follow-up ("clear", "clear them", "క్లియర్ చేయి", "हटाओ", "read them") right after a notifications
 *  question means those notifications — the way a person would mean it. null when it is not such a follow-up. */
export function followUpCommand(input: string, last: DeviceCommand | null): DeviceCommand | null {
  if (!last || !/^notifications/.test(last.type)) return null;
  const q = input.toLowerCase().normalize('NFC').replace(/[.!?।,]+/gu, ' ').replace(/\s+/g, ' ').trim()
    .replace(/^(?:(?:hey|ok|okay)\s+)?(?:svara|swara)\s+/, '').replace(/^(?:please|pls)\s+|\s+(?:please|pls)$/g, '');
  const app = last.type === 'notifications-read' ? last.app : last.type === 'notifications-clear' ? last.app : undefined;
  if (/^(?:(?:ok|okay|yes|avunu|haan)\s+)?(?:clear|clean|remove|delete|dismiss)(?:\s+(?:them|it|all|everything|all of them|those|these|them all))?(?:\s+(?:chey|cheyi|cheyyi|cheyandi|chai|karo|kar do))?$|^(?:anni\s+)?(?:clear|teeseyi|tiseyi|teesey|delete)\s*(?:chey|cheyi|cheyyi|cheseyi|cheyandi)?$|^(?:అన్నీ?\s*)?(?:క్లియర్|తీసేయ|తొలగించ)\S*(?:\s*(?:చేయి|చెయ్యి|చేయండి|చేసేయి))?$|^(?:सब\s*)?(?:हटाओ|हटा दो|साफ़ करो|साफ करो|क्लियर करो|डिलीट करो)$|^(?:sab\s+)?(?:hatao|hata do|saaf karo|clear karo)$/u.test(q))
    return app ? { type: 'notifications-clear', app } : { type: 'notifications-clear' };
  if (app && /^(?:read|read them|read it|read all|chaduvu|chadivi vinipinchu|చదువు|చదివి వినిపించు|पढ़ो|सुनाओ|padho|sunao)$/u.test(q)) return { type: 'notifications-read', app };
  return null;
}

export const WINDOWS_APPS: Record<string, string> = {
  chrome: 'chrome.exe', 'google chrome': 'chrome.exe', edge: 'msedge.exe', 'microsoft edge': 'msedge.exe', firefox: 'firefox.exe',
  notepad: 'notepad.exe', spotify: 'Spotify.exe', vlc: 'vlc.exe', whatsapp: 'WhatsApp.exe', telegram: 'Telegram.exe',
  teams: 'ms-teams.exe', 'microsoft teams': 'ms-teams.exe', zoom: 'Zoom.exe', discord: 'Discord.exe', word: 'WINWORD.EXE',
  excel: 'EXCEL.EXE', powerpoint: 'POWERPNT.EXE', outlook: 'OUTLOOK.EXE', calculator: 'CalculatorApp.exe', paint: 'mspaint.exe',
  'vs code': 'Code.exe', vscode: 'Code.exe', 'visual studio code': 'Code.exe', youtube: 'chrome.exe'
};

type L = 'en' | 'te' | 'hi';
type Msg = Record<L, string>;
/** Every device-control reply in EN/TE/HI. `{x}` placeholders are filled by the caller. */
export const DC: Record<string, Msg> = {
  anythingElse: { en: 'Anything else?', te: 'ఇంకా ఏమైనా కావాలా?', hi: 'और कुछ?' },
  whichNumber: { en: 'Whom should I call? Say a name or the number.', te: 'ఎవరికి కాల్ చేయాలి? పేరు లేదా నంబర్ చెప్పండి.', hi: 'किसे कॉल करूँ? नाम या नंबर बोलें.' },
  noNotifications: { en: 'No new notifications right now.', te: 'ఇప్పుడు కొత్త నోటిఫికేషన్లు ఏవీ లేవు.', hi: 'अभी कोई नया नोटिफ़िकेशन नहीं है.' },
  notificationSummary: { en: 'You have {n} notifications: {list}. Should I read the {app} ones?', te: 'మీకు {n} నోటిఫికేషన్లు ఉన్నాయి: {list}. {app} వాటిని చదవనా?', hi: 'आपके {n} नोटिफ़िकेशन हैं: {list}. {app} वाले पढ़ूँ?' },
  andMoreApps: { en: ', and {n} more apps', te: ', ఇంకా {n} యాప్‌లు', hi: ', और {n} ऐप' },
  noAppNotifications: { en: 'No notifications from {app} right now.', te: 'ఇప్పుడు {app} నుండి నోటిఫికేషన్లు లేవు.', hi: 'अभी {app} से कोई नोटिफ़िकेशन नहीं है.' },
  opening: { en: 'Opening {app}.', te: '{app} ఓపెన్ చేస్తున్నాను.', hi: '{app} खोल रही हूँ.' },
  whichApp: { en: 'I found {list}. Say “open” and the full name.', te: '{list} దొరికాయి. “ఓపెన్” అని పూర్తి పేరు చెప్పండి.', hi: '{list} मिले. “खोलो” के साथ पूरा नाम बोलें.' },
  openedSite: { en: '{app} isn’t installed here, so I opened its website.', te: '{app} ఇక్కడ ఇన్‌స్టాల్ లేదు, అందుకే దాని వెబ్‌సైట్ తెరిచాను.', hi: '{app} यहाँ इंस्टॉल नहीं है, इसलिए उसकी वेबसाइट खोल दी.' },
  noApp: { en: 'I couldn’t find an app called “{app}”.', te: '“{app}” అనే యాప్ దొరకలేదు.', hi: '“{app}” नाम का ऐप नहीं मिला.' },
  webOpenOnly: { en: 'In a browser I can open websites like YouTube, Gmail or WhatsApp Web. To open “{app}”, use the Svara Android or Windows app.', te: 'బ్రౌజర్‌లో YouTube, Gmail, WhatsApp Web లాంటి వెబ్‌సైట్లు తెరవగలను. “{app}” తెరవడానికి Svara Android లేదా Windows యాప్ వాడండి.', hi: 'ब्राउज़र में मैं YouTube, Gmail या WhatsApp Web जैसी वेबसाइट खोल सकती हूँ. “{app}” खोलने के लिए Svara Android या Windows ऐप इस्तेमाल करें.' },
  alarmOff: { en: 'Okay, I turned off the alarm.', te: 'సరే, అలారం ఆపేశాను.', hi: 'ठीक है, अलार्म बंद कर दिया.' },
  alarmSnoozed: { en: 'Okay, alarm snoozed.', te: 'సరే, అలారం స్నూజ్ చేశాను.', hi: 'ठीक है, अलार्म स्नूज़ कर दिया.' },
  noClock: { en: 'Your clock app didn’t accept that. Please stop the alarm on the screen.', te: 'మీ క్లాక్ యాప్ అంగీకరించలేదు. దయచేసి స్క్రీన్‌పై అలారం ఆపండి.', hi: 'आपकी क्लॉक ऐप ने यह नहीं माना. कृपया स्क्रीन पर अलार्म बंद करें.' },
  confirmCall: { en: 'Call {who}? Say yes or no.', te: '{who}కి కాల్ చేయనా? అవును లేదా వద్దు చెప్పండి.', hi: '{who} को कॉल करूँ? हाँ या नहीं बोलें.' },
  calling: { en: 'Calling {who}.', te: '{who}కి కాల్ చేస్తున్నాను.', hi: '{who} को कॉल कर रही हूँ.' },
  dialerOpened: { en: 'I opened the dialer for {who}. Allow the Phone permission so I can place calls directly next time.', te: '{who} కోసం డయలర్ తెరిచాను. తదుపరి సారి నేరుగా కాల్ చేయడానికి ఫోన్ అనుమతి ఇవ్వండి.', hi: '{who} के लिए डायलर खोल दिया. अगली बार सीधे कॉल के लिए फ़ोन की अनुमति दें.' },
  noContact: { en: 'I couldn’t find “{who}” in your contacts.', te: 'మీ కాంటాక్ట్స్‌లో “{who}” దొరకలేదు.', hi: 'आपके संपर्कों में “{who}” नहीं मिला.' },
  contactsPermission: { en: 'I don’t have permission to read Contacts, so I can’t call by name. I opened Svara’s settings: tap Permissions → Contacts → Allow, then say it again. Or say the number, or call from your phone app yourself.', te: 'కాంటాక్ట్స్ చూడటానికి నాకు అనుమతి లేదు, కాబట్టి పేరుతో కాల్ చేయలేను. Svara సెట్టింగ్‌లు తెరిచాను: అనుమతులు → కాంటాక్ట్స్ → అనుమతించు నొక్కి మళ్లీ చెప్పండి. లేదా నంబర్ చెప్పండి, లేదా మీ ఫోన్ యాప్ నుండి మీరే కాల్ చేయండి.', hi: 'मुझे संपर्क देखने की अनुमति नहीं है, इसलिए नाम से कॉल नहीं कर सकती. मैंने Svara की सेटिंग्स खोल दी हैं: अनुमतियाँ → संपर्क → अनुमति दें, फिर दोबारा कहें. या नंबर बोलें, या फ़ोन ऐप से खुद कॉल करें.' },
  whichContact: { en: 'I found {list}. Say the full name.', te: '{list} దొరికారు. పూర్తి పేరు చెప్పండి.', hi: '{list} मिले. पूरा नाम बोलें.' },
  confirmEndCall: { en: 'End the call? Say yes or no.', te: 'కాల్ కట్ చేయనా? అవును లేదా వద్దు చెప్పండి.', hi: 'कॉल काट दूँ? हाँ या नहीं बोलें.' },
  callEnded: { en: 'Okay, call ended.', te: 'సరే, కాల్ కట్ చేశాను.', hi: 'ठीक है, कॉल काट दी.' },
  noCall: { en: 'There’s no call to end right now.', te: 'ఇప్పుడు కట్ చేయడానికి ఏ కాల్ లేదు.', hi: 'अभी काटने के लिए कोई कॉल नहीं है.' },
  callPermission: { en: 'I don’t have permission to end calls. I opened Svara’s settings: tap Permissions → Phone → Allow, then say it again. Until then, please end the call on the screen yourself.', te: 'కాల్ కట్ చేయడానికి నాకు అనుమతి లేదు. Svara సెట్టింగ్‌లు తెరిచాను: అనుమతులు → ఫోన్ → అనుమతించు నొక్కి మళ్లీ చెప్పండి. అప్పటివరకు కాల్‌ను స్క్రీన్‌పై మీరే కట్ చేయండి.', hi: 'मुझे कॉल काटने की अनुमति नहीं है. मैंने Svara की सेटिंग्स खोल दी हैं: अनुमतियाँ → फ़ोन → अनुमति दें, फिर दोबारा कहें. तब तक कॉल स्क्रीन पर खुद काटें.' },
  callOld: { en: 'Ending calls needs Android 9 or newer, or Svara as your phone app.', te: 'కాల్ కట్ చేయడానికి Android 9 లేదా కొత్తది, లేదా Svara మీ ఫోన్ యాప్‌గా ఉండాలి.', hi: 'कॉल काटने के लिए Android 9 या नया, या Svara आपकी फ़ोन ऐप होनी चाहिए.' },
  playingSearch: { en: 'Playing {what}.', te: '{what} ప్లే చేస్తున్నాను.', hi: '{what} चला रही हूँ.' },
  youtubeSearch: { en: 'Here is {what} on YouTube.', te: 'యూట్యూబ్‌లో {what} చూపిస్తున్నాను.', hi: 'यूट्यूब पर {what} दिखा रही हूँ.' },
  navigating: { en: 'Starting directions to {place}.', te: '{place}కి దారి చూపిస్తున్నాను.', hi: '{place} का रास्ता शुरू कर रही हूँ.' },
  whatsappReady: { en: 'WhatsApp is open with your message to {who}. Tap Send.', te: '{who}కి మీ మెసేజ్‌తో వాట్సాప్ తెరిచాను. సెండ్ నొక్కండి.', hi: '{who} के लिए आपका मैसेज व्हाट्सएप में लिख दिया है. भेजें दबाएँ.' },
  noApp2: { en: 'I couldn’t open that on this phone.', te: 'ఈ ఫోన్‌లో అది తెరవలేకపోయాను.', hi: 'इस फ़ोन पर वह नहीं खुल सका.' },
  noMusicApp: { en: 'No music app answered. Say "open Poweramp" first.', te: 'ఏ మ్యూజిక్ యాప్ స్పందించలేదు. ముందు "Poweramp ఓపెన్ చేయి" అనండి.', hi: 'किसी म्यूज़िक ऐप ने जवाब नहीं दिया. पहले "Poweramp खोलो" कहें.' },
  paused: { en: 'Okay, paused.', te: 'సరే, ఆపేశాను.', hi: 'ठीक है, रोक दिया.' },
  played: { en: 'Okay, playing.', te: 'సరే, ప్లే చేస్తున్నాను.', hi: 'ठीक है, चला दिया.' },
  next: { en: 'Okay, next one.', te: 'సరే, తర్వాతిది.', hi: 'ठीक है, अगला.' },
  previous: { en: 'Okay, previous one.', te: 'సరే, ముందటిది.', hi: 'ठीक है, पिछला.' },
  stopped: { en: 'Okay, stopped.', te: 'సరే, ఆపేశాను.', hi: 'ठीक है, बंद कर दिया.' },
  muted: { en: 'Okay, media sound is muted.', te: 'సరే, మీడియా సౌండ్ మ్యూట్ చేశాను.', hi: 'ठीक है, मीडिया की आवाज़ म्यूट कर दी.' },
  unmuted: { en: 'Okay, sound is back on.', te: 'సరే, సౌండ్ మళ్లీ ఆన్ చేశాను.', hi: 'ठीक है, आवाज़ फिर चालू कर दी.' },
  muteToggled: { en: 'Okay, I pressed mute. Say it again to switch the sound back.', te: 'సరే, మ్యూట్ నొక్కాను. మళ్లీ చెబితే సౌండ్ తిరిగి వస్తుంది.', hi: 'ठीक है, म्यूट दबा दिया. दोबारा कहें तो आवाज़ वापस आएगी.' },
  volumeAt: { en: 'Okay, volume is {n}%.', te: 'సరే, వాల్యూమ్ {n}%.', hi: 'ठीक है, वॉल्यूम {n}% है.' },
  volumeUp: { en: 'Okay, volume up.', te: 'సరే, వాల్యూమ్ పెంచాను.', hi: 'ठीक है, आवाज़ बढ़ा दी.' },
  volumeDown: { en: 'Okay, volume down.', te: 'సరే, వాల్యూమ్ తగ్గించాను.', hi: 'ठीक है, आवाज़ कम कर दी.' },
  dnd: { en: 'Do Not Disturb is blocking volume changes.', te: 'డూ నాట్ డిస్టర్బ్ వల్ల వాల్యూమ్ మార్చలేకపోతున్నాను.', hi: 'डू नॉट डिस्टर्ब की वजह से वॉल्यूम नहीं बदल सकती.' },
  confirmClose: { en: 'Close {app}? Unsaved work there may ask you to save. Say yes or no.', te: '{app} మూసేయనా? సేవ్ చేయనిది ఉంటే అది అడుగుతుంది. అవును లేదా వద్దు చెప్పండి.', hi: '{app} बंद करूँ? बिना सेव काम हो तो वह पूछेगा. हाँ या नहीं बोलें.' },
  closed: { en: 'Okay, I closed {app}.', te: 'సరే, {app} మూసేశాను.', hi: 'ठीक है, {app} बंद कर दिया.' },
  notRunning: { en: '{app} isn’t open.', te: '{app} తెరిచి లేదు.', hi: '{app} खुला नहीं है.' },
  unknownApp: { en: 'I don’t know which program “{app}” is. I can close Chrome, Edge, WhatsApp, Spotify, VLC, Word, Excel, Teams, Zoom and similar apps.', te: '“{app}” ఏ ప్రోగ్రామో తెలియదు. Chrome, Edge, WhatsApp, Spotify, VLC, Word, Excel, Teams, Zoom లాంటివి మూసేయగలను.', hi: '“{app}” कौन सा प्रोग्राम है, पता नहीं. मैं Chrome, Edge, WhatsApp, Spotify, VLC, Word, Excel, Teams, Zoom जैसे ऐप बंद कर सकती हूँ.' },
  closedApp: { en: 'Closed {app}.', te: '{app} మూసేశాను.', hi: '{app} बंद कर दिया.' },
  announceOn: { en: 'Okay. When a notification arrives I’ll ask if you want it read. Say no and I’ll stay silent.', te: 'సరే. నోటిఫికేషన్ వస్తే చదవాలా అని అడుగుతాను. వద్దు అంటే మౌనంగా ఉంటాను.', hi: 'ठीक है. नोटिफ़िकेशन आने पर पूछूँगी कि पढ़ूँ क्या. नहीं कहेंगे तो चुप रहूँगी.' },
  announceOff: { en: 'Okay, I won’t announce notifications.', te: 'సరే, నోటిఫికేషన్లు చెప్పను.', hi: 'ठीक है, नोटिफ़िकेशन नहीं बताऊँगी.' },
  cleared: { en: 'Done — I cleared {n} notifications{from}.', te: 'అయింది — {n} నోటిఫికేషన్లు తీసేశాను{from}.', hi: 'हो गया — {n} नोटिफ़िकेशन हटा दिए{from}.' },
  nothingToClear: { en: 'There are no notifications to clear{from}.', te: 'తీసేయడానికి నోటిఫికేషన్లు ఏమీ లేవు{from}.', hi: 'हटाने के लिए कोई नोटिफ़िकेशन नहीं है{from}.' },
  playOnly: { en: 'This install can\'t read notifications (Android blocks it for shared APK files). The Play Store or USB install can.', te: 'ఈ ఇన్‌స్టాల్ నోటిఫికేషన్లు చదవలేదు (షేర్ చేసిన APK కి Android అడ్డుకుంటుంది). Play Store లేదా USB ఇన్‌స్టాల్‌లో ఉంటుంది.', hi: 'यह इंस्टॉल नोटिफ़िकेशन नहीं पढ़ सकता (शेयर की गई APK पर Android रोकता है). Play Store या USB इंस्टॉल में मिलता है.' },
  needAccess: { en: 'Turn on notification access for Svara in the screen I opened, then say it again.', te: 'నేను తెరిచిన స్క్రీన్‌లో Svaraకి నోటిఫికేషన్ యాక్సెస్ ఆన్ చేసి మళ్లీ చెప్పండి.', hi: 'जो स्क्रीन खोली है उसमें Svara के लिए नोटिफ़िकेशन एक्सेस चालू करें, फिर दोबारा कहें.' },
  newNotification: { en: 'New notification from {who} on {app}. Should I read it?', te: '{app}లో {who} నుండి కొత్త నోటిఫికేషన్. చదవనా?', hi: '{app} पर {who} से नया नोटिफ़िकेशन. पढ़ूँ?' },
  gone: { en: 'That notification is no longer there.', te: 'ఆ నోటిఫికేషన్ ఇప్పుడు లేదు.', hi: 'वह नोटिफ़िकेशन अब नहीं है.' },
  silent: { en: 'Okay.', te: 'సరే.', hi: 'ठीक है.' },
  wontDo: { en: 'Okay, I won’t.', te: 'సరే, చేయను.', hi: 'ठीक है, नहीं करूँगी.' },
  onlyPhone: { en: 'Calls, alarms and notifications work in the Svara Android app.', te: 'కాల్స్, అలారం, నోటిఫికేషన్లు Svara Android యాప్‌లో పనిచేస్తాయి.', hi: 'कॉल, अलार्म और नोटिफ़िकेशन Svara Android ऐप में काम करते हैं.' },
  onlyApps: { en: 'Media, volume and closing apps work in the Svara Android and Windows apps, not in a browser tab.', te: 'మీడియా, వాల్యూమ్, యాప్ మూసివేత Svara Android, Windows యాప్‌లలో పనిచేస్తాయి, బ్రౌజర్‌లో కాదు.', hi: 'मीडिया, वॉल्यूम और ऐप बंद करना Svara Android और Windows ऐप में काम करता है, ब्राउज़र में नहीं.' },
  wifiPanel: { en: 'Android doesn’t let apps switch Wi-Fi themselves, so I opened the Wi-Fi panel — tap the switch.', te: 'Androidలో యాప్‌లు Wi-Fiని స్వయంగా మార్చలేవు, అందుకే Wi-Fi ప్యానెల్ తెరిచాను — స్విచ్ నొక్కండి.', hi: 'Android ऐप्स को खुद Wi-Fi बदलने नहीं देता, इसलिए Wi-Fi पैनल खोल दिया — स्विच दबाएँ.' },
  wifiOn: { en: 'Okay, Wi-Fi is on.', te: 'సరే, Wi-Fi ఆన్ చేశాను.', hi: 'ठीक है, Wi-Fi चालू कर दिया.' },
  wifiOff: { en: 'Okay, Wi-Fi is off.', te: 'సరే, Wi-Fi ఆఫ్ చేశాను.', hi: 'ठीक है, Wi-Fi बंद कर दिया.' },
  already: { en: 'It’s already like that.', te: 'అది ఇప్పటికే అలానే ఉంది.', hi: 'यह पहले से ऐसा ही है.' },
  btAllow: { en: 'Tap “Allow” to turn on Bluetooth.', te: 'Bluetooth ఆన్ చేయడానికి “Allow” నొక్కండి.', hi: 'Bluetooth चालू करने के लिए “Allow” दबाएँ.' },
  btOff: { en: 'Okay, Bluetooth is off.', te: 'సరే, Bluetooth ఆఫ్ చేశాను.', hi: 'ठीक है, Bluetooth बंद कर दिया.' },
  btPanel: { en: 'Android 13+ doesn’t let apps turn Bluetooth off, so I opened Bluetooth settings — tap the switch.', te: 'Android 13+లో యాప్‌లు Bluetooth ఆఫ్ చేయలేవు, అందుకే Bluetooth సెట్టింగ్‌లు తెరిచాను — స్విచ్ నొక్కండి.', hi: 'Android 13+ में ऐप Bluetooth बंद नहीं कर सकते, इसलिए Bluetooth सेटिंग खोली — स्विच दबाएँ.' },
  btPermission: { en: 'I don’t have the “Nearby devices” permission to switch Bluetooth. I opened Svara’s settings: tap Permissions → Nearby devices → Allow, then say it again. Or switch it from quick settings yourself.', te: 'Bluetooth మార్చడానికి నాకు “Nearby devices” అనుమతి లేదు. Svara సెట్టింగ్‌లు తెరిచాను: అనుమతులు → Nearby devices → అనుమతించు నొక్కి మళ్లీ చెప్పండి. లేదా క్విక్ సెట్టింగ్స్ నుండి మీరే మార్చండి.', hi: 'Bluetooth बदलने के लिए मेरे पास “Nearby devices” अनुमति नहीं है. मैंने Svara की सेटिंग्स खोल दी हैं: अनुमतियाँ → Nearby devices → अनुमति दें, फिर दोबारा कहें. या क्विक सेटिंग्स से खुद बदलें.' },
  noBluetooth: { en: 'This device has no Bluetooth.', te: 'ఈ డివైస్‌లో Bluetooth లేదు.', hi: 'इस डिवाइस में Bluetooth नहीं है.' },
  flashOn: { en: 'Okay, flashlight on.', te: 'సరే, టార్చ్ ఆన్ చేశాను.', hi: 'ठीक है, टॉर्च चालू.' },
  flashOff: { en: 'Okay, flashlight off.', te: 'సరే, టార్చ్ ఆఫ్ చేశాను.', hi: 'ठीक है, टॉर्च बंद.' },
  noFlash: { en: 'This device has no flashlight.', te: 'ఈ డివైస్‌లో టార్చ్ లేదు.', hi: 'इस डिवाइस में टॉर्च नहीं है.' },
  flashBusy: { en: 'The camera is in use, so the flashlight can’t switch right now.', te: 'కెమెరా వాడుకలో ఉంది, ఇప్పుడు టార్చ్ మార్చలేను.', hi: 'कैमरा इस्तेमाल में है, अभी टॉर्च नहीं बदल सकती.' },
  brightnessAt: { en: 'Okay, brightness is {n}%.', te: 'సరే, బ్రైట్‌నెస్ {n}%.', hi: 'ठीक है, ब्राइटनेस {n}% है.' },
  brightnessPermission: { en: 'Allow “Modify system settings” for Svara in the screen I opened, then say it again.', te: 'నేను తెరిచిన స్క్రీన్‌లో Svaraకి “Modify system settings” అనుమతి ఇచ్చి మళ్లీ చెప్పండి.', hi: 'जो स्क्रीन खोली है उसमें Svara को “Modify system settings” अनुमति देकर दोबारा कहें.' },
  noLaptopScreen: { en: 'This screen doesn’t let Windows change its brightness (external monitors usually don’t).', te: 'ఈ స్క్రీన్ బ్రైట్‌నెస్‌ని Windows మార్చలేదు (బయటి మానిటర్లలో సాధారణంగా కుదరదు).', hi: 'यह स्क्रीन Windows से ब्राइटनेस बदलने नहीं देती (बाहरी मॉनिटर में अक्सर नहीं होता).' },
  dndOn: { en: 'Okay, Do Not Disturb is on.', te: 'సరే, డూ నాట్ డిస్టర్బ్ ఆన్ చేశాను.', hi: 'ठीक है, डू नॉट डिस्टर्ब चालू.' },
  dndOff: { en: 'Okay, Do Not Disturb is off.', te: 'సరే, డూ నాట్ డిస్టర్బ్ ఆఫ్ చేశాను.', hi: 'ठीक है, डू नॉट डिस्टर्ब बंद.' },
  dndPermission: { en: 'Allow “Do Not Disturb access” for Svara in the screen I opened, then say it again.', te: 'నేను తెరిచిన స్క్రీన్‌లో Svaraకి “Do Not Disturb access” ఇచ్చి మళ్లీ చెప్పండి.', hi: 'जो स्क्रीन खोली है उसमें Svara को “Do Not Disturb access” देकर दोबारा कहें.' },
  panelOpened: { en: 'Apps can’t switch that themselves, so I opened the setting for you — one tap to change it.', te: 'యాప్‌లు దాన్ని స్వయంగా మార్చలేవు, అందుకే ఆ సెట్టింగ్ తెరిచాను — ఒక్క టాప్‌తో మార్చండి.', hi: 'ऐप इसे खुद नहीं बदल सकते, इसलिए सेटिंग खोल दी — एक टैप में बदलें.' },
  battery: { en: 'Battery is at {n}%{c}.', te: 'బ్యాటరీ {n}%{c}.', hi: 'बैटरी {n}% है{c}.' },
  charging: { en: ', charging', te: ', ఛార్జ్ అవుతోంది', hi: ', चार्ज हो रही है' },
  noBattery: { en: 'I can’t read the battery on this device.', te: 'ఈ డివైస్‌లో బ్యాటరీ చదవలేకపోతున్నాను.', hi: 'इस डिवाइस पर बैटरी नहीं पढ़ सकती.' },
  failed: { en: 'That didn’t work on this device.', te: 'ఈ డివైస్‌లో అది పనిచేయలేదు.', hi: 'इस डिवाइस पर यह नहीं हुआ.' }
};
/** Notification text as it should be read aloud: no emoji (✅ ❌ 🛁), stray marks (^ * ~ |) or repeated punctuation. */
export const cleanNotice=(t:string)=>t.replace(/[\p{Extended_Pictographic}\u{FE0F}\u{200D}\u{20E3}]/gu,' ').replace(/[\^*~|_#<>]+/g,' ').replace(/\s*([:;,.!?])(?:\s*[:;,.!?])+/g,'$1').replace(/\s+([:;,.!?])/g,'$1').replace(/\s+/g,' ').trim().replace(/^[:;,.]\s*/,'');
export const dc = (key: keyof typeof DC, lang: L, values: Record<string, string | number> = {}) =>
  DC[key][lang].replace(/\{(\w+)\}/g, (_, k: string) => String(values[k] ?? ''));

const MEDIA_NOUN = /\b(?:music|song|songs|track|audio|video|player|playback|media|youtube|spotify|paata|pata|paatalu|patalu|paatu|gaana|gana|gaane|gaanaa|geet)\b|పాట|పాటలు|మ్యూజిక్|సంగీతం|వీడియో|ప్లేయర్|గానా|गाना|गाने|म्यूज़िक|म्यूजिक|संगीत|वीडियो|प्लेयर|गीत/u;
const NEXT = /\b(?:next|skip|nekst|tarvata|taruvata|tarwata|tarvaata|vere|another|inkokati|inkoti)\b|తర్వాత|తరువాత|తర్వాతి|నెక్స్ట్|వేరే|ఇంకోటి|ఇంకొకటి|अगला|अगली|अगले|नेक्स्ट|दूसरा|स्किप/u;
const PREV = /\b(?:previous|prev|mundu|munde|munupati|venakki|venaka|pichla|pichhla|pehle wala)\b|ముందటి|ముందు|వెనక్కి|వెనుక|ప్రీవియస్|पिछला|पिछली|पिछले|पीछे वाला/u;
const PAUSE = /\b(?:off|stop|pause|aapu|apu|aapey|apey|aapandi|aapeyi|band|bandh|roko|ruko|rok do|chup)\b|ఆపు|ఆపేయ్|ఆపేయి|ఆపండి|ఆఫ్|పాజ్|బంద్|స్టాప్|रोको|रोक दो|बंद|बन्द|पॉज़|पॉज|स्टॉप|ऑफ़|ऑफ/u;
const PLAY = /\b(?:play|resume|continue|start|on|pettu|petti|vinipinchu|vinipinchandi|chalao|chalu|chalaao|bajao|laga|lagao)\b|ప్లే|పెట్టు|పెట్టండి|మొదలు|వినిపించు|ఆన్|స్టార్ట్|चलाओ|चला दो|चालू|बजाओ|प्ले|शुरू|ऑन|लगाओ/u;
/** Words that only carry the command, never part of a song name. */
const MEDIA_FILLER = /\b(?:play|resume|continue|start|on|the|a|an|some|me|please|pettu|petti|vinipinchu|vinipinchandi|chalao|chalu|bajao|lagao|laga|chey\w*|chai|karo|kar|do|naaku|naku|mujhe|ka|ki|ke|ko|lo|mein|me|ani|now|ippudu|abhi|phone|mobile|music|song|songs|track|audio|video|player|playback|media|paata|pata|paatalu|patalu|paatu|gaana|gana|gaane|geet|app)\b|ప్లే|పెట్టు|పెట్టండి|మొదలు|వినిపించు|ఆన్|చేయి|చెయ్యి|చెయ్|నాకు|లో|ఒక|ఫోన్|మొబైల్|फोन|मोबाइल|పాట|పాటలు|మ్యూజిక్|సంగీతం|వీడియో|చలాఓ|चलाओ|चला|दो|चालू|बजाओ|प्ले|शुरू|लगाओ|मुझे|का|की|के|में|एक|गाना|गाने|म्यूज़िक|म्यूजिक|संगीत|वीडियो|गीत|ऐप/gu;

/** Play / pause / next / previous for whatever is playing, or "play <title>" in the music (or YouTube) app. */
export function mediaIntent(q: string): DeviceCommand | null {
  // "YouTube open cheyi" / "open Spotify" opens the app (below), it isn't a media command.
  if (/\b(?:open|launch|kholo|install|close|update)\b|తెరువు|ఓపెన్|खोलो/u.test(q)) return null;
  // "YouTube band cheyi" closes the app; "song band" / "video band" / "music band" stops what is playing.
  const shut = q.match(/^(.+?)\s+(?:app\s+)?band$/);
  if (shut && !/\b(?:songs?|music|video|videos|pata|paata|paatalu|gaana|gana|audio|sound|it|this|that|all)\b/.test(shut[1])) return null;
  const noun = MEDIA_NOUN.test(q);
  const words = q.split(/\s+/).length;
  if (!noun && words > 2 && !/^play\s+\S/.test(q)) return null;
  if (!noun && !/^play\s+\S/.test(q) && !/^(?:next|skip|previous|pause|resume|play|next one|play next|తర్వాతి|ఆపు|पॉज़|अगला|पिछला)(?:\s+\S+)?$/u.test(q)) return null;
  if (NEXT.test(q)) return { type: 'media', action: 'next' };
  if (PREV.test(q) && !/\b(?:go\s+)?back\b/.test(q.replace(/(?:song|track)\s*$/, ''))) return { type: 'media', action: 'previous' };
  if (/\bback\s+(?:a\s+)?(?:song|track)$/.test(q)) return { type: 'media', action: 'previous' };
  if (PAUSE.test(q)) return { type: 'media', action: 'pause' };
  if (PLAY.test(q) || noun) {
    const youtube = /youtube|యూట్యూబ్|यूट्यूब/u.test(q);
    const title = q.replace(/youtube|యూట్యూబ్|यूट्यूब|spotify|స్పాటిఫై/gu, ' ').replace(MEDIA_FILLER, ' ').replace(/\s+/g, ' ').trim();
    if (title && /\p{L}/u.test(title) && title.length >= 2) {
      // Keep the word "song(s)"/"paata" for genres ("telugu songs") so the music app searches songs, not podcasts.
      const query = q.replace(/youtube|యూట్యూబ్|यूट्यूब|spotify|స్పాటిఫై/gu, ' ').replace(/\b(?:play|pettu|petti|vinipinchu|chalao|bajao|lagao|chey\w*|chai|karo|please|naaku|naku|mujhe|lo|ani|on|the|some|me|phone|mobile)\b|ప్లే|పెట్టు|పెట్టండి|వినిపించు|నాకు|చేయి|లో|ఫోన్|మొబైల్|चलाओ|बजाओ|लगाओ|मुझे|में|करो/gu, ' ').replace(/\s+/g, ' ').trim();
      return youtube ? { type: 'youtube-search', query } : { type: 'play-search', query };
    }
    if (youtube && !PLAY.test(q)) return null;
    return { type: 'media', action: 'play' };
  }
  return null;
}

const CALL_WORD = /\b(?:call|calls|dial|phone|ring|kaal|kall)\b|కాల్|ఫోన్|డయల్|कॉल|काल|फोन|फ़ोन|डायल/u;
const CALL_FILLER = /\b(?:call|dial|phone|ring|kaal|kall|make|place|give|a|to|please|now|immediately|chey\w*|chai|chay|chei|karo|kar|kardo|lagao|laga|lagaa|milao|mila|kalupu|kalapu|kalupandi|chesi|naaku|naku|mujhe|my|number|nambar|num|ki|ku|ke|ko|ka|ni|nu|tho|ippudu|abhi|jaldi|garu|gaaru)\b|కాల్|ఫోన్|డయల్|చేయి|చెయ్యి|చెయ్|చేయ్|చేయండి|చేసి|కలుపు|కలపండి|కలుపండి|నాకు|నంబర్|నంబరుకు|ఇప్పుడు|కి|కు|ని|తో|गारू|को|कॉल|काल|फोन|फ़ोन|डायल|करो|कर|लगाओ|लगा|मिलाओ|मिला|दो|दीजिए|नंबर|पर|अभी|मुझे|का|के|की/gu;

/** A call to someone (or a number), in English, Tenglish, Telugu or Hindi, the name in any position. */
export function callIntent(q: string): DeviceCommand | null {
  if (!CALL_WORD.test(q)) return null;
  // "phone" alone is not a call ("phone lo music pettu", "open phone"): it needs a call verb or "to someone".
  const explicit = /\b(?:call|dial|ring|kaal|kall)\b|కాల్|డయల్|कॉल|काल|डायल/u.test(q)
    || /\b(?:ki|ku|ko|ke)\b|కి|కు|को/u.test(q)
    || /\b(?:chey\w*|chai|karo|lagao|milao|kalupu)\b|చేయి|చెయ్యి|చెయ్|చేయ్|కలుపు|करो|लगाओ|मिलाओ|लगा\s*दो/u.test(q);
  if (!explicit || /\b(?:open|launch|kholo|unlock|lock|music|song|video)\b|తెరువు|ఓపెన్|खोलो/u.test(q)) return null;
  if (/message|sms|text|whats ?app|మెసేజ్|సందేశ|వాట్సా?ప్|मैसेज|संदेश|व्हाट्सएप/u.test(q)) return null;
  if (/missed|\blog\b|history|recent|who called|incoming|call list|calls list|block|record|ఎవరు చేశారు|మిస్డ్|मिस्ड|किसने/u.test(q)) return null;
  if (/^(?:end|cut|hang up|disconnect|reject|decline|drop)\b|\b(?:cut|end)\s*(?:the\s+)?call|కట్|పెట్టేయి|काटो|काट दो/u.test(q)) return null;
  if (/\b(?:phone|ఫోన్|फोन|फ़ोन)\s*(?:number|నంబర్|नंबर)?\s*(?:entha|enti|ela|kya|what)|phone ela|battery|charging|silent|lock|unlock|restart|switch off|ఫోన్ లాక్|फोन लॉक/u.test(q) && !/\bcall\b|కాల్|कॉल/u.test(q)) return null;
  const digits = q.replace(/[^\d+]/g, '');
  if (/\d{3,}/.test(q) && /^\+?\d{3,15}$/.test(digits)) return { type: 'call-number', number: digits };
  const rest = q.replace(CALL_FILLER, ' ').replace(/[,.!?]/g, ' ').replace(/\s+/g, ' ').trim()
    .split(' ').map(w => w.replace(/(?<=\p{L}{2})(?:కి|కు|గారికి|తో)$/u, '').replace(/(?<=[a-z]{2}[aeiou])(?:ki|ku)$/, '')).filter(Boolean).join(' ').replace(/^(?:my|the)\s+/, '');
  if (!rest) return { type: 'call-ask' };
  if (/^(?:someone|somebody|anyone|evarikaina|ఎవరికైనా|किसी)$/u.test(rest)) return { type: 'call-ask' };
  if (rest.length > 40 || !/\p{L}/u.test(rest) || /^(?:selected contact|back|me|it|this|that)$/.test(rest)) return null;
  return { type: 'call-contact', name: rest };
}

/** "amma ki whatsapp lo 'nenu vastunna' ani pampu", "send a WhatsApp to Ravi saying I'm coming". */
export function whatsappIntent(q: string): DeviceCommand | null {
  if (!/whats ?app|వాట్సా?ప్|వాట్స్ యాప్|व्हाट्सएप|वॉट्सऐप|व्हाट्सऐप/u.test(q)) return null;
  const m = q.match(/^(?:send\s+)?(?:a\s+)?whats ?app(?:\s+message)?\s+to\s+(.+?)\s+(?:saying|that|:)\s+(.+)$/)
    ?? q.match(/^(.+?)\s*(?:\bki\b|\bku\b|కి|కు)\s*(?:whats ?app|వాట్సా?ప్|వాట్స్ యాప్)\s*(?:lo|లో)?\s+(.+?)\s+(?:ani|అని)\s*(?:message|msg|మెసేజ్)?\s*(?:pampu|pampinchu|send\s*chey\w*|cheyyi|pettu|పంపు|పంపించు|పెట్టు)$/u)
    ?? q.match(/^(.+?)\s+को\s+(?:व्हाट्सएप|वॉट्सऐप|व्हाट्सऐप|whatsapp)\s+(?:पर\s+)?(.+?)\s+(?:भेजो|भेज दो|लिखो)$/u);
  if (!m) return null;
  const name = m[1].replace(/^(?:my|the)\s+/, '').trim(), text = m[2].replace(/^["'“]|["'”]$/g, '').trim();
  return name && text && name.length <= 40 ? { type: 'whatsapp-message', name, text } : null;
}
