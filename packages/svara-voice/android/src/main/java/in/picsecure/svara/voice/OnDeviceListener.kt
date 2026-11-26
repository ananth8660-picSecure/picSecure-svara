package `in`.picsecure.svara.voice

import android.content.Context
import android.content.Intent
import android.os.Build
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.speech.RecognitionListener
import android.speech.RecognizerIntent
import android.speech.SpeechRecognizer
import java.util.concurrent.ConcurrentHashMap

/**
 * Android's own on-device speech recogniser (Android 12+, "Speech Services by Google"): strong in traffic and wind,
 * runs on the phone (createOnDeviceSpeechRecognizer never sends audio to a server). Used for commands when available
 * and Voice ID isn't required for the command (it owns the microphone, so Svara can't check the voice); otherwise,
 * or if the language isn't on the phone, Svara listens with Vosk + the noise filter.
 * All calls on the main thread.
 */
class OnDeviceListener(private val context: Context) {
    data class Result(val text: String, val alternatives: List<String>, val confidence: Double)
    interface Callback {
        fun level(level: Double, speaking: Boolean)
        fun partial(text: String)
        fun done(result: Result?)            // null = nothing said
        fun failed(code: String)             // fall back to Vosk
    }

    private var recognizer: SpeechRecognizer? = null
    private val main = Handler(Looper.getMainLooper())
    private var timers = Any()

