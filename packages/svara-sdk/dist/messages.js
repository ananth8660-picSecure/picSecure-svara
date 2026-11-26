/** System replies, in every supported language. */
export const SYSTEM = {
    notRecognised: {
        en: 'Voice not recognised. Only the owner of this device can ask for that.',
        te: 'వాయిస్ గుర్తించలేదు. ఈ ఫోన్ యజమాని మాత్రమే దీన్ని అడగగలరు.',
        hi: 'आवाज़ पहचानी नहीं गई. यह सिर्फ़ इस फ़ोन के मालिक ही पूछ सकते हैं.'
    },
    sayAgainLonger: {
        en: 'I couldn’t confirm your voice. Please say that again a little longer.',
        te: 'మీ గొంతు నిర్ధారించలేకపోయాను. దయచేసి కొంచెం పొడవుగా మళ్లీ చెప్పండి.',
        hi: 'आपकी आवाज़ पक्की नहीं हो सकी. कृपया थोड़ा लंबा करके फिर से कहें.'
    },
    locked: {
        en: 'Too many unrecognised attempts. Personal commands are locked for a minute.',
        te: 'చాలా సార్లు గొంతు సరిపోలలేదు. వ్యక్తిగత ఆదేశాలు ఒక నిమిషం లాక్ అయ్యాయి.',
        hi: 'कई बार आवाज़ मेल नहीं खाई. निजी कमांड एक मिनट के लिए लॉक हैं.'
    },
    identityRequired: {
        en: 'Set up Voice ID in Svara settings so I can recognise you, or confirm it’s you on the screen.',
        te: 'నేను మిమ్మల్ని గుర్తించడానికి Svara సెట్టింగ్‌లలో Voice ID సెటప్ చేయండి, లేదా స్క్రీన్‌పై మీరేనని నిర్ధారించండి.',
        hi: 'मैं आपको पहचान सकूँ, इसके लिए Svara सेटिंग्स में Voice ID सेट करें, या स्क्रीन पर पुष्टि करें कि आप ही हैं.'
    },
    authFailed: {
        en: 'Verification failed. Nothing was changed.',
        te: 'నిర్ధారణ విఫలమైంది. ఏదీ మార్చలేదు.',
        hi: 'पुष्टि नहीं हुई. कुछ भी नहीं बदला गया.'
    },
    authReason: {
        en: 'Confirm it’s you to continue with Svara',
        te: 'Svaraతో కొనసాగడానికి మీరేనని నిర్ధారించండి',
        hi: 'Svara के साथ आगे बढ़ने के लिए पुष्टि करें कि आप ही हैं'
    },
    notUnderstood: {
        en: 'Sorry, I didn’t understand that.',
        te: 'క్షమించండి, అది అర్థం కాలేదు.',
        hi: 'माफ़ कीजिए, मैं समझ नहीं पाया.'
    },
    /** Spoken when “Hey Svara” is heard, right before listening. */
    wakeAck: { en: 'Yes?', te: 'చెప్పండి', hi: 'जी, बोलिए' },
    cancelled: { en: 'Okay, cancelled.', te: 'సరే, రద్దు చేశాను.', hi: 'ठीक है, रद्द कर दिया.' },
    confirmExpired: {
        en: 'That question timed out, so I didn’t do anything.',
        te: 'ఆ ప్రశ్నకు సమయం ముగిసింది, కాబట్టి ఏమీ చేయలేదు.',
        hi: 'उस सवाल का समय ख़त्म हो गया, इसलिए मैंने कुछ नहीं किया.'
    },
    yesOrNo: { en: 'Please say yes or no.', te: 'దయచేసి అవును లేదా కాదు అని చెప్పండి.', hi: 'कृपया हाँ या नहीं कहें.' },
    listening: { en: 'Yes?', te: 'చెప్పండి?', hi: 'जी, बोलिए?' },
    failed: {
        en: 'Something went wrong, so I didn’t complete that.',
        te: 'ఏదో పొరపాటు జరిగింది, అందుకే అది పూర్తి చేయలేదు.',
        hi: 'कुछ गड़बड़ हुई, इसलिए वह पूरा नहीं हुआ.'
    },
    signedOut: {
        en: 'Please sign in to use your personal assistant.',
        te: 'మీ వ్యక్తిగత అసిస్టెంట్ వాడటానికి సైన్ ఇన్ చేయండి.',
        hi: 'अपने निजी असिस्टेंट का इस्तेमाल करने के लिए साइन इन करें.'
    }
};
const YES = /^(?:yes|yeah|yep|yup|sure|ok|okay|confirm|send|send it|do it|go ahead|అవును|ఔను|సరే|పంపు|పంపండి|హా|హాం|हाँ|हां|हा|जी हाँ|ठीक है|भेजो|भेज दो|कर दो)$/u;
const NO = /^(?:no|nope|cancel|stop|dont|do not|never mind|nevermind|కాదు|వద్దు|రద్దు|ఆపు|नहीं|नही|मत|रद्द करो|रहने दो|छोड़ो)$/u;
export function yesNo(normalized) {
    if (YES.test(normalized))
        return 'yes';
    if (NO.test(normalized))
        return 'no';
    return null;
}
export const pick = (lang) => (text) => text[lang] || text.en;
