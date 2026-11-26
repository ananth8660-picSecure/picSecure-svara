package `in`.picsecure.svara.voice

import java.io.ByteArrayInputStream
import java.io.ByteArrayOutputStream
import java.io.DataInputStream
import java.io.DataOutputStream
import kotlin.math.PI
import kotlin.math.cos
import kotlin.math.ln
import kotlin.math.log10
import kotlin.math.max
import kotlin.math.min
import kotlin.math.pow
import kotlin.math.sin
import kotlin.math.sqrt

/**
 * Personal "Hey Svara" detector (pure, JVM-testable). The owner says the phrase three times at setup; live speech is
 * compared with those recordings, so it works for any language or accent and needs no word in a recogniser vocabulary
 * (the English model has no "Svara").
 *
 * - Features: 26-band log-mel → 12 cepstra, mean-normalised (25 ms frames, 10 ms hop).
 * - Noise: each side's background noise (from the 300 ms before speech) is added to the other side's speech in the
 *   power domain before comparing, so a recording made in a quiet room still matches in a noisy one.
 * - Matching: subsequence DTW (cosine frame cost, path-length normalised), so "Hey Svara, what time is it" matches too.
 * - Threshold: from how similar the three setup recordings are to each other, clamped to a safe range.
 * Speaker verification is a separate step (Voice ID); the templates themselves are also voice-specific.
 */
object WakeMatcher {
    const val SAMPLE_RATE = 16_000
    const val BANDS = 26
    private const val CEPS = 13
    private const val WIN = 400
    private const val HOP = 160
    private const val NFFT = 512
    private const val NOISE_FRAMES = 20
    /** Mean positive band log-SNR above which a frame counts as speech (≈ 3.5 dB). */
    private const val SPEECH_SNR = 0.8
    private const val MIN_SPEECH_FRAMES = 8
    const val MIN_THRESHOLD = 0.07
    const val MAX_THRESHOLD = 0.14
    private const val OUTLIER_DISTANCE = 0.12
    /** After the last allowed take, a group this close is still saved instead of failing setup; its threshold stays below "Hey Sahara" (0.178). */
    const val RELAXED_DISTANCE = 0.18
    const val RELAXED_MAX_THRESHOLD = 0.155

    /** Speech part of one utterance (mel power, frames × [BANDS]) and its background noise (per band). */
    class Template(val mel: Array<FloatArray>, val noise: FloatArray) {
        val frames get() = mel.size
    }

    class Calibration(val threshold: Double, val maxDistance: Double, val outlierIndex: Int?)

    /** Recordings kept for the profile. [relaxed] = no tight group existed, so the most similar ones were kept with a wider threshold. */
    class Selection(val indices: List<Int>, val threshold: Double, val maxDistance: Double, val relaxed: Boolean)

    enum class Sensitivity(val factor: Double) { LOW(0.8), NORMAL(1.0), HIGH(1.25) }

    private val window = DoubleArray(WIN) { 0.54 - 0.46 * cos(2 * PI * it / (WIN - 1)) }
    private val filters: Array<DoubleArray> = run {
        fun mel(f: Double) = 2595 * log10(1 + f / 700)
        fun imel(m: Double) = 700 * (10.0.pow(m / 2595) - 1)
        val lo = mel(80.0); val hi = mel(7600.0)
        val bins = IntArray(BANDS + 2) { kotlin.math.floor((NFFT + 1) * imel(lo + (hi - lo) * it / (BANDS + 1)) / SAMPLE_RATE).toInt() }
        Array(BANDS) { m ->
            val l = bins[m]; val c = bins[m + 1]; val r = bins[m + 2]
            DoubleArray(NFFT / 2 + 1) { k ->
                when (k) {
                    in l until c -> (k - l).toDouble() / max(c - l, 1)
                    in c until r -> (r - k).toDouble() / max(r - c, 1)
                    else -> 0.0
                }
            }
        }
    }
    private val dct = Array(CEPS) { i -> DoubleArray(BANDS) { j -> cos(PI * i * (j + 0.5) / BANDS) } }

    /** Mel power spectrogram of 16 kHz PCM. */
    fun melSpectrogram(pcm: ShortArray, length: Int = pcm.size): Array<FloatArray> {
        if (length <= WIN) return emptyArray()
        val x = DoubleArray(length)
        x[0] = pcm[0].toDouble()
        for (i in 1 until length) x[i] = pcm[i] - 0.97 * pcm[i - 1]
        val count = (length - WIN + HOP - 1) / HOP // starts 0, HOP, … < length - WIN
        val re = DoubleArray(NFFT); val im = DoubleArray(NFFT); val power = DoubleArray(NFFT / 2 + 1)
        return Array(count) { f ->
            val start = f * HOP
            for (i in 0 until NFFT) { re[i] = if (i < WIN) x[start + i] * window[i] else 0.0; im[i] = 0.0 }
            fft(re, im)
            for (k in power.indices) power[k] = re[k] * re[k] + im[k] * im[k]
            FloatArray(BANDS) { m -> var s = 0.0; val w = filters[m]; for (k in power.indices) if (w[k] != 0.0) s += w[k] * power[k]; s.toFloat() }
        }
    }

