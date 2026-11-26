package `in`.picsecure.svara.voice

import android.content.Context
import android.content.Intent
import android.hardware.camera2.CameraCharacteristics
import android.hardware.camera2.CameraManager
import android.media.AudioManager
import android.media.ToneGenerator
import android.net.ConnectivityManager
import android.net.NetworkCapabilities
import android.os.BatteryManager
import android.os.Build
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.os.SystemClock
import android.provider.Settings
import android.speech.RecognitionListener
import android.speech.RecognizerIntent
import android.speech.SpeechRecognizer
import android.speech.tts.TextToSpeech
import android.speech.tts.UtteranceProgressListener
import org.json.JSONObject
import java.net.HttpURLConnection
import java.net.URL
import java.text.DateFormat
import java.util.Date
import java.util.Locale

/**
 * "Hey Svara" while the app is closed or in the background — answered right there, nothing opens (like Siri):
 * the small card under the camera says "Yes?", Android's recogniser hears the request (on-device first: strong in
 * traffic and crowds), and Svara does it on the phone (open an app, play / pause / next, play a song, YouTube,
 * volume, torch, time, date, battery) or asks Svara's answer server and speaks the answer. Then "Anything else?";
 * 20 s without a word and the card goes away. Calls, WhatsApp, notifications and alarms are the app's: Svara opens
 * itself with the request and does it there. All on the main thread.
 *
 * The wake service's microphone is paused for the whole conversation (one recorder at a time) and resumes after.
 */
object BackgroundAssistant {
    const val IDLE_CLOSE_MS = 20_000L
    const val EXTRA_COMMAND = "in.picsecure.svara.voice.COMMAND"
    private const val PREFS = "svara_assistant"
    private val main = Handler(Looper.getMainLooper())
    @Volatile var active = false; private set
    private var ctx: Context? = null
    private var lang = "en"
    private var session = 0
    private var lastActivity = 0L
    private var lastAnswer: String? = null
    /** This conversation's questions and answers (for follow-ups); cleared when it ends. */
    private val chat = mutableListOf<Pair<String, String>>()
    private var tts: TextToSpeech? = null
    @Volatile private var ttsReady = false
    private var onDevice: OnDeviceListener? = null
    private var cloud: SpeechRecognizer? = null

    /** Where questions are answered (the app saves its server address when "Hey Svara" is turned on). */
    fun saveAskUrl(context: Context, url: String?) {
        val ok = url != null && url.startsWith("https://") && url.length < 300
        context.getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit().putString("askUrl", if (ok) url else null).apply()
    }
    private fun askUrl(c: Context) = c.getSharedPreferences(PREFS, Context.MODE_PRIVATE).getString("askUrl", null)

    /** Can this phone hear a request without the app (any speech recogniser)? */
    fun supported(context: Context) = OnDeviceListener.available(context) || SpeechRecognizer.isRecognitionAvailable(context)

    /** The voice is ready before anyone says "Hey Svara", so "Yes?" is heard at once (no first-time silence). */
    fun warm(context: Context) = main.post {
        if (tts != null) return@post
        val app = context.applicationContext
        // Google's engine first (it has Telugu and Hindi on almost every phone); Android falls back to the default one.
        tts = try { TextToSpeech(app, { status -> ttsReady = status == TextToSpeech.SUCCESS }, "com.google.android.tts") } catch (_: Exception) { null }
    }

    fun shutdown() = main.post { finishNow(); try { tts?.shutdown() } catch (_: Exception) {}; tts = null; ttsReady = false }

    /** When the last conversation was asked for (the wake service uses it to never stay paused by mistake). */
    @Volatile var requestedAt = 0L; private set
    /** Paused for a conversation that never began or already ended (a crash, a killed recogniser): listen again. */
    fun stale(): Boolean = WakeState.pausedBy() == PAUSE && !active && SystemClock.elapsedRealtime() - requestedAt > 5_000

    fun start(context: Context, language: String, person: String?, quiet: Boolean = false) {
        requestedAt = SystemClock.elapsedRealtime()
        WakeState.pause(PAUSE, 0)
        main.post { try { begin(context, language, person, quiet) } catch (_: Throwable) { finishNow() } }
    }

