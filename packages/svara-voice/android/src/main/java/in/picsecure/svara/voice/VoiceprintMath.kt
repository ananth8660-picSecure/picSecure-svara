package `in`.picsecure.svara.voice

import kotlin.math.sqrt

/**
 * Pure speaker-verification math on Vosk x-vectors (no Android dependencies, unit-tested on the JVM).
 * Scores are cosine similarities in [-1, 1]; the same speaker scores high, others near zero.
 */
object VoiceprintMath {
    /** Lowest and highest acceptance thresholds calibration may choose. Field-tune per device class before release. */
    const val MIN_THRESHOLD = 0.40
    const val MAX_THRESHOLD = 0.72
    /** An enrollment sample this far below the others is treated as a bad recording (noise, another person). */
    const val OUTLIER_SIMILARITY = 0.30

    fun l2(v: FloatArray): FloatArray {
        var sum = 0.0
        for (x in v) sum += x.toDouble() * x
        val n = sqrt(sum)
        require(n > 1e-9 && n.isFinite()) { "Empty or invalid voice vector" }
        return FloatArray(v.size) { (v[it] / n).toFloat() }
    }

    fun cosine(a: FloatArray, b: FloatArray): Double {
        require(a.size == b.size && a.isNotEmpty()) { "Voice vectors differ in size" }
        var dot = 0.0; var na = 0.0; var nb = 0.0
        for (i in a.indices) { dot += a[i].toDouble() * b[i]; na += a[i].toDouble() * a[i]; nb += b[i].toDouble() * b[i] }
        if (na <= 1e-12 || nb <= 1e-12) return 0.0
        return (dot / (sqrt(na) * sqrt(nb))).coerceIn(-1.0, 1.0)
    }

    /** Mean of unit-length samples, re-normalised. */
    fun centroid(samples: List<FloatArray>): FloatArray {
        require(samples.isNotEmpty()) { "No samples" }
        val dim = samples[0].size
        val acc = DoubleArray(dim)
        for (s in samples) { require(s.size == dim) { "Voice vectors differ in size" }; val u = l2(s); for (i in 0 until dim) acc[i] += u[i].toDouble() }
        return l2(FloatArray(dim) { (acc[it] / samples.size).toFloat() })
    }

    /** Frame-weighted combination of several segment vectors from one utterance. */
    fun weightedMean(vectors: List<Pair<FloatArray, Int>>): FloatArray? {
        val usable = vectors.filter { it.second > 0 }
        if (usable.isEmpty()) return null
        val dim = usable[0].first.size
        val acc = DoubleArray(dim)
        var total = 0.0
        for ((v, frames) in usable) { if (v.size != dim) continue; val u = l2(v); for (i in 0 until dim) acc[i] += u[i].toDouble() * frames; total += frames }
        if (total <= 0) return null
        return l2(FloatArray(dim) { (acc[it] / total).toFloat() })
    }

    data class Calibration(val threshold: Double, val quality: Double, val outlierIndex: Int?)

    /**
     * Leave-one-out calibration: each sample is scored against the centroid of the others. The acceptance threshold sits
     * below the user's own spread (mean − 2·sd − margin) and is clamped to [MIN_THRESHOLD, MAX_THRESHOLD].
     */
    fun calibrate(samples: List<FloatArray>): Calibration {
        require(samples.size >= 3) { "At least 3 samples are required" }
        val loo = samples.indices.map { i -> cosine(l2(samples[i]), centroid(samples.filterIndexed { j, _ -> j != i })) }
        val worst = loo.indices.minByOrNull { loo[it] }!!
        val mean = loo.average()
        val sd = sqrt(loo.sumOf { (it - mean) * (it - mean) } / loo.size)
        val outlier = if (loo[worst] < OUTLIER_SIMILARITY || (samples.size >= 4 && loo[worst] < mean - 3 * sd && mean - loo[worst] > 0.15)) worst else null
        val threshold = (mean - 2 * sd - 0.08).coerceIn(MIN_THRESHOLD, MAX_THRESHOLD)
        return Calibration(threshold, mean, outlier)
    }

    enum class Reason { MATCH, MISMATCH, TOO_SHORT }
    data class Decision(val matched: Boolean, val score: Double, val reason: Reason)

    fun decide(profile: FloatArray, probe: FloatArray, frames: Int, threshold: Double, minFrames: Int): Decision {
        if (frames < minFrames) return Decision(false, 0.0, Reason.TOO_SHORT)
        val score = cosine(profile, l2(probe))
        return if (score >= threshold) Decision(true, score, Reason.MATCH) else Decision(false, score, Reason.MISMATCH)
    }
}
