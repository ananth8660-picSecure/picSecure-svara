package `in`.picsecure.svara.voice

import kotlin.math.max
import kotlin.math.sqrt

/**
 * Streaming speech segmenter for always-on wake listening (pure, JVM-testable). Fed 20 ms frames of 16 kHz PCM.
 * Between utterances it only computes an RMS per frame, so the expensive wake matcher runs only when someone speaks.
 *
 * A candidate window = the 300 ms of background just before speech started (used by [WakeMatcher] as the noise
 * estimate) + the speech so far, at most [maxSpeechMs]. Emitted when the speaker pauses, and every [rescanMs] during
 * long speech so "Hey Svara" in the middle of talking is still found.
 */
class WakeSegmenter(
    private val preRollMs: Int = 300,
    private val maxSpeechMs: Int = 2_200,
    private val minSpeechMs: Int = 300,
    private val endSilenceMs: Int = 280,
    private val rescanMs: Int = 700,
    private val minSpeechRms: Double = 90.0
) {
    private val frameMs = FRAME_SAMPLES * 1000 / WakeMatcher.SAMPLE_RATE
    private val preFrames = preRollMs / frameMs
    private val maxFrames = maxSpeechMs / frameMs

    private val background = ArrayDeque<ShortArray>()
    private val speech = ArrayDeque<ShortArray>()
    private var preRoll: List<ShortArray> = emptyList()
    private var inSpeech = false
    private var loudRun = 0
    private var silenceRun = 0
    private var spokenFrames = 0
    private var sinceScan = 0
    var noiseFloor = 0.0; private set
    var speaking = false; private set

    /** Returns a candidate window to check, or null. */
    fun feed(frame: ShortArray): ShortArray? {
        require(frame.size == FRAME_SAMPLES)
        val rms = rms(frame)
        val copy = frame.copyOf()
        // Same as SpeechEndpointer: in traffic "Hey Svara" is only a little louder than the noise.
        val ratio = when { noiseFloor >= 1_200 -> 1.6; noiseFloor >= 600 -> 1.9; noiseFloor >= 250 -> 2.3; else -> 2.8 }
        val threshold = max(noiseFloor * ratio, minSpeechRms)
        val loud = rms > threshold
        if (!inSpeech) {
            noiseFloor = when {
                noiseFloor == 0.0 -> rms
                rms < noiseFloor -> noiseFloor * 0.9 + rms * 0.1
                loud -> noiseFloor * 0.998 + rms * 0.002
                else -> noiseFloor * 0.98 + rms * 0.02
            }
            background.addLast(copy)
            while (background.size > preFrames + 3) background.removeFirst()
            loudRun = if (loud) loudRun + 1 else 0
            // Needs a full pre-roll of background first, or the noise estimate would contain speech.
            if (loudRun >= 3 && background.size >= preFrames + 3) {
                inSpeech = true; speaking = true
                // The 3 loud frames belong to speech; the frames before them are the background.
                val all = background.toList()
                preRoll = all.dropLast(3).takeLast(preFrames)
                speech.clear(); all.takeLast(3).forEach(speech::addLast)
                background.clear()
                silenceRun = 0; spokenFrames = 3; sinceScan = 0
            }
            return null
        }
        speech.addLast(copy)
        while (speech.size > maxFrames) speech.removeFirst()
        spokenFrames++; sinceScan++
        silenceRun = if (loud) 0 else silenceRun + 1
        if (silenceRun * frameMs >= endSilenceMs) {
            val spokenMs = (spokenFrames - silenceRun) * frameMs
            val window = if (spokenMs >= minSpeechMs) window() else null
            reset()
            return window
        }
        // Very long "speech" is usually steady noise (TV, engine): let the floor rise so listening recovers.
        if (spokenFrames * frameMs > 8_000) { noiseFloor = max(noiseFloor, rms * 0.6); reset(); return null }
        if (sinceScan * frameMs >= rescanMs && spokenFrames * frameMs >= 1_000) { sinceScan = 0; return window() }
        return null
    }

    fun reset() {
        inSpeech = false; speaking = false; loudRun = 0; silenceRun = 0; spokenFrames = 0; sinceScan = 0
        speech.clear(); preRoll = emptyList()
    }

    private fun window(): ShortArray {
        val parts = preRoll + speech.toList()
        val out = ShortArray(parts.sumOf { it.size })
        var o = 0
        for (p in parts) { p.copyInto(out, o); o += p.size }
        return out
    }

    companion object {
        const val FRAME_SAMPLES = 320
        fun rms(frame: ShortArray): Double { var s = 0.0; for (v in frame) s += v.toDouble() * v; return sqrt(s / frame.size) }
    }
}
