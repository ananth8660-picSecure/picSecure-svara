package `in`.picsecure.svara.voice

/**
 * Svara's own "Hey Svara" detector — a small neural network that runs entirely on the phone (native code, same
 * library as the noise filter). No Google service, no recogniser, nothing sent anywhere; works on every phone.
 *
 * It listens like Alexa: a speech-embedding network turns each 80 ms of sound into 96 numbers, and Svara's classifier
 * (trained on "Hey Svara" said by ~900 different voices, Indian and other accents, in noise, against similar phrases
 * such as "Hey Siri", "Hey Sarah", "Hey Sahara") scores the last 1.3 s.
 * Weights: assets/svara-wake.bin (tools/wake-model), loaded by [WakeNetAsset]. Feed 1280-sample chunks (80 ms at 16 kHz).
 */
object WakeNet {
    const val CHUNK = 1280
    const val ASSET = "svara-wake.bin"

    // JNI: Java_in_picsecure_svara_voice_WakeNet_native* in src/main/cpp/svara_wakenet_jni.c (library svara_denoise)
    @JvmStatic external fun nativeCreate(blob: ByteArray): Long
    @JvmStatic external fun nativeDestroy(handle: Long)
    @JvmStatic external fun nativeReset(handle: Long)
    @JvmStatic external fun nativePush(handle: Long, chunk: ShortArray, compute: Boolean): Float

    /** One detector per listening stream. */
    class Detector internal constructor(private var handle: Long) : AutoCloseable {
        /** Probability (0–1) that "Hey Svara" ended just now, or -1 while it is warming up / computing was skipped. */
        fun push(chunk: ShortArray, compute: Boolean): Float = if (handle == 0L) -1f else nativePush(handle, chunk, compute)
        fun reset() { if (handle != 0L) nativeReset(handle) }
        override fun close() { val h = handle; handle = 0L; if (h != 0L) nativeDestroy(h) }
    }

    /** The same network from a weights blob (the app's asset, or a file in tests). */
    fun open(blobBytes: ByteArray): Detector? = if (!RnNoise.available) null else try { nativeCreate(blobBytes).takeIf { it != 0L }?.let(::Detector) } catch (_: Throwable) { null }

    /**
     * When to wake, by the sensitivity setting: the average score of the last [Thresholds.steps] steps (80 ms each) must
     * reach [Thresholds.score]. A real "Hey Svara" / "Svara" keeps the score high while it passes through the 1.3 s
     * window; a stray sound that looks like it for an instant does not. Chosen on held-out voices in non-stop talking +
     * noise (tools/wake-model/eval_stream.py, WITH_ALONE=1): normal ≈ 87 % of single tries caught in noise, ≈ 94 % in
     * quiet rooms, 0 false wakes in 40 min of non-stop talking; trained against look-alikes said in India (savaari,
     * swarna, swaram, swami ...), of which ≈ 1 in 75 still wakes it. Low ≈ 80 %, high ≈ 89 %.
     */
    data class Thresholds(val score: Float, val steps: Int)
    fun thresholds(sensitivity: String): Thresholds = when (sensitivity) {
        "low" -> Thresholds(LOW_SCORE, 5)
        "high" -> Thresholds(HIGH_SCORE, 3)
        else -> Thresholds(NORMAL_SCORE, 4)
    }
    /** While the phone itself plays sound: a higher score held one step longer. */
    fun playingThresholds(t: Thresholds) = Thresholds(minOf(0.97f, t.score + 0.06f), t.steps + 1)
    const val LOW_SCORE = 0.95f
    const val NORMAL_SCORE = 0.85f
    const val HIGH_SCORE = 0.88f
    /**
     * Sure enough to say "Yes?" out loud: clear speech, the phone not playing sound, and the score this far above the
     * wake line. Below it (a soft or far call, a TV, chatter) Svara wakes silently — the pill only — and sleeps again
     * without a word if nothing follows, so a false wake is never heard.
     */
    fun sure(average: Float, th: Thresholds, clear: Boolean, playing: Boolean) = clear && !playing && average >= minOf(0.97f, th.score + SURE_MARGIN)
    const val SURE_MARGIN = 0.07f
    /** With a personal setup: the network alone wakes Svara only at this certainty (clear call, phone silent). */
    fun certain(average: Float, clear: Boolean, playing: Boolean) = clear && !playing && average >= CERTAIN_SCORE
    const val CERTAIN_SCORE = 0.97f
    /** How much farther from the owner's recordings a call may be when the network also heard "Hey Svara". */
    const val PERSONAL_ASSIST = 1.3

    /** Average of the last few scores; wakes once, then starts over (warm-up/skipped steps clear it). */
    class Trigger {
        private val last = FloatArray(8)
        private var n = 0
        /** The average score of the last wake (how sure it was). */
        var lastAverage = 0f; private set
        fun feed(score: Float, th: Thresholds): Boolean {
            if (score < 0f) { n = 0; return false }
            last[n % last.size] = score; n++
            if (n < th.steps) return false
            var sum = 0f
            for (k in 1..th.steps) sum += last[(n - k) % last.size]
            if (sum / th.steps >= th.score) { lastAverage = sum / th.steps; n = 0; return true }
            return false
        }
        fun reset() { n = 0 }
    }
}
