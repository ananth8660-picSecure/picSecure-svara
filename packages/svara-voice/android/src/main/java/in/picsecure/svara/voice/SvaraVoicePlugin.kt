package `in`.picsecure.svara.voice

import android.app.Activity
import android.app.KeyguardManager
import android.app.NotificationManager
import android.hardware.biometrics.BiometricManager
import android.hardware.biometrics.BiometricPrompt
import android.os.CancellationSignal
import androidx.activity.result.ActivityResult
import com.getcapacitor.annotation.ActivityCallback
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.os.Build
import android.os.PowerManager
import android.provider.Settings
import android.media.AudioFormat
import android.media.AudioRecord
import android.media.MediaRecorder
import android.media.audiofx.AcousticEchoCanceler
import android.media.audiofx.AutomaticGainControl
import android.media.audiofx.NoiseSuppressor
import android.os.Handler
import android.os.Looper
import android.os.SystemClock
import android.speech.tts.TextToSpeech
import android.speech.tts.UtteranceProgressListener
import com.getcapacitor.JSArray
import com.getcapacitor.JSObject
import com.getcapacitor.PermissionState
import com.getcapacitor.Plugin
import com.getcapacitor.PluginCall
import com.getcapacitor.PluginMethod
import com.getcapacitor.annotation.PermissionCallback
import org.json.JSONObject
import org.vosk.Recognizer
import java.util.Locale
import java.util.UUID
import java.util.concurrent.ConcurrentHashMap
import java.util.concurrent.Executors

/**
 * Svara voice for any Capacitor app: noise-suppressed, soft-voice-boosted capture; fully on-device recognition (Vosk);
 * Voice ID (speaker verification) against an encrypted per-user voiceprint; system text-to-speech.
 *
 * Privacy: audio is processed in memory and discarded; nothing is recorded to disk or sent anywhere. Voiceprints stay in
 * [VoiceprintStore]; JavaScript only receives match results. The microphone is used only while a call is active, or
 * by the user-started "Hey Svara" service ([SvaraWakeService]), which pauses whenever this plugin records.
 */
/**
 * The plugin implementation. It is registered with Capacitor by the Java class [SvaraVoiceCapacitorPlugin] (same
 * package), because the Kotlin package line must escape the `in` keyword and Capacitor's CLI only reads plain
 * `package a.b.c` lines when it generates the plugin list.
 */
open class SvaraVoicePlugin : Plugin() {
    private val worker = Executors.newSingleThreadExecutor()
    private val main = Handler(Looper.getMainLooper())
    private lateinit var models: VoiceModels
    private lateinit var store: VoiceprintStore
    @Volatile private var generation = 0
    @Volatile private var recorder: AudioRecord? = null
    /** Where the last command was heard from: "phone", "wired" or "bluetooth" (shown in diagnostics). */
    @Volatile private var lastRoute = "phone"
    /** Whether the current "Hey Svara" setup takes went through the noise filter (the service must match it). */
    @Volatile private var setupDenoised = false
    private var onDevice: OnDeviceListener? = null
    private var onDeviceCall: PluginCall? = null
    @Volatile private var activeCall: PluginCall? = null

    /** [person] set: "this is Ananth" — a named voice for the people list, not the owner's Voice ID. */
    private class Enrollment(val userKey: String, val language: String, val person: String? = null, val samples: MutableList<FloatArray> = mutableListOf()) {
        val required get() = if (person != null) PERSON_SAMPLES else REQUIRED_SAMPLES
    }
    @Volatile private var enrollment: Enrollment? = null

    private var tts: TextToSpeech? = null
    /** Engine package once we switch to Google TTS for a language the default engine (e.g. Samsung) lacks. */
    private var ttsEnginePkg: String? = null
    @Volatile private var ttsReady = false
    private val speaking = ConcurrentHashMap<String, PluginCall>()

    override fun load() {
        models = VoiceModels.shared(context)
        store = VoiceprintStore(context)
        WakeState.sink = { event, data -> main.post { notifyListeners(event, JSObject.fromJSONObject(data)) } }
        main.post { try { ensureEngine() } catch (_: Exception) {} }
        // Opened by "Hey Svara" from the background (cold start).
        val start = activity?.intent
        if (WakeState.freshIntent(start)) {
            if (start?.getBooleanExtra(WakeState.EXTRA_WAKE, false) == true) WakeState.markPending(true, null)
            start?.getStringExtra(BackgroundAssistant.EXTRA_COMMAND)?.let { WakeState.markPending(false, it) }
        }
        start?.removeExtra(WakeState.EXTRA_WAKE); start?.removeExtra(BackgroundAssistant.EXTRA_COMMAND)
    }

    // The app came to the front: it takes over (one listener at a time), the card over other apps goes.
    override fun handleOnResume() { WakeState.appVisible = true; if (BackgroundAssistant.active) BackgroundAssistant.finish() }
    override fun handleOnPause() { WakeState.appVisible = false }
    override fun handleOnNewIntent(intent: Intent) {
        val fresh = WakeState.freshIntent(intent)
        if (!fresh) { intent.removeExtra(BackgroundAssistant.EXTRA_COMMAND); intent.removeExtra(WakeState.EXTRA_WAKE); return }
        // "Hey Svara, call Amma" said with the app closed: the app does the request at once.
        intent.getStringExtra(BackgroundAssistant.EXTRA_COMMAND)?.let { cmd ->
            intent.removeExtra(BackgroundAssistant.EXTRA_COMMAND); WakeState.pendingCommand = null
            notifyListeners("wake", JSObject().put("source", "launch").put("person", "").put("command", cmd)); return
        }
        if (intent.getBooleanExtra(WakeState.EXTRA_WAKE, false)) {
            intent.removeExtra(WakeState.EXTRA_WAKE)
            WakeState.pendingLaunchWake = false
            val person = WakeState.pendingPerson; WakeState.pendingPerson = null
            notifyListeners("wake", JSObject().put("source", "launch").put("person", person ?: ""))
        }
    }

    // ───────────────────────── status & profiles ─────────────────────────

    @PluginMethod fun getStatus(call: PluginCall) {
        val userKey = call.getString("userKey")
        val language = call.getString("language", "en") ?: "en"
        val result = JSObject()
            .put("platform", "android")
            .put("languageModel", language in VoiceModels.LANGS && models.hasLanguage(language))
            .put("speakerModel", models.hasSpeakerModel())
            .put("enrolled", userKey != null && VoiceprintStore.USER_KEY.matches(userKey) && store.exists(userKey))
            .put("noiseSuppressor", NoiseSuppressor.isAvailable())
            .put("automaticGainControl", AutomaticGainControl.isAvailable())
            .put("echoCanceler", AcousticEchoCanceler.isAvailable())
            .put("microphone", getPermissionState("microphone")?.toString() ?: "prompt")
        call.resolve(result)
    }

    @PluginMethod fun isEnrolled(call: PluginCall) {
        val userKey = userKeyOrReject(call) ?: return
        worker.execute { val enrolled = store.load(userKey) != null; main.post { call.resolve(JSObject().put("enrolled", enrolled)) } }
    }

    @PluginMethod fun deleteVoiceProfile(call: PluginCall) {
        val userKey = userKeyOrReject(call) ?: return
        if (enrollment?.userKey == userKey) enrollment = null
        if (wakeEnrollment?.userKey == userKey) wakeEnrollment = null
        // Forgetting the voice also removes "Hey Svara" for this user (sealed with the same key) and stops listening.
        if (WakeState.config(context)?.userKey == userKey) stopWakeService()
        worker.execute { val deleted = store.delete(userKey); main.post { call.resolve(JSObject().put("deleted", deleted)) } }
    }

    // ───────────────────────── listening ─────────────────────────