    /** Woken without being sure (no "Yes?" said): sleeps again sooner, silently, if nothing follows. */
    private var quietWake = false

    private fun begin(context: Context, language: String, person: String?, quiet: Boolean = false) {
        run {
            // "Svara" said again mid-conversation (e.g. while it speaks): the old turn ends, the microphone stays Svara's.
            if (active) { finishNow(); WakeState.quietUntil = 0L; WakeState.pause(PAUSE, 0) }
            val c = context.applicationContext
            ctx = c; lang = language; active = true; lastAnswer = null; chat.clear();emptyFast = 0; heardAny = false
            val id = ++session
            lastActivity = SystemClock.elapsedRealtime()
            WakePopup.nativeHandler = { action -> when (action) {
                "speak" -> lastAnswer?.let { a -> if (tts?.isSpeaking == true) tts?.stop() else speak(a, lang) {} }
                "opened" -> finishNow()   // the card itself opens Svara
                "hidden" -> {}            // × only hides the pill: Svara keeps listening and working
                else -> finishNow()
            } }
            val ack = WakeText.get(language, WakeText.Key.ACK).let { if (person.isNullOrBlank()) it else "$person, $it" }
            quietWake = quiet
            // Not sure it was "Hey Svara" (soft / far / TV / chatter): no "Yes?" out loud — the pill shows it listens.
            WakePopup.show(c, if (quiet) NativeCommands.say(language, NativeCommands.Say.LISTENING) else ack, null, "listening")
            duck(c)
            // Never stuck: whatever a recogniser or voice engine does (or never does), the conversation ends and
            // "Hey Svara" listens again — at most a few minutes later.
            main.postDelayed({ if (id == session) finishNow() }, MAX_SESSION_MS)
            // Svara comes in front (invisible) while "Yes?" is said: only then does the phone's recogniser get the
            // microphone and may other apps be opened. Listening starts when both are done (or after a short wait if
            // Android refuses — e.g. no "Display over other apps").
            var ackDone = false; var front = false; var started = false
            val go = { if (!started && id == session && ackDone && front) { started = true; turn(id) } }
            main.postDelayed({
                if (id != session) return@postDelayed
                if (!AssistActivity.open(c) { front = true; go() }) { front = true; go() }
                main.postDelayed({ front = true; go() }, FRONT_WAIT_MS)
            }, 60)
            if (quiet) { ackDone = true; go() } else speak(ack, language) { ackDone = true; go() }
        }
    }
    private const val MAX_SESSION_MS = 180_000L
    /** Longest wait for Svara to come in front before listening anyway. */
    private const val FRONT_WAIT_MS = 1_500L
    /** A wake Svara wasn't sure of, with nothing said after it: back to sleep after this long. */
    private const val QUIET_IDLE_MS = 8_000L
    /** Time for the wake detector to release the microphone before the recogniser starts. */
    private const val MIC_HANDOVER_MS = 350L
    /** One request: a recogniser that never reports back counts as silence after this long. */
    private const val LISTEN_TIMEOUT_MS = 14_000L

    // ───────── one turn: listen → do it / answer → speak → listen again ─────────

    private var emptyFast = 0
    /** Anything heard in this conversation (else "I didn't catch that" before it closes). */
    private var heardAny = false

    private fun turn(id: Int) {
        if (id != session) return
        val began = SystemClock.elapsedRealtime()
        listen(id) { text ->
            if (id != session) return@listen
            if (text.isNullOrBlank()) {
                // A recogniser that gives up at once, again and again, isn't hearing the microphone.
                emptyFast = if (SystemClock.elapsedRealtime() - began < 1_500) emptyFast + 1 else 0
                if (emptyFast >= 3) { trouble(id, NativeCommands.Say.MIC_TROUBLE); return@listen }
                // Nothing said: Svara goes back to sleep without a word (like Alexa) — the pill, the invisible screen and the
                // "listening to you" state all close, and only "Hey Svara" wakes it again. A wake it wasn't sure of
                // sleeps sooner.
                if (SystemClock.elapsedRealtime() - lastActivity >= (if (quietWake && !heardAny) QUIET_IDLE_MS else IDLE_CLOSE_MS)) {
                    finishNow()
                } else main.postDelayed({ turn(id) }, 200)
                return@listen
            }
            emptyFast = 0
            heardAny = true
            lastActivity = SystemClock.elapsedRealtime()
            handle(id, text)
        }
    }

