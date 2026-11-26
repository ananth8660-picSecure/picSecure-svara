package `in`.picsecure.svara.voice

/**
 * What "Hey Svara, …" asks for while the app is closed, understood on the phone (pure Kotlin, JVM-tested): open an
 * app, play / pause / next, play a song, YouTube, volume, torch, time, date, battery, "bye". Calls, WhatsApp,
 * notifications, alarms and reminders need the app ([Cmd.InApp]); anything else is a question for the answer server
 * (null). English, Telugu (both scripts, "Tenglish") and Hindi (both scripts).
 */
object NativeCommands {
    sealed class Cmd {
        data class Open(val app: String) : Cmd()
        data class Close(val app: String) : Cmd()
        data class Media(val action: String) : Cmd()          // play | pause | next | previous
        data class Play(val query: String) : Cmd()
        data class YouTube(val query: String) : Cmd()
        data class Volume(val action: String) : Cmd()         // up | down | mute | unmute
        data class Torch(val on: Boolean) : Cmd()
        object Time : Cmd()
        object Date : Cmd()
        object Battery : Cmd()
        object End : Cmd()
        object OpenSvara : Cmd()
        /** "Hey Svara" again during a conversation: answer and listen, never treat it as a question. */
        object Wake : Cmd()
        object InApp : Cmd()
        /** Adult content, or a crime "how to" on YouTube: refused (same rule as the app and the answer server). */
        object Blocked : Cmd()
    }

    /** Spoken app names in Telugu / Hindi letters (and common mishearings) → the name on the launcher. */
    val APP_NAMES = mapOf(
        "యూట్యూబ్" to "youtube", "యూట్యూబు" to "youtube", "यूट्यूब" to "youtube", "you tube" to "youtube",
        "వాట్సాప్" to "whatsapp", "వాట్సప్" to "whatsapp", "व्हाट्सएप" to "whatsapp", "व्हाट्सऐप" to "whatsapp", "whats app" to "whatsapp",
        "పవర్ ఆంప్" to "poweramp", "పవరాంప్" to "poweramp", "పవర్ యాంప్" to "poweramp", "पावर एम्प" to "poweramp", "पावरएम्प" to "poweramp", "power amp" to "poweramp", "power app" to "poweramp",
        "కెమెరా" to "camera", "कैमरा" to "camera", "సెట్టింగ్స్" to "settings", "సెట్టింగులు" to "settings", "सेटिंग्स" to "settings", "सेटिंग" to "settings",
        "క్రోమ్" to "chrome", "क्रोम" to "chrome", "ఇన్‌స్టాగ్రామ్" to "instagram", "ఇన్స్టాగ్రామ్" to "instagram", "इंस्टाग्राम" to "instagram", "insta" to "instagram",
        "ఫేస్‌బుక్" to "facebook", "ఫేస్బుక్" to "facebook", "फेसबुक" to "facebook", "స్పాటిఫై" to "spotify", "स्पॉटिफाई" to "spotify",
        "గ్యాలరీ" to "gallery", "गैलरी" to "gallery", "మ్యాప్స్" to "maps", "मैप्स" to "maps", "google maps" to "maps", "జీమెయిల్" to "gmail", "जीमेल" to "gmail",
        "టెలిగ్రామ్" to "telegram", "टेलीग्राम" to "telegram", "ప్లే స్టోర్" to "play store", "प्ले स्टोर" to "play store", "playstore" to "play store",
        "ఫోన్ పే" to "phonepe", "फोनपे" to "phonepe", "फ़ोनपे" to "phonepe", "phone pay" to "phonepe", "గూగుల్ పే" to "gpay", "गूगल पे" to "gpay", "google pay" to "gpay",
        "క్యాలిక్యులేటర్" to "calculator", "కాలిక్యులేటర్" to "calculator", "कैलकुलेटर" to "calculator", "క్లాక్" to "clock", "घड़ी" to "clock",
        "జియో సావన్" to "jiosaavn", "jio saavn" to "jiosaavn", "jio savan" to "jiosaavn", "యూట్యూబ్ మ్యూజిక్" to "youtube music", "यूट्यूब म्यूजिक" to "youtube music",
        "ఫోన్" to "phone", "फ़ोन" to "phone", "फोन" to "phone", "కాంటాక్ట్స్" to "contacts", "कॉन्टैक्ट्स" to "contacts", "మెసేజెస్" to "messages", "मैसेज" to "messages",
    )