    @PluginMethod fun listen(call: PluginCall) = withMicrophone(call) { startListen(it) }

    @PluginMethod fun stop(call: PluginCall) {
        cancelCapture()
        tts?.stop()
        speaking.values.forEach { it.resolve() }; speaking.clear()
        call.resolve()
    }

    private fun startListen(call: PluginCall) {
        val language = languageOrReject(call) ?: return
        val verify = call.getBoolean("verifySpeaker", false) == true
        val userKey = call.getString("userKey")
        if (verify && (userKey == null || !VoiceprintStore.USER_KEY.matches(userKey))) { call.reject("A valid userKey is required for Voice ID", "INVALID_USER_KEY"); return }
        val maxMs = ((call.getInt("maxSeconds", 10) ?: 10).coerceIn(2, 30)) * 1000
        // After "Hey Svara" people take a breath before speaking: the app asks to wait longer for the first word.
        val waitMs = ((call.getInt("waitSeconds", 7) ?: 7).coerceIn(3, 15)) * 1000
        // Also recognise the same speech in other installed languages, so the owner can ask in any of them.
        val also = (call.getArray("alsoLanguages")?.toList<Any>() ?: emptyList()).map { it.toString() }
            .filter { it != language && it in VoiceModels.LANGS && models.hasLanguage(it) }.distinct()
            .take(if (lowMemory()) 1 else 2)
        // Android's on-device recogniser hears best in traffic; Voice ID needs Svara's own audio, so not then.
        val opts = AudioOptions.read(context)
        // Known people need Svara's own audio to tell who is speaking, so the phone engine is used only without them.
        val knowsPeople = userKey != null && VoiceprintStore.USER_KEY.matches(userKey) && store.hasSealed(userKey, PEOPLE_BLOB)
        // After "Hey Svara" (its Voice ID already checked on the phrase): the phone's recogniser — on-device, else the
        // phone's speech service — hears the request; the small offline models only when neither exists.
        val phone = call.getBoolean("phoneEngine", false) == true && !verify
        if (phone && (OnDeviceListener.usable(context, language) || android.speech.SpeechRecognizer.isRecognitionAvailable(context))) { startOnDevice(call, language, waitMs, maxMs, also, cloud = true); return }
        if (opts.engine == "auto" && !verify && !knowsPeople && OnDeviceListener.usable(context, language)) { startOnDevice(call, language, waitMs, maxMs, also); return }
        val token = beginCapture(call)
        worker.execute {
            try {
                val profile = if (verify) store.load(userKey!!) else null
                val spkAvailable = models.hasSpeakerModel()
                // People who introduced themselves: the same voice numbers tell who is speaking.
                val people = if (userKey != null && VoiceprintStore.USER_KEY.matches(userKey)) loadPeople(userKey) else emptyList()
                val outcome = capture(language, withSpeaker = (profile != null || people.isNotEmpty()) && spkAvailable, maxMs = maxMs, token = token, also = also, waitMs = waitMs)
                if (outcome == null) { finishCall(call) { it.resolve(JSObject().put("text", "").put("cancelled", true)) }; return@execute }
                val speaker = JSObject()
                when {
                    !verify -> speaker.put("checked", false).put("matched", false).put("reason", "unsupported")
                    profile == null -> speaker.put("checked", false).put("matched", false).put("reason", "not_enrolled")
                    !spkAvailable -> speaker.put("checked", false).put("matched", false).put("reason", "no_speaker_model")
                    outcome.vector == null -> speaker.put("checked", false).put("matched", false).put("reason", if (outcome.speechMs == 0) "too_quiet" else "too_short")
                    else -> {
                        val d = VoiceprintMath.decide(profile.centroid, outcome.vector, outcome.frames, profile.threshold, MIN_VERIFY_FRAMES)
                        when (d.reason) {
                            VoiceprintMath.Reason.TOO_SHORT -> speaker.put("checked", false).put("matched", false).put("reason", "too_short")
                            VoiceprintMath.Reason.MATCH -> speaker.put("checked", true).put("matched", true).put("score", round(d.score))
                            VoiceprintMath.Reason.MISMATCH -> speaker.put("checked", true).put("matched", false).put("score", round(d.score)).put("reason", "mismatch")
                        }
                    }
                }
                val alternatives = com.getcapacitor.JSArray()
                for ((lang, text) in outcome.alternatives) if (text.isNotBlank()) alternatives.put(JSObject().put("language", lang).put("text", text).put("confidence", outcome.altConfidence[lang] ?: 0.0))
                val who = outcome.vector?.let { v -> People.identify(people, v, outcome.frames, MIN_PERSON_FRAMES) }
                finishCall(call) { it.resolve(JSObject().put("text", outcome.text).put("confidence", outcome.confidence).put("speechMs", outcome.speechMs).put("speaker", speaker).put("alternatives", alternatives).put("engine", "vosk").put("route", lastRoute).put("person", who?.person?.name ?: "")) }
            } catch (e: Exception) {
                finishCall(call) { it.reject(e.message ?: "Voice capture failed", errorCode(e)) }
            }
        }
    }

    // ───────────────────────── Voice ID enrollment ─────────────────────────

    @PluginMethod fun startEnrollment(call: PluginCall) {
        val userKey = userKeyOrReject(call) ?: return
        val language = languageOrReject(call) ?: return
        if (!models.hasSpeakerModel()) { call.reject("Voice ID model is not installed", "SPEAKER_MODEL_MISSING"); return }
        val raw = call.getString("personName")
        val person = raw?.let { People.cleanName(it) ?: run { call.reject("Say a name", "INVALID_NAME"); return } }
        enrollment = Enrollment(userKey, language, person)
        call.resolve(JSObject().put("required", enrollment!!.required).put("collected", 0).put("person", person ?: ""))
    }

    @PluginMethod fun recordEnrollmentSample(call: PluginCall) = withMicrophone(call) { c ->
        val session = enrollment ?: run { c.reject("Call startEnrollment first", "NO_ENROLLMENT"); return@withMicrophone }
        val token = beginCapture(c)
        worker.execute {
            try {
                val outcome = capture(session.language, withSpeaker = true, maxMs = 8_000, token = token)
                if (outcome == null || enrollment !== session) { finishCall(c) { it.resolve(JSObject().put("accepted", false).put("reason", "cancelled").put("collected", session.samples.size).put("required", session.required)) }; return@execute }
                val reason = when {
                    outcome.speechMs == 0 -> "no_speech"
                    outcome.vector == null || outcome.frames < MIN_ENROLL_FRAMES -> "too_short"
                    else -> null
                }
                if (reason == null) synchronized(session) { if (session.samples.size < MAX_SAMPLES) session.samples.add(outcome.vector!!) }
                val result = JSObject().put("accepted", reason == null).put("collected", session.samples.size).put("required", session.required).put("text", outcome.text)
                if (reason != null) result.put("reason", reason)
                finishCall(c) { it.resolve(result) }
            } catch (e: Exception) {
                finishCall(c) { it.reject(e.message ?: "Voice capture failed", errorCode(e)) }
            }
        }
    }

