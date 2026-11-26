const UNITS = {
    zero: 0, oh: 0, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10,
    eleven: 11, twelve: 12, thirteen: 13, fourteen: 14, fifteen: 15, sixteen: 16, seventeen: 17, eighteen: 18, nineteen: 19,
    twenty: 20, thirty: 30, forty: 40, fourty: 40, fifty: 50, sixty: 60, seventy: 70, eighty: 80, ninety: 90,
    // Telugu
    సున్నా: 0, ఒకటి: 1, ఒక: 1, రెండు: 2, మూడు: 3, నాలుగు: 4, అయిదు: 5, ఐదు: 5, ఆరు: 6, ఏడు: 7, ఎనిమిది: 8, తొమ్మిది: 9, పది: 10,
    ఇరవై: 20, ముప్పై: 30, నలభై: 40, యాభై: 50, అరవై: 60, డెబ్బై: 70, ఎనభై: 80, తొంభై: 90,
    // Hindi
    शून्य: 0, एक: 1, दो: 2, तीन: 3, चार: 4, पांच: 5, पाँच: 5, छह: 6, छः: 6, सात: 7, आठ: 8, नौ: 9, दस: 10,
    बीस: 20, तीस: 30, चालीस: 40, पचास: 50, साठ: 60, सत्तर: 70, अस्सी: 80, नब्बे: 90
};
const SCALES = {
    hundred: 100, thousand: 1e3, lakh: 1e5, lakhs: 1e5, lac: 1e5, million: 1e6, crore: 1e7, crores: 1e7, billion: 1e9,
    వంద: 100, వందలు: 100, వేలు: 1e3, వేయి: 1e3, వెయ్యి: 1e3, లక్ష: 1e5, లక్షలు: 1e5, కోటి: 1e7, కోట్లు: 1e7,
    सौ: 100, हज़ार: 1e3, हजार: 1e3, लाख: 1e5, करोड़: 1e7
};
/** "25", "2 point 5", "twenty five", "one lakh twenty thousand", "రెండు వందలు" → number; null if it isn't a number. */
export function parseNumber(text) {
    const words = text.trim().replace(/^(?:a|an)\s+/, 'one ').split(/\s+/).filter(w => w && w !== 'and');
    if (!words.length)
        return null;
    let sign = 1;
    if (words[0] === 'minus' || words[0] === 'negative' || words[0] === 'మైనస్' || words[0] === 'माइनस') {
        sign = -1;
        words.shift();
    }
    // digits with optional "point" decimals: "2 point 5", "2 5" (from "2.5" after normalising) is rejected as ambiguous
    if (words.every(w => /^\d+$/.test(w) || w === 'point')) {
        const p = words.indexOf('point');
        if (p < 0)
            return words.length === 1 ? sign * Number(words[0]) : null;
        if (p !== words.lastIndexOf('point') || p === 0 || p === words.length - 1 || p !== 1 || words.length !== 3)
            return null;
        return sign * Number(`${words[0]}.${words[2]}`);
    }
    let total = 0, current = 0, seen = false, decimals = '', inDecimals = false;
    for (const w of words) {
        if (inDecimals) {
            const d = /^\d+$/.test(w) ? w : UNITS[w] !== undefined && UNITS[w] < 10 ? String(UNITS[w]) : null;
            if (d === null)
                return null;
            decimals += d;
            continue;
        }
        if (w === 'point') {
            inDecimals = true;
            continue;
        }
        if (/^\d+$/.test(w)) {
            current += Number(w);
            seen = true;
            continue;
        }
        if (UNITS[w] !== undefined) {
            current += UNITS[w];
            seen = true;
            continue;
        }
        const scale = SCALES[w];
        if (scale === undefined)
            return null;
        if (!seen)
            current = 1;
        if (scale === 100)
            current *= 100;
        else {
            total += current * scale;
            current = 0;
        }
        seen = true;
    }
    if (!seen || (inDecimals && !decimals))
        return null;
    const whole = total + current;
    return sign * (decimals ? Number(`${whole}.${decimals}`) : whole);
}
const apply = (op, a, b) => {
    switch (op) {
        case 'add': return a + b;
        case 'sub': return a - b;
        case 'mul': return a * b;
        case 'div': return b === 0 ? null : a / b;
        case 'pct': return (a / 100) * b;
        case 'pow': return Math.abs(b) > 64 ? null : a ** b;
    }
};
export function formatNumber(n) {
    if (!Number.isFinite(n))
        return '';
    const rounded = Math.round(n * 1e6) / 1e6;
    return new Intl.NumberFormat('en-IN', { maximumFractionDigits: 6 }).format(rounded);
}
const PREFIX_EN = '[what is|whats|what will be|calculate|compute|how much is|tell me|solve]';
/** Typed Tenglish/Hinglish endings: “25 into 4 entha”, “5 plus 3 kitna”. */
const SUFFIX_EN = '[equals|is|entha|enta|kitna|kitna hai|ఎంత|कितना]';
const SUFFIX_TE = '[ఎంత|entha|enta|ఎంత అవుతుంది]';
const SUFFIX_HI = '[कितना|कितना होता है|कितने|kitna|kitna hota hai]';
const OPS = {
    // English operator words live only in the English patterns, so “what is 2 plus 3” never matches a Telugu/Hindi pattern.
    add: { en: '(plus|add|and|added to)', te: '(ప్లస్|కలిపితే|కలుపు|కూడితే)', hi: '(प्लस|जमा|और|जोड़)' },
    sub: { en: '(minus|less|subtract|take away)', te: '(మైనస్|తీసేస్తే)', hi: '(माइनस|घटा|घटाओ)' },
    mul: { en: '(times|into|x|multiplied by|multiply by|multiply)', te: '(ఇంటూ|గుణించి|గుణిస్తే)', hi: '(गुणा|गुना|इनटू)' },
    div: { en: '(divided by|divide by|by|over|divide)', te: '(భాగించి|భాగిస్తే)', hi: '(भाग|बटा)' },
    pct: { en: 'percent of', te: '(శాతం|పర్సెంట్)', hi: '(प्रतिशत|परसेंट)' },
    pow: { en: '(to the power of|to the power|power|raised to)', te: '(పవర్)', hi: '(की पावर|पावर)' }
};
/** Offline arithmetic in words or digits: “what is 25 times 4”, “12 percent of 4500”, “25 ఇంటూ 4 ఎంత”, “square root of 144”. */
export function calcSkill() {
    const intents = {};
    for (const op of Object.keys(OPS)) {
        intents[op] = {
            access: 'public',
            patterns: {
                en: [`${PREFIX_EN} {a} ${OPS[op].en} {b} ${SUFFIX_EN}`],
                te: [`{a} ${OPS[op].te} {b} ${SUFFIX_TE}`],
                hi: [`{a} ${OPS[op].hi} {b} ${SUFFIX_HI}`]
            },
            run: ({ slots, t }) => {
                const a = parseNumber(slots['a']), b = parseNumber(slots['b']);
                if (a === null || b === null)
                    return null;
                const r = apply(op, a, b);
                if (r === null || !Number.isFinite(r))
                    return { text: t({ en: 'That can’t be calculated (division by zero or too large).', te: 'దాన్ని లెక్కించలేను (సున్నాతో భాగించడం లేదా చాలా పెద్ద సంఖ్య).', hi: 'इसका हिसाब नहीं हो सकता (शून्य से भाग या बहुत बड़ी संख्या).' }) };
                return { text: t({ en: `That’s ${formatNumber(r)}.`, te: `సమాధానం ${formatNumber(r)}.`, hi: `जवाब है ${formatNumber(r)}.` }), data: { result: r } };
            }
        };
    }
    intents['sqrt'] = {
        access: 'public',
        patterns: { en: [`${PREFIX_EN} [the] square root of {a}`, `${PREFIX_EN} root of {a}`], te: ['{a} [యొక్క] వర్గమూలం [ఎంత]'], hi: ['{a} [का] वर्गमूल [कितना|क्या है]'] },
        run: ({ slots, t }) => {
            const a = parseNumber(slots['a']);
            if (a === null)
                return null;
            if (a < 0)
                return { text: t({ en: 'Negative numbers have no real square root.', te: 'ఋణ సంఖ్యకు వర్గమూలం లేదు.', hi: 'ऋणात्मक संख्या का वर्गमूल नहीं होता.' }) };
            const r = Math.sqrt(a);
            return { text: t({ en: `That’s ${formatNumber(r)}.`, te: `సమాధానం ${formatNumber(r)}.`, hi: `जवाब है ${formatNumber(r)}.` }), data: { result: r } };
        }
    };
    intents['square'] = {
        access: 'public',
        patterns: { en: [`${PREFIX_EN} {a} (squared|square)`], te: ['{a} (స్క్వేర్|వర్గం) [ఎంత]'], hi: ['{a} [का] (स्क्वेयर|वर्ग) [कितना]'] },
        run: ({ slots, t }) => {
            const a = parseNumber(slots['a']);
            if (a === null)
                return null;
            const r = a * a;
            return { text: t({ en: `That’s ${formatNumber(r)}.`, te: `సమాధానం ${formatNumber(r)}.`, hi: `जवाब है ${formatNumber(r)}.` }), data: { result: r } };
        }
    };
    return { id: 'calc', intents };
}