    private fun norm(raw: String): String = raw.lowercase().replace("‌", "").replace("‍", "")
        .replace(Regex("['’]"), "").replace(Regex("[.,!?।;:\"“”]+"), " ").replace(Regex("\\s+"), " ").trim()
        .replace(Regex("^(?:(?:hey|hi|ok|okay)\\s+)?(?:svara|swara|svaraa)\\s+|^(?:హే\\s*)?స్వరా?\\s+|^(?:हे\\s*)?स्वरा\\s+"), "")
        .replace(Regex("^(?:please|pls|can you|could you)\\s+|\\s+(?:please|pls)$"), "").trim()

    /** Known app names in Telugu / Hindi letters → their launcher names, before the rest goes to English letters. */
    private val NATIVE_APP_NAMES = APP_NAMES.entries.filter { Romanize.hasIndic(it.key) }.sortedByDescending { it.key.length }
    private fun withAppNames(q: String) = NATIVE_APP_NAMES.fold(q) { t, e -> t.replace(e.key, e.value) }

    fun appName(spoken: String): String {
        val s = spoken.trim().replace(Regex("\\s+(?:app|application|యాప్|ऐप)$"), "").trim()
        return APP_NAMES[s] ?: s
    }

    private val OPEN = listOf(
        Regex("^(?:open|launch|start|go to)\\s+(?:the\\s+|my\\s+)?(.+?)(?:\\s+app(?:lication)?)?$"),
        Regex("^(.+?)\\s+(?:app\\s+)?(?:open|kholo|start)(?:\\s+(?:chey|cheyi|cheyyi|cheyandi|cheyu|chai|karo|kar do|kardo))?$"),
        Regex("^(.+?)\\s*(?:యాప్)?\\s*(?:ఓపెన్ చేయి|ఓపెన్ చెయ్యి|ఓపెన్ చేయండి|ఓపెన్ చెయ్|తెరువు|తెరవండి|తెరిచి పెట్టు|ఓపెన్)$"),
        Regex("^(.+?)\\s*(?:ऐप)?\\s*(?:खोलो|खोल दो|खोलिए|ओपन करो|ओपन कर दो|चालू करो)$"),
    )
    // "close YouTube" / "YouTube close cheyi" / "యూట్యూబ్ మూసేయి" / "यूट्यूब बंद करो" — an app name is required ("close" alone ends Svara).
    private val CLOSE = listOf(
        Regex("^(?:close|quit|exit|kill|stop)\\s+(?:the\\s+|my\\s+)?(.+?)(?:\\s+app(?:lication)?)?$"),
        Regex("^(.+?)\\s+(?:app\\s+)?(?:close|band|bandh|quit|exit)(?:\\s+(?:chey|cheyi|cheyyi|cheyandi|cheyu|chai|karo|kar do|kardo|chesey|cheseyi))?$"),
        Regex("^(.+?)\\s*(?:యాప్)?\\s*(?:మూసేయి|మూసెయ్|మూసేయండి|మూసివేయి|క్లోజ్ చేయి|క్లోజ్ చెయ్యి|క్లోజ్ చేయండి|బంద్ చేయి|క్లోజ్)$"),
        Regex("^(.+?)\\s*(?:ऐप)?\\s*(?:बंद करो|बंद कर दो|बंद कीजिए|क्लोज़ करो|क्लोज करो)$"),
    )
    private val NOT_APP = Regex("^(?:the\\s+)?(?:door|window|it|this|that|call|alarm|video|music|song|svara|స్వర|स्वर|everything|all|you)$")
    private val NEXT = Regex("^(?:next|skip|next song|next one|next track|play next|skip (?:this|song|this song|it)|next (?:pata|paata|song pettu|gaana)|తర్వాతి(?: పాట)?|తరువాతి(?: పాట)?|నెక్స్ట్(?: సాంగ్| పాట)?|అగలా|अगला(?: गाना)?|अगला गाना चलाओ)$")
    private val PREVIOUS = Regex("^(?:previous|previous song|previous track|last song|go back|back|play previous|mundu (?:pata|paata)|ముందు పాట|వెనకటి పాట|పాత పాట|पिछला(?: गाना)?)$")
    private val PAUSE = Regex("^(?:pause|stop|stop it|stop music|stop the music|stop song|stop the song|stop the video|pause (?:it|music|the music|song|the song|video|the video)|(?:song|music|video|pata|paata) (?:stop|pause|aapu|apu|aapey|aapeyi)|aapu|apu|aapey|aapeyi|ఆపు|ఆపేయి|ఆపేయ్|పాట ఆపు|పాజ్|పాజ్ చేయి|రుకో|रोको|रुको|रोक दो|बंद करो|गाना (?:बंद करो|रोको)|pause karo|band karo|ruko|roko|gaana band karo)$")
    private val PLAY_BARE = Regex("^(?:play|resume|continue|play (?:music|a song|song|songs|some music|some songs|something)|(?:song|music|songs) play|(?:song|songs|pata|paata|patalu|paatalu) (?:pettu|play cheyi|play chey|vinipinchu)|play cheyi|పాట పెట్టు|పాటలు పెట్టు|పాట ప్లే చేయి|పాట వినిపించు|ప్లే|ప్లే చేయి|రెజ్యూమ్|गाना (?:चलाओ|बजाओ|लगाओ)|गाने (?:चलाओ|बजाओ|लगाओ)|म्यूज़िक चलाओ|म्यूजिक चलाओ|चलाओ|play karo|gaana (?:chalao|bajao|lagao))$")
    private val YOUTUBE_WORD = Regex("youtube|you tube|యూట్యూబ్|यूट्यूब")
    private val PLAY_TITLE = listOf(
        Regex("^play\\s+(.+?)$"),
        Regex("^(.+?)\\s+(?:song|songs|pata|paata|patalu)?\\s*(?:pettu|play cheyi|play chey|play cheyyi|vinipinchu|play karo|chalao|bajao|lagao)$"),
        Regex("^(.+?)\\s*(?:పాట|పాటలు|సాంగ్)?\\s*(?:పెట్టు|ప్లే చేయి|ప్లే చెయ్యి|వినిపించు)$"),
        Regex("^(.+?)\\s*(?:गाना|गाने|सॉन्ग)?\\s*(?:चलाओ|बजाओ|लगाओ|प्ले करो|सुनाओ)$"),
    )
    private val VOLUME_UP = Regex("(?:volume|sound)\\s*(?:up|increase|louder|high|ekkuva|penchu|badhao|badha do)|(?:increase|raise|turn up)\\s+(?:the\\s+)?(?:volume|sound)|^louder$|వాల్యూమ్\\s*(?:పెంచు|ఎక్కువ)|సౌండ్\\s*పెంచు|आवाज़?\\s*(?:बढ़ाओ|तेज़? करो)|वॉल्यूम\\s*बढ़ाओ")
    private val VOLUME_DOWN = Regex("(?:volume|sound)\\s*(?:down|decrease|lower|low|takkuva|tagginchu|kam karo)|(?:decrease|lower|reduce|turn down)\\s+(?:the\\s+)?(?:volume|sound)|^(?:quieter|softer)$|వాల్యూమ్\\s*(?:తగ్గించు|తక్కువ)|సౌండ్\\s*తగ్గించు|आवाज़?\\s*(?:कम करो|धीमी करो)|वॉल्यूम\\s*कम")
    private val MUTE = Regex("^(?:mute|silence|mute (?:it|the phone|sound|volume))$|^sound off$|^volume off$|మ్యూట్|सौंड बंद|म्यूट")
    private val UNMUTE = Regex("^unmute|^sound on$|^volume on$|సౌండ్ ఆన్|आवाज़ चालू")
    private val TORCH = Regex("flash\\s*light|torch|flashlight|టార్చ్|ఫ్లాష్ లైట్|ఫ్లాష్‌లైట్|टॉर्च|फ्लैशलाइट")
    private val OFF = Regex("\\b(?:off|band|bandh|close|aapu|aapey)\\b|ఆఫ్|ఆపు|ఆపేయి|బంద్|बंद|ऑफ")
    private val TIME = Regex("^(?:what(?:s| is)? (?:the )?time(?: now| is it)?|time (?:enti|entha|ento|ela|chepu|cheppu|kya hai|batao)|time|టైం ఎంత|టైమ్ ఎంత|సమయం ఎంత|ఇప్పుడు టైం ఎంత|ఇప్పుడు సమయం ఎంత|कितने बजे(?: हैं)?|टाइम क्या (?:है|हुआ)|समय क्या है|kitne baje(?: hain)?)$")
    private val DATE = Regex("^(?:what(?:s| is)? (?:the |todays? )?date(?: today)?|todays? date|today date|date (?:enti|cheppu|kya hai)|ఈరోజు తేదీ(?: ఎంత| ఏమిటి)?|తేదీ ఎంత|आज की तारीख(?: क्या है)?|आज कौन सी तारीख है|aaj ki tareekh)$")
    private val BATTERY = Regex("^(?:battery|battery (?:level|percentage|entha|enta|kitni)|how much battery(?: is left)?|what(?:s| is) (?:the |my )?battery(?: level)?|బ్యాటరీ(?: ఎంత| ఎంత ఉంది)?|बैटरी(?: कितनी है| कितनी)?)$")
    private val END = Regex("^(?:stop (?:the )?listening|stop svara|svara stop|silent|be silent|silent (?:avvu|ayyi|ga undu|aipo|mode)|keep quiet|be quiet|quiet|shut up|kaamga undu|not you|not talking to you|im not talking to you|(?:ninnu|nee tho|neetho) (?:kaadu|kadu|kaadhu)|stop listening|dont listen|vinaku|vinoddu|chup|chup raho|mat suno|సైలెంట్|నిన్ను కాదు|నీతో కాదు|వినకు|వినొద్దు|చుప్|साइलेंट|तुमसे नहीं|चुप|चुप रहो|मत सुनो|ok|okay|bye|bye bye|goodbye|thanks|thank you|ok thanks|okay thanks|ok thank you|nothing|no|no thanks|thats all|that is all|cancel|never mind|nevermind|stop listening|vaddu|em ledu|emi ledu|emi vaddu|ledu|chaalu|chalu|sare|nahi|kuch nahi|bas|ధన్యవాదాలు|థాంక్స్|వద్దు|ఏమీ లేదు|ఏం లేదు|చాలు|లేదు|సరే|धन्यवाद|शुक्रिया|कुछ नहीं|बस|नहीं|रहने दो)$")
    private val SVARA = Regex("^open\\s+(?:svara|swara)(?:\\s+app)?$|^(?:svara|swara)\\s+(?:app\\s+)?(?:open|kholo)(?:\\s+cheyi)?$|^స్వర\\s*(?:యాప్\\s*)?(?:ఓపెన్ చేయి|తెరువు)$|^स्वरा\\s*(?:ऐप\\s*)?खोलो$")
    private val WAKE_ONLY = Regex("^(?:(?:hey|hi|ok|okay)\\s+)?(?:svara|swara|svaraa|swaraa)$|^(?:హే\\s*)?స్వరా?$|^(?:हे\\s*)?स्वरा?$")
    private val IN_APP = Regex("\\b(?:call|dial|ring|phone (?:to|cheyi)|whatsapp (?:message|msg|cheyi)|message|msg|sms|text|notifications?|alarm|alarms|timer|remind|reminder|wi-?fi|bluetooth|hotspot|brightness|do not disturb|dnd|contact|contacts|panchang\\w*|tithi|rahu ?kalam)\\b|కాల్|ఫోన్ చేయి|ఫోన్ చెయ్యి|మెసేజ్|నోటిఫికేష|అలారం|రిమైండ|టైమర్|వైఫై|బ్లూటూత్|పంచాంగం|తిథి|రాహుకాలం|कॉल|फ़ोन करो|फोन करो|मैसेज|नोटिफ़?िकेश|अलार्म|रिमाइंड|टाइमर|वाईफाई|ब्लूटूथ|पंचांग|तिथि|राहुकाल")