    @PluginMethod fun finishEnrollment(call: PluginCall) {
        val session = enrollment ?: run { call.reject("Call startEnrollment first", "NO_ENROLLMENT"); return }
        worker.execute {
            val samples = synchronized(session) { session.samples.toList() }
            if (samples.size < session.required) { main.post { call.resolve(JSObject().put("enrolled", false).put("reason", "more_samples").put("collected", samples.size).put("required", session.required)) }; return@execute }
            val cal = VoiceprintMath.calibrate(samples)
            if (cal.outlierIndex != null) {
                synchronized(session) { session.samples.removeAt(cal.outlierIndex) }
                main.post { call.resolve(JSObject().put("enrolled", false).put("reason", "inconsistent").put("collected", session.samples.size).put("required", session.required)) }
                return@execute
            }
            try {
                if (session.person != null) {
                    val person = People.Person(UUID.randomUUID().toString(), session.person, VoiceprintMath.centroid(samples), cal.threshold, System.currentTimeMillis())
                    savePeople(session.userKey, People.upsert(loadPeople(session.userKey), person))
                    if (enrollment === session) enrollment = null
                    main.post { call.resolve(JSObject().put("enrolled", true).put("quality", round(cal.quality)).put("person", session.person)) }
                    return@execute
                }
                store.save(session.userKey, VoiceprintStore.Profile(VoiceprintMath.centroid(samples), cal.threshold, cal.quality, samples.size, System.currentTimeMillis()))
                if (enrollment === session) enrollment = null
                main.post { call.resolve(JSObject().put("enrolled", true).put("quality", round(cal.quality))) }
            } catch (e: Exception) {
                main.post { call.reject(e.message ?: "Could not save Voice ID", "PROFILE_SAVE_FAILED") }
            }
        }
    }

    @PluginMethod fun cancelEnrollment(call: PluginCall) { enrollment = null; cancelCapture(); call.resolve() }

    // ───────────────────────── speech output ─────────────────────────

    private val ttsLock = Any()
    private val ttsListener = object : UtteranceProgressListener() {
        private fun done(id: String?) { id?.let { speaking.remove(it) }?.let { c -> main.post { c.resolve() } } }
        override fun onStart(utteranceId: String?) {}
        override fun onDone(utteranceId: String?) = done(utteranceId)
        @Deprecated("Deprecated in Java") override fun onError(utteranceId: String?) = done(utteranceId)
        override fun onError(utteranceId: String?, errorCode: Int) = done(utteranceId)
        override fun onStop(utteranceId: String?, interrupted: Boolean) = done(utteranceId)
    }

    @PluginMethod fun speak(call: PluginCall) {
        if (call.getString("text").isNullOrBlank()) { call.resolve(); return }
        withTts(call) { say(it) }
    }

    /** Runs [then] once the engine is ready (queueing while it starts); calls waiting on a failed engine are rejected. */
    private fun withTts(call: PluginCall, then: (PluginCall) -> Unit) {
        synchronized(ttsLock) {
            ensureEngine()
            if (!ttsReady) { pendingTts.add(call to then); return }
        }
        then(call)
    }
    /** Starts the voice engine (also at app start, so the first "Yes?" after "Hey Svara" is never silent). */
    private fun ensureEngine() {
        synchronized(ttsLock) {
            if (tts == null) {
                val onInit = TextToSpeech.OnInitListener { status ->
                    val queued: List<Pair<PluginCall, (PluginCall) -> Unit>>
                    synchronized(ttsLock) { ttsReady = status == TextToSpeech.SUCCESS; queued = pendingTts.toList(); pendingTts.clear() }
                    queued.forEach { (c, f) -> if (ttsReady) f(c) else c.reject("Text-to-speech is unavailable", "TTS_UNAVAILABLE") }
                }
                tts = (ttsEnginePkg?.let { TextToSpeech(context, onInit, it) } ?: TextToSpeech(context, onInit)).apply { setOnUtteranceProgressListener(ttsListener) }
            }
        }
    }
    private val pendingTts = mutableListOf<Pair<PluginCall, (PluginCall) -> Unit>>()

    private fun localeOf(language: String) = when (language) { "te" -> Locale("te", "IN"); "hi" -> Locale("hi", "IN"); else -> Locale("en", "IN") }
    private fun hasGoogleTts(engine: TextToSpeech) = engine.engines.orEmpty().any { it.name == GOOGLE_TTS }

    /**
     * Picks the language on the current engine. If it lacks Telugu/Hindi (many phones default to Samsung/other TTS)
     * and Google TTS is installed, switches to Google once and retries. Returns false when no voice exists.
     */
    private fun ensureLanguage(engine: TextToSpeech, language: String, call: PluginCall, retry: (PluginCall) -> Unit): Boolean? {
        val locale = localeOf(language)
        // LANG_COUNTRY_AVAILABLE or better: the Indian variant itself (en-IN, te-IN, hi-IN) — never a US/UK voice.
        if (engine.setLanguage(locale) >= TextToSpeech.LANG_COUNTRY_AVAILABLE || (language != "en" && engine.isLanguageAvailable(locale) >= TextToSpeech.LANG_AVAILABLE)) return true
        if (ttsEnginePkg != GOOGLE_TTS && engine.defaultEngine != GOOGLE_TTS && hasGoogleTts(engine)) {
            synchronized(ttsLock) { tts?.shutdown(); tts = null; ttsReady = false; ttsEnginePkg = GOOGLE_TTS }
            withTts(call, retry)
            return null // retried on the Google engine
        }
        return false
    }

    private fun say(call: PluginCall) {
        val engine = tts ?: run { call.reject("Text-to-speech is unavailable", "TTS_UNAVAILABLE"); return }
        val language = call.getString("language", "en") ?: "en"
        when (ensureLanguage(engine, language, call) { say(it) }) {
            null -> return
            false -> { call.reject("No ${when (language) { "te" -> "Telugu"; "hi" -> "Hindi"; else -> "Indian English" }} voice is installed on this phone", "VOICE_MISSING"); return }
            true -> {}
        }
        val locale = localeOf(language)
        // The owner's chosen Indian voice for this language (Settings → Voice), else the best offline Indian one —
        // never a US/UK accent for English.
        try {
            val chosen = call.getString("voice")?.takeIf { it.isNotBlank() } ?: preferredVoice(language)
            val voices = indianVoices(engine, language)
            (voices.firstOrNull { it.name == chosen } ?: voices.firstOrNull())?.let { engine.voice = it }
        } catch (_: Exception) { /* keep the language default */ }
        // A little slower than the system default unless the app asks otherwise (clearer for Telugu/Hindi and new listeners).
        engine.setSpeechRate((call.getDouble("rate") ?: 0.9).coerceIn(0.5, 1.5).toFloat())
        // The whole text, exactly as given: long answers are queued in sentence-sized pieces (the engine has a size cap).
        val parts = speechParts(call.getString("text")!!, TextToSpeech.getMaxSpeechInputLength().coerceAtMost(3_900))
        val last = UUID.randomUUID().toString()
        speaking[last] = call
        parts.forEachIndexed { i, part ->
            val id = if (i == parts.lastIndex) last else UUID.randomUUID().toString()
            if (engine.speak(part, if (i == 0) TextToSpeech.QUEUE_FLUSH else TextToSpeech.QUEUE_ADD, null, id) != TextToSpeech.SUCCESS) {
                speaking.remove(last); call.reject("Could not speak", "TTS_FAILED"); return
            }
        }
    }

    // ───────────────────────── voice language packs (Google Play) ─────────────────────────

    /** Whether the offline voice for a language is on this phone, or can be downloaded from Play. */
    @PluginMethod fun languagePack(call: PluginCall) {
        val l = call.getString("language", "en") ?: "en"
        if (l !in VoiceModels.LANGS) { call.reject("Unsupported language", "UNSUPPORTED_LANGUAGE"); return }
        call.resolve(JSObject().put("language", l).put("installed", models.hasLanguage(l)).put("bundled", models.bundled(l)))
    }