    /** Trims an utterance (which starts with ≥ 200 ms of background) to its speech; null when there is no speech. */
    fun prepare(pcm: ShortArray, length: Int = pcm.size): Template? = prepare(melSpectrogram(pcm, length))

    fun prepare(mel: Array<FloatArray>): Template? {
        if (mel.size < NOISE_FRAMES + MIN_SPEECH_FRAMES) return null
        val noise = FloatArray(BANDS) { b -> var s = 0.0; for (i in 0 until NOISE_FRAMES) s += mel[i][b]; (s / NOISE_FRAMES + 1e-3).toFloat() }
        var first = -1; var last = -1; var count = 0
        for (i in mel.indices) {
            var snr = 0.0
            for (b in 0 until BANDS) snr += max(0.0, ln(mel[i][b] / noise[b].toDouble()))
            if (snr / BANDS > SPEECH_SNR) { if (first < 0) first = i; last = i; count++ }
        }
        if (count < MIN_SPEECH_FRAMES) return null
        return Template(mel.copyOfRange(max(first - 3, 0), min(last + 4, mel.size)), noise)
    }

    /** 0 = identical; the owner saying the phrase again is typically < 0.05, other words > 0.15. */
    fun distance(template: Template, query: Template): Double =
        subsequenceDtw(cepstra(template.mel, query.noise), cepstra(query.mel, template.noise))

    fun bestDistance(templates: List<Template>, query: Template): Double = templates.minOf { distance(it, query) }

    fun matches(templates: List<Template>, query: Template, threshold: Double, sensitivity: Sensitivity = Sensitivity.NORMAL) =
        templates.isNotEmpty() && bestDistance(templates, query) <= threshold * sensitivity.factor

    /** Leave-one-out over the setup recordings. An inconsistent recording (cough, other phrase) is reported to redo. */
    fun calibrate(templates: List<Template>): Calibration {
        require(templates.size >= 2) { "Need at least two recordings" }
        val n = templates.size
        val d = Array(n) { i -> DoubleArray(n) { j -> if (i == j) 0.0 else distance(templates[i], templates[j]) } }
        val meanTo = DoubleArray(n) { i -> (0 until n).filter { it != i }.map { d[i][it] }.average() }
        val worst = meanTo.indices.maxByOrNull { meanTo[it] }!!
        // The same phrase said again stays well below 0.12; anything further away is re-recorded before saving.
        val outlier = if (meanTo[worst] > OUTLIER_DISTANCE) worst else null
        val maxD = d.maxOf { row -> row.max() }
        val threshold = (2 * maxD + 0.04).coerceIn(MIN_THRESHOLD, MAX_THRESHOLD)
        return Calibration(threshold, maxD, outlier)
    }

    /**
     * Picks the most consistent [need] takes (and any other take that agrees with them) so one or two odd takes — a cough,
     * a different tone — never fail setup. Returns null when no group agrees yet; once [finalTake] is true the closest group
     * is accepted up to [RELAXED_DISTANCE], so the owner is not stuck repeating the phrase.
     */
    fun select(templates: List<Template>, need: Int, finalTake: Boolean): Selection? {
        val n = templates.size
        if (n < need || need < 2) return null
        val d = Array(n) { i -> DoubleArray(n) { j -> if (i == j) 0.0 else distance(templates[i], templates[j]) } }
        var best: List<Int>? = null
        var bestScore = Double.MAX_VALUE
        for (combo in combinations(n, need)) {
            var score = 0.0
            for (a in combo.indices) for (b in a + 1 until combo.size) score = max(score, d[combo[a]][combo[b]])
            if (score < bestScore) { bestScore = score; best = combo }
        }
        val group = best ?: return null
        if (bestScore <= MAX_THRESHOLD) {
            val kept = group + (0 until n).filter { k -> k !in group && group.all { d[k][it] <= MAX_THRESHOLD } }
            var maxD = 0.0
            for (a in kept) for (b in kept) maxD = max(maxD, d[a][b])
            return Selection(kept.sorted(), (2 * maxD + 0.04).coerceIn(MIN_THRESHOLD, MAX_THRESHOLD), maxD, false)
        }
        // Three real takes always finish setup, however differently they were said (voices and moods vary): the
        // widest allowed limit is used and the recogniser's word check backs it up while listening.
        if (finalTake && group.size >= need && bestScore > RELAXED_DISTANCE) return Selection(group, RELAXED_MAX_THRESHOLD, bestScore, true)
        if (finalTake && bestScore <= RELAXED_DISTANCE) {
            return Selection(group, (bestScore + 0.02).coerceIn(MAX_THRESHOLD, RELAXED_MAX_THRESHOLD), bestScore, true)
        }
        return null
    }

    private fun combinations(n: Int, k: Int): List<List<Int>> {
        val out = mutableListOf<List<Int>>()
        fun go(start: Int, acc: List<Int>) {
            if (acc.size == k) { out += acc; return }
            for (i in start until n) go(i + 1, acc + i)
        }
        go(0, emptyList())
        return out
    }

