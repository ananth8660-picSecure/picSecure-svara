package `in`.picsecure.svara.voice

import android.content.Context
import android.content.Intent
import android.media.AudioFormat
import android.os.Build
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.os.ParcelFileDescriptor
import android.speech.RecognitionListener
import android.speech.RecognizerIntent
import android.speech.SpeechRecognizer
import java.io.IOException
import java.util.concurrent.atomic.AtomicBoolean

/**
 * Anyone's "Hey Svara", no setup (Android 13+). The phone's Vosk models can't do it: the English model has no word
 * "Svara" at all (it decodes "hey [unk]"), and a tiny grammar forces every phrase onto the nearest wake spelling, so
 * "Hey Siri" became "hey zara". Instead each short phrase the wake segmenter cut out is transcribed by Android's own
 * on-device recogniser ("Speech Services by Google") with "Svara" as a biasing word, and Svara wakes only when the
 * words are "hey/hi/ok Svara".
 *
 * Privacy and battery: the audio is handed over from memory through a pipe (EXTRA_AUDIO_SOURCE) — the recogniser
 * never opens the microphone, and createOnDeviceSpeechRecognizer never sends audio off the phone. It only runs on
 * a phrase someone said (the segmenter's cheap RMS check runs between phrases), one at a time, at most once every
 * [MIN_GAP_MS].
 *
 * The recogniser lives on the main thread (Android requires it); [submit] may be called from any thread.
 */
internal class WakeAsr(private val context: Context) {
    private val main = Handler(Looper.getMainLooper())
    private val busy = AtomicBoolean(false)
    private var recognizer: SpeechRecognizer? = null
    @Volatile private var localeIndex = 0
    @Volatile private var failures = 0
    @Volatile private var lastStart = 0L
    @Volatile private var everWorked = false
    /** Set when this phone's recogniser can't take audio from Svara or has no English: personal setup is needed. */
    @Volatile var unsupported = false; private set

    /**
     * Transcribes [pcm] (16 kHz mono) unless one is still running or the last one was under [MIN_GAP_MS] ago.
     * [done] runs on the main thread with the alternatives ("" list = nothing understood), or null if it failed.
     */
    fun submit(pcm: ShortArray, nowMs: Long, done: (List<String>?) -> Unit): Boolean {
        if (unsupported || nowMs - lastStart < MIN_GAP_MS || !busy.compareAndSet(false, true)) return false
        lastStart = nowMs
        main.post { start(pcm, done) }
        return true
    }

    fun close() {
        main.post {
            val r = recognizer; recognizer = null
            try { r?.cancel() } catch (_: Throwable) {}
            try { r?.destroy() } catch (_: Throwable) {}
        }
    }

