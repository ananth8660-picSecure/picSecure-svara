/**
 * "iPhone 16 ekkada konali", "buy a mixer grinder", "Redmi Note 14 price", "जूते कहाँ मिलेंगे": store buttons that open
 * each store's own search for the product (no API, nothing bought by Svara). Prices change all the time, so Svara
 * never says a price it has not seen — the user checks it in the store.
 */
type Lang = 'en' | 'te' | 'hi';

/** Daily-rate things (gold, petrol, vegetables, shares) are answered as questions, not shopping. */
const NOT_SHOPPING = /\b(?:gold|silver|petrol|diesel|cng|lpg|onions?|tomato(?:es)?|potato(?:es)?|vegetables?|dollar|euro|rupee|bitcoin|crypto|shares?|stocks?|sensex|nifty|land|plot|flat|house rent|rent)\b|బంగారం|వెండి|పెట్రోల్|డీజిల్|सोना|चांदी|पेट्रोल|डीजल/iu;

const PATTERNS: RegExp[] = [
  /^(?:i want to |i wanna |i need to |where (?:can|do) i |where to |how (?:can|do) i )?(?:buy|purchase|order|shop for)\s+(?:a |an |the |some )?(.+?)(?:\s+online|\s+near me|\s+in india)?$/i,
  /^(?:what(?:'s| is) the )?price of (?:a |an |the )?(.+?)(?: in india| today)?$/i,
  /^(?:best|good|cheap|cheapest|top)\s+(.+?)\s+(?:to buy|under\s+\S+|below\s+\S+|for\s+\S+)$/i,
  /^(.+?)\s+(?:price|prices|cost|rate)(?:\s+(?:in india|entha|enta|kitna|kitni|kya hai|ela undi))?$/i,
  /^(.+?)\s+ekkada\s+(?:konali|kontanu|dorukutundi|dorukuthundi|dorukutayi|konochu)$/i,
  /^(.+?)\s+(?:konali|konalanukuntunna|kavali konali|order cheyali)$/i,
  /^(.+?)\s+(?:dhara|dara)\s+(?:entha|enta)$/i,
  /^(.+?)\s+(?:kharidna hai|kharidna|kharidni hai|kahan milega|kahan milegi|kahan milenge|kitne ka hai|kitne ki hai|ki keemat|ki kimat)$/i,
  /^(.+?)\s*(?:కొనాలి|ఎక్కడ కొనాలి|ఎక్కడ దొరుకుతుంది|ఎక్కడ దొరుకుతాయి|ధర ఎంత|రేటు ఎంత)$/u,
  /^(.+?)\s*(?:खरीदना है|कहाँ मिलेगा|कहाँ मिलेगी|कहां मिलेगा|कहाँ मिलेंगे|की कीमत|कितने का है|कितने की है)$/u
];

/** The product someone wants to buy or price, or null. */
export function productOf(question: string): string | null {
  const q = question.trim().replace(/[?？!।.]+$/u, '').replace(/^(?:(?:hey|hi|ok)\s+)?(?:svara|swara)[,\s]+/i, '').trim();
  for (const re of PATTERNS) {
    const m = q.match(re);
    const p = m?.[1]?.trim().replace(/^(?:a|an|the|some)\s+/i, '');
    if (p && p.length >= 2 && p.length <= 60 && !NOT_SHOPPING.test(p) && /\p{L}/u.test(p)) return p;
  }
  return wanted(q);
}

/** Things people shop for by name; a brand or category in "X kavali" / "show me X" / "iPhone 70" means shopping. */
const CATEGORY = /\b(?:mobiles?|smart ?phones?|phones?|laptops?|notebooks?|tablets?|ipads?|tvs?|televisions?|fridges?|refrigerators?|washing machines?|acs?|air conditioners?|coolers?|fans?|geysers?|mixers?|grinders?|earbuds|earphones|headphones|headsets?|smart ?watch(?:es)?|watch(?:es)?|cameras?|chargers?|power ?banks?|speakers?|shoes|sandals|chappals?|shirts?|t-?shirts?|jeans|sarees?|kurtas?|dresses|bags?|bikes?|scooters?|cycles?|helmets?|printers?|monitors?|keyboards?|mouse|routers?)\b|మొబైల్|ఫోన్|ల్యాప్‌టాప్|టీవీ|చీర|బట్టలు|షూస్|मोबाइल|फ़ोन|फोन|लैपटॉप|टीवी|साड़ी|जूते|कपड़े/iu;
const BRAND = /\b(?:iphone|apple|macbook|airpods|samsung|galaxy|redmi|xiaomi|mi|poco|realme|narzo|oppo|vivo|iqoo|oneplus|nord|moto|motorola|nokia|pixel|google pixel|nothing phone|infinix|tecno|lava|lenovo|hp|dell|asus|acer|msi|boat|noise|jbl|sony|lg|whirlpool|godrej|haier|voltas|bajaj|havells|philips|prestige|butterfly|titan|fastrack|puma|nike|adidas|bata|hero|honda|tvs|royal enfield)\b/i;
const WANT_WORD = /\s*(?:kavali|kaavali|kavaali|kavalandi|kavali andi|chahiye|chaiye|chahie|kావాలి|కావాలి|కావాలండి|चाहिए|chupinchu|choopinchu|chupiyyi|dikhao|dikhaiye)$/iu;
const LEADING = /^(?:i want|i need|i wanna buy|show me|suggest|suggest me|recommend|recommend me|need|naaku|naku|nāku|mujhe|muje|నాకు|मुझे)\s+(?:a |an |some |good |best )?/iu;
function wanted(q: string): string | null {
  // Spoken spellings: "I phone 70", "mobie" → iPhone 70, mobile.
  let p = q.replace(/\bi\s+phone\b/gi, 'iPhone').replace(/\bmobie\b/gi, 'mobile').replace(/\bmobils?\b/gi, 'mobiles');
  if (/^(?:what|who|why|how|when|which|explain|tell me|is|are|does|do|can)\b|\b(?:ante enti|ante emiti|kya hai|kya hota)\b|అంటే|क्या है/iu.test(p)) return null;
  const asked = WANT_WORD.test(p) || LEADING.test(p);
  p = p.replace(WANT_WORD, '').replace(LEADING, '').trim();
  if (!p || p.length > 60 || NOT_SHOPPING.test(p) || !/\p{L}/u.test(p)) return null;
  if (CATEGORY.test(p) && (asked || /\b(?:under|below|best|cheap|new|latest|\d)/i.test(p) || BRAND.test(p))) return p;
  if (BRAND.test(p) && (asked || /\d/.test(p))) return p;
  return null;
}

/** Store buttons: each opens that store's search for the product (its app, if installed). */
export function storeActions(product: string): { label: string; url: string }[] {
  const e = encodeURIComponent(product);
  return [
    { label: 'Amazon', url: `https://www.amazon.in/s?k=${e}` },
    { label: 'Flipkart', url: `https://www.flipkart.com/search?q=${e}` },
    { label: 'Meesho', url: `https://www.meesho.com/search?q=${e}` },
    { label: 'Google Shopping', url: `https://www.google.com/search?tbm=shop&q=${e}` }
  ];
}

export const PRODUCT_TEXT: Record<Lang, string> = {
  en: 'Here’s where you can buy {p}. Prices and offers change every day, so check the latest price in each store before you buy.',
  te: '{p} ఇక్కడ కొనవచ్చు. ధరలు, ఆఫర్లు రోజూ మారుతుంటాయి, కాబట్టి కొనే ముందు ప్రతి స్టోర్‌లో తాజా ధర చూడండి.',
  hi: '{p} यहाँ खरीद सकते हैं. कीमतें और ऑफ़र रोज़ बदलते हैं, इसलिए खरीदने से पहले हर स्टोर में ताज़ा कीमत देखें.'
};