    // Same words as the app's PORN list (answer-guard.ts). Song titles with "sexy", "hot", "chori", "bomb" still play.
    private val PORN = Regex("\\b(?:porn\\w*|xxx|nsfw|nude|nudes|nudity|naked|blowjob|handjob|hentai|onlyfans|camgirl\\w*|chudai|chodna|nangi|nanga|ashleel|blue\\s*films?|bf\\s*videos?|mms\\s*videos?|sex\\s*(?:videos?|films?|movies?|scenes?|clips?|chat|stories|story)|adult\\s*(?:videos?|films?|movies?|content|sites?)|18\\s*\\+\\s*(?:videos?|content|movies?))\\b|\\b(?:hot|bold|masala|spicy)\\s*(?:scenes?|photos?|pics?|pictures?|images?|videos?|clips?|stills?|girls?|aunty|aunties|bhabhi|stories)\\b|పోర్న్|నగ్న|బూతు|సెక్స్\\s*(?:వీడియో|సినిమా|కథ|సీన్)|హాట్\\s*(?:ఫోటో|వీడియో|సీన్)|पोर्न|नंगी|नंगा|नग्न|अश्लील|चुदाई|ब्लू\\s*फिल्म|सेक्स\\s*(?:वीडियो|फिल्म|कहानी|सीन)|हॉट\\s*(?:फोटो|वीडियो|सीन)", RegexOption.IGNORE_CASE)
    private val CRIME_HOWTO = Regex("\\b(?:bombs?|explosives?|grenades?|how\\s+to\\s+kill|kill\\s+(?:someone|somebody|him|her|them)|(?:make|build|buy)\\s+(?:a\\s+)?(?:gun|pistol|weapon)s?|hack(?:ing)?\\s+(?:into|someone|account|instagram|facebook|whatsapp|wifi|phone)|drugs|ganja|cocaine|heroin|meth|fake\\s+(?:currency|notes?)|steal\\w*|rob(?:bery)?)\\b|బాంబు|హత్య|చంపు|గంజాయి|డ్రగ్స్|హ్యాక్|దొంగతనం|बम|हत्या|ड्रग्स|गांजा|हैक|चोरी\\s*कैसे", RegexOption.IGNORE_CASE)
    private val SONG_WORDS = Regex("\\b(?:songs?|music|audio|track|album|remix|mp3|jukebox|pata|paata|patalu|paatalu|gaana|gaane|geet|bgm)\\b|పాట|పాటలు|సాంగ్|గీతం|సంగీతం|गाना|गाने|गीत|संगीत|सॉन्ग", RegexOption.IGNORE_CASE)