    private fun handle(id: Int, text: String) {
        val c = ctx ?: return
        val l = NativeCommands.langOf(text, lang)
        val say = { k: NativeCommands.Say, x: String -> NativeCommands.say(l, k, x) }
        WakePopup.show(c, say(NativeCommands.Say.THINKING, ""), null, "thinking", text)
        when (val cmd = NativeCommands.parse(text)) {
            NativeCommands.Cmd.End -> reply(id, text, say(NativeCommands.Say.BYE, ""), l, end = true)
            NativeCommands.Cmd.Blocked -> reply(id, text, say(NativeCommands.Say.BLOCKED, ""), l, end = false)
            NativeCommands.Cmd.OpenSvara -> { finishNow(); openSvara(c, null) }
            // "Hey Svara" again: "Yes?", then listening — on the card too.
            NativeCommands.Cmd.Wake -> reply(id, text, WakeText.get(l, WakeText.Key.ACK), l, end = false)
            NativeCommands.Cmd.InApp -> { finishNow(); openSvara(c, text) }
            is NativeCommands.Cmd.Open -> {
                if (locked(c)) { reply(id, text, say(NativeCommands.Say.UNLOCK, ""), l, end = false); return }
                val r = openApp(c, cmd.app)
                reply(id, text, when (r) { null -> say(NativeCommands.Say.NO_OVERLAY, ""); "" -> say(NativeCommands.Say.NO_APP, cmd.app); else -> say(NativeCommands.Say.OPENING, r) }, l, end = !r.isNullOrEmpty())
            }
            is NativeCommands.Cmd.Close -> {
                if (locked(c)) { reply(id, text, say(NativeCommands.Say.UNLOCK, ""), l, end = false); return }
                val r = closeApp(c, cmd.app)
                reply(id, text, if (r == null) say(NativeCommands.Say.NO_APP, cmd.app) else say(NativeCommands.Say.CLOSED, r), l, end = r != null)
            }
            is NativeCommands.Cmd.Media -> media(id, text, cmd.action, l)
            is NativeCommands.Cmd.Play -> {
                val ok = start(c, Intent(android.provider.MediaStore.INTENT_ACTION_MEDIA_PLAY_FROM_SEARCH).putExtra(android.app.SearchManager.QUERY, cmd.query)
                    .putExtra(android.provider.MediaStore.EXTRA_MEDIA_FOCUS, "vnd.android.cursor.item/*")) || youtube(c, cmd.query)
                reply(id, text, if (ok) say(NativeCommands.Say.PLAYING, cmd.query) else say(NativeCommands.Say.NO_MUSIC, ""), l, end = ok)
            }
            is NativeCommands.Cmd.YouTube -> { val ok = youtube(c, cmd.query); reply(id, text, if (ok) say(NativeCommands.Say.YOUTUBE, cmd.query) else say(NativeCommands.Say.NO_APP, "YouTube"), l, end = ok) }
            is NativeCommands.Cmd.Volume -> {
                val am = c.getSystemService(Context.AUDIO_SERVICE) as AudioManager
                val (dir, key) = when (cmd.action) { "up" -> AudioManager.ADJUST_RAISE to NativeCommands.Say.VOLUME_UP; "down" -> AudioManager.ADJUST_LOWER to NativeCommands.Say.VOLUME_DOWN; "mute" -> AudioManager.ADJUST_MUTE to NativeCommands.Say.MUTED; else -> AudioManager.ADJUST_UNMUTE to NativeCommands.Say.UNMUTED }
                // The user chose a level: Svara must not put back its own "louder after Hey Svara" level over it.
                WakeState.volumeBefore = -1; WakeState.volumeSet = -1
                try { am.adjustStreamVolume(AudioManager.STREAM_MUSIC, dir, AudioManager.FLAG_SHOW_UI) } catch (_: SecurityException) {}
                reply(id, text, say(key, ""), l, end = cmd.action == "mute")
            }
            is NativeCommands.Cmd.Torch -> {
                val ok = torch(c, cmd.on)
                reply(id, text, if (ok) say(if (cmd.on) NativeCommands.Say.TORCH_ON else NativeCommands.Say.TORCH_OFF, "") else say(NativeCommands.Say.FAILED, ""), l, end = false)
            }
            NativeCommands.Cmd.Time -> reply(id, text, say(NativeCommands.Say.TIME, DateFormat.getTimeInstance(DateFormat.SHORT, locale(l)).format(Date())), l, end = false)
            NativeCommands.Cmd.Date -> reply(id, text, say(NativeCommands.Say.DATE, DateFormat.getDateInstance(DateFormat.FULL, locale(l)).format(Date())), l, end = false)
            NativeCommands.Cmd.Battery -> {
                val pct = (c.getSystemService(Context.BATTERY_SERVICE) as BatteryManager).getIntProperty(BatteryManager.BATTERY_PROPERTY_CAPACITY)
                reply(id, text, say(NativeCommands.Say.BATTERY, pct.toString()), l, end = false)
            }
            null -> ask(id, c, text, l)
        }
    }

