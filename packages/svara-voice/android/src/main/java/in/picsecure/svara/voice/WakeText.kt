package `in`.picsecure.svara.voice

/** Notification text for the wake service in English, Telugu and Hindi. */
internal object WakeText {
    enum class Key { CHANNEL_LISTENING, CHANNEL_ALERTS, LISTENING_TITLE, LISTENING_TEXT, PAUSED_CALL, PAUSED_BATTERY, PAUSED_SAVER, PAUSED_MIC, PAUSED_APP, PAUSED_SCREEN, STOP, READY_TITLE, READY_TEXT, RESTART_TITLE, RESTART_TEXT, STOPPED_TITLE, STOPPED_TEXT, ACK, ACK_TAP }

    private val en = mapOf(
        Key.CHANNEL_LISTENING to "Hey Svara listening",
        Key.CHANNEL_ALERTS to "Hey Svara alerts",
        Key.LISTENING_TITLE to "Listening for “Hey Svara”",
        Key.LISTENING_TEXT to "On this phone only · nothing is recorded or sent",
        Key.PAUSED_CALL to "Paused during a call",
        Key.PAUSED_BATTERY to "Paused: battery is low",
        Key.PAUSED_SAVER to "Paused: battery saver is on",
        Key.PAUSED_MIC to "Paused: another app is using the microphone",
        Key.PAUSED_APP to "Svara is listening in the app",
        Key.PAUSED_SCREEN to "Resting while the screen is off (saves battery)",
        Key.STOP to "Stop",
        Key.READY_TITLE to "Svara is ready",
        Key.READY_TEXT to "Tap to speak",
        Key.RESTART_TITLE to "Turn on “Hey Svara”",
        Key.RESTART_TEXT to "Tap to start listening again",
        Key.STOPPED_TITLE to "“Hey Svara” stopped",
        Key.STOPPED_TEXT to "Open Svara to turn it on again",
        Key.ACK to "Yes?",
        Key.ACK_TAP to "Yes? Tap the notification and tell me.",
    )
    private val te = mapOf(
        Key.CHANNEL_LISTENING to "హే స్వర వినడం",
        Key.CHANNEL_ALERTS to "హే స్వర హెచ్చరికలు",
        Key.LISTENING_TITLE to "“హే స్వర” కోసం వింటోంది",
        Key.LISTENING_TEXT to "ఈ ఫోన్‌లో మాత్రమే · ఏదీ రికార్డ్ చేయదు, పంపదు",
        Key.PAUSED_CALL to "కాల్ జరుగుతున్నప్పుడు ఆగింది",
        Key.PAUSED_BATTERY to "బ్యాటరీ తక్కువగా ఉంది: ఆగింది",
        Key.PAUSED_SAVER to "బ్యాటరీ సేవర్ ఆన్‌లో ఉంది: ఆగింది",
        Key.PAUSED_MIC to "మరో యాప్ మైక్ వాడుతోంది: ఆగింది",
        Key.PAUSED_APP to "స్వర యాప్‌లో వింటోంది",
        Key.PAUSED_SCREEN to "స్క్రీన్ ఆఫ్‌లో ఉన్నప్పుడు విశ్రాంతి (బ్యాటరీ ఆదా)",
        Key.STOP to "ఆపు",
        Key.READY_TITLE to "స్వర సిద్ధంగా ఉంది",
        Key.READY_TEXT to "మాట్లాడటానికి నొక్కండి",
        Key.RESTART_TITLE to "“హే స్వర” ఆన్ చేయండి",
        Key.RESTART_TEXT to "మళ్లీ వినడం మొదలుపెట్టడానికి నొక్కండి",
        Key.STOPPED_TITLE to "“హే స్వర” ఆగిపోయింది",
        Key.STOPPED_TEXT to "మళ్లీ ఆన్ చేయడానికి స్వర తెరవండి",
        Key.ACK to "చెప్పండి",
        Key.ACK_TAP to "చెప్పండి. నోటిఫికేషన్ నొక్కి చెప్పండి.",
    )
    private val hi = mapOf(
        Key.CHANNEL_LISTENING to "हे स्वरा सुनना",
        Key.CHANNEL_ALERTS to "हे स्वरा अलर्ट",
        Key.LISTENING_TITLE to "“हे स्वरा” सुन रहा है",
        Key.LISTENING_TEXT to "सिर्फ़ इस फ़ोन पर · कुछ भी रिकॉर्ड या भेजा नहीं जाता",
        Key.PAUSED_CALL to "कॉल के दौरान रुका है",
        Key.PAUSED_BATTERY to "बैटरी कम है: रुका है",
        Key.PAUSED_SAVER to "बैटरी सेवर चालू है: रुका है",
        Key.PAUSED_MIC to "माइक कोई दूसरा ऐप इस्तेमाल कर रहा है: रुका है",
        Key.PAUSED_APP to "स्वरा ऐप में सुन रहा है",
        Key.PAUSED_SCREEN to "स्क्रीन बंद होने पर आराम (बैटरी बचत)",
        Key.STOP to "बंद करें",
        Key.READY_TITLE to "स्वरा तैयार है",
        Key.READY_TEXT to "बोलने के लिए टैप करें",
        Key.RESTART_TITLE to "“हे स्वरा” चालू करें",
        Key.RESTART_TEXT to "फिर से सुनना शुरू करने के लिए टैप करें",
        Key.STOPPED_TITLE to "“हे स्वरा” बंद हो गया",
        Key.STOPPED_TEXT to "फिर से चालू करने के लिए स्वरा खोलें",
        Key.ACK to "जी, बोलिए",
        Key.ACK_TAP to "जी. नोटिफ़िकेशन टैप करके बोलिए.",
    )

    fun get(language: String, key: Key): String = (when (language) { "te" -> te; "hi" -> hi; else -> en })[key] ?: en.getValue(key)
}
