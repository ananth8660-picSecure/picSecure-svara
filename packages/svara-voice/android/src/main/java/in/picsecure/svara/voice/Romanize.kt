package `in`.picsecure.svara.voice

/**
 * Telugu / Hindi speech recognisers write English words in their own letters: "open the YouTube" comes back as
 * "ఓపెన్ ది యూట్యూబ్", "switch on the torch light" as "స్విచ్ ఆన్ ది టార్చ్ లైట్", "Flipkart" as "ఫ్లిప్‌కార్ట్".
 * [text] turns such words back into English letters (known command words exactly, anything else letter by letter), so
 * the same command parser understands them; [skeleton] compares an app name heard in any script with the launcher's
 * labels by their consonants ("ఫ్లిప్‌కార్ట్" and "Flipkart" are both "flpkrt").
 * Kept identical to src/app/core/romanize.ts (checked by scripts/test-v877-assistant.mjs).
 */
object Romanize {
    private val INDIC = Regex("[\\u0900-\\u097F\\u0C00-\\u0C7F]")
    fun hasIndic(s: String) = INDIC.containsMatchIn(s)

    /** Multi-word loanwords first (before the text is split into words). */
    private val PHRASES = listOf(
        "టార్చ్ లైట్" to "torch", "టార్చ్‌లైట్" to "torch", "టార్చి లైట్" to "torch", "टॉर्च लाइट" to "torch", "टार्च लाइट" to "torch",
        "ఫ్లాష్ లైట్" to "flashlight", "ఫ్లాష్‌లైట్" to "flashlight", "फ्लैश लाइट" to "flashlight",
        "హే స్వర" to "hey svara", "హే స్వరా" to "hey svara", "हे स्वरा" to "hey svara", "हे स्वर" to "hey svara",
    )
    /** Command words as Telugu / Hindi recognisers write them → the English word. */
    private val WORDS = mapOf(
        "ఓపెన్" to "open", "ఒపెన్" to "open", "ओपन" to "open", "ओपेन" to "open",
        "క్లోజ్" to "close", "क्लोज़" to "close", "क्लोज" to "close",
        "స్విచ్" to "switch", "स्विच" to "switch", "టర్న్" to "turn", "टर्न" to "turn",
        "ఆన్" to "on", "ऑन" to "on", "ఆఫ్" to "off", "ऑफ" to "off", "ऑफ़" to "off",
        "ది" to "the", "द" to "the", "दि" to "the",
        "టార్చ్" to "torch", "टॉर्च" to "torch", "टार्च" to "torch", "లైట్" to "light", "लाइट" to "light",
        "స్టాప్" to "stop", "स्टॉप" to "stop", "स्टाप" to "stop",
        "లిజనింగ్" to "listening", "లిసనింగ్" to "listening", "लिसनिंग" to "listening", "लिस्निंग" to "listening",
        "ప్లే" to "play", "प्ले" to "play", "సాంగ్" to "song", "సాంగ్స్" to "songs", "सॉन्ग" to "song",
        "మ్యూజిక్" to "music", "म्यूजिक" to "music", "म्यूज़िक" to "music",
        "నెక్స్ట్" to "next", "नेक्स्ट" to "next", "పాజ్" to "pause", "पॉज़" to "pause", "पॉज" to "pause",
        "వాల్యూమ్" to "volume", "वॉल्यूम" to "volume", "అప్" to "up", "अप" to "up", "డౌన్" to "down", "डाउन" to "down",
        "మ్యూట్" to "mute", "म्यूट" to "mute", "బ్యాటరీ" to "battery", "बैटरी" to "battery",
        "టైం" to "time", "టైమ్" to "time", "टाइम" to "time",
        "నోటిఫికేషన్స్" to "notifications", "నోటిఫికేషన్" to "notification", "नोटिफिकेशन" to "notification",
        "नोटिफिकेशंस" to "notifications", "नोटिफिकेशन्स" to "notifications",
        "కాల్" to "call", "कॉल" to "call", "మెసేజ్" to "message", "मैसेज" to "message",
        "ప్లీజ్" to "please", "प्लीज" to "please", "प्लीज़" to "please", "యాప్" to "app", "ऐप" to "app",
        "చెయ్" to "cheyi", "చేయి" to "cheyi", "చెయ్యి" to "cheyi", "చేయ్" to "cheyi", "చై" to "cheyi", "చేయండి" to "cheyandi",
        "करो" to "karo", "कर" to "kar", "दो" to "do",
    )