    private fun media(id: Int, heard: String, action: String, l: String) {
        val c = ctx ?: return
        val am = c.getSystemService(Context.AUDIO_SERVICE) as AudioManager
        val playing = am.isMusicActive
        // "Stop" with nothing playing ends the conversation.
        if (action == "pause" && !playing) { reply(id, heard, NativeCommands.say(l, NativeCommands.Say.OKAY), l, end = true); return }
        val code = when (action) { "pause" -> android.view.KeyEvent.KEYCODE_MEDIA_PAUSE; "next" -> android.view.KeyEvent.KEYCODE_MEDIA_NEXT; "previous" -> android.view.KeyEvent.KEYCODE_MEDIA_PREVIOUS; else -> android.view.KeyEvent.KEYCODE_MEDIA_PLAY }
        am.dispatchMediaKeyEvent(android.view.KeyEvent(android.view.KeyEvent.ACTION_DOWN, code))
        am.dispatchMediaKeyEvent(android.view.KeyEvent(android.view.KeyEvent.ACTION_UP, code))
        if (action != "play" || playing) {
            val key = when (action) { "pause" -> NativeCommands.Say.PAUSED; "next" -> NativeCommands.Say.NEXT; "previous" -> NativeCommands.Say.PREVIOUS; else -> NativeCommands.Say.OKAY }
            // Paused: say it. Next / previous / play: the music itself is the answer — a short word, then the card goes.
            reply(id, heard, NativeCommands.say(l, key), l, end = true); return
        }
        // "Play song" with no music app holding a session: ask the phone's music app to play something.
        main.postDelayed({
            if (id != session) return@postDelayed
            val ok = am.isMusicActive || start(c, Intent(android.provider.MediaStore.INTENT_ACTION_MEDIA_PLAY_FROM_SEARCH).putExtra(android.app.SearchManager.QUERY, ""))
            reply(id, heard, NativeCommands.say(l, if (ok) NativeCommands.Say.OKAY else NativeCommands.Say.NO_MUSIC), l, end = ok)
        }, 800)
    }