    /** Downloads a language pack from Play; "languagePack" events report progress. Resolves with the final status. */
    @PluginMethod fun downloadLanguagePack(call: PluginCall) {
        val l = call.getString("language", "en") ?: "en"
        if (l !in VoiceModels.LANGS) { call.reject("Unsupported language", "UNSUPPORTED_LANGUAGE"); return }
        if (models.hasLanguage(l)) { call.resolve(JSObject().put("language", l).put("status", "completed")); return }
        var done = false
        models.packs.fetch(l) { p ->
            val pct = if (p.total > 0) ((p.downloaded * 100) / p.total).toInt().coerceIn(0, 100) else 0
            main.post {
                notifyListeners("languagePack", JSObject().put("language", l).put("status", p.status).put("percent", pct).put("total", p.total))
                if (!done && p.status in setOf("completed", "failed", "canceled", "waiting_for_wifi", "unavailable", "requires_confirmation")) {
                    done = true
                    call.resolve(JSObject().put("language", l).put("status", if (p.status == "completed" && !models.hasLanguage(l)) "failed" else p.status))
                }
            }
        }
    }

    /** Installed Indian voices of a language, offline first, best quality first. */
    private fun indianVoices(engine: TextToSpeech, language: String): List<android.speech.tts.Voice> = try {
        val lang = localeOf(language).language
        engine.voices.orEmpty().filter { v -> v.locale.language == lang && v.locale.country == "IN" && !v.features.orEmpty().contains(TextToSpeech.Engine.KEY_FEATURE_NOT_INSTALLED) }
            .sortedWith(compareBy<android.speech.tts.Voice>({ it.isNetworkConnectionRequired }, { -it.quality }, { it.name }))
    } catch (_: Exception) { emptyList() }

    private fun ttsPrefs() = context.getSharedPreferences("svara.tts", android.content.Context.MODE_PRIVATE)
    private fun preferredVoice(language: String): String? = ttsPrefs().getString("voice.$language", null)

    /** The Indian voices this phone has for a language (Settings lets the owner pick one, e.g. a man's or a woman's). */
    @PluginMethod fun listVoices(call: PluginCall) {
        withTts(call) { c ->
            val engine = tts ?: run { c.resolve(JSObject().put("voices", JSArray())); return@withTts }
            val language = c.getString("language", "en") ?: "en"
            ensureLanguage(engine, language, c) { listVoices(it) } ?: return@withTts
            val list = JSArray()
            indianVoices(engine, language).forEach { v ->
                val n = v.name.lowercase()
                list.put(JSObject().put("name", v.name).put("offline", !v.isNetworkConnectionRequired).put("quality", v.quality)
                    .put("gender", when { n.contains("female") || n.contains("#female") -> "female"; n.contains("male") -> "male"; else -> "" }))
            }
            c.resolve(JSObject().put("voices", list).put("selected", preferredVoice(language) ?: ""))
        }
    }

    /** Remembers the chosen voice for a language (also used by "Hey Svara" → "Yes?" when the app is closed). */
    @PluginMethod fun setVoice(call: PluginCall) {
        val language = call.getString("language", "en") ?: "en"
        val voice = call.getString("voice") ?: ""
        ttsPrefs().edit().apply { if (voice.isBlank()) remove("voice.$language") else putString("voice.$language", voice.take(120)) }.apply()
        call.resolve()
    }

    @PluginMethod fun voiceAvailable(call: PluginCall) {
        withTts(call) { c ->
            val engine = tts ?: run { c.resolve(JSObject().put("available", false).put("installable", false)); return@withTts }
            val language = c.getString("language", "en") ?: "en"
            val here = engine.isLanguageAvailable(localeOf(language)) >= TextToSpeech.LANG_AVAILABLE
            c.resolve(JSObject().put("available", here || language == "en").put("installable", hasGoogleTts(engine) || !here))
        }
    }

    /** Opens the voice-data installer (Google TTS when present) so the user can download Telugu/Hindi voices. */
    @PluginMethod fun installVoice(call: PluginCall) {
        val intent = Intent(TextToSpeech.Engine.ACTION_INSTALL_TTS_DATA).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        val google = Intent(intent).setPackage(GOOGLE_TTS)
        val target = if (google.resolveActivity(context.packageManager) != null) google else intent
        val opened = try { context.startActivity(target); true } catch (_: Exception) { false }
        call.resolve(JSObject().put("opened", opened))
    }

    // ───────────────────────── capture core ─────────────────────────

    private class Outcome(val text: String, val vector: FloatArray?, val frames: Int, val speechMs: Int, val alternatives: List<Pair<String, String>> = emptyList(),
                          val confidence: Double = 0.0, val altConfidence: Map<String, Double> = emptyMap())
    /** Running mean of Vosk's per-word confidence: tells which language model really understood the speech. */
    private class Conf { var sum = 0.0; var n = 0; fun mean() = if (n == 0) 0.0 else sum / n }

    private fun lowMemory(): Boolean {
        val am = context.getSystemService(android.app.ActivityManager::class.java) ?: return true
        val info = android.app.ActivityManager.MemoryInfo().also { am.getMemoryInfo(it) }
        return am.isLowRamDevice || info.totalMem < 3L * 1024 * 1024 * 1024
    }

    private fun beginCapture(call: PluginCall): Int {
        cancelCapture()
        tts?.stop()
        activeCall = call
        return generation
    }

    private fun cancelCapture() {
        generation++
        main.post {
            val l = onDevice ?: return@post
            onDevice = null; l.stop(); WakeState.resume(IN_USE)
            onDeviceCall?.let { c -> onDeviceCall = null; finishCall(c) { it.resolve(JSObject().put("text", "").put("cancelled", true)) } }
        }
        try { recorder?.stop() } catch (_: Exception) { /* not recording */ }
    }

    private fun finishCall(call: PluginCall, block: (PluginCall) -> Unit) {
        main.post {
            if (activeCall === call) activeCall = null
            block(call)
        }
    }

    /**
     * Listening with Android's on-device recogniser. If it can't (language not on the phone, busy, any error) the
     * same request continues with Vosk + noise filter, so the person never has to repeat themselves.
     */
    private fun startOnDevice(call: PluginCall, language: String, waitMs: Int, maxMs: Int, also: List<String>, cloud: Boolean = false) {
        val token = beginCapture(call)
        worker.execute {
            WakeState.pause(IN_USE)
            if (AudioOptions.read(context).tones) Tones.start("phone")
            main.post {
                if (token != generation) { WakeState.resume(IN_USE); return@post }
                val l = OnDeviceListener(context); onDevice = l; onDeviceCall = call
                l.start(language, waitMs, cloud = cloud, cb = object : OnDeviceListener.Callback {
                    override fun level(level: Double, speaking: Boolean) { notifyListeners("level", JSObject().put("level", level).put("speaking", speaking)) }
                    override fun partial(text: String) { notifyListeners("partial", JSObject().put("text", text)) }
                    override fun done(result: OnDeviceListener.Result?) {
                        if (onDevice === l) { onDevice = null; onDeviceCall = null }
                        WakeState.resume(IN_USE)
                        notifyListeners("level", JSObject().put("level", 0.0).put("speaking", false))
                        if (token != generation) { finishCall(call) { it.resolve(JSObject().put("text", "").put("cancelled", true)) }; return }
                        val speaker = JSObject().put("checked", false).put("matched", false).put("reason", "unsupported")
                        val alts = com.getcapacitor.JSArray()
                        result?.alternatives?.forEach { alts.put(JSObject().put("language", language).put("text", it).put("confidence", 0.0)) }
                        finishCall(call) { it.resolve(JSObject().put("text", result?.text ?: "").put("confidence", result?.confidence ?: 0.0)
                            .put("speechMs", 0).put("speaker", speaker).put("alternatives", alts).put("engine", "ondevice").put("route", "phone")) }
                    }
                    override fun failed(code: String) {
                        if (onDevice === l) { onDevice = null; onDeviceCall = null }
                        if (token != generation) { WakeState.resume(IN_USE); finishCall(call) { it.resolve(JSObject().put("text", "").put("cancelled", true)) }; return }
                        // Same call, now with Vosk (the pause on wake listening carries over).
                        worker.execute {
                            try {
                                val outcome = try { captureInner(language, withSpeaker = false, maxMs = maxMs, token = token, also = also, waitMs = waitMs) } finally { WakeState.resume(IN_USE) }
                                if (outcome == null) { finishCall(call) { it.resolve(JSObject().put("text", "").put("cancelled", true)) }; return@execute }
                                val alternatives = com.getcapacitor.JSArray()
                                for ((lang, text) in outcome.alternatives) if (text.isNotBlank()) alternatives.put(JSObject().put("language", lang).put("text", text).put("confidence", outcome.altConfidence[lang] ?: 0.0))
                                finishCall(call) { it.resolve(JSObject().put("text", outcome.text).put("confidence", outcome.confidence).put("speechMs", outcome.speechMs)
                                    .put("speaker", JSObject().put("checked", false).put("matched", false).put("reason", "unsupported")).put("alternatives", alternatives).put("engine", "vosk").put("route", lastRoute).put("fallback", code)) }
                            } catch (e: Exception) { finishCall(call) { it.reject(e.message ?: "Voice capture failed", errorCode(e)) } }
                        }
                    }
                })
            }
        }
    }

