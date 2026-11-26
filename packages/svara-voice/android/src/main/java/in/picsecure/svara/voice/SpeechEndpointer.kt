package `in`.picsecure.svara.voice

import kotlin.math.max
import kotlin.math.min
import kotlin.math.sqrt

/**
 * Pure (JVM-testable) voice activity detection, endpointing and soft-voice gain for 16 kHz mono PCM in 20 ms frames.
 *
 * - Tracks the background noise floor, so a fan or traffic does not count as speech.
 * - Speech starts after 3 loud frames above max(noise × ratio, minSpeechRms); the ratio falls from 2.8 in quiet rooms
 *   to 1.6 in traffic, so speech still registers when it is barely louder than the noise.
 * - Keeps 300 ms of pre-roll so the first syllable is not cut.
 * - Raises quiet speech toward a target level (up to +15.6 dB) with a smoothed gain and hard limiting.
 * - `speechMs` is the length of the spoken part (short pauses included, trailing silence excluded).
 * - Ends after `endSilenceMs` of silence, at `maxMs`, or reports no speech after `noSpeechMs`.
 */
class SpeechEndpointer(
    private val maxMs: Int = 10_000,
    private val noSpeechMs: Int = 7_000,
    private val endSilenceMs: Int = 900,
    private val minSpeechRms: Double = 110.0,
    private val targetRms: Double = 3_000.0,
    private val maxGain: Double = 6.0
) {
    enum class State { WAITING, SPEECH, DONE }
    enum class End { NONE, ENDPOINT, MAX_LENGTH, NO_SPEECH }

    data class Step(
        /** Frames to pass to the recogniser now (pre-roll is flushed on speech start). Already gain-adjusted. */
        val output: List<ShortArray>,
        val rms: Double,
        val speaking: Boolean,
        val end: End
    )

    var state = State.WAITING; private set
    var speechMs = 0; private set
    var peakSpeechRms = 0.0; private set
    var noiseFloor = 0.0; private set

    private var elapsedMs = 0
    private var loudRun = 0
    private var silenceRun = 0
    private var speechLevel = 0.0
    private var gain = 1.0
    private val preRoll = ArrayDeque<ShortArray>()

    fun process(frame: ShortArray): Step {
        if (state == State.DONE) return Step(emptyList(), 0.0, false, End.NONE)
        val ms = frame.size * 1000 / SAMPLE_RATE
        elapsedMs += ms
        val rms = rms(frame)
        // Noise floor: fast start, then slow adaptation only while not speaking.
        noiseFloor = when {
            noiseFloor == 0.0 -> rms
            // Adapt only before speech starts; dips inside speech must not raise the floor.
            state == State.WAITING -> if (rms < noiseFloor) noiseFloor * 0.9 + rms * 0.1 else noiseFloor * 0.985 + rms * 0.015
            else -> noiseFloor
        }
        // Loud places (traffic, engine, wind): speech is only a little louder than the noise, so the ratio shrinks as
        // the floor rises — otherwise a rider's command never "starts" and nothing happens.
        val ratio = when { noiseFloor >= 1_200 -> 1.6; noiseFloor >= 600 -> 1.9; noiseFloor >= 250 -> 2.3; else -> 2.8 }
        val threshold = max(noiseFloor * ratio, minSpeechRms)
        val loud = rms > threshold

        val out = ArrayList<ShortArray>(1)
        when (state) {
            State.WAITING -> {
                preRoll.addLast(frame.copyOf())
                while (preRoll.size > PRE_ROLL_FRAMES) preRoll.removeFirst()
                loudRun = if (loud) loudRun + 1 else 0
                if (loudRun >= 3) {
                    state = State.SPEECH
                    speechLevel = rms
                    gain = (targetRms / max(speechLevel, 1.0)).coerceIn(1.0, maxGain) // start at the right level

                    for (f in preRoll) out.add(applyGain(f))
                    preRoll.clear()
                    speechMs += loudRun * ms
                } else if (elapsedMs >= noSpeechMs) {
                    state = State.DONE
                    return Step(out, rms, false, End.NO_SPEECH)
                }
            }
            State.SPEECH -> {
                speechMs += ms
                if (loud) {
                    silenceRun = 0
                    speechLevel = speechLevel * 0.9 + rms * 0.1
                    peakSpeechRms = max(peakSpeechRms, rms)
                    updateGain()
                } else silenceRun += ms
                out.add(applyGain(frame))
                if (silenceRun >= endSilenceMs) { state = State.DONE; speechMs -= silenceRun; return Step(out, rms, false, End.ENDPOINT) }
            }
            State.DONE -> {}
        }
        if (elapsedMs >= maxMs) { state = State.DONE; return Step(out, rms, state == State.SPEECH, if (speechMs > 0) End.MAX_LENGTH else End.NO_SPEECH) }
        if (peakSpeechRms == 0.0 && state == State.SPEECH) peakSpeechRms = rms
        return Step(out, rms, state == State.SPEECH && silenceRun == 0, End.NONE)
    }

    private fun updateGain() {
        val wanted = (targetRms / max(speechLevel, 1.0)).coerceIn(1.0, maxGain)
        gain = gain * 0.8 + wanted * 0.2
    }

    private fun applyGain(frame: ShortArray): ShortArray {
        if (gain <= 1.01) return frame
        return ShortArray(frame.size) { i -> min(max(frame[i] * gain, -32768.0), 32767.0).toInt().toShort() }
    }

    companion object {
        const val SAMPLE_RATE = 16_000
        const val FRAME_SAMPLES = 320 // 20 ms
        private const val PRE_ROLL_FRAMES = 15 // 300 ms
        fun rms(frame: ShortArray): Double {
            if (frame.isEmpty()) return 0.0
            var sum = 0.0
            for (s in frame) sum += s.toDouble() * s
            return sqrt(sum / frame.size)
        }
        fun toBytes(frame: ShortArray, out: ByteArray = ByteArray(frame.size * 2)): ByteArray {
            for (i in frame.indices) { val v = frame[i].toInt(); out[i * 2] = (v and 0xff).toByte(); out[i * 2 + 1] = ((v shr 8) and 0xff).toByte() }
            return out
        }
    }
}