    private fun ask(id: Int, c: Context, question: String, l: String) {
        val url = askUrl(c)
        // No answer server saved yet: the app answers (it also has offline answers).
        if (url.isNullOrBlank()) { finishNow(); openSvara(c, question); return }
        if (!online(c)) { reply(id, question, NativeCommands.say(l, NativeCommands.Say.NO_INTERNET), l, end = false); return }
        Thread({
            val answer = try {
                // The conversation so far (last 4 questions in this "Hey Svara" talk) goes along, so "Telugulo cheppu" or
                // "akkada weather enti" continue the same subject.
                val hist = org.json.JSONArray().apply { chat.takeLast(4).forEach { put(JSONObject().put("q", it.first.take(300)).put("a", it.second.take(500))) } }
                val body = JSONObject().put("q", question.take(500)).put("lang", l).apply { if (hist.length() > 0) put("history", hist) }.toString().toByteArray()
                val conn = (URL(url).openConnection() as HttpURLConnection).apply {
                    connectTimeout = 8_000; readTimeout = 28_000; requestMethod = "POST"; doOutput = true
                    setRequestProperty("Accept", "application/json"); setRequestProperty("Content-Type", "application/json")
                }
                conn.outputStream.use { it.write(body) }
                try {
                    if (conn.responseCode !in 200..299) null else {
                        val j = JSONObject(conn.inputStream.bufferedReader().use { it.readText() })
                        if (j.optBoolean("blocked")) NativeCommands.say(l, NativeCommands.Say.BLOCKED)
                        else j.optString("spoken").trim().ifEmpty { plain(j.optString("detail")).take(400) }.ifEmpty { null }
                    }
                } finally { conn.disconnect() }
            } catch (_: Exception) { null }
            main.post {
                if (id != session) return@post
                if (answer != null) chat.add(question to answer)
                reply(id, question, answer ?: NativeCommands.say(l, NativeCommands.Say.FAILED), l, end = false)
            }
        }, "svara-ask").start()
    }

    private fun reply(id: Int, heard: String, text: String, l: String, end: Boolean) {
        val c = ctx ?: return
        if (id != session) return
        lastAnswer = text
        WakePopup.show(c, "Svara", null, "speaking")
        // While Svara speaks, "Hey Svara" / "Svara" is listened for again (the wake detector's stricter check for the
        // phone's own sound): saying it stops the answer and Svara listens — then "stop" ends it.
        WakeState.resume(PAUSE)
        speak(text, l) {
            if (id != session) return@speak
            WakeState.pause(PAUSE, 0)
            lastActivity = SystemClock.elapsedRealtime()
            if (end) { main.postDelayed({ if (id == session) finishNow() }, 2_500); return@speak }
            WakePopup.show(c, NativeCommands.say(l, NativeCommands.Say.ANYTHING_ELSE), null, "listening")
            // The wake detector gives the microphone back first (it checks every ~80 ms).
            main.postDelayed({ if (id == session) turn(id) }, MIC_HANDOVER_MS)
        }
    }

    // ───────── hearing ─────────

    private fun listen(id: Int, done: (String?) -> Unit) {
        val c = ctx ?: return
        var answered = false
        val once = { t: String? -> if (!answered) { answered = true; main.removeCallbacksAndMessages(LISTEN_TOKEN); try { done(t) } catch (_: Throwable) { finishNow() } } }
        main.postAtTime({ if (!answered && id == session) { onDevice?.stop(); onDevice = null; stopCloud(); once(null) } }, LISTEN_TOKEN, SystemClock.uptimeMillis() + LISTEN_TIMEOUT_MS)
        val partial = { t: String -> if (id == session) WakePopup.show(c, NativeCommands.say(lang, NativeCommands.Say.LISTENING), null, "listening", t) }
        if (OnDeviceListener.usable(c, lang)) {
            val l = OnDeviceListener(c); onDevice = l
            l.start(lang, 8_000, object : OnDeviceListener.Callback {
                override fun level(level: Double, speaking: Boolean) {}
                override fun partial(text: String) { partial(text) }
                override fun done(result: OnDeviceListener.Result?) { once(result?.let { NativeCommands.best(listOf(it.text) + it.alternatives) }) }
                override fun failed(code: String) { if (!answered) cloudListen(id, partial, once) }
            })
        } else cloudListen(id, partial, once)
    }

    /** Hearing can't work right now: say why on the card and out loud, then open Svara, which listens with its own engine. */
    private fun trouble(id: Int, key: NativeCommands.Say) {
        val c = ctx ?: return
        if (id != session) return
        emptyFast = 0
        val text = NativeCommands.say(lang, key)
        lastAnswer = text
        WakePopup.show(c, "Svara", text, "speaking", null)
        speak(text, lang) { if (id == session) { finishNow(); if (key == NativeCommands.Say.MIC_TROUBLE && !locked(c)) openSvara(c, null) } }
    }