    private val TE_CONS = mapOf('క' to "k", 'ఖ' to "kh", 'గ' to "g", 'ఘ' to "gh", 'ఙ' to "n", 'చ' to "ch", 'ఛ' to "chh", 'జ' to "j", 'ఝ' to "jh",
        'ఞ' to "n", 'ట' to "t", 'ఠ' to "th", 'డ' to "d", 'ఢ' to "dh", 'ణ' to "n", 'త' to "t", 'థ' to "th", 'ద' to "d", 'ధ' to "dh", 'న' to "n",
        'ప' to "p", 'ఫ' to "ph", 'బ' to "b", 'భ' to "bh", 'మ' to "m", 'య' to "y", 'ర' to "r", 'ఱ' to "r", 'ల' to "l", 'ళ' to "l", 'వ' to "v",
        'శ' to "sh", 'ష' to "sh", 'స' to "s", 'హ' to "h")
    private val HI_CONS = mapOf('क' to "k", 'ख' to "kh", 'ग' to "g", 'घ' to "gh", 'ङ' to "n", 'च' to "ch", 'छ' to "chh", 'ज' to "j", 'झ' to "jh",
        'ञ' to "n", 'ट' to "t", 'ठ' to "th", 'ड' to "d", 'ढ' to "dh", 'ण' to "n", 'त' to "t", 'थ' to "th", 'द' to "d", 'ध' to "dh", 'न' to "n",
        'प' to "p", 'फ' to "ph", 'ब' to "b", 'भ' to "bh", 'म' to "m", 'य' to "y", 'र' to "r", 'ल' to "l", 'ळ' to "l", 'व' to "v",
        'श' to "sh", 'ष' to "sh", 'स' to "s", 'ह' to "h")
    private val SIGNS = mapOf('ా' to "aa", 'ి' to "i", 'ీ' to "ee", 'ు' to "u", 'ూ' to "oo", 'ృ' to "ru", 'ె' to "e", 'ే' to "e", 'ై' to "ai",
        'ొ' to "o", 'ో' to "o", 'ౌ' to "au", 'ा' to "aa", 'ि' to "i", 'ी' to "ee", 'ु' to "u", 'ू' to "oo", 'ृ' to "ri", 'े' to "e", 'ै' to "ai",
        'ो' to "o", 'ौ' to "au", 'ॉ' to "o", 'ॅ' to "e")
    private val VOWELS = mapOf('అ' to "a", 'ఆ' to "aa", 'ఇ' to "i", 'ఈ' to "ee", 'ఉ' to "u", 'ఊ' to "oo", 'ఋ' to "ru", 'ఎ' to "e", 'ఏ' to "e",
        'ఐ' to "ai", 'ఒ' to "o", 'ఓ' to "o", 'ఔ' to "au", 'अ' to "a", 'आ' to "aa", 'इ' to "i", 'ई' to "ee", 'उ' to "u", 'ऊ' to "oo", 'ऋ' to "ri",
        'ए' to "e", 'ऐ' to "ai", 'ओ' to "o", 'औ' to "au", 'ऑ' to "o")
    private const val VIRAMA_TE = '్'
    private const val VIRAMA_HI = '्'
    private const val NUKTA = '़'

    /** One word, letter by letter ("ఫ్లిప్‌కార్ట్" → "phlipkaart", "फ्लिपकार्ट" → "phlipkaart"). */
    fun letters(word: String): String {
        val w = word.replace("‌", "").replace("‍", "")
        val out = StringBuilder()
        var i = 0
        var hindiInherent = false
        while (i < w.length) {
            val c = w[i]
            val cons = TE_CONS[c] ?: HI_CONS[c]
            if (cons != null) {
                var base = cons
                var j = i + 1
                if (j < w.length && w[j] == NUKTA) { base = when (c) { 'ज' -> "z"; 'फ' -> "f"; 'ड', 'ढ' -> "r"; 'क' -> "q"; 'ख' -> "kh"; 'ग' -> "g"; else -> base }; j++ }
                out.append(base)
                hindiInherent = false
                when {
                    j < w.length && (w[j] == VIRAMA_TE || w[j] == VIRAMA_HI) -> j++
                    j < w.length && SIGNS.containsKey(w[j]) -> { out.append(SIGNS[w[j]]); j++ }
                    else -> { out.append('a'); hindiInherent = HI_CONS.containsKey(c) }
                }
                i = j
                continue
            }
            when {
                VOWELS.containsKey(c) -> { out.append(VOWELS[c]); hindiInherent = false }
                c == 'ం' || c == 'ं' || c == 'ँ' -> out.append('n')
                c == 'ః' || c == 'ः' -> out.append('h')
                SIGNS.containsKey(c) -> out.append(SIGNS[c])
                c == VIRAMA_TE || c == VIRAMA_HI || c == NUKTA -> {}
                else -> { out.append(c); hindiInherent = false }
            }
            i++
        }
        // Hindi drops the last inherent "a" ("फ्लिपकार्ट" ends in ट्: none; "अमेज़न" → "amezn" not "amezana").
        if (hindiInherent && out.length > 2 && out.last() == 'a') out.setLength(out.length - 1)
        return out.toString()
    }

    /** The whole sentence: known command words exactly, every other Telugu / Hindi word letter by letter. */
    fun text(s: String): String {
        var t = s.lowercase().replace("‌", "").replace("‍", "")
        for ((a, b) in PHRASES) t = t.replace(a, b)
        return t.split(Regex("\\s+")).filter { it.isNotEmpty() }.joinToString(" ") { w -> WORDS[w] ?: if (hasIndic(w)) letters(w) else w }
    }

    /** Consonant outline for matching an app name heard in any script ("Flipkart", "phlipkaart" → "flpkrt"). */
    fun skeleton(s: String): String {
        var t = (if (hasIndic(s)) text(s) else s.lowercase()).replace(Regex("[^a-z0-9]"), "")
        t = t.replace("ph", "f").replace("ck", "k").replace("q", "k").replace("x", "ks").replace("w", "v").replace("z", "j")
        t = t.replace(Regex("c(?=[eiy])"), "s").replace(Regex("c(?!h)"), "k")
        t = t.replace(Regex("([kgjtdpbsc])h"), "$1")
        t = t.replace(Regex("[aeiouy]"), "")
        return t.replace(Regex("(.)\\1+"), "$1")
    }
}