    // ───────── storage format (encrypted by the caller) ─────────

    class Profile(val templates: List<Template>, val threshold: Double, val speakerThreshold: Double, val language: String, val createdAt: Long)

    fun encode(p: Profile): ByteArray = ByteArrayOutputStream().also { bytes ->
        DataOutputStream(bytes).run {
            writeByte(1); writeUTF(p.language); writeLong(p.createdAt); writeDouble(p.threshold); writeDouble(p.speakerThreshold)
            writeByte(p.templates.size)
            for (t in p.templates) {
                t.noise.forEach(::writeFloat)
                writeShort(t.frames)
                for (row in t.mel) row.forEach(::writeFloat)
            }
            flush()
        }
    }.toByteArray()

    fun decode(bytes: ByteArray): Profile = DataInputStream(ByteArrayInputStream(bytes)).run {
        require(readUnsignedByte() == 1) { "Unknown wake profile format" }
        val language = readUTF(); val createdAt = readLong(); val threshold = readDouble(); val spk = readDouble()
        val n = readUnsignedByte()
        require(n in 1..8) { "Corrupt wake profile" }
        val templates = List(n) {
            val noise = FloatArray(BANDS) { readFloat() }
            val frames = readUnsignedShort()
            require(frames in MIN_SPEECH_FRAMES..1000) { "Corrupt wake profile" }
            Template(Array(frames) { FloatArray(BANDS) { readFloat() } }, noise)
        }
        Profile(templates, threshold, spk, language, createdAt)
    }

    // ───────── internals ─────────

    private fun cepstra(mel: Array<FloatArray>, addNoise: FloatArray): Array<DoubleArray> {
        val out = Array(mel.size) { f ->
            val log = DoubleArray(BANDS) { b -> ln(mel[f][b].toDouble() + addNoise[b] + 1e-3) }
            DoubleArray(CEPS - 1) { i -> var s = 0.0; val row = dct[i + 1]; for (b in 0 until BANDS) s += row[b] * log[b]; s }
        }
        for (c in 0 until CEPS - 1) {
            var mean = 0.0; for (r in out) mean += r[c]; mean /= out.size
            for (r in out) r[c] -= mean
        }
        for (r in out) { var n = 0.0; for (v in r) n += v * v; n = sqrt(n); if (n > 0) for (i in r.indices) r[i] /= n }
        return out
    }

    /** Template [t] aligned in full against any part of [q]; cost 1 − cosine, normalised by path length. */
    private fun subsequenceDtw(t: Array<DoubleArray>, q: Array<DoubleArray>): Double {
        val n = t.size; val m = q.size
        if (n == 0 || m == 0) return Double.MAX_VALUE
        fun cost(i: Int, j: Int): Double { var s = 0.0; val a = t[i]; val b = q[j]; for (k in a.indices) s += a[k] * b[k]; return 1 - s }
        var prevD = DoubleArray(m) { cost(0, it) }; var prevL = IntArray(m) { 1 }
        var curD = DoubleArray(m); var curL = IntArray(m)
        for (i in 1 until n) {
            for (j in 0 until m) {
                var best = prevD[j]; var len = prevL[j]
                if (j > 0) {
                    if (prevD[j - 1] < best) { best = prevD[j - 1]; len = prevL[j - 1] }
                    if (curD[j - 1] < best) { best = curD[j - 1]; len = curL[j - 1] }
                }
                curD[j] = cost(i, j) + best; curL[j] = len + 1
            }
            val d = prevD; prevD = curD; curD = d
            val l = prevL; prevL = curL; curL = l
        }
        var result = Double.MAX_VALUE
        for (j in 0 until m) result = min(result, prevD[j] / prevL[j])
        return result
    }

    /** In-place iterative radix-2 FFT (size must be a power of two). */
    private fun fft(re: DoubleArray, im: DoubleArray) {
        val n = re.size
        var j = 0
        for (i in 1 until n) {
            var bit = n shr 1
            while (j and bit != 0) { j = j xor bit; bit = bit shr 1 }
            j = j xor bit
            if (i < j) { var t = re[i]; re[i] = re[j]; re[j] = t; t = im[i]; im[i] = im[j]; im[j] = t }
        }
        var len = 2
        while (len <= n) {
            val ang = -2 * PI / len
            val wr = cos(ang); val wi = sin(ang)
            var i = 0
            while (i < n) {
                var cr = 1.0; var ci = 0.0
                for (k in 0 until len / 2) {
                    val a = i + k; val b = a + len / 2
                    val tr = re[b] * cr - im[b] * ci; val ti = re[b] * ci + im[b] * cr
                    re[b] = re[a] - tr; im[b] = im[a] - ti; re[a] += tr; im[a] += ti
                    val ncr = cr * wr - ci * wi; ci = cr * wi + ci * wr; cr = ncr
                }
                i += len
            }
            len = len shl 1
        }
    }
}