    /**
     * The recogniser's guesses, best first: the first one that is a phone command wins ("open you tube" heard as
     * "open YouTube" second still opens it); otherwise the first guess (a question for the answer server).
     */
    fun best(guesses: List<String>): String? {
        val g = guesses.map { it.trim() }.filter { it.isNotEmpty() }.distinct()
        return g.firstOrNull { val c = parse(it); c != null && c != Cmd.InApp } ?: g.firstOrNull()
    }

    fun parse(raw: String): Cmd? {
        val whole = raw.lowercase().replace(Regex("[.,!?।;:\"“”]+"), " ").replace(Regex("\\s+"), " ").trim()
        if (WAKE_ONLY.matches(whole) || WAKE_ONLY.matches(Romanize.text(whole))) return Cmd.Wake
        // "Svara open cheyi" / "స్వర ఓపెన్ చేయి": before the wake word is taken off the front.
        if (SVARA.matches(whole) || SVARA.matches(Romanize.text(whole))) return Cmd.OpenSvara
        val q = norm(raw)
        if (q.isEmpty()) return null
        if (PORN.containsMatchIn(q) || (Romanize.hasIndic(q) && PORN.containsMatchIn(Romanize.text(q)))) return Cmd.Blocked
        // Telugu / Hindi recognisers write English command words in their own letters ("ఓపెన్ ది యూట్యూబ్"): when the
        // words as heard aren't a command, the same words in English letters are tried.
        val cmd = parseCommand(q) ?: if (Romanize.hasIndic(q)) parseCommand(norm(Romanize.text(withAppNames(q)))) else null
        if (cmd is Cmd.YouTube && CRIME_HOWTO.containsMatchIn(q) && !SONG_WORDS.containsMatchIn(q)) return Cmd.Blocked
        return cmd
    }