    private fun loadPeople(userKey: String): List<People.Person> =
        try { store.loadSealed(userKey, PEOPLE_BLOB)?.let(People::decode) ?: emptyList() } catch (_: Exception) { emptyList() }
    private fun savePeople(userKey: String, people: List<People.Person>) {
        if (people.isEmpty()) store.deleteSealed(userKey, PEOPLE_BLOB) else store.saveSealed(userKey, PEOPLE_BLOB, People.encode(people))
    }

    /** Names of the people Svara knows by voice (never their voice numbers). */
    @PluginMethod fun listPeople(call: PluginCall) {
        val userKey = userKeyOrReject(call) ?: return
        val arr = com.getcapacitor.JSArray()
        loadPeople(userKey).forEach { arr.put(JSObject().put("id", it.id).put("name", it.name).put("createdAt", it.createdAt)) }
        call.resolve(JSObject().put("people", arr).put("available", models.hasSpeakerModel()))
    }

    @PluginMethod fun deletePerson(call: PluginCall) {
        val userKey = userKeyOrReject(call) ?: return
        val id = call.getString("id") ?: run { call.reject("id required", "INVALID_ID"); return }
        savePeople(userKey, loadPeople(userKey).filterNot { it.id == id })
        call.resolve(JSObject().put("deleted", true))
    }

    /** Listening settings (shared with the "Hey Svara" service) and what this phone can do. */
    @PluginMethod fun getAudioOptions(call: PluginCall) {
        val o = AudioOptions.read(context)
        val am = context.getSystemService(Context.AUDIO_SERVICE) as android.media.AudioManager
        val headset = try { am.getDevices(android.media.AudioManager.GET_DEVICES_INPUTS).firstOrNull { it.type in HEADSET_TYPES }?.productName?.toString() } catch (_: Exception) { null }
        call.resolve(JSObject().put("denoise", o.denoise).put("headsetMic", o.headsetMic).put("wakeHeadset", o.wakeHeadset)
            .put("engine", o.engine).put("tones", o.tones).put("wakeDenoise", o.wakeDenoise)
            .put("denoiseAvailable", RnNoise.available).put("onDeviceAvailable", OnDeviceListener.available(context))
            .put("headset", headset ?: "").put("lastRoute", lastRoute))
    }

    @PluginMethod fun setAudioOptions(call: PluginCall) {
        AudioOptions.write(context, call.getBoolean("denoise"), call.getBoolean("headsetMic"), call.getBoolean("wakeHeadset"), call.getString("engine"), call.getBoolean("tones"))
        // A running "Hey Svara" picks up the headset choice on its next microphone open.
        getAudioOptions(call)
    }

    /** Returns null when cancelled. Runs on [worker]. */
    private fun capture(language: String, withSpeaker: Boolean, maxMs: Int, token: Int, also: List<String> = emptyList(), waitMs: Int = 7_000): Outcome? {
        WakeState.pause(IN_USE)
        try { return captureInner(language, withSpeaker, maxMs, token, also, waitMs) } finally { WakeState.resume(IN_USE) }
    }

    private fun captureInner(language: String, withSpeaker: Boolean, maxMs: Int, token: Int, also: List<String> = emptyList(), waitMs: Int = 7_000): Outcome? {
        val model = models.acquire(language)
        val spk = if (withSpeaker) models.speakerModel() else null
        val rec = if (spk != null) Recognizer(model, SpeechEndpointer.SAMPLE_RATE.toFloat(), spk) else Recognizer(model, SpeechEndpointer.SAMPLE_RATE.toFloat())
        try { rec.setWords(true) } catch (_: Throwable) {}
        val mainConf = Conf()
        // Same audio, other languages (no speaker model: Voice ID is decided on the main recogniser).
        val extra = also.mapNotNull { l -> try { Triple(l, Recognizer(models.acquire(l), SpeechEndpointer.SAMPLE_RATE.toFloat()).also { r -> try { r.setWords(true) } catch (_: Throwable) {} }, mutableListOf<String>()) } catch (_: Exception) { models.release(l); null } }
        val extraConf = extra.associate { it.first to Conf() }
        var mic: MicStream? = null
        try {
            mic = MicStream.open(context, MicStream.Purpose.COMMAND) ?: throw IllegalStateException("MIC_BUSY")
            if (token != generation) return null
            recorder = mic.record
            lastRoute = mic.route
            // A short tone says "speak now" (a helmet or traffic hides the screen); its echo is skipped below.
            val toneMs = if (AudioOptions.read(context).tones) Tones.start(mic.route) else 0
            // A pause of up to 1.5 s between words is still the same sentence (slow or careful speakers).
            val endpointer = SpeechEndpointer(maxMs = maxMs, noSpeechMs = waitMs, endSilenceMs = 1_500, minSpeechRms = 80.0)
            var skip = toneMs / 20
            val frame = ShortArray(SpeechEndpointer.FRAME_SAMPLES)
            val bytes = ByteArray(SpeechEndpointer.FRAME_SAMPLES * 2)
            val texts = mutableListOf<String>()
            val vectors = mutableListOf<Pair<FloatArray, Int>>()
            var lastLevel = 0L; var lastPartial = 0L
            while (token == generation) {
                if (!mic.read(frame) { token == generation }) return null
                if (skip > 0) { skip--; continue }
                val step = endpointer.process(frame)
                for (out in step.output) {
                    SpeechEndpointer.toBytes(out, bytes)
                    if (rec.acceptWaveForm(bytes, out.size * 2)) collect(rec.result, texts, vectors, mainConf)
                    for ((l, r, t) in extra) if (r.acceptWaveForm(bytes, out.size * 2)) collectText(r.result, t, extraConf[l])
                }
                val now = SystemClock.elapsedRealtime()
                if (now - lastLevel >= 66) {
                    lastLevel = now
                    notifyListeners("level", JSObject().put("level", (step.rms / 4000.0).coerceIn(0.0, 1.0)).put("speaking", step.speaking))
                }
                if (endpointer.state == SpeechEndpointer.State.SPEECH && now - lastPartial >= 300) {
                    lastPartial = now
                    val partial = try { JSONObject(rec.partialResult).optString("partial") } catch (_: Exception) { "" }
                    if (partial.isNotBlank()) notifyListeners("partial", JSObject().put("text", (texts + partial).joinToString(" ")))
                }
                if (step.end != SpeechEndpointer.End.NONE) break
            }
            if (token != generation) return null
            AudioOptions.noteNoise(context, endpointer.noiseFloor)
            collect(rec.finalResult, texts, vectors, mainConf)
            for ((l, r, t) in extra) collectText(r.finalResult, t, extraConf[l])
            val vector = VoiceprintMath.weightedMean(vectors)
            return Outcome(texts.joinToString(" ").trim(), vector, vectors.sumOf { it.second }, endpointer.speechMs,
                extra.map { (l, _, t) -> l to t.joinToString(" ").trim() }, mainConf.mean(), extraConf.mapValues { it.value.mean() })
        } finally {
            if (recorder === mic?.record) recorder = null
            mic?.close()
            rec.close()
            models.release(language)
            for ((l, r, _) in extra) { r.close(); models.release(l) }
            notifyListeners("level", JSObject().put("level", 0.0).put("speaking", false))
        }
    }