    private fun start(pcm: ShortArray, done: (List<String>?) -> Unit) {
        if (Build.VERSION.SDK_INT < 33) { markUnsupported(); busy.set(false); done(null); return }
        var finished = false
        lateinit var timeout: Runnable
        fun finish(result: List<String>?) {
            if (finished) return
            finished = true
            main.removeCallbacks(timeout)
            if (result != null) { failures = 0; everWorked = true } else if (++failures >= MAX_FAILURES && !everWorked) markUnsupported()
            busy.set(false)
            done(result)
        }
        val r = recognizer ?: try { SpeechRecognizer.createOnDeviceSpeechRecognizer(context).also { recognizer = it } } catch (_: Throwable) { markUnsupported(); finish(null); return }
        val pipe = try { ParcelFileDescriptor.createPipe() } catch (_: IOException) { finish(null); return }
        val locale = LOCALES[localeIndex.coerceIn(0, LOCALES.size - 1)]
        val intent = Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH)
            .putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM)
            .putExtra(RecognizerIntent.EXTRA_LANGUAGE, locale)
            .putExtra(RecognizerIntent.EXTRA_MAX_RESULTS, 5)
            .putExtra(RecognizerIntent.EXTRA_PARTIAL_RESULTS, false)
            .putExtra(RecognizerIntent.EXTRA_PREFER_OFFLINE, true)
            .putExtra(RecognizerIntent.EXTRA_AUDIO_SOURCE, pipe[0])
            .putExtra(RecognizerIntent.EXTRA_AUDIO_SOURCE_CHANNEL_COUNT, 1)
            .putExtra(RecognizerIntent.EXTRA_AUDIO_SOURCE_ENCODING, AudioFormat.ENCODING_PCM_16BIT)
            .putExtra(RecognizerIntent.EXTRA_AUDIO_SOURCE_SAMPLING_RATE, WakeMatcher.SAMPLE_RATE)
            .putStringArrayListExtra(RecognizerIntent.EXTRA_BIASING_STRINGS, BIASING)
        timeout = Runnable { try { r.cancel() } catch (_: Throwable) {}; finish(null) }
        r.setRecognitionListener(object : RecognitionListener {
            override fun onReadyForSpeech(params: Bundle?) {}
            override fun onBeginningOfSpeech() {}
            override fun onRmsChanged(rmsdB: Float) {}
            override fun onBufferReceived(buffer: ByteArray?) {}
            override fun onEndOfSpeech() {}
            override fun onEvent(eventType: Int, params: Bundle?) {}
            override fun onPartialResults(partialResults: Bundle?) {}
            override fun onResults(results: Bundle?) {
                finish(results?.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION).orEmpty().filter { it.isNotBlank() })
            }
            override fun onError(error: Int) {
                when (error) {
                    SpeechRecognizer.ERROR_NO_MATCH, SpeechRecognizer.ERROR_SPEECH_TIMEOUT -> finish(emptyList())
                    ERROR_LANGUAGE_NOT_SUPPORTED, ERROR_LANGUAGE_UNAVAILABLE -> {
                        // This English isn't on the phone: ask Android to fetch it, try the next one next time.
                        try { r.triggerModelDownload(intent) } catch (_: Throwable) {}
                        if (localeIndex + 1 < LOCALES.size) { localeIndex++; finish(emptyList()) } else { markUnsupported(); finish(null) }
                    }
                    SpeechRecognizer.ERROR_RECOGNIZER_BUSY -> {
                        // A stuck recogniser: start fresh next time.
                        try { r.destroy() } catch (_: Throwable) {}
                        recognizer = null; finish(null)
                    }
                    else -> finish(null)
                }
            }
        })
        try { r.startListening(intent) } catch (_: Throwable) { closeQuietly(pipe[0]); closeQuietly(pipe[1]); finish(null); return }
        // The recogniser holds its own copy of the read end now.
        closeQuietly(pipe[0])
        // The pipe holds less than the phrase: write from a helper thread; cancel() closes the far end if it stalls.
        Thread({
            try {
                ParcelFileDescriptor.AutoCloseOutputStream(pipe[1]).use { out ->
                    val bytes = ByteArray(pcm.size * 2)
                    for (i in pcm.indices) { val v = pcm[i].toInt(); bytes[2 * i] = (v and 0xFF).toByte(); bytes[2 * i + 1] = ((v shr 8) and 0xFF).toByte() }
                    out.write(bytes)
                }
            } catch (_: IOException) {}
        }, "svara-wake-asr").apply { isDaemon = true; start() }
        main.postDelayed(timeout, TIMEOUT_MS)
    }

    private fun markUnsupported() { unsupported = true }

    private fun closeQuietly(fd: ParcelFileDescriptor) { try { fd.close() } catch (_: IOException) {} }

    companion object {
        /** Android 13+ with an on-device recogniser (the audio-source and biasing extras exist from Android 13). */
        fun supported(context: Context): Boolean = Build.VERSION.SDK_INT >= 33 &&
            try { SpeechRecognizer.isOnDeviceRecognitionAvailable(context) } catch (_: Throwable) { false }

        private val LOCALES = listOf("en-IN", "en-US")
        private val BIASING = arrayListOf("Hey Svara", "Svara", "Hi Svara", "OK Svara")
        private const val ERROR_LANGUAGE_NOT_SUPPORTED = 12
        private const val ERROR_LANGUAGE_UNAVAILABLE = 13
        private const val TIMEOUT_MS = 5_000L
        /** Failing every time from the start (not "nothing heard"): the recogniser can't take Svara's audio on this phone. */
        private const val MAX_FAILURES = 4
        const val MIN_GAP_MS = 900L
    }
}