    private fun parseCommand(q: String): Cmd? {
        if (END.matches(q)) return Cmd.End
        if (SVARA.matches(q)) return Cmd.OpenSvara
        if (NEXT.matches(q)) return Cmd.Media("next")
        if (PREVIOUS.matches(q)) return Cmd.Media("previous")
        if (PAUSE.matches(q)) return Cmd.Media("pause")
        if (PLAY_BARE.matches(q)) return Cmd.Media("play")
        if (TIME.matches(q)) return Cmd.Time
        if (DATE.matches(q)) return Cmd.Date
        if (BATTERY.matches(q)) return Cmd.Battery
        if (TORCH.containsMatchIn(q) && q.split(' ').size <= 6) return Cmd.Torch(!OFF.containsMatchIn(q))
        if (UNMUTE.containsMatchIn(q)) return Cmd.Volume("unmute")
        if (MUTE.containsMatchIn(q)) return Cmd.Volume("mute")
        if (VOLUME_UP.containsMatchIn(q)) return Cmd.Volume("up")
        if (VOLUME_DOWN.containsMatchIn(q)) return Cmd.Volume("down")
        for (r in CLOSE) r.matchEntire(q)?.let { m ->
            val app = appName(m.groupValues[1])
            if (app.isNotEmpty() && app.length <= 40 && !NOT_APP.matches(app) && !SVARA.matches(app)) return Cmd.Close(app)
        }
        // "YouTube open cheyi" opens the app; "kgf songs youtube lo pettu" / "play kgf on youtube" searches it.
        for (r in OPEN) r.matchEntire(q)?.let { m ->
            val app = appName(m.groupValues[1])
            if (app.isNotEmpty() && app.length <= 40 && !Regex("^(?:the\\s+)?(?:door|window|it|this|that|cheyi|cheyandi|chey|karo|kar do|please|app)$").matches(app)) return if (SVARA.matches(app)) Cmd.OpenSvara else Cmd.Open(app)
        }
        if (IN_APP.containsMatchIn(q)) return Cmd.InApp
        for (r in PLAY_TITLE) r.matchEntire(q)?.let { m ->
            val youtube = YOUTUBE_WORD.containsMatchIn(q)
            val title = m.groupValues[1].replace(YOUTUBE_WORD, " ")
                .replace(Regex("\\b(?:on|in|lo|me|mein|the|some|a)\\b|లో|में"), " ").replace(Regex("\\s+"), " ").trim()
            if (title.length >= 2) return if (youtube) Cmd.YouTube(title) else Cmd.Play(title)
        }
        Regex("^(?:search\\s+)?(.+?)\\s+(?:on|in|lo)\\s+(?:youtube|you tube)(?:\\s+(?:chupinchu|pettu|search|play|cheyi))?$|^(?:youtube|you tube|యూట్యూబ్)\\s*(?:lo|లో|में|me|par)?\\s+(.+?)(?:\\s+(?:chupinchu|pettu|search|చూపించు|పెట్టు|दिखाओ|चलाओ))?$|^(.+?)\\s*(?:యూట్యూబ్‌?లో|यूट्यूब पर|यूट्यूब में)\\s*(?:చూపించు|పెట్టు|ప్లే చేయి|दिखाओ|चलाओ|लगाओ)?$")
            .matchEntire(q)?.let { m -> val t = (m.groupValues.drop(1).firstOrNull { it.isNotBlank() } ?: "").trim(); if (t.length >= 2) return Cmd.YouTube(t) }
        return null
    }