    private fun collectText(json: String?, texts: MutableList<String>, conf: Conf? = null) {
        if (json.isNullOrBlank()) return
        try { val o = JSONObject(json); o.optString("text").trim().takeIf { it.isNotEmpty() }?.let(texts::add); addConf(o, conf) } catch (_: Exception) {}
    }

    private fun addConf(o: JSONObject, conf: Conf?) {
        val words = o.optJSONArray("result") ?: return
        for (i in 0 until words.length()) words.optJSONObject(i)?.let { w -> conf?.let { it.sum += w.optDouble("conf", 0.0); it.n++ } }
    }

    private fun collect(json: String?, texts: MutableList<String>, vectors: MutableList<Pair<FloatArray, Int>>, conf: Conf? = null) {
        if (json.isNullOrBlank()) return
        val o = try { JSONObject(json) } catch (_: Exception) { return }
        o.optString("text").trim().takeIf { it.isNotEmpty() }?.let(texts::add)
        addConf(o, conf)
        val spk = o.optJSONArray("spk") ?: return
        val frames = o.optInt("spk_frames", 0)
        if (spk.length() == 0 || frames <= 0) return
        vectors.add(FloatArray(spk.length()) { spk.getDouble(it).toFloat() } to frames)
    }

    // ───────────────────────── helpers ─────────────────────────

    private fun withMicrophone(call: PluginCall, block: (PluginCall) -> Unit) {
        if (getPermissionState("microphone") == PermissionState.GRANTED) block(call)
        else requestPermissionForAlias("microphone", call, "microphonePermission")
    }

    @PermissionCallback fun microphonePermission(call: PluginCall) {
        if (getPermissionState("microphone") != PermissionState.GRANTED) { call.reject("Microphone permission denied", "MICROPHONE_DENIED"); return }
        when (call.methodName) {
            "listen" -> startListen(call)
            "recordEnrollmentSample" -> recordEnrollmentSample(call)
            "recordWakeSample" -> recordWakeSample(call)
            "startWake" -> startWake(call)
            else -> call.reject("Unexpected permission request", "INTERNAL")
        }
    }

    private fun userKeyOrReject(call: PluginCall): String? {
        val k = call.getString("userKey")
        if (k == null || !VoiceprintStore.USER_KEY.matches(k)) { call.reject("A valid userKey is required", "INVALID_USER_KEY"); return null }
        return k
    }

    private fun languageOrReject(call: PluginCall): String? {
        val l = call.getString("language", "en") ?: "en"
        if (l !in VoiceModels.LANGS) { call.reject("Unsupported language $l", "UNSUPPORTED_LANGUAGE"); return null }
        if (!models.hasLanguage(l)) { call.reject("Voice pack for $l is not installed", "LANGUAGE_MODEL_MISSING"); return null }
        return l
    }

    private fun errorCode(e: Exception): String = when {
        e.message?.startsWith("MIC_") == true -> e.message!!.substringBefore(':')
        e.message?.startsWith("MODEL_") == true -> "MODEL_UNAVAILABLE"
        else -> "CAPTURE_FAILED"
    }

    private fun round(v: Double) = Math.round(v * 1000) / 1000.0

    override fun handleOnDestroy() {
        cancelCapture()
        enrollment = null; wakeEnrollment = null
        WakeState.sink = null; WakeState.appVisible = false
        synchronized(ttsLock) { tts?.shutdown(); tts = null; ttsReady = false; pendingTts.clear() }
        // The wake service may still be using a model; only unused ones are freed.
        worker.execute { models.releaseIdle(keepSpeaker = WakeState.running) }
        worker.shutdown()
    }

    // ───────────────────────── "Hey Svara" (background wake word) ─────────────────────────

    private class WakeEnrollment(val userKey: String, val language: String, val templates: MutableList<WakeMatcher.Template> = mutableListOf(),
                                 /** One entry per take (null when the take was too short for a speaker vector), aligned with [templates]. */
                                 val speaker: MutableList<FloatArray?> = mutableListOf())
    @Volatile private var wakeEnrollment: WakeEnrollment? = null

    @PluginMethod fun startWakeEnrollment(call: PluginCall) {
        val userKey = userKeyOrReject(call) ?: return
        val language = languageOrReject(call) ?: return
        wakeEnrollment = WakeEnrollment(userKey, language)
        call.resolve(JSObject().put("required", WAKE_SAMPLES).put("collected", 0))
    }

    /** Records one "Hey Svara" with the same pipeline the service listens with. */
    @PluginMethod fun recordWakeSample(call: PluginCall) = withMicrophone(call) { c ->
        val session = wakeEnrollment ?: run { c.reject("Call startWakeEnrollment first", "NO_ENROLLMENT"); return@withMicrophone }
        val token = beginCapture(c)
        worker.execute {
            val result = JSObject()
            try {
                val window = captureWakePhrase(token)
                val reply = { reason: String? ->
                    result.put("accepted", reason == null).put("collected", session.templates.size).put("required", WAKE_SAMPLES)
                    if (reason != null) result.put("reason", reason)
                    finishCall(c) { it.resolve(result) }
                }
                if (window == null || wakeEnrollment !== session) { reply("cancelled"); return@execute }
                if (window.isEmpty()) { reply("no_speech"); return@execute }
                val t = WakeMatcher.prepare(window) ?: run { reply("no_speech"); return@execute }
                when {
                    t.frames < 30 -> reply("too_short")
                    t.frames > 220 -> reply("too_long")
                    else -> {
                        val spk = if (store.exists(session.userKey)) try { SpeakerVector.of(models, session.language, window) } catch (_: Exception) { null } else null
                        synchronized(session) {
                            if (session.templates.size < MAX_WAKE_TAKES) { session.templates += t; session.speaker += spk?.takeIf { it.frames >= 60 }?.vector }
                        }
                        reply(null)
                    }
                }
            } catch (e: Exception) {
                finishCall(c) { it.reject(e.message ?: "Voice capture failed", errorCode(e)) }
            }
        }
    }