    private fun cloudListen(id: Int, partial: (String) -> Unit, done: (String?) -> Unit, busyRetry: Boolean = true) {
        val c = ctx ?: return
        if (id != session) return
        if (!SpeechRecognizer.isRecognitionAvailable(c)) { finishNow(); openSvara(c, null); return }
        val r = try { SpeechRecognizer.createSpeechRecognizer(c) } catch (_: Throwable) { null } ?: run { finishNow(); openSvara(c, null); return }
        cloud = r
        val tag = when (lang) { "te" -> "te-IN"; "hi" -> "hi-IN"; else -> "en-IN" }
        val intent = Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH)
            .putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM)
            .putExtra(RecognizerIntent.EXTRA_LANGUAGE, tag).putExtra(RecognizerIntent.EXTRA_PARTIAL_RESULTS, true)
            .putExtra(RecognizerIntent.EXTRA_MAX_RESULTS, 5)
            .putExtra(RecognizerIntent.EXTRA_SPEECH_INPUT_COMPLETE_SILENCE_LENGTH_MILLIS, 1_500L)
        var finished = false
        var heard = ""
        fun end(t: String?) { if (finished) return; finished = true; stopCloud(); done(t) }
        r.setRecognitionListener(object : RecognitionListener {
            override fun onReadyForSpeech(params: Bundle?) {}
            override fun onBeginningOfSpeech() {}
            override fun onRmsChanged(rmsdB: Float) {}
            override fun onBufferReceived(buffer: ByteArray?) {}
            override fun onEndOfSpeech() {}
            override fun onEvent(eventType: Int, params: Bundle?) {}
            override fun onPartialResults(p: Bundle?) { p?.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION)?.firstOrNull()?.takeIf { it.isNotBlank() }?.let { heard = it; partial(it) } }
            override fun onResults(results: Bundle?) { end(NativeCommands.best(results?.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION) ?: emptyList()) ?: heard.ifBlank { null }) }
            override fun onError(error: Int) {
                when (error) {
                    // Silence — or "no match" after words were already on the card: those words are the request.
                    SpeechRecognizer.ERROR_NO_MATCH, SpeechRecognizer.ERROR_SPEECH_TIMEOUT, SpeechRecognizer.ERROR_CLIENT -> end(heard.ifBlank { null })
                    // The previous recogniser is still closing: once more, a moment later.
                    SpeechRecognizer.ERROR_RECOGNIZER_BUSY -> if (busyRetry && heard.isBlank()) { finished = true; stopCloud(); main.postDelayed({ cloudListen(id, partial, done, busyRetry = false) }, 400) } else end(heard.ifBlank { null })
                    // No internet for the phone's speech service, or the microphone can't be used: say so, don't loop.
                    SpeechRecognizer.ERROR_NETWORK, SpeechRecognizer.ERROR_NETWORK_TIMEOUT, SpeechRecognizer.ERROR_SERVER, 11 -> { if (heard.isNotBlank()) end(heard) else { finished = true; stopCloud(); trouble(id, NativeCommands.Say.NO_INTERNET) } }
                    else -> { if (heard.isNotBlank()) end(heard) else { finished = true; stopCloud(); trouble(id, NativeCommands.Say.MIC_TROUBLE) } }
                }
            }
        })
        try { r.startListening(intent) } catch (_: Throwable) { end(null) }
    }

    private fun stopCloud() { val r = cloud ?: return; cloud = null; try { r.cancel() } catch (_: Throwable) {}; try { r.destroy() } catch (_: Throwable) {} }

    // ───────── speaking ─────────

    private fun locale(l: String) = when (l) { "te" -> Locale("te", "IN"); "hi" -> Locale("hi", "IN"); else -> Locale("en", "IN") }

    /** Speaks, then [done] (also when the voice is missing: a short tone instead, so there is always a sound). */
    private fun speak(text: String, l: String, done: () -> Unit) {
        val c = ctx
        val e = tts
        var called = false
        val finish = { if (!called) { called = true; main.post(done) } }
        if (c == null || e == null || !ttsReady || e.setLanguage(locale(l)) < TextToSpeech.LANG_AVAILABLE) {
            try { ToneGenerator(AudioManager.STREAM_MUSIC, 80).apply { startTone(ToneGenerator.TONE_PROP_ACK, 160) }.also { t -> main.postDelayed({ t.release() }, 400) } } catch (_: Exception) {}
            main.postDelayed({ finish() }, 450); return
        }
        try {
            val chosen = c.getSharedPreferences("svara.tts", Context.MODE_PRIVATE).getString("voice.$l", null)
            e.voices.orEmpty().firstOrNull { it.name == chosen }?.let { e.voice = it }
                ?: e.voices.orEmpty().filter { it.locale.language == locale(l).language && it.locale.country == "IN" && !it.isNetworkConnectionRequired }.maxByOrNull { it.quality }?.let { e.voice = it }
        } catch (_: Exception) {}
        e.setOnUtteranceProgressListener(object : UtteranceProgressListener() {
            override fun onStart(id: String?) {}
            override fun onDone(id: String?) { if (id == "svara-bg-last") finish() }
            @Deprecated("Deprecated in Java") override fun onError(id: String?) { finish() }
            override fun onStop(id: String?, interrupted: Boolean) { finish() }
        })
        e.setSpeechRate(0.95f)
        val params = Bundle().apply { putInt(TextToSpeech.Engine.KEY_PARAM_STREAM, AudioManager.STREAM_MUSIC) }
        val parts = speechParts(text, (TextToSpeech.getMaxSpeechInputLength() - 10).coerceAtMost(3_900))
        parts.forEachIndexed { i, p -> e.speak(p, if (i == 0) TextToSpeech.QUEUE_FLUSH else TextToSpeech.QUEUE_ADD, params, if (i == parts.lastIndex) "svara-bg-last" else "svara-bg-$i") }
        // Safety net: a voice engine that never reports "done" must not leave the card waiting.
        main.postDelayed({ finish() }, 4_000L + text.length * 90L)
    }

    // ───────── doing ─────────

    /** null = Android won't let Svara open apps from the background (no "display over other apps"); "" = not found. */
    private fun openApp(c: Context, name: String): String? {
        if (Build.VERSION.SDK_INT >= 29 && !Settings.canDrawOverlays(c)) return null
        val special = when (name) { "settings" -> Intent(Settings.ACTION_SETTINGS) to "Settings"; "camera" -> Intent(android.provider.MediaStore.INTENT_ACTION_STILL_IMAGE_CAMERA) to "Camera"; "phone", "dialer" -> Intent(Intent.ACTION_DIAL) to "Phone"; else -> null }
        if (special != null) return if (start(c, special.first)) special.second else ""
        val pm = c.packageManager
        @Suppress("DEPRECATION") val apps = pm.queryIntentActivities(Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_LAUNCHER), 0)
            .map { it.activityInfo.packageName to it.loadLabel(pm).toString() }.filter { it.first != c.packageName }.distinctBy { it.first }
        val (pkg, label) = NativeCommands.pickApp(name, apps) ?: return ""
        val launch = pm.getLaunchIntentForPackage(pkg) ?: return ""
        return if (start(c, launch)) label else ""
    }

    /**
     * Android lets no app close another app's screen: Svara goes Home (the app leaves the screen) and, on Android 13 and
     * older, ends its background process. Android 14+ only allows that for Svara itself, so there it is sent away.
     * null = no such app.
     */
    private fun closeApp(c: Context, name: String): String? {
        val pm = c.packageManager
        @Suppress("DEPRECATION") val apps = pm.queryIntentActivities(Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_LAUNCHER), 0)
            .map { it.activityInfo.packageName to it.loadLabel(pm).toString() }.filter { it.first != c.packageName }.distinctBy { it.first }
        val (pkg, label) = NativeCommands.pickApp(name, apps) ?: return null
        start(c, Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_HOME))
        if (Build.VERSION.SDK_INT < 34) main.postDelayed({
            try { (c.getSystemService(Context.ACTIVITY_SERVICE) as android.app.ActivityManager).killBackgroundProcesses(pkg) } catch (_: Exception) {}
        }, 500)
        return label
    }

    private fun youtube(c: Context, q: String) = start(c, Intent(Intent.ACTION_SEARCH).setPackage("com.google.android.youtube").putExtra("query", q))
        || start(c, Intent(Intent.ACTION_VIEW, android.net.Uri.parse("https://www.youtube.com/results?search_query=" + android.net.Uri.encode(q))))

    private fun start(c: Context, intent: Intent): Boolean = try { c.startActivity(intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)); true } catch (_: Exception) { false }

    private fun torch(c: Context, on: Boolean): Boolean = try {
        val cm = c.getSystemService(Context.CAMERA_SERVICE) as CameraManager
        val id = cm.cameraIdList.firstOrNull { cm.getCameraCharacteristics(it).get(CameraCharacteristics.FLASH_INFO_AVAILABLE) == true }
        if (id == null) false else { cm.setTorchMode(id, on); true }
    } catch (_: Exception) { false }

    private fun locked(c: Context) = (c.getSystemService(Context.KEYGUARD_SERVICE) as android.app.KeyguardManager).isKeyguardLocked

    private fun online(c: Context): Boolean = try {
        val cm = c.getSystemService(Context.CONNECTIVITY_SERVICE) as ConnectivityManager
        cm.getNetworkCapabilities(cm.activeNetwork)?.hasCapability(NetworkCapabilities.NET_CAPABILITY_INTERNET) == true
    } catch (_: Exception) { true }

    private fun plain(md: String) = md.replace(Regex("[#*_`>|]+"), " ").replace(Regex("\\s+"), " ").trim()

    /** Opens Svara; with [command] the app does that request at once (calls, WhatsApp, notifications, alarms). */
    fun openSvara(c: Context, command: String?) {
        val launch = c.packageManager.getLaunchIntentForPackage(c.packageName)?.apply {
            addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_SINGLE_TOP or Intent.FLAG_ACTIVITY_REORDER_TO_FRONT)
            if (command != null) putExtra(EXTRA_COMMAND, command.take(500)) else putExtra(WakeState.EXTRA_WAKE, true)
            putExtra(WakeState.EXTRA_AT, SystemClock.elapsedRealtime())
        } ?: return
        WakeState.markPending(command == null, command?.take(500))
        start(c, launch)
    }

    // ───────── ending ─────────

    const val PAUSE = "assistant"
    private val LISTEN_TOKEN = Any()

    private fun finishNow() {
        session++
        val wasActive = active
        active = false
        onDevice?.stop(); onDevice = null
        stopCloud()
        try { if (tts?.isSpeaking == true) tts?.stop() } catch (_: Exception) {}
        WakePopup.nativeHandler = null
        WakePopup.hide()
        AssistActivity.close()
        ctx?.let { if (wasActive) { unduck(it); VolumeBoost.restore(it) } }
        WakeState.quietUntil = SystemClock.elapsedRealtime() + QUIET_AFTER_MS
        WakeState.resume(PAUSE)
    }
    private const val QUIET_AFTER_MS = 3_000L

    fun finish() = main.post { finishNow() }

    // Music / video playing: it goes quiet (ducks) while Svara listens and answers, like Siri, so the request is heard
    // and the answer understood; it comes back by itself. "Pause" / "next" still reach the music app.
    private var focus: android.media.AudioFocusRequest? = null
    private fun duck(c: Context) {
        if (Build.VERSION.SDK_INT < 26) return
        val am = c.getSystemService(Context.AUDIO_SERVICE) as AudioManager
        val req = android.media.AudioFocusRequest.Builder(AudioManager.AUDIOFOCUS_GAIN_TRANSIENT_MAY_DUCK)
            .setAudioAttributes(android.media.AudioAttributes.Builder().setUsage(android.media.AudioAttributes.USAGE_ASSISTANT).setContentType(android.media.AudioAttributes.CONTENT_TYPE_SPEECH).build())
            .setOnAudioFocusChangeListener { }.build()
        try { am.requestAudioFocus(req); focus = req } catch (_: Exception) {}
    }
    private fun unduck(c: Context) {
        val req = focus ?: return; focus = null
        if (Build.VERSION.SDK_INT >= 26) try { (c.getSystemService(Context.AUDIO_SERVICE) as AudioManager).abandonAudioFocusRequest(req) } catch (_: Exception) {}
    }
}
