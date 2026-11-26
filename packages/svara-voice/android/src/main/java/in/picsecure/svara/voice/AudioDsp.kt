package `in`.picsecure.svara.voice

import kotlin.math.PI
import kotlin.math.cos
import kotlin.math.roundToInt
import kotlin.math.sin

/**
 * Pure (JVM-testable) path from the 48 kHz microphone to the 16 kHz recognisers, with the neural noise filter in
 * between: 10 ms frames of 480 samples go through [denoise] (RNNoise; null = pass-through), then a low-pass FIR and
 * 3:1 decimation give 160 samples of 16 kHz audio per frame. Output is queued and read in any frame size.
 */
class Stream16k(private val denoise: ((input: FloatArray, output: FloatArray) -> Float)?) {
    private val frameIn = FloatArray(FRAME_48K)
    private val frameOut = FloatArray(FRAME_48K)
    private var filled = 0
    private val down = Downsampler3()
    private val queue = ShortArray(16_000)
    private var head = 0
    private var size = 0

    /** Speech probability of the last 10 ms frame from the noise filter (0..1), or -1 without one. */
    var lastVad = -1f; private set

    fun push48k(samples: ShortArray, n: Int) {
        for (i in 0 until n) {
            frameIn[filled++] = samples[i].toFloat()
            if (filled == FRAME_48K) { flushFrame(); filled = 0 }
        }
    }

    private fun flushFrame() {
        val src = if (denoise != null) { lastVad = denoise.invoke(frameIn, frameOut); frameOut } else frameIn
        down.process(src, FRAME_48K) { s -> if (size < queue.size) { queue[(head + size) % queue.size] = s; size++ } }
    }

    /** Copies up to [len] queued 16 kHz samples into [dst]; returns how many. */
    fun pop(dst: ShortArray, off: Int, len: Int): Int {
        val n = minOf(len, size)
        for (i in 0 until n) dst[off + i] = queue[(head + i) % queue.size]
        head = (head + n) % queue.size; size -= n
        return n
    }

    fun available() = size

    companion object { const val FRAME_48K = 480 }
}

/** 48 kHz → 16 kHz: windowed-sinc low-pass at 7 kHz (removes what 16 kHz cannot hold), then every third sample. */
class Downsampler3 {
    private val taps = FloatArray(TAPS).also { t ->
        val fc = 7_000.0 / 48_000.0
        val m = TAPS - 1
        var sum = 0.0
        for (i in 0 until TAPS) {
            val x = i - m / 2.0
            val sinc = if (x == 0.0) 2 * fc else sin(2 * PI * fc * x) / (PI * x)
            val w = 0.54 - 0.46 * cos(2 * PI * i / m) // Hamming
            t[i] = (sinc * w).toFloat(); sum += t[i]
        }
        for (i in 0 until TAPS) t[i] = (t[i] / sum).toFloat() // unity gain at DC
    }
    private val hist = FloatArray(TAPS)
    private var pos = 0
    private var phase = 0

    inline fun process(input: FloatArray, n: Int, emit: (Short) -> Unit) {
        for (i in 0 until n) {
            push(input[i])
            if (tick()) emit(clamp(output()))
        }
    }

    fun push(x: Float) { hist[pos] = x; pos = (pos + 1) % TAPS }
    fun tick(): Boolean { phase = (phase + 1) % 3; return phase == 0 }
    fun output(): Float {
        var acc = 0f
        var j = pos
        for (k in 0 until TAPS) { acc += taps[k] * hist[j]; j = (j + 1) % TAPS }
        return acc
    }
    fun clamp(v: Float): Short = v.roundToInt().coerceIn(-32768, 32767).toShort()

    companion object { const val TAPS = 63 }
}

/**
 * Evens out how loud "Hey Svara" reaches the wake network: a soft or far-away call (across a room, from another
 * room) is raised, a shout close to the phone is lowered before it can clip — so both wake, like a person hears both.
 * Quiet background (below [gate]) is left alone, so fans and traffic are not pumped up. Gain changes smoothly:
 * fast down (a shout starts), slow up (a soft voice). Output goes to [out]; the input is not changed.
 */
class LevelControl(private val target: Double = 3_000.0, private val gate: Double = 120.0, private val maxGain: Double = 3.0, private val minGain: Double = 0.3) {
    var gain = 1.0; private set
    fun apply(input: ShortArray, out: ShortArray) {
        var sum = 0.0
        for (v in input) sum += v.toDouble() * v
        val rms = kotlin.math.sqrt(sum / input.size.coerceAtLeast(1))
        val want = if (rms < gate) 1.0 else (target / rms).coerceIn(minGain, maxGain)
        gain = if (want < gain) gain + (want - gain) * 0.6 else gain + (want - gain) * 0.15
        for (i in input.indices) out[i] = (input[i] * gain).coerceIn(-32_000.0, 32_000.0).roundToInt().toShort()
    }
    fun reset() { gain = 1.0 }
}

/**
 * Should the wake network look at this 80 ms? Yes whenever the sound rises a little above the room's own level — far
 * more often than the speech segmenter says "someone is talking". That one needs a voice ~2–3× louder than the
 * room, so a soft call across a room, or "Hey Svara" in traffic (barely louder than the traffic), never reached the
 * network and Svara didn't answer at all. The room level follows quiet quickly and loud slowly (a voice doesn't raise it).
 */
class WakeGate(private val rise: Double = 1.2, private val margin: Double = 18.0, private val floorMin: Double = 8.0) {
    var floor = 0.0; private set
    fun active(chunk: ShortArray): Boolean {
        var sum = 0.0
        for (v in chunk) sum += v.toDouble() * v
        val rms = kotlin.math.sqrt(sum / chunk.size.coerceAtLeast(1))
        if (floor == 0.0) floor = rms.coerceAtLeast(floorMin)
        val on = rms > floor * rise + margin
        floor = if (rms < floor) floor * 0.7 + rms * 0.3 else floor * (if (on) 0.995 else 0.97) + rms * (if (on) 0.005 else 0.03)
        floor = floor.coerceAtLeast(floorMin)
        return on
    }
    fun reset() { floor = 0.0 }
}

/**
 * The [len] samples of [a] where the voice is (the loudest stretch). The wake ring holds 2 s; for a soft or quick
 * "Svara" most of it is room noise, which made Voice ID refuse the owner's own voice and Svara stay silent.
 */
fun loudestSpan(a: ShortArray, len: Int): ShortArray {
    if (a.size <= len) return a
    val step = 160
    var best = 0; var bestE = -1.0
    var e = 0.0
    for (i in 0 until len) e += a[i].toDouble() * a[i]
    var start = 0
    while (true) {
        if (e > bestE) { bestE = e; best = start }
        val next = start + step
        if (next + len > a.size) break
        for (i in start until next) e -= a[i].toDouble() * a[i]
        for (i in start + len until next + len) e += a[i].toDouble() * a[i]
        start = next
    }
    return a.copyOfRange(best, best + len)
}
