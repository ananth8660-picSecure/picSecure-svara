/**
 * Is this a panchangam question (tithi, nakshatram, rahu kalam, next amavasya …)? Small and always loaded; the
 * calculation itself (panchangam.ts) loads only when needed.
 */
export type PanchangamAsk = { kind: 'day'; offset: number } | { kind: 'next'; what: 'amavasya' | 'purnima' | 'ekadashi' };
const ASK = /panch[aā]ng\w*|\bt(h)?ithi\b|\bnakshat\w*|\brahu ?kalam\w*|\brahu ?kaal\w*|\byama ?gand\w*|\bgulika\w*|\babhijit\w*|\bsunrise\b|\bsunset\b|\b(amavas[yi]a|amavasya|pournami|purnima|pournima|ekadashi|ekadasi)\b|పంచాంగ|తిథి|తిధి|నక్షత్ర|రాహు ?కాల|యమగండ|గుళిక|అభిజిత్|సూర్యోదయ|సూర్యాస్త|అమావాస్య|పౌర్ణమి|ఏకాదశి|पंचांग|तिथि|नक्षत्र|राहु ?काल|यमगंड|गुलिक|अभिजीत|सूर्योदय|सूर्यास्त|अमावस्या|पूर्णिमा|एकादशी/iu;
const NEXT = /\b(next|when|eppudu|epudu|kab)\b|ఎప్పుడు|తర్వాత|తదుపరి|कब|अगली|अगला/iu;
export function panchangamAsk(q: string): PanchangamAsk | null {
  if (!ASK.test(q)) return null;
  const s = q.toLowerCase();
  if (NEXT.test(s)) {
    if (/amavas|అమావాస్య|अमावस्या/u.test(s)) return { kind: 'next', what: 'amavasya' };
    if (/pourn|purni|పౌర్ణమి|पूर्णिमा/u.test(s)) return { kind: 'next', what: 'purnima' };
    if (/ekada|ఏకాదశి|एकादशी/u.test(s)) return { kind: 'next', what: 'ekadashi' };
  }
  const offset = /\b(tomorrow|repu|reppu|kal)\b|రేపు|कल/u.test(s) ? 1 : /\b(yesterday|ninna)\b|నిన్న/u.test(s) ? -1 : /\b(day after tomorrow|ellundi)\b|ఎల్లుండి|परसों/u.test(s) ? 2 : 0;
  return { kind: 'day', offset };
}

