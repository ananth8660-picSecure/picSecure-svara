const LOCALE = { en: 'en-IN', te: 'te-IN', hi: 'hi-IN' };
/** Built-in skill every host gets: time, date, and "who am I". No network, no stored data. */
export function coreSkill(options = {}) {
    const now = options.now ?? (() => new Date());
    return {
        id: 'core',
        intents: {
            time: {
                access: 'public',
                patterns: {
                    en: ['what time is it', 'what is the time', 'whats the time', 'tell me the time', '[the] time [now]', 'current time'],
                    te: ['ఇప్పుడు సమయం ఎంత', 'సమయం ఎంత', 'టైమ్ ఎంత', 'ఎన్ని గంటలు', 'time entha', 'ippudu time entha'],
                    hi: ['अभी क्या समय हुआ है', 'क्या समय हुआ है', 'समय क्या है', 'कितने बजे हैं', 'टाइम क्या है', 'kitne baje hain']
                },
                run: ({ lang, t }) => {
                    const time = new Intl.DateTimeFormat(LOCALE[lang], { hour: 'numeric', minute: '2-digit' }).format(now());
                    return { text: t({ en: `It’s ${time}.`, te: `ఇప్పుడు సమయం ${time}.`, hi: `अभी ${time} बजे हैं.` }) };
                }
            },
            date: {
                access: 'public',
                patterns: {
                    en: ['what is [the] date [today]', 'whats [the] date [today]', 'what is todays date', 'whats todays date', 'what day is [it] today', 'todays date'],
                    te: ['ఈ రోజు తేదీ ఏమిటి', 'ఈరోజు తేదీ ఎంత', 'తేదీ ఏమిటి', 'ఈ రోజు ఏ రోజు', 'date entha'],
                    hi: ['आज कौन सी तारीख है', 'आज की तारीख क्या है', 'आज क्या तारीख है', 'आज कौन सा दिन है', 'aaj kya date hai']
                },
                run: ({ lang, t }) => {
                    const date = new Intl.DateTimeFormat(LOCALE[lang], { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }).format(now());
                    return { text: t({ en: `Today is ${date}.`, te: `ఈ రోజు ${date}.`, hi: `आज ${date} है.` }) };
                }
            },
            whoami: {
                access: 'personal',
                patterns: {
                    en: ['who am i', 'whose assistant are you', 'who is signed in'],
                    te: ['నేను ఎవరు', 'నువ్వు ఎవరి అసిస్టెంట్'],
                    hi: ['मैं कौन हूँ', 'मैं कौन हूं', 'तुम किसके असिस्टेंट हो']
                },
                run: ({ user, t }) => {
                    const name = user.displayName || '—';
                    return { text: t({ en: `You’re signed in as ${name}. I only work for you on this device.`, te: `మీరు ${name}గా సైన్ ఇన్ అయ్యారు. ఈ ఫోన్‌లో నేను మీ కోసం మాత్రమే పనిచేస్తాను.`, hi: `आप ${name} के रूप में साइन इन हैं. इस फ़ोन पर मैं सिर्फ़ आपके लिए काम करता हूँ.` }) };
                }
            }
        }
    };
}