    /**
     * [cloud] = when the phone has no on-device recogniser for this language, the phone's own speech service (e.g.
     * Google's, online) hears it instead — far more accurate than the small offline models for "open Poweramp",
     * "notifications unnaya". Used for requests after "Hey Svara".
     */
    fun start(language: String, waitMs: Int, cb: Callback, cloud: Boolean = false, busyRetry: Boolean = true) {
        val onDevice = usable(context, language)
        if (!onDevice && !(cloud && SpeechRecognizer.isRecognitionAvailable(context))) { cb.failed("ONDEVICE_UNAVAILABLE"); return }
        val r = try { if (onDevice) SpeechRecognizer.createOnDeviceSpeechRecognizer(context) else SpeechRecognizer.createSpeechRecognizer(context) } catch (_: Throwable) { cb.failed("ONDEVICE_UNAVAILABLE"); return }
        recognizer = r
        val tag = TAGS[language] ?: "en-IN"
        val intent = Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH)
            .putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM)
            .putExtra(RecognizerIntent.EXTRA_LANGUAGE, tag)
            .putExtra(RecognizerIntent.EXTRA_PARTIAL_RESULTS, true)
            .putExtra(RecognizerIntent.EXTRA_MAX_RESULTS, 5)
            .putExtra(RecognizerIntent.EXTRA_PREFER_OFFLINE, onDevice)
            .putExtra(RecognizerIntent.EXTRA_SPEECH_INPUT_COMPLETE_SILENCE_LENGTH_MILLIS, 1_500L)
            .putExtra(RecognizerIntent.EXTRA_SPEECH_INPUT_POSSIBLY_COMPLETE_SILENCE_LENGTH_MILLIS, 1_200L)
        var finished = false
        var ready = false
        var heard = ""                       // the last words shown while listening
        val token = Any().also { timers = it }
        fun end(block: () -> Unit) { if (finished) return; finished = true; main.removeCallbacksAndMessages(token); stop(); block() }
        // Never stuck on "Listening…": a recogniser that never starts is handed over (Svara's own listener / the phone's
        // speech service hears instead); one that never finishes gives the words it already heard, or silence.
        main.postAtTime({ if (!ready) end { cb.failed("ONDEVICE_HANG") } }, token, android.os.SystemClock.uptimeMillis() + START_LIMIT_MS)
        main.postAtTime({ end { cb.done(if (heard.isBlank()) null else Result(heard, emptyList(), 0.6)) } }, token,
            android.os.SystemClock.uptimeMillis() + waitMs.coerceIn(3_000, 12_000) + TALK_LIMIT_MS)
        r.setRecognitionListener(object : RecognitionListener {
            override fun onReadyForSpeech(params: Bundle?) { ready = true }
            override fun onBeginningOfSpeech() {}
            override fun onRmsChanged(rmsdB: Float) { ready = true; cb.level(((rmsdB + 2f) / 12f).toDouble().coerceIn(0.0, 1.0), rmsdB > 3f) }
            override fun onBufferReceived(buffer: ByteArray?) {}
            override fun onEndOfSpeech() {}
            override fun onEvent(eventType: Int, params: Bundle?) {}
            override fun onPartialResults(partial: Bundle?) {
                partial?.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION)?.firstOrNull()?.takeIf { it.isNotBlank() }?.let { heard = it; cb.partial(it) }
            }
            override fun onResults(results: Bundle?) {
                val texts = results?.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION).orEmpty().filter { it.isNotBlank() }
                val conf = results?.getFloatArray(SpeechRecognizer.CONFIDENCE_SCORES)
                end { cb.done(if (texts.isEmpty()) (if (heard.isBlank()) null else Result(heard, emptyList(), 0.6)) else Result(texts[0], texts.drop(1), conf?.firstOrNull()?.toDouble()?.takeIf { it >= 0 } ?: 0.8)) }
            }
            override fun onError(error: Int) {
                when (error) {
                    // The words already on screen are what was said ("no match" after them must not lose them).
                    SpeechRecognizer.ERROR_NO_MATCH, SpeechRecognizer.ERROR_SPEECH_TIMEOUT, SpeechRecognizer.ERROR_CLIENT ->
                        end { cb.done(if (heard.isBlank()) null else Result(heard, emptyList(), 0.6)) }
                    // The last recogniser is still closing: once more, a moment later.
                    SpeechRecognizer.ERROR_RECOGNIZER_BUSY -> if (busyRetry) { finished = true; main.removeCallbacksAndMessages(token); stop()
                        main.postDelayed({ start(language, waitMs, cb, cloud, busyRetry = false) }, 400) } else end { cb.failed("ONDEVICE_BUSY") }
                    else -> {
                        // 12/13: language not on this phone → remember, ask Android to download it, use Vosk meanwhile.
                        if (onDevice && (error == 12 || error == 13)) {
                            unsupported[language] = true; if (Build.VERSION.SDK_INT >= 33) try { r.triggerModelDownload(intent) } catch (_: Throwable) {}
                            // Not on this phone yet: the phone's speech service takes this same request.
                            if (cloud && SpeechRecognizer.isRecognitionAvailable(context)) { finished = true; main.removeCallbacksAndMessages(token); stop(); start(language, waitMs, cb, cloud); return }
                        }
                        end { cb.failed("ONDEVICE_$error") }
                    }
                }
            }
        })
        try { r.startListening(intent) } catch (_: Throwable) { end { cb.failed("ONDEVICE_START") } }
    }

    fun stop() {
        main.removeCallbacksAndMessages(timers)
        val r = recognizer ?: return
        recognizer = null
        try { r.cancel() } catch (_: Throwable) {}
        try { r.destroy() } catch (_: Throwable) {}
    }

    companion object {
        /** Android's recogniser must be ready by then, or Svara hands the request over. */
        const val START_LIMIT_MS = 4_000L
        /** Longest request after the first words may start (a long question fits). */
        const val TALK_LIMIT_MS = 15_000L
        private val TAGS = mapOf("en" to "en-IN", "te" to "te-IN", "hi" to "hi-IN")
        private val unsupported = ConcurrentHashMap<String, Boolean>()
        fun available(context: Context): Boolean = Build.VERSION.SDK_INT >= 31 &&
            try { SpeechRecognizer.isOnDeviceRecognitionAvailable(context) } catch (_: Throwable) { false }
        fun usable(context: Context, language: String) = available(context) && unsupported[language] != true
    }
}