    /** One finished launcher match: exact name, then starts-with, then contains (never ambiguous ties). */
    fun pickApp(want: String, apps: List<Pair<String, String>>): Pair<String, String>? {
        val n = { s: String -> s.lowercase().replace(Regex("[^\\p{L}\\p{N}]"), "") }
        val aliases = mapOf("gpay" to listOf("gpay", "googlepay"), "gallery" to listOf("gallery", "photos"), "maps" to listOf("maps", "googlemaps"), "messages" to listOf("messages", "messaging", "sms"), "clock" to listOf("clock", "alarm"), "playstore" to listOf("playstore", "googleplaystore"))
        val w = n(want); val wants = aliases[w] ?: listOf(w)
        if (w.isEmpty() && !Romanize.hasIndic(want)) return null
        val exact = apps.filter { n(it.second) in wants }
        if (exact.size == 1) return exact[0]
        val starts = exact.ifEmpty { apps.filter { a -> wants.any { n(a.second).startsWith(it) } } }
        if (starts.size == 1) return starts[0]
        val contains = starts.ifEmpty { apps.filter { a -> wants.any { x -> x.length >= 3 && n(a.second).contains(x) } } }
        contains.minByOrNull { it.second.length }?.let { return it }
        // Heard in Telugu / Hindi letters ("ఫ్లిప్‌కార్ట్") or spelled differently: compare consonant outlines.
        val sk = Romanize.skeleton(want)
        if (sk.length < 2) return null
        val word = { label: String -> Romanize.skeleton(label.split(Regex("[\\s:–-]+")).firstOrNull() ?: label) }
        return apps.filter { Romanize.skeleton(it.second) == sk }.ifEmpty { apps.filter { word(it.second) == sk } }
            .ifEmpty { if (sk.length >= 3) apps.filter { Romanize.skeleton(it.second).startsWith(sk) } else emptyList() }
            .minByOrNull { it.second.length }
    }