    @PluginMethod fun finishWakeEnrollment(call: PluginCall) {
        val session = wakeEnrollment ?: run { call.reject("Call startWakeEnrollment first", "NO_ENROLLMENT"); return }
        worker.execute {
            val templates = synchronized(session) { session.templates.toList() }
            if (templates.size < WAKE_SAMPLES) { main.post { call.resolve(JSObject().put("enrolled", false).put("reason", "more_samples").put("collected", templates.size).put("required", WAKE_SAMPLES)) }; return@execute }
            // Keep the takes that agree; an odd take just means "say it once more", never a failed setup.
            // Three takes that sound alike enough are always accepted (relaxed if needed): the live recogniser backs up
            // the templates (WakeDecision), so setup never asks again for no visible reason.
            val pick = WakeMatcher.select(templates, WAKE_SAMPLES, finalTake = true)
            if (pick == null) {
                val restart = templates.size >= MAX_WAKE_TAKES
                if (restart) synchronized(session) { session.templates.clear(); session.speaker.clear() }
                val collected = synchronized(session) { session.templates.size }
                main.post { call.resolve(JSObject().put("enrolled", false).put("reason", if (restart) "restart" else "one_more").put("collected", collected).put("required", if (restart) WAKE_SAMPLES else collected + 1)) }
                return@execute
            }
            val chosen = pick.indices.map { templates[it] }
            val chosenSpeaker = synchronized(session) { pick.indices.mapNotNull { session.speaker.getOrNull(it) } }
            // Voice ID on the short phrase: a little below how the owner's own phrases scored, never above the Voice ID threshold.
            val vp = store.load(session.userKey)
            val sims = vp?.let { p -> chosenSpeaker.map { VoiceprintMath.cosine(p.centroid, it) } }.orEmpty()
            val spkThreshold = if (vp != null && sims.isNotEmpty()) (sims.min() - 0.05).coerceIn(0.25, vp.threshold) else (vp?.threshold ?: 0.0)
            try {
                store.saveSealed(session.userKey, SvaraWakeService.WAKE_BLOB, WakeMatcher.encode(
                    WakeMatcher.Profile(chosen, pick.threshold, spkThreshold, session.language, System.currentTimeMillis())))
                AudioOptions.setWakeDenoise(context, setupDenoised)
                if (wakeEnrollment === session) wakeEnrollment = null
                val quality = (1.0 - pick.maxDistance / WakeMatcher.RELAXED_DISTANCE).coerceIn(0.0, 1.0)
                main.post { call.resolve(JSObject().put("enrolled", true).put("quality", round(quality)).put("relaxed", pick.relaxed)) }
            } catch (e: Exception) {
                main.post { call.reject(e.message ?: "Could not save", "PROFILE_SAVE_FAILED") }
            }
        }
    }

    @PluginMethod fun cancelWakeEnrollment(call: PluginCall) { wakeEnrollment = null; cancelCapture(); call.resolve() }

    @PluginMethod fun deleteWakeProfile(call: PluginCall) {
        val userKey = userKeyOrReject(call) ?: return
        if (WakeState.config(context)?.userKey == userKey) stopWakeService()
        worker.execute { val deleted = store.deleteSealed(userKey, SvaraWakeService.WAKE_BLOB); main.post { call.resolve(JSObject().put("deleted", deleted)) } }
    }

    /** Must be called while the app is in front (Android only lets a visible app start the microphone service). */
    /**
     * The "Hey Svara" card over other apps while the app answers in the background: show/update it (title such as
     * "Listening…", what was heard, the answer) or hide it. Ignored without "Display over other apps".
     */
    @PluginMethod fun wakePopup(call: PluginCall) {
        if (call.getBoolean("show", false) == true) WakePopup.show(context, call.getString("title") ?: "Svara", call.getString("text"), call.getString("state") ?: "idle", call.getString("heard"))
        else WakePopup.hide()
        call.resolve()
    }

    /** Puts the media volume back where it was before "Hey Svara" raised it (unless the user changed it since). */
    @PluginMethod fun restoreVolume(call: PluginCall) { VolumeBoost.restore(context); call.resolve() }

    /** The app asked to raise volume for an answer (wake from the app's own screen, where the service didn't). */
    @PluginMethod fun boostVolume(call: PluginCall) { VolumeBoost.raise(context, call.getBoolean("noisy", false) == true); call.resolve() }

    @PluginMethod fun startWake(call: PluginCall) {
        if (Build.VERSION.SDK_INT < 26) { call.reject("Needs Android 8 or newer", "UNSUPPORTED_ANDROID"); return }
        if (getPermissionState("microphone") != PermissionState.GRANTED) { requestPermissionForAlias("microphone", call, "microphonePermission"); return }
        // The listening notification is how the user sees and stops it; ask once on Android 13+ (it still runs if declined).
        if (Build.VERSION.SDK_INT >= 33 && getPermissionState("notifications") == PermissionState.PROMPT && call.getBoolean("askedNotifications", false) != true) {
            call.data.put("askedNotifications", true)
            requestPermissionForAlias("notifications", call, "notificationsPermission"); return
        }
        val userKey = userKeyOrReject(call) ?: return
        val language = languageOrReject(call) ?: return
        val sensitivity = (call.getString("sensitivity", "normal") ?: "normal").takeIf { it in setOf("low", "normal", "high") } ?: "normal"
        // No recording needed on most phones: anyone's "Hey Svara" is checked by the phone's on-device recogniser.
        // Without one (older Android, no Speech Services) the owner records "Hey Svara" 3 times first.
        if (!store.hasSealed(userKey, SvaraWakeService.WAKE_BLOB) && !SvaraWakeService.anyoneSupported(context)) { call.reject("Record “Hey Svara” 3 times first", SvaraWakeService.SETUP_NEEDED); return }
        // Where "Hey Svara" questions are answered while the app is closed (Svara's answer server; https only).
        BackgroundAssistant.saveAskUrl(context, call.getString("askUrl"))
        val intent = Intent(context, SvaraWakeService::class.java).putExtra("userKey", userKey).putExtra("language", language)
            .putExtra("sensitivity", sensitivity).putExtra("requireVoiceId", call.getBoolean("requireVoiceId", true) != false)
            .putExtra("pauseScreenOff", call.getBoolean("pauseScreenOff", true) != false)
        try { context.startForegroundService(intent) } catch (e: Exception) { call.reject("Android did not allow listening to start", "START_NOT_ALLOWED"); return }
        call.resolve(wakeStatus(userKey))
    }

    @PermissionCallback fun notificationsPermission(call: PluginCall) = startWake(call)

    @PluginMethod fun stopWake(call: PluginCall) { stopWakeService(); call.resolve(wakeStatus(call.getString("userKey"))) }

    private fun stopWakeService() {
        WakeState.saveConfig(context, null)
        context.stopService(Intent(context, SvaraWakeService::class.java))
    }

    @PluginMethod fun getWakeStatus(call: PluginCall) = call.resolve(wakeStatus(call.getString("userKey")))

    private fun wakeStatus(userKey: String?): JSObject {
        val cfg = WakeState.config(context)
        val power = context.getSystemService(Context.POWER_SERVICE) as PowerManager
        return JSObject()
            .put("supported", Build.VERSION.SDK_INT >= 26)
            .put("platform", "android")
            .put("setUp", userKey != null && VoiceprintStore.USER_KEY.matches(userKey) && store.hasSealed(userKey, SvaraWakeService.WAKE_BLOB))
            .put("enabled", cfg != null && (userKey == null || cfg.userKey == userKey))
            .put("running", WakeState.running)
            .put("anyone", SvaraWakeService.anyoneSupported(context))
            .put("status", WakeState.status)
            .put("error", WakeState.error ?: "")
            .put("openOverApps", Build.VERSION.SDK_INT < 23 || Settings.canDrawOverlays(context))
            .put("batteryUnrestricted", power.isIgnoringBatteryOptimizations(context.packageName))
            .put("notifications", (context.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager).areNotificationsEnabled())
    }

    /** Was the app just opened by "Hey Svara"? Returns true once. */
    @PluginMethod fun consumeWakeLaunch(call: PluginCall) {
        // Only a wake sent seconds ago counts (never an old one: Recents, a blocked open, the app opened by hand).
        val fromIntent = WakeState.freshIntent(activity?.intent) && activity?.intent?.getBooleanExtra(WakeState.EXTRA_WAKE, false) == true
        activity?.intent?.removeExtra(WakeState.EXTRA_WAKE)
        val fresh = WakeState.pendingFresh()
        val woke = (WakeState.pendingLaunchWake && fresh) || fromIntent
        WakeState.pendingLaunchWake = false
        val person = WakeState.pendingPerson; WakeState.pendingPerson = null
        activity?.intent?.removeExtra(BackgroundAssistant.EXTRA_COMMAND)
        val command = WakeState.pendingCommand?.takeIf { fresh }; WakeState.pendingCommand = null
        call.resolve(JSObject().put("woke", woke || command != null).put("person", person ?: "").put("command", command ?: ""))
    }

