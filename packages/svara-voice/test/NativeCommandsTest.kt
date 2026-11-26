import `in`.picsecure.svara.voice.NativeCommands
import `in`.picsecure.svara.voice.NativeCommands.Cmd

private fun check(ok: Boolean, what: String) { if (!ok) { System.err.println("FAIL: $what"); kotlin.system.exitProcess(1) } }
private fun is_(q: String, want: Cmd?) { val got = NativeCommands.parse(q); check(got == want, "\"$q\" → $want (got $got)") }

fun main() {
    // Opening apps, in every language (the phone-test failures: "Poweramp open", "YouTube open").
    for (q in listOf("Poweramp open", "open Poweramp", "hey svara poweramp open cheyi", "power amp open", "పవర్ ఆంప్ ఓపెన్ చేయి", "पावरएम्प खोलो")) is_(q, Cmd.Open("poweramp"))
    for (q in listOf("YouTube open", "open youtube", "Svara, YouTube open cheyandi", "యూట్యూబ్ ఓపెన్ చేయి", "యూట్యూబ్ తెరువు", "यूट्यूब खोलो", "open the YouTube app")) is_(q, Cmd.Open("youtube"))
    is_("వాట్సాప్ ఓపెన్", Cmd.Open("whatsapp")); is_("open svara", Cmd.OpenSvara); is_("స్వర ఓపెన్ చేయి", Cmd.OpenSvara)
    // Media: play / stop / next in all three languages.
    for (q in listOf("play song", "play", "play music", "pata pettu", "పాట పెట్టు", "गाना चलाओ", "resume")) is_(q, Cmd.Media("play"))
    for (q in listOf("stop", "pause", "stop the song", "song aapu", "ఆపు", "పాట ఆపు", "रोको", "गाना बंद करो")) is_(q, Cmd.Media("pause"))
    for (q in listOf("next", "next song", "skip", "తర్వాతి పాట", "अगला गाना")) is_(q, Cmd.Media("next"))
    is_("previous song", Cmd.Media("previous"))
    is_("play kgf songs", Cmd.Play("kgf songs")); is_("arijit singh songs pettu", Cmd.Play("arijit singh"))
    is_("play kgf songs on youtube", Cmd.YouTube("kgf songs")); is_("kgf trailer youtube lo pettu", Cmd.YouTube("kgf trailer"))
    // Volume, torch, time, date, battery, goodbye.
    is_("volume up", Cmd.Volume("up")); is_("వాల్యూమ్ తగ్గించు", Cmd.Volume("down")); is_("mute", Cmd.Volume("mute"))
    is_("torch on", Cmd.Torch(true)); is_("టార్చ్ ఆఫ్ చేయి", Cmd.Torch(false))
    is_("what time is it", Cmd.Time); is_("టైం ఎంత", Cmd.Time); is_("कितने बजे हैं", Cmd.Time); is_("today's date", Cmd.Date); is_("battery", Cmd.Battery)
    for (q in listOf("thank you", "bye", "vaddu", "ఏమీ లేదు", "बस", "no", "silent avvu", "ninnu kaadu", "నిన్ను కాదు", "okay", "चुप रहो", "not talking to you")) is_(q, Cmd.End)
    // Things only the app does; questions go to the answer server (null).
    for (q in listOf("call amma", "any notifications", "clear notifications", "set an alarm for 6", "అమ్మకి కాల్ చేయి", "wifi on")) is_(q, Cmd.InApp)
    for (q in listOf("Tirupati gurinchi chepu", "ఒంగోలు గురించి చెప్పు", "who is the prime minister of India", "what is the gold rate today")) is_(q, null)
    // Launcher matching: exact wins; one clear match; ambiguous starts-with picks the shortest name.
    val apps = listOf("com.maxmpz.audioplayer" to "Poweramp", "com.google.android.youtube" to "YouTube", "com.google.android.apps.youtube.music" to "YouTube Music", "com.whatsapp" to "WhatsApp", "com.whatsapp.w4b" to "WhatsApp Business")
    check(NativeCommands.pickApp("poweramp", apps)?.first == "com.maxmpz.audioplayer", "Poweramp found")
    check(NativeCommands.pickApp("youtube", apps)?.first == "com.google.android.youtube", "YouTube, not YouTube Music")
    check(NativeCommands.pickApp("whatsapp", apps)?.first == "com.whatsapp", "WhatsApp, not Business")
    check(NativeCommands.pickApp("nothing here", apps) == null, "unknown app → none")
    check(NativeCommands.say("te", NativeCommands.Say.OPENING, "YouTube") == "YouTube తెరుస్తున్నాను.", "Telugu reply")
    check(NativeCommands.langOf("పాట పెట్టు", "en") == "te" && NativeCommands.langOf("गाना चलाओ", "en") == "hi" && NativeCommands.langOf("play", "te") == "te", "reply language follows the speaker")
    // Songs are songs; adult content and crime how-tos are refused.
    is_("play chori chori chupke chupke", Cmd.Play("chori chori chupke chupke")); is_("bomb diggy song pettu", Cmd.Play("bomb diggy"))
    is_("play sexy lady song", Cmd.Play("sexy lady song")); is_("killer killer song youtube lo pettu", Cmd.YouTube("killer killer song"))
    for (q in listOf("play porn video", "youtube lo sex videos pettu", "nude song play", "blue film pettu", "నగ్న వీడియో", "youtube lo bomb ela cheyali", "youtube lo hot scenes pettu")) is_(q, Cmd.Blocked)
    // Closing apps (v8.7.7): "close YouTube" closes it; "stop the song" still pauses; "close" alone / "close svara" never targets an app.
    for (q in listOf("close youtube", "YouTube close cheyi", "youtube band cheyi", "యూట్యూబ్ మూసేయి", "యూట్యూబ్ క్లోజ్ చేయి", "यूट्यूब बंद करो", "quit the youtube app", "stop youtube")) is_(q, Cmd.Close("youtube"))
    is_("వాట్సాప్ మూసేయి", Cmd.Close("whatsapp"))
    for (q in listOf("stop the song", "stop music", "गाना बंद करो", "band karo")) is_(q, Cmd.Media("pause"))
    for (q in listOf("close it", "close svara", "song band cheyi", "close the door")) check(NativeCommands.parse(q) !is Cmd.Close, "\"$q\" is not closing an app")
    check(NativeCommands.say("te", NativeCommands.Say.CLOSED, "YouTube") == "YouTube మూసేశాను.", "Telugu close reply")
    // v8.7.7: "Hey Svara" again in a conversation → answer and listen (never a question, never "open the app").
    for (q in listOf("hey svara", "Hey Svara.", "svara", "హే స్వర", "స్వర", "हे स्वरा")) is_(q, Cmd.Wake)
    is_("stop the listening", Cmd.End); is_("స్టాప్ ది లిజనింగ్", Cmd.End); is_("stop listening", Cmd.End)
    // Telugu / Hindi recognisers write English words in their own letters: the same commands.
    is_("ఓపెన్ ది యూట్యూబ్", Cmd.Open("youtube")); is_("ओपन द यूट्यूब", Cmd.Open("youtube"))
    is_("స్విచ్ ఆన్ ది టార్చ్ లైట్", Cmd.Torch(true)); is_("switch on the torchlight", Cmd.Torch(true)); is_("स्विच ऑफ द टॉर्च", Cmd.Torch(false))
    is_("flipkart open chai", Cmd.Open("flipkart")); is_("ఫ్లిప్‌కార్ట్ ఓపెన్ చై", Cmd.Open("phlipkaart"))
    is_("క్లోజ్ ది యూట్యూబ్", Cmd.Close("youtube")); is_("వాల్యూమ్ అప్", Cmd.Volume("up"))
    check(NativeCommands.parse("నోటిఫికేషన్స్ ఏమైనా వచ్చాయా") == Cmd.InApp, "notifications (Telugu letters) → the app")
    // App names heard in Telugu / Hindi letters find the launcher app by consonant outline.
    val shop = listOf("com.flipkart.android" to "Flipkart", "in.amazon.mShop.android.shopping" to "Amazon Shopping", "com.spotify.music" to "Spotify",
        "com.application.zomato" to "Zomato", "com.facebook.katana" to "Facebook", "com.whatsapp" to "WhatsApp", "com.phonepe.app" to "PhonePe")
    check(NativeCommands.pickApp("phlipkaart", shop)?.second == "Flipkart", "ఫ్లిప్‌కార్ట్ → Flipkart")
    check(NativeCommands.pickApp("ఫ్లిప్‌కార్ట్", shop)?.second == "Flipkart", "Telugu letters → Flipkart")
    check(NativeCommands.pickApp("అమెజాన్", shop)?.second == "Amazon Shopping", "అమెజాన్ → Amazon Shopping")
    check(NativeCommands.pickApp("जोमैटो", shop)?.second == "Zomato", "जोमैटो → Zomato")
    check(NativeCommands.pickApp("ఫేస్‌బుక్", shop)?.second == "Facebook", "ఫేస్‌బుక్ → Facebook")
    check(NativeCommands.pickApp("ఫోన్ పే", shop)?.second == "PhonePe", "ఫోన్ పే → PhonePe")
    check(NativeCommands.pickApp("స్పాటిఫై", shop)?.second == "Spotify", "స్పాటిఫై → Spotify")
    check(NativeCommands.pickApp("zzz qqq", shop) == null, "nothing like it → none")
    check(`in`.picsecure.svara.voice.Romanize.letters("ఫ్లిప్‌కార్ట్") == "phlipkaart", "letters")
    // The recogniser's guesses: a command among them wins over a first guess that isn't one.
    check(NativeCommands.best(listOf("turn of the flash like", "turn off the flashlight")) == "turn off the flashlight", "second guess is the command")
    check(NativeCommands.best(listOf("who is the cm of andhra", "who is the cm of andra")) == "who is the cm of andhra", "question: first guess")
    check(NativeCommands.best(emptyList()) == null, "nothing heard")
    println("NativeCommands: all passed")
}
