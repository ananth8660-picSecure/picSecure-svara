const JOKES = {
    en: [
        'Why did the phone wear glasses? It lost its contacts.',
        'I told my alarm a joke at 6 AM. It wasn’t amused — it just kept ringing.',
        'Why was the computer cold? It left its Windows open.'
    ],
    te: [
        'టీచర్: “నీ హోంవర్క్ ఎక్కడ?” విద్యార్థి: “ఫోన్ చార్జ్ అయిపోయింది సార్, హోంవర్క్ అందులోనే ఉంది!”',
        'అలారం ఎందుకు బాధపడింది? ఎవరూ దాన్ని లేచి పలకరించలేదు, అందరూ స్నూజ్ నొక్కారు!',
        'కంప్యూటర్‌కి జలుబు ఎందుకు చేసింది? విండోస్ తెరిచి పెట్టింది!'
    ],
    hi: [
        'टीचर: “होमवर्क कहाँ है?” छात्र: “फ़ोन की बैटरी ख़त्म हो गई सर, होमवर्क उसी में था!”',
        'कंप्यूटर को ठंड क्यों लगी? उसने विंडोज़ खुली छोड़ दी थी!',
        'अलार्म उदास क्यों था? सबने उसे स्नूज़ कर दिया!'
    ]
};
const periodOf = (d) => { const h = d.getHours(); return h >= 5 && h < 12 ? 'morning' : h < 17 && h >= 12 ? 'afternoon' : h < 21 && h >= 17 ? 'evening' : 'night'; };
const HELLO = {
    morning: { en: 'Good morning!', te: 'శుభోదయం!', hi: 'सुप्रभात!' },
    afternoon: { en: 'Good afternoon!', te: 'శుభ మధ్యాహ్నం!', hi: 'नमस्ते, शुभ दोपहर!' },
    evening: { en: 'Good evening!', te: 'శుభ సాయంత్రం!', hi: 'शुभ संध्या!' },
    night: { en: 'Hello!', te: 'నమస్తే!', hi: 'नमस्ते!' }
};
const NOW_IS = {
    morning: { en: 'it’s morning here', te: 'ఇక్కడ ఇప్పుడు ఉదయం', hi: 'यहाँ अभी सुबह है' },
    afternoon: { en: 'it’s afternoon here', te: 'ఇక్కడ ఇప్పుడు మధ్యాహ్నం', hi: 'यहाँ अभी दोपहर है' },
    evening: { en: 'it’s evening here', te: 'ఇక్కడ ఇప్పుడు సాయంత్రం', hi: 'यहाँ अभी शाम है' },
    night: { en: 'it’s night here', te: 'ఇక్కడ ఇప్పుడు రాత్రి', hi: 'यहाँ अभी रात है' }
};
const HOW_HELP = { en: 'How can I help you?', te: 'మీకు ఏం సహాయం కావాలి?', hi: 'मैं आपकी क्या मदद करूँ?' };
const FACTS = {
    en: ['Honey never spoils — edible honey has been found in ancient Egyptian tombs.', 'An octopus has three hearts.', 'Light from the Sun takes about 8 minutes to reach Earth.', 'India has 22 officially recognised languages in its Constitution.'],
    te: ['తేనె ఎప్పటికీ పాడవదు — పురాతన ఈజిప్ట్ సమాధుల్లో తినదగిన తేనె దొరికింది.', 'ఆక్టోపస్‌కి మూడు గుండెలు ఉంటాయి.', 'సూర్యుని వెలుగు భూమికి చేరడానికి సుమారు 8 నిమిషాలు పడుతుంది.', 'భారత రాజ్యాంగంలో 22 అధికారిక భాషలు ఉన్నాయి.'],
    hi: ['शहद कभी खराब नहीं होता — प्राचीन मिस्र की कब्रों में खाने लायक शहद मिला है.', 'ऑक्टोपस के तीन दिल होते हैं.', 'सूरज की रोशनी को धरती तक पहुँचने में लगभग 8 मिनट लगते हैं.', 'भारत के संविधान में 22 मान्य भाषाएँ हैं.']
};
const CHEER = {
    en: ['Small steps every day add up to big results. You’ve got this!', 'Start where you are. Use what you have. Do what you can.', 'Every expert was once a beginner. Keep going!'],
    te: ['రోజూ చిన్న అడుగులే పెద్ద విజయాలు అవుతాయి. మీరు చేయగలరు!', 'ఉన్న చోటి నుంచే మొదలుపెట్టండి. చేయగలిగింది చేయండి.', 'ప్రతి నిపుణుడూ ఒకప్పుడు కొత్తవాడే. ముందుకు సాగండి!'],
    hi: ['हर दिन के छोटे कदम बड़े नतीजे लाते हैं. आप कर सकते हैं!', 'जहाँ हैं वहीं से शुरू करें. जो कर सकते हैं, वो करें.', 'हर एक्सपर्ट कभी नौसिखिया था. चलते रहिए!']
};
/** Everyday conversation: time-aware greetings, small talk, who made Svara, feelings, facts, help. Public, no stored data. */
export function chatSkill(options = {}) {
    const random = options.random ?? Math.random;
    const now = options.now ?? (() => new Date());
    const maker = options.maker ?? 'PicSecure';
    const founder = options.founder;
    const pickOne = (list) => list[Math.floor(random() * list.length) % list.length];
    return {
        id: 'chat',
        intents: {
            greet: {
                access: 'public',
                patterns: {
                    // Said twice ("hello hello", "hi hello") is still just a greeting, never a search for a song called "Hello".
                    en: ['(hello|hi|hey|hai|hii|namaste|namaskar|yo|hello there|hi there)', '(hello|hi|hey) (svara|swara)', '(hello|hi|hey|hai|hii|namaste) (hello|hi|hey|hai|hii|namaste) [svara|swara]', '(hello|hi|hey|namaste) (andi|ji|sir|madam)'],
                    te: ['(హలో|హాయ్|నమస్తే|నమస్కారం|నమస్కారాలు)', '(హలో|హాయ్|నమస్తే) (హలో|హాయ్|నమస్తే|అండి|స్వర)'],
                    hi: ['(नमस्ते|नमस्कार|हेलो|हैलो|हाय|प्रणाम|राम राम)', '(नमस्ते|हेलो|हैलो|हाय) (नमस्ते|हेलो|हैलो|हाय|जी|स्वरा)']
                },
                run: ({ t }) => ({ text: `${t(HELLO[periodOf(now())])} ${t(HOW_HELP)}` })
            },
            // "Good morning" at 9 PM still gets a friendly answer, with the real time of day.
            timedGreet: {
                access: 'public',
                patterns: {
                    en: ['good {p}', '(gud|gd) {p}', '(very|a very) good {p}', '(gm|gn)', 'good {p} (svara|swara)', '(hi|hello|hey) good {p}'],
                    te: ['శుభోదయం', 'శుభ మధ్యాహ్నం', 'శుభ సాయంత్రం', 'శుభ రాత్రి', 'గుడ్ (మార్నింగ్|ఈవెనింగ్|నైట్|ఆఫ్టర్నూన్)'],
                    hi: ['सुप्रभात', 'शुभ (दोपहर|संध्या|रात्रि)', 'गुड (मॉर्निंग|ईवनिंग|नाइट|आफ्टरनून)']
                },
                run: ({ slots, utterance, t }) => {
                    const said = (slots['p'] ?? utterance.text).toLowerCase();
                    const wanted = /morning|mrng|^gm$|శుభోదయం|మార్నింగ్|सुप्रभात|मॉर्निंग/.test(said) ? 'morning'
                        : /afternoon|మధ్యాహ్నం|ఆఫ్టర్నూన్|दोपहर|आफ्टरनून/.test(said) ? 'afternoon'
                            : /evening|సాయంత్రం|ఈవెనింగ్|संध्या|ईवनिंग/.test(said) ? 'evening'
                                : /night|nite|^gn$|రాత్రి|నైట్|रात्रि|नाइट/.test(said) ? 'bye' : null;
                    if (!wanted)
                        return null;
                    const actual = periodOf(now());
                    if (wanted === 'bye')
                        return { text: t({ en: 'Good night! Sleep well. Say “Hey Svara” if you need me.', te: 'శుభ రాత్రి! బాగా నిద్రపోండి. అవసరమైతే “హే స్వరా” అనండి.', hi: 'शुभ रात्रि! अच्छी नींद लें. ज़रूरत हो तो “हे स्वरा” कहिए.' }) };
                    if (wanted === actual)
                        return { text: `${t(HELLO[actual])} ${t(HOW_HELP)}` };
                    // Gently mention the real time of day instead of echoing the wrong greeting.
                    return { text: `${t(HELLO[wanted])} ${t({ en: 'Though', te: 'అయితే', hi: 'वैसे' })} ${t(NOW_IS[actual])}. ${t(HOW_HELP)}` };
                }
            },
            howAreYou: {
                access: 'public',
                patterns: {
                    en: ['how are (you|u) [doing] [today]', 'how r (you|u)', 'hows it going', 'how is it going', 'how do you do', '(hi|hello|hey) [svara|swara] how are (you|u)'],
                    te: ['ఎలా ఉన్నావు', 'ఎలా ఉన్నారు', 'బాగున్నావా', 'బాగున్నారా', 'ela unnav', 'ela unnavu', 'ela unnaru', 'bagunnava', 'bagunnara'],
                    hi: ['कैसे हो', 'आप कैसे हैं', 'आप कैसे हो', 'क्या हाल है', 'kaise ho', 'kya haal hai']
                },
                run: ({ t }) => ({ text: t({ en: 'I’m doing well, thank you! How can I help you?', te: 'నేను బాగున్నాను, ధన్యవాదాలు! మీకు ఏం కావాలి?', hi: 'मैं ठीक हूँ, धन्यवाद! बताइए, क्या करूँ?' }) })
            },
            doing: {
                access: 'public',
                patterns: {
                    en: ['what are you doing', 'what r u doing', 'what are you up to', 'whats up', 'sup', '(hi|hello|hey) what are you doing'],
                    te: ['ఏం చేస్తున్నావు', 'ఏమి చేస్తున్నావు', 'em chestunnav', 'em chestunnavu', 'emi chestunnav'],
                    hi: ['क्या कर रहे हो', 'आप क्या कर रहे हैं', 'kya kar rahe ho']
                },
                run: ({ t }) => ({ text: t({ en: 'Just waiting to help you. What would you like me to do?', te: 'మీకు సహాయం చేయడానికి ఎదురు చూస్తున్నాను. ఏం చేయమంటారు?', hi: 'आपकी मदद के लिए तैयार हूँ. बताइए, क्या करूँ?' }) })
            },
            whoAreYou: {
                access: 'public',
                patterns: {
                    en: ['who are (you|u)', 'who r (you|u)', 'what is your name', 'whats your name', 'your name', 'introduce yourself', 'tell me about yourself', 'what are you'],
                    te: ['నువ్వు ఎవరు', 'మీరు ఎవరు', 'నీ పేరు ఏమిటి', 'నీ పేరు ఏంటి', 'నీ పేరేంటి', 'nuvvu evaru', 'nee peru enti'],
                    hi: ['तुम कौन हो', 'आप कौन हैं', 'तुम्हारा नाम क्या है', 'आपका नाम क्या है', 'tum kaun ho']
                },
                run: ({ t }) => ({ text: t({
                        en: 'I’m Svara, your private voice assistant. I work on this device and only for you.',
                        te: 'నేను Svara, మీ ప్రైవేట్ వాయిస్ అసిస్టెంట్. ఈ ఫోన్‌లోనే, మీ కోసం మాత్రమే పనిచేస్తాను.',
                        hi: 'मैं Svara हूँ, आपकी निजी वॉइस असिस्टेंट. मैं इसी डिवाइस पर, सिर्फ़ आपके लिए काम करती हूँ.'
                    }) })
            },
            thanks: {
                access: 'public',
                patterns: {
                    en: ['thank you [so much|very much]', 'thanks [a lot]', 'thank u', 'thx', '(ok|okay) thanks', '(ok|okay) thank you'],
                    te: ['ధన్యవాదాలు', 'థాంక్స్', 'థాంక్యూ', 'thanks ra'],
                    hi: ['धन्यवाद', 'शुक्रिया', 'थैंक्स', 'thank you ji']
                },
                run: ({ t }) => ({ text: t({ en: 'You’re welcome! Anything else?', te: 'పర్వాలేదు! ఇంకా ఏమైనా కావాలా?', hi: 'आपका स्वागत है! और कुछ?' }) })
            },
            // "No" / "no thanks" / "nothing" after "Anything else?" — a plain "Okay.", never a lookup of the word "no".
            decline: {
                access: 'public',
                patterns: {
                    en: ['(no|nope|nah|no no|nothing|not now|no need|no thanks|no thank you|no its ok|no its okay|no thats it|nothing else|no nothing|nothing thanks)'],
                    te: ['(లేదు|వద్దు|ఏమీ లేదు|ఇంకేమీ లేదు|ఇంకేం లేదు|చాలు|ఏమీ వద్దు|లేదు థాంక్స్)', '(ledu|vaddu|emi ledu|em ledu|inka emi ledu|inka em ledu|chalu|chaalu|em vaddu|emi vaddu|ledu thanks)'],
                    hi: ['(नहीं|ना|नहीं धन्यवाद|कुछ नहीं|बस|रहने दो|नहीं चाहिए|और कुछ नहीं चाहिए)', '(nahi|nahin|kuch nahi|bas|rehne do|nahi chahiye)']
                },
                run: ({ t }) => ({ text: t({ en: 'Okay.', te: 'సరే.', hi: 'ठीक है.' }) })
            },
            // Festival and occasion wishes are wished back, warmly and in the same language.
            wish: {
                access: 'public',
                patterns: {
                    en: ['(happy|wish you a happy|wishing you a happy) {occasion}', '{occasion} (wishes|greetings)', '(merry christmas|eid mubarak|ramzan mubarak|ramadan mubarak|happy holidays|season s greetings|seasons greetings)'],
                    te: ['{occasion} శుభాకాంక్షలు', '(హ్యాపీ|హ్యాపి) {occasion}', '{occasion} subhakankshalu'],
                    hi: ['{occasion} की (शुभकामनाएं|शुभकामनाएँ|बधाई|हार्दिक शुभकामनाएं)', '(हैप्पी|हेप्पी) {occasion}', '{occasion} (mubarak|ki shubhkamnaye|ki badhai)']
                },
                run: ({ t, slots }) => {
                    const o = (slots['occasion'] ?? '').trim().replace(/\b\p{Ll}/gu, c => c.toUpperCase());
                    if (/birth ?day|పుట్టిన|जन्म/i.test(o))
                        return { text: t({ en: 'Thank you! That’s very sweet. If it’s your birthday today — happy birthday to you too! 🎂', te: 'ధన్యవాదాలు! మీ పుట్టినరోజు అయితే — మీకు కూడా పుట్టినరోజు శుభాకాంక్షలు! 🎂', hi: 'धन्यवाद! अगर आज आपका जन्मदिन है — आपको भी जन्मदिन की बहुत शुभकामनाएँ! 🎂' }) };
                    if (!o)
                        return { text: t({ en: 'Thank you! Wishing you the same — have a wonderful time!', te: 'ధన్యవాదాలు! మీకు కూడా శుభాకాంక్షలు!', hi: 'धन्यवाद! आपको भी बहुत शुभकामनाएँ!' }) };
                    return { text: t({ en: `Thank you! Happy ${o} to you and your family too!`, te: `ధన్యవాదాలు! మీకు, మీ కుటుంబానికి కూడా ${o} శుభాకాంక్షలు!`, hi: `धन्यवाद! आपको और आपके परिवार को भी ${o} की शुभकामनाएँ!` }) };
                }
            },
            congrats: {
                access: 'public',
                patterns: { en: ['(congratulations|congrats|congratulation)', 'congratulations (to me|svara)'], te: ['అభినందనలు', 'కంగ్రాట్స్', 'abhinandanalu'], hi: ['बधाई', 'बधाई हो', 'मुबारक', 'मुबारक हो', 'badhai ho'] },
                run: ({ t }) => ({ text: t({ en: 'Thank you! And congratulations to you too, if there’s good news — tell me!', te: 'ధన్యవాదాలు! మీకు ఏదైనా శుభవార్త ఉంటే, అభినందనలు — చెప్పండి!', hi: 'धन्यवाद! अगर कोई ख़ुशख़बरी है तो आपको भी बधाई — बताइए!' }) })
            },
            ack: {
                access: 'public',
                patterns: {
                    en: ['(ok|okay|fine|good|nice|great|cool|super|awesome|alright|all right)'],
                    te: ['(సరే|బాగుంది|సూపర్|ఓకే)', 'sare'],
                    hi: ['(ठीक है|अच्छा|बढ़िया|बहुत बढ़िया|ओके)']
                },
                run: ({ t }) => ({ text: t({ en: 'Okay. Anything else?', te: 'సరే. ఇంకా ఏమైనా కావాలా?', hi: 'ठीक है. और कुछ?' }) })
            },
            bye: {
                access: 'public',
                patterns: {
                    en: ['(bye|goodbye|good bye|see you|see you later|bye bye)', 'thats all', 'nothing else', 'no thats all'],
                    te: ['(బై|వెళ్తాను|ఇంకేం వద్దు|ఏమీ వద్దు)', 'inka em vaddu'],
                    hi: ['(बाय|अलविदा|फिर मिलेंगे)', 'और कुछ नहीं', 'बस इतना ही']
                },
                run: ({ t }) => ({ text: t({ en: 'Okay! Say “Hey Svara” whenever you need me.', te: 'సరే! అవసరమైనప్పుడు “హే స్వరా” అనండి.', hi: 'ठीक है! ज़रूरत हो तो “हे स्वरा” कहिए.' }) })
            },
            joke: {
                access: 'public',
                patterns: {
                    en: ['tell [me] a joke', '[tell] [me] [a] (joke|funny joke)', 'make me laugh', 'say something funny'],
                    te: ['జోక్ చెప్పు', 'ఒక జోక్ చెప్పు', 'joke cheppu', 'oka joke cheppu'],
                    hi: ['जोक सुनाओ', 'चुटकुला सुनाओ', 'एक जोक सुनाओ', 'joke sunao']
                },
                run: ({ lang }) => ({ text: pickOne(JOKES[lang]) })
            },
            // Questions about the maker itself ("who built PicSecure?") — not on Wikipedia, so answered here.
            maker: {
                access: 'public',
                patterns: {
                    en: ['who (founded|made|built|created|started|developed|owns|runs) (picsecure|pic secure|pixsecure|picksecure|పిక్‌సెక్యూర్|పిక్ సెక్యూర్|पिकसिक्योर|पिक सिक्योर)', 'who is the (founder|owner|ceo|creator|developer) of (picsecure|pic secure|pixsecure|picksecure|పిక్‌సెక్యూర్|పిక్ సెక్యూర్|पिकसिक्योर|पिक सिक्योर)', '(what|tell me about|who) is (picsecure|pic secure|pixsecure|picksecure|పిక్‌సెక్యూర్|పిక్ సెక్యూర్|पिकसिक्योर|पिक सिक्योर)', '(picsecure|pic secure|pixsecure|picksecure|పిక్‌సెక్యూర్|పిక్ సెక్యూర్|पिकसिक्योर|पिक सिक्योर) (founder|owner|ceo)', 'about (picsecure|pic secure|pixsecure|picksecure|పిక్‌సెక్యూర్|పిక్ సెక్యూర్|पिकसिक्योर|पिक सिक्योर)'],
                    te: ['(picsecure|pic secure|pixsecure|picksecure|పిక్‌సెక్యూర్|పిక్ సెక్యూర్|पिकसिक्योर|पिक सिक्योर) [ని|ను] ఎవరు (స్థాపించారు|తయారు చేశారు|చేశారు|మొదలుపెట్టారు)', '(picsecure|pic secure|pixsecure|picksecure|పిక్‌సెక్యూర్|పిక్ సెక్యూర్|पिकसिक्योर|पिक सिक्योर) ఫౌండర్ ఎవరు', '(picsecure|pic secure|pixsecure|picksecure|పిక్‌సెక్యూర్|పిక్ సెక్యూర్|पिकसिक्योर|पिक सिक्योर) అంటే ఏమిటి', '(picsecure|pic secure|pixsecure|picksecure|పిక్‌సెక్యూర్|పిక్ సెక్యూర్|पिकसिक्योर|पिक सिक्योर) [ni|nu] evaru (chesaru|start chesaru|build chesaru|founded)', '(picsecure|pic secure|pixsecure|picksecure|పిక్‌సెక్యూర్|పిక్ సెక్యూర్|पिकसिक्योर|पिक सिक्योर) ante enti'],
                    hi: ['(picsecure|pic secure|pixsecure|picksecure|పిక్‌సెక్యూర్|పిక్ సెక్యూర్|पिकसिक्योर|पिक सिक्योर) [को|ko] किसने (बनाया|शुरू किया|स्थापित किया)', '(picsecure|pic secure|pixsecure|picksecure|పిక్‌సెక్యూర్|పిక్ సెక్యూర్|पिकसिक्योर|पिक सिक्योर) का (फाउंडर|फ़ाउंडर|मालिक) कौन है', '(picsecure|pic secure|pixsecure|picksecure|పిక్‌సెక్యూర్|పిక్ సెక్యూర్|पिकसिक्योर|पिक सिक्योर) क्या है', '(picsecure|pic secure|pixsecure|picksecure|పిక్‌సెక్యూర్|పిక్ సెక్యూర్|पिकसिक्योर|पिक सिक्योर) [ko] kisne banaya', '(picsecure|pic secure|pixsecure|picksecure|పిక్‌సెక్యూర్|పిక్ సెక్యూర్|पिकसिक्योर|पिक सिक्योर) kya hai']
                },
                run: ({ t }) => {
                    return { text: founder
                            ? t({ en: `${maker} was founded and built by ${founder}. ${maker} makes privacy-first apps, including the PicSecure secure messaging and calling app and Svara, this voice assistant.`,
                                te: `${maker}ని ${founder} స్థాపించి, నిర్మించారు. ${maker} ప్రైవసీకి ప్రాధాన్యం ఇచ్చే యాప్‌లు తయారు చేస్తుంది — PicSecure సురక్షిత మెసేజింగ్, కాలింగ్ యాప్ మరియు ఈ వాయిస్ అసిస్టెంట్ Svara.`,
                                hi: `${maker} की स्थापना और निर्माण ${founder} ने किया. ${maker} निजता को प्राथमिकता देने वाले ऐप बनाती है — PicSecure सुरक्षित मैसेजिंग और कॉलिंग ऐप, और यह वॉइस असिस्टेंट Svara.` })
                            : t({ en: `${maker} makes privacy-first apps, including Svara.`, te: `${maker} ప్రైవసీ యాప్‌లు తయారు చేస్తుంది, Svara కూడా.`, hi: `${maker} निजी ऐप बनाती है, Svara भी.` }) };
                }
            },
            founder: {
                access: 'public',
                patterns: {
                    en: ['who (founded|made|created|built|developed|designed|invented|programmed) you', 'who is your (founder|creator|maker|developer|owner|company|boss)',
                        '(which|what) company (made|built|created|owns) you', 'who owns you', 'who are your (creators|makers|developers)', 'who is behind you', 'tell me about your (founder|creator|company)'],
                    te: ['నిన్ను ఎవరు (తయారు చేశారు|చేశారు|సృష్టించారు|తయారుచేశారు)', 'నీ (ఫౌండర్|సృష్టికర్త|యజమాని) ఎవరు', 'నిన్ను ఏ కంపెనీ (చేసింది|తయారు చేసింది)', 'ninnu evaru (chesaru|tayaru chesaru|create chesaru)', 'nee founder evaru'],
                    hi: ['तुम्हें किसने (बनाया|बनाया है|बनाया था)', 'आपको किसने (बनाया|बनाया है)', '(तुम्हारा|आपका) (फाउंडर|फ़ाउंडर|निर्माता|मालिक) कौन है', 'tumhe kisne banaya', 'aapko kisne banaya']
                },
                run: ({ t }) => ({ text: founder
                        ? t({ en: `I’m Svara, made by ${maker}. ${maker} was founded by ${founder}.`, te: `నేను Svara, ${maker} తయారు చేసింది. ${maker}ని ${founder} స్థాపించారు.`, hi: `मैं Svara हूँ, ${maker} ने बनाया है. ${maker} की स्थापना ${founder} ने की.` })
                        : t({ en: `I’m Svara, made by ${maker}.`, te: `నేను Svara, ${maker} తయారు చేసింది.`, hi: `मैं Svara हूँ, ${maker} ने बनाया है.` }) })
            },
            age: {
                access: 'public',
                patterns: { en: ['how old are you', 'what is your age', 'whats your age', 'when were you (born|made|created)'], te: ['నీ వయసు ఎంత', 'నీకు ఎన్ని సంవత్సరాలు', 'nee vayasu entha'], hi: ['तुम्हारी उम्र क्या है', 'तुम कितने साल की हो', 'तुम कितने साल के हो'] },
                run: ({ t }) => ({ text: t({ en: 'I don’t have an age like people do — I’m software that keeps getting updated.', te: 'మనుషులకు ఉన్నట్టు నాకు వయసు లేదు — నేను అప్‌డేట్ అవుతూ ఉండే సాఫ్ట్‌వేర్‌ని.', hi: 'इंसानों जैसी मेरी उम्र नहीं है — मैं एक सॉफ़्टवेयर हूँ जो अपडेट होता रहता है.' }) })
            },
            human: {
                access: 'public',
                patterns: { en: ['are you (a human|human|a person|a robot|a bot|real|an ai|ai|a machine|alive)'], te: ['నువ్వు (మనిషివా|రోబోవా|నిజమా)', 'nuvvu (manishiva|robova)'], hi: ['क्या तुम (इंसान|रोबोट|असली|मशीन) हो', 'tum (insaan|robot) ho'] },
                run: ({ t }) => ({ text: t({ en: 'I’m not a person — I’m Svara, an AI voice assistant running on this device.', te: 'నేను మనిషిని కాదు — ఈ డివైస్‌లో పనిచేసే Svara అనే AI వాయిస్ అసిస్టెంట్‌ని.', hi: 'मैं इंसान नहीं हूँ — मैं Svara हूँ, इस डिवाइस पर चलने वाली AI वॉइस असिस्टेंट.' }) })
            },
            nameMeaning: {
                access: 'public',
                patterns: { en: ['what does (svara|swara|your name) mean', '(meaning of|why) your name', 'why are you called (svara|swara)'], te: ['స్వర అంటే ఏమిటి', 'నీ పేరుకి అర్థం ఏమిటి', 'svara ante enti'], hi: ['स्वरा का मतलब क्या है', 'तुम्हारे नाम का मतलब क्या है'] },
                run: ({ t }) => ({ text: t({ en: '“Svara” comes from Sanskrit and means voice, or a musical note — because I work by your voice.', te: '“స్వర” సంస్కృత పదం — స్వరం, అంటే గొంతు లేదా సంగీత స్వరం. మీ గొంతుతో పనిచేస్తాను కాబట్టి ఆ పేరు.', hi: '“स्वरा” संस्कृत से है, मतलब आवाज़ या संगीत का सुर — क्योंकि मैं आपकी आवाज़ से चलती हूँ.' }) })
            },
            languages: {
                access: 'public',
                patterns: { en: ['(what|which) languages (do|can) you (speak|know|understand)', 'which languages', 'do you (speak|know|understand) (telugu|hindi|english)', 'can you speak (telugu|hindi|english)'], te: ['నీకు ఏ భాషలు వచ్చు', 'నీకు తెలుగు వచ్చా', 'telugu vachha', 'neeku telugu vacha'], hi: ['तुम्हें कौन सी भाषाएँ आती हैं', 'क्या तुम्हें हिंदी आती है', 'hindi aati hai'] },
                run: ({ t }) => ({ text: t({ en: 'I understand and speak English, Telugu and Hindi — including Tenglish and Hinglish. Say “speak in Telugu” to switch.', te: 'నాకు ఇంగ్లీష్, తెలుగు, హిందీ వచ్చు — టెంగ్లీష్ కూడా. మార్చడానికి “speak in Telugu” అనండి.', hi: 'मुझे अंग्रेज़ी, तेलुगु और हिंदी आती है — हिंग्लिश भी. बदलने के लिए “speak in Hindi” कहें.' }) })
            },
            present: {
                access: 'public',
                patterns: { en: ['are you there', 'can you hear me', 'are you listening', '(hello|hi|hey) are you there', 'you there'], te: ['ఉన్నావా', 'వింటున్నావా', 'unnava', 'vintunnava'], hi: ['क्या तुम हो', 'सुन रही हो', 'सुन रहे हो', 'sun rahi ho'] },
                run: ({ t }) => ({ text: t({ en: 'Yes, I’m here. What would you like?', te: 'ఉన్నాను, వింటున్నాను. చెప్పండి.', hi: 'हाँ, मैं यहीं हूँ. बताइए.' }) })
            },
            purpose: {
                access: 'public',
                patterns: { en: ['what is your (purpose|job|work)', 'why (were you made|do you exist)', 'what do you do'], te: ['నీ పని ఏమిటి', 'నువ్వు ఏం చేస్తావు'], hi: ['तुम्हारा काम क्या है', 'तुम क्या करती हो'] },
                run: ({ t }) => ({ text: t({ en: 'I help you do things by voice — time, reminders, calls, music, calculations and more — privately, on your device.', te: 'మీ గొంతుతో పనులు చేయడంలో సహాయం చేస్తాను — సమయం, రిమైండర్లు, కాల్స్, మ్యూజిక్, లెక్కలు — మీ డివైస్‌లోనే, ప్రైవేట్‌గా.', hi: 'मैं आवाज़ से काम करने में मदद करती हूँ — समय, रिमाइंडर, कॉल, म्यूज़िक, हिसाब — आपके डिवाइस पर, निजी तौर पर.' }) })
            },
            privacy: {
                access: 'public',
                patterns: { en: ['is my data (safe|secure|private)', 'are you (safe|private|secure)', 'do you (record|spy on|listen to) me', 'are you always listening', 'do you send my (voice|data)'], te: ['నా డేటా సురక్షితమా', 'నువ్వు రికార్డ్ చేస్తావా', 'naa data safe aa'], hi: ['क्या मेरा डेटा सुरक्षित है', 'क्या तुम रिकॉर्ड करती हो'] },
                run: ({ t }) => ({ text: t({ en: 'Your data stays encrypted on this device. I don’t record or send your voice; “Hey Svara” only listens if you turn it on.', te: 'మీ డేటా ఈ డివైస్‌లో ఎన్‌క్రిప్ట్ అయి ఉంటుంది. మీ గొంతు రికార్డ్ చేయను, పంపను; “హే స్వరా” మీరు ఆన్ చేస్తేనే వింటుంది.', hi: 'आपका डेटा इस डिवाइस पर एन्क्रिप्टेड रहता है. मैं आपकी आवाज़ रिकॉर्ड या भेजती नहीं; “हे स्वरा” तभी सुनती है जब आप चालू करें.' }) })
            },
            feelLow: {
                access: 'public',
                patterns: { en: ['i am (sad|tired|stressed|upset|lonely|not well|not feeling well|unhappy|worried)', 'im (sad|tired|stressed|upset|lonely|unhappy|worried)', 'i feel (sad|tired|stressed|low|lonely|bad)'], te: ['నాకు (బాధగా|అలసటగా|టెన్షన్‌గా) ఉంది', 'naaku (badha ga|tired ga|tension ga) undi'], hi: ['मैं (उदास|थका हुआ|थकी हुई|परेशान) हूँ', 'मुझे (अच्छा नहीं लग रहा|टेंशन है)'] },
                run: ({ t }) => ({ text: t({ en: 'I’m sorry you’re feeling that way. A short break, some water, or talking to someone you trust can help. I’m here if you want me to play music or set a reminder.', te: 'మీకు అలా అనిపిస్తోందంటే బాధగా ఉంది. కొంచెం విశ్రాంతి, నీళ్లు, లేదా నమ్మకమైన వారితో మాట్లాడటం సహాయపడుతుంది. మ్యూజిక్ ప్లే చేయాలా, రిమైండర్ పెట్టాలా అంటే చెప్పండి.', hi: 'सुनकर बुरा लगा. थोड़ा आराम, पानी, या किसी भरोसेमंद से बात करना मदद कर सकता है. म्यूज़िक या रिमाइंडर चाहिए तो बताइए.' }) })
            },
            feelGood: {
                access: 'public',
                patterns: { en: ['i am (fine|good|great|happy|ok|okay|doing well|well)', 'im (fine|good|great|happy|ok|okay)', 'i feel (good|great|happy)'], te: ['నేను బాగున్నాను', 'బాగున్నాను', 'bagunnanu'], hi: ['मैं (ठीक|अच्छा|अच्छी|खुश) हूँ', 'main theek hoon'] },
                run: ({ t }) => ({ text: t({ en: 'Glad to hear that! What can I do for you?', te: 'విని సంతోషం! మీకు ఏం చేయాలి?', hi: 'सुनकर अच्छा लगा! मैं क्या करूँ?' }) })
            },
            bored: {
                access: 'public',
                patterns: { en: ['i am bored', 'im bored', 'i feel bored'], te: ['నాకు బోర్ కొడుతోంది', 'bore kodutundi', 'naaku bore ga undi'], hi: ['मैं बोर हो रहा हूँ', 'मैं बोर हो रही हूँ', 'bore ho raha hoon'] },
                run: ({ t }) => ({ text: t({ en: 'Let’s fix that! I can tell a joke, share a fun fact, or play music. Which one?', te: 'సరే! జోక్ చెప్పనా, ఆసక్తికర విషయం చెప్పనా, లేదా మ్యూజిక్ ప్లే చేయనా?', hi: 'चलो कुछ करते हैं! जोक सुनाऊँ, कोई मज़ेदार बात बताऊँ, या म्यूज़िक चलाऊँ?' }) })
            },
            crisis: {
                access: 'public',
                patterns: { en: ['i want to die', 'i want to kill myself', 'i dont want to live', 'i feel like ending (it|my life)'], te: ['నాకు చనిపోవాలని ఉంది', 'నేను బతకాలనుకోవడం లేదు'], hi: ['मैं मरना चाहता हूँ', 'मैं मरना चाहती हूँ', 'मुझे जीना नहीं है'] },
                run: ({ t }) => ({ text: t({ en: 'I’m really sorry you’re feeling this way. You don’t have to go through it alone — please call Tele-MANAS at 14416 (free, 24×7) or talk to someone you trust right now.', te: 'మీకు ఇలా అనిపించడం చాలా బాధగా ఉంది. ఒంటరిగా భరించాల్సిన అవసరం లేదు — దయచేసి Tele-MANAS 14416 (ఉచితం, 24 గంటలు)కి కాల్ చేయండి, లేదా నమ్మకమైన వారితో ఇప్పుడే మాట్లాడండి.', hi: 'आपको ऐसा महसूस हो रहा है, यह सुनकर बहुत दुख हुआ. आप अकेले नहीं हैं — कृपया Tele-MANAS 14416 (मुफ़्त, 24×7) पर कॉल करें, या अभी किसी भरोसेमंद से बात करें.' }) })
            },
            sorry: {
                access: 'public',
                patterns: { en: ['sorry', 'i am sorry', 'im sorry', 'my bad', 'oops'], te: ['సారీ', 'క్షమించు'], hi: ['सॉरी', 'माफ़ करना', 'माफ करना'] },
                run: ({ t }) => ({ text: t({ en: 'No problem at all! What would you like to do?', te: 'పర్వాలేదు! ఏం చేయాలి?', hi: 'कोई बात नहीं! क्या करना है?' }) })
            },
            praise: {
                access: 'public',
                patterns: { en: ['(good job|well done|nice work|great job|good work)', 'you are (good|great|smart|awesome|the best|nice|amazing|cool|helpful)', 'youre (good|great|smart|awesome|the best|nice|amazing|cool|helpful)', 'i (like|love) you'], te: ['సూపర్ గా చేశావు', 'నువ్వు (బాగున్నావు|తెలివైనదానివి)', 'నువ్వంటే ఇష్టం'], hi: ['बहुत बढ़िया काम', 'तुम (अच्छी|समझदार|बहुत अच्छी) हो', 'मुझे तुम पसंद हो'] },
                run: ({ t }) => ({ text: t({ en: 'Thank you, that’s kind of you! I’m happy to help anytime.', te: 'ధన్యవాదాలు, చాలా సంతోషం! ఎప్పుడైనా సహాయం చేస్తాను.', hi: 'धन्यवाद, आप बहुत अच्छे हैं! कभी भी मदद के लिए हाज़िर हूँ.' }) })
            },
            meet: {
                access: 'public',
                patterns: { en: ['nice to meet you', '(glad|pleased|happy) to meet you'], te: ['మిమ్మల్ని కలవడం సంతోషం', 'నిన్ను కలవడం సంతోషం'], hi: ['आपसे मिलकर अच्छा लगा', 'तुमसे मिलकर अच्छा लगा'] },
                run: ({ t }) => ({ text: t({ en: 'Nice to meet you too! I’m Svara. How can I help?', te: 'మిమ్మల్ని కలవడం నాకూ సంతోషం! నేను Svara. ఏం సహాయం కావాలి?', hi: 'मुझे भी आपसे मिलकर अच्छा लगा! मैं Svara हूँ. क्या मदद करूँ?' }) })
            },
            fact: {
                access: 'public',
                patterns: { en: ['tell me (a fact|something interesting|a fun fact|something new)', '[give] [me] [a] (fun fact|random fact)'], te: ['ఏదైనా ఆసక్తికర విషయం చెప్పు', 'ఒక విషయం చెప్పు'], hi: ['कोई मज़ेदार बात बताओ', 'कोई रोचक बात बताओ'] },
                run: ({ lang }) => ({ text: pickOne(FACTS[lang]) })
            },
            motivate: {
                access: 'public',
                patterns: { en: ['motivate me', '(say|tell me) something (nice|positive|motivating)', 'give me (motivation|a quote|some motivation)', 'i need motivation'], te: ['నన్ను మోటివేట్ చేయి', 'ధైర్యం చెప్పు'], hi: ['मुझे मोटिवेट करो', 'कुछ प्रेरणा दो'] },
                run: ({ lang }) => ({ text: pickOne(CHEER[lang]) })
            },
            help: {
                access: 'public',
                patterns: {
                    en: ['help', 'help me', 'i need help', 'what can you do', 'what all can you do', 'what can i ask [you]', 'how can you help [me]', 'how (should|do|can) i ask [you] [another way|differently]', 'what should i (say|ask)'],
                    te: ['సహాయం', 'సహాయం చేయి', 'నువ్వు ఏం చేయగలవు', 'నువ్వు ఏమి చేయగలవు', 'help cheyi', 'em cheyagalav', '(ఎలా|ఏం|ఏమి) అడగాలి', '[nenu] (ela|em|emi) adagali [vere vidhamga|vere vidham ga] [ante]', '[ninnu] (em|emi) adagavachu', 'ఏం అడగవచ్చు'],
                    hi: ['मदद', 'मदद करो', 'तुम क्या कर सकते हो', 'आप क्या कर सकते हैं', 'madad karo']
                },
                run: ({ t }) => ({ text: t(HELP) })
            }
        }
    };
}
/** What Svara can do offline; also used as the "didn't understand" follow-up. */
export const HELP = {
    en: 'I can answer questions, tell how far a place is and how to get there, show where to buy things, help you learn software, set alarms and reminders, call someone, tell your notifications, open apps and control your phone. Try “Hyderabad to Vizag distance”, “what is Angular” or “set an alarm for 6 AM”.',
    te: 'నేను ప్రశ్నలకు జవాబిస్తాను, ఊరు ఎంత దూరం, ఎలా వెళ్ళాలి చెబుతాను, వస్తువులు ఎక్కడ కొనాలో చూపిస్తాను, సాఫ్ట్‌వేర్ నేర్చుకోవడంలో సహాయం చేస్తాను, అలారాలు, రిమైండర్లు పెడతాను, కాల్ చేస్తాను, నోటిఫికేషన్లు చెబుతాను, యాప్‌లు తెరుస్తాను, ఫోన్ నియంత్రిస్తాను. “హైదరాబాద్ నుండి వైజాగ్ ఎంత దూరం”, “Angular అంటే ఏమిటి” లేదా “ఉదయం 6కి అలారం పెట్టు” అని అడగండి.',
    hi: 'मैं सवालों के जवाब देती हूँ, कोई जगह कितनी दूर है और कैसे पहुँचें बताती हूँ, चीज़ें कहाँ खरीदें दिखाती हूँ, सॉफ़्टवेयर सीखने में मदद करती हूँ, अलार्म और रिमाइंडर लगाती हूँ, कॉल करती हूँ, नोटिफ़िकेशन बताती हूँ, ऐप खोलती हूँ और फ़ोन संभालती हूँ. “दिल्ली से आगरा कितनी दूर है”, “Angular क्या है” या “सुबह 6 बजे का अलार्म लगाओ” कहकर देखें.'
};