    /**
     * Device owner check — fingerprint/face, or the phone's own PIN/pattern/password — used when Voice ID can't decide.
     * Svara never sees the biometric or the PIN; Android only reports success. Not secured phone → "not_secure".
     */
    @PluginMethod fun authenticate(call: PluginCall) {
        val reason = (call.getString("reason") ?: "").trim().take(120).ifEmpty { "Confirm it’s you" }
        val km = context.getSystemService(KeyguardManager::class.java)
        if (km == null || !km.isDeviceSecure) { call.resolve(JSObject().put("authenticated", false).put("reason", "not_secure")); return }
        val act = activity ?: run { call.resolve(JSObject().put("authenticated", false).put("reason", "unavailable")); return }
        if (Build.VERSION.SDK_INT >= 29) {
            main.post {
                val builder = BiometricPrompt.Builder(act).setTitle("Svara").setSubtitle(reason)
                if (Build.VERSION.SDK_INT >= 30) builder.setAllowedAuthenticators(BiometricManager.Authenticators.BIOMETRIC_WEAK or BiometricManager.Authenticators.DEVICE_CREDENTIAL)
                else @Suppress("DEPRECATION") builder.setDeviceCredentialAllowed(true)
                var settled = false
                val settle = { ok: Boolean, why: String? ->
                    if (!settled) { settled = true; call.resolve(JSObject().put("authenticated", ok).also { if (why != null) it.put("reason", why) }) }
                }
                try {
                    builder.build().authenticate(CancellationSignal(), context.mainExecutor, object : BiometricPrompt.AuthenticationCallback() {
                        override fun onAuthenticationSucceeded(result: BiometricPrompt.AuthenticationResult?) = settle(true, null)
                        override fun onAuthenticationError(errorCode: Int, errString: CharSequence?) = settle(false,
                            if (errorCode == BiometricPrompt.BIOMETRIC_ERROR_USER_CANCELED || errorCode == BiometricPrompt.BIOMETRIC_ERROR_CANCELED) "cancelled" else "error")
                        // A finger that doesn't match keeps the prompt open for another try: nothing to report yet.
                    })
                } catch (_: Exception) { settle(false, "error") }
            }
        } else {
            @Suppress("DEPRECATION")
            val intent = km.createConfirmDeviceCredentialIntent("Svara", reason)
                ?: run { call.resolve(JSObject().put("authenticated", false).put("reason", "not_secure")); return }
            startActivityForResult(call, intent, "deviceCredentialResult")
        }
    }

    @ActivityCallback private fun deviceCredentialResult(call: PluginCall?, result: ActivityResult) {
        val ok = result.resultCode == Activity.RESULT_OK
        call?.resolve(JSObject().put("authenticated", ok).also { if (!ok) it.put("reason", "cancelled") })
    }

    /** Opens the Android screen for: overlay ("open instantly"), battery (don't restrict) or notifications. */
    @PluginMethod fun openWakeSettings(call: PluginCall) {
        val pkg = Uri.parse("package:" + context.packageName)
        val intent = when (call.getString("panel")) {
            "overlay" -> Intent(Settings.ACTION_MANAGE_OVERLAY_PERMISSION, pkg)
            "battery" -> Intent(Settings.ACTION_IGNORE_BATTERY_OPTIMIZATION_SETTINGS)
            "microphone" -> Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, pkg)
            // Only the "Listening for Hey Svara" notification: turning it off hides it; listening goes on (Android 13+).
            "listeningNotice" -> if (Build.VERSION.SDK_INT >= 26) Intent(Settings.ACTION_CHANNEL_NOTIFICATION_SETTINGS).putExtra(Settings.EXTRA_APP_PACKAGE, context.packageName).putExtra(Settings.EXTRA_CHANNEL_ID, SvaraWakeService.CHANNEL_LISTENING) else Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, pkg)
            "notifications" -> if (Build.VERSION.SDK_INT >= 26) Intent(Settings.ACTION_APP_NOTIFICATION_SETTINGS).putExtra(Settings.EXTRA_APP_PACKAGE, context.packageName) else Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, pkg)
            else -> { call.reject("Unknown settings panel", "INVALID_PANEL"); return }
        }.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        try { context.startActivity(intent); call.resolve(JSObject().put("opened", true)) }
        catch (_: Exception) {
            try { context.startActivity(Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, pkg).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)); call.resolve(JSObject().put("opened", true)) }
            catch (_: Exception) { call.resolve(JSObject().put("opened", false)) }
        }
    }

    /** One utterance through [WakeSegmenter]: null = cancelled, empty = nothing said within 6 s. */
    private fun captureWakePhrase(token: Int): ShortArray? {
        WakeState.pause(IN_USE)
        var mic: MicStream? = null
        try {
            mic = MicStream.open(context, MicStream.Purpose.SETUP) ?: throw IllegalStateException("MIC_BUSY")
            if (token != generation) return null
            recorder = mic.record
            setupDenoised = mic.denoised
            // No rescans: setup takes the whole phrase once the speaker pauses.
            val seg = WakeSegmenter(maxSpeechMs = 2_600, rescanMs = Int.MAX_VALUE)
            val frame = ShortArray(WakeSegmenter.FRAME_SAMPLES)
            val started = SystemClock.elapsedRealtime(); var lastLevel = 0L
            while (token == generation) {
                if (!mic.read(frame) { token == generation }) return null
                seg.feed(frame)?.let { return it }
                val now = SystemClock.elapsedRealtime()
                if (now - lastLevel >= 66) { lastLevel = now; notifyListeners("level", JSObject().put("level", (WakeSegmenter.rms(frame) / 4000.0).coerceIn(0.0, 1.0)).put("speaking", seg.speaking)) }
                if (!seg.speaking && now - started > 6_000) return ShortArray(0)
                if (now - started > 10_000) return ShortArray(0)
            }
            return null
        } finally {
            if (recorder === mic?.record) recorder = null
            mic?.close()
            notifyListeners("level", JSObject().put("level", 0.0).put("speaking", false))
            WakeState.resume(IN_USE)
        }
    }

    companion object {
        private const val IN_USE = "in_use"
        /** Google Speech Services: ships offline Telugu/Hindi/Indian-English voices. */
        const val GOOGLE_TTS = "com.google.android.tts"
        const val WAKE_SAMPLES = 3
        private val HEADSET_TYPES = setOf(android.media.AudioDeviceInfo.TYPE_WIRED_HEADSET, android.media.AudioDeviceInfo.TYPE_USB_HEADSET, android.media.AudioDeviceInfo.TYPE_BLUETOOTH_SCO, 26 /* TYPE_BLE_HEADSET */)
        /** Takes allowed before the most similar ones are accepted anyway (see WakeMatcher.select). */
        const val MAX_WAKE_TAKES = 6
        const val REQUIRED_SAMPLES = 5
        /** "This is Ananth": three short sentences are enough to tell family members apart. */
        const val PERSON_SAMPLES = 3
        const val MIN_PERSON_FRAMES = 80
        const val PEOPLE_BLOB = "people"
        private const val MAX_SAMPLES = 8
        /** Vosk speaker frames are 10 ms. ~1 s of voiced speech for a decision, ~1.5 s per enrollment sample. */
        const val MIN_VERIFY_FRAMES = 100
        const val MIN_ENROLL_FRAMES = 150
    }
}