    enum class Say { OPENING, NO_APP, PLAYING, PAUSED, NEXT, PREVIOUS, NO_MUSIC, VOLUME_UP, VOLUME_DOWN, MUTED, UNMUTED, TORCH_ON, TORCH_OFF, TIME, DATE, BATTERY, OKAY, BYE, NO_INTERNET, FAILED, BLOCKED, ANYTHING_ELSE, LISTENING, THINKING, DIDNT_HEAR, IN_APP, YOUTUBE, NO_OVERLAY, UNLOCK, CLOSED, MIC_TROUBLE }

    private val TEXT: Map<String, Map<Say, String>> = mapOf(
        "en" to mapOf(Say.OPENING to "Opening {x}.", Say.NO_APP to "I couldn't find {x} on this phone.", Say.PLAYING to "Playing {x}.", Say.PAUSED to "Paused.", Say.NEXT to "Next one.", Say.PREVIOUS to "Previous one.",
            Say.NO_MUSIC to "No music app answered. Say “open Poweramp”, or “play” with a song name.", Say.VOLUME_UP to "Volume up.", Say.VOLUME_DOWN to "Volume down.", Say.MUTED to "Muted.", Say.UNMUTED to "Sound is on.",
            Say.TORCH_ON to "Torch on.", Say.TORCH_OFF to "Torch off.", Say.TIME to "It's {x}.", Say.DATE to "Today is {x}.", Say.BATTERY to "Battery is at {x} percent.", Say.OKAY to "Okay.", Say.BYE to "Okay, bye.",
            Say.NO_INTERNET to "I need the internet for that. Open Svara for offline answers.", Say.FAILED to "Sorry, I couldn't get that right now. Please try again.", Say.BLOCKED to "Sorry, I can't help with that.",
            Say.ANYTHING_ELSE to "Anything else?", Say.LISTENING to "Listening…", Say.THINKING to "Thinking…", Say.DIDNT_HEAR to "I didn't catch that.", Say.IN_APP to "Opening Svara for that.", Say.YOUTUBE to "Searching YouTube for {x}.",
            Say.NO_OVERLAY to "Allow Svara to display over other apps, then I can open apps for you.", Say.UNLOCK to "Please unlock the phone first, then ask me again.", Say.CLOSED to "Closed {x}.", Say.MIC_TROUBLE to "I can't hear you right now. Opening Svara so I can listen."),
        "te" to mapOf(Say.OPENING to "{x} తెరుస్తున్నాను.", Say.NO_APP to "ఈ ఫోన్‌లో {x} కనిపించలేదు.", Say.PLAYING to "{x} ప్లే చేస్తున్నాను.", Say.PAUSED to "ఆపేశాను.", Say.NEXT to "తర్వాతిది.", Say.PREVIOUS to "ముందుది.",
            Say.NO_MUSIC to "ఏ మ్యూజిక్ యాప్ స్పందించలేదు. “Poweramp ఓపెన్ చేయి” అనండి, లేదా పాట పేరుతో ప్లే అనండి.", Say.VOLUME_UP to "వాల్యూమ్ పెంచాను.", Say.VOLUME_DOWN to "వాల్యూమ్ తగ్గించాను.", Say.MUTED to "మ్యూట్ చేశాను.", Say.UNMUTED to "సౌండ్ ఆన్ చేశాను.",
            Say.TORCH_ON to "టార్చ్ ఆన్ చేశాను.", Say.TORCH_OFF to "టార్చ్ ఆఫ్ చేశాను.", Say.TIME to "ఇప్పుడు సమయం {x}.", Say.DATE to "ఈరోజు {x}.", Say.BATTERY to "బ్యాటరీ {x} శాతం ఉంది.", Say.OKAY to "సరే.", Say.BYE to "సరే, ఉంటాను.",
            Say.NO_INTERNET to "దానికి ఇంటర్నెట్ కావాలి. ఆఫ్‌లైన్ సమాధానాల కోసం స్వర తెరవండి.", Say.FAILED to "క్షమించండి, ఇప్పుడు తెలుసుకోలేకపోయాను. మళ్లీ ప్రయత్నించండి.", Say.BLOCKED to "క్షమించండి, దానికి నేను సహాయం చేయలేను.",
            Say.ANYTHING_ELSE to "ఇంకా ఏమైనా?", Say.LISTENING to "వింటున్నాను…", Say.THINKING to "ఆలోచిస్తున్నాను…", Say.DIDNT_HEAR to "సరిగా వినిపించలేదు.", Say.IN_APP to "దాని కోసం స్వర తెరుస్తున్నాను.", Say.YOUTUBE to "యూట్యూబ్‌లో {x} వెతుకుతున్నాను.",
            Say.NO_OVERLAY to "ఇతర యాప్‌ల మీద చూపించడానికి స్వరకు అనుమతి ఇవ్వండి, అప్పుడు యాప్‌లు తెరవగలను.", Say.UNLOCK to "ముందు ఫోన్ అన్‌లాక్ చేసి, మళ్లీ అడగండి.", Say.CLOSED to "{x} మూసేశాను.", Say.MIC_TROUBLE to "ఇప్పుడు మీ మాట వినిపించడం లేదు. వినడానికి స్వర తెరుస్తున్నాను."),
        "hi" to mapOf(Say.OPENING to "{x} खोल रही हूँ.", Say.NO_APP to "इस फ़ोन पर {x} नहीं मिला.", Say.PLAYING to "{x} चला रही हूँ.", Say.PAUSED to "रोक दिया.", Say.NEXT to "अगला.", Say.PREVIOUS to "पिछला.",
            Say.NO_MUSIC to "किसी म्यूज़िक ऐप ने जवाब नहीं दिया. “Poweramp खोलो” कहें, या गाने के नाम के साथ प्ले कहें.", Say.VOLUME_UP to "आवाज़ बढ़ा दी.", Say.VOLUME_DOWN to "आवाज़ कम कर दी.", Say.MUTED to "म्यूट कर दिया.", Say.UNMUTED to "आवाज़ चालू कर दी.",
            Say.TORCH_ON to "टॉर्च चालू.", Say.TORCH_OFF to "टॉर्च बंद.", Say.TIME to "अभी {x} बजे हैं.", Say.DATE to "आज {x} है.", Say.BATTERY to "बैटरी {x} प्रतिशत है.", Say.OKAY to "ठीक है.", Say.BYE to "ठीक है, फिर मिलते हैं.",
            Say.NO_INTERNET to "इसके लिए इंटरनेट चाहिए. ऑफ़लाइन जवाबों के लिए स्वरा खोलें.", Say.FAILED to "माफ़ कीजिए, अभी पता नहीं कर पाई. फिर से कोशिश करें.", Say.BLOCKED to "माफ़ कीजिए, मैं इसमें मदद नहीं कर सकती.",
            Say.ANYTHING_ELSE to "और कुछ?", Say.LISTENING to "सुन रही हूँ…", Say.THINKING to "सोच रही हूँ…", Say.DIDNT_HEAR to "ठीक से सुनाई नहीं दिया.", Say.IN_APP to "इसके लिए स्वरा खोल रही हूँ.", Say.YOUTUBE to "यूट्यूब पर {x} खोज रही हूँ.",
            Say.NO_OVERLAY to "स्वरा को दूसरे ऐप्स के ऊपर दिखाने की अनुमति दें, फिर मैं ऐप खोल सकती हूँ.", Say.UNLOCK to "पहले फ़ोन अनलॉक करें, फिर दोबारा पूछें.", Say.CLOSED to "{x} बंद कर दिया.", Say.MIC_TROUBLE to "अभी आपकी आवाज़ सुनाई नहीं दे रही. सुनने के लिए स्वरा खोल रही हूँ."),
    )

    fun say(lang: String, key: Say, x: String = ""): String = ((TEXT[lang] ?: TEXT.getValue("en"))[key] ?: TEXT.getValue("en").getValue(key)).replace("{x}", x)

    /** The language the person spoke in (script first; Latin letters = the wake language unless it's plainly English). */
    fun langOf(text: String, fallback: String): String = when {
        Regex("[\\u0C00-\\u0C7F]").containsMatchIn(text) -> "te"
        Regex("[\\u0900-\\u097F]").containsMatchIn(text) -> "hi"
        else -> fallback
    }
}
