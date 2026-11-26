import `in`.picsecure.svara.voice.VoiceprintMath
import kotlin.random.Random

// JVM unit test for the pure Voice ID math. Run: scripts in package.json ("test:kotlin").
private var failures = 0
private fun check(cond: Boolean, msg: String) { if (!cond) { failures++; println("FAIL: $msg") } else println("ok: $msg") }

/** Synthetic x-vectors: a speaker identity direction plus per-utterance variation, like real 128-d Vosk vectors. */
private fun speaker(seed: Int) = Random(seed).let { r -> FloatArray(128) { r.nextFloat() * 2 - 1 } }
private fun utterance(identity: FloatArray, seed: Int, variation: Float = 0.55f): FloatArray {
    val r = Random(seed)
    return FloatArray(identity.size) { identity[it] + (r.nextFloat() * 2 - 1) * variation }
}

fun main() {
    val owner = speaker(1)
    val other = speaker(2)
    val enroll = (10..14).map { utterance(owner, it) }
    val cal = VoiceprintMath.calibrate(enroll)
    val profile = VoiceprintMath.centroid(enroll)
    check(cal.threshold in VoiceprintMath.MIN_THRESHOLD..VoiceprintMath.MAX_THRESHOLD, "threshold ${"%.3f".format(cal.threshold)} within bounds")
    check(cal.outlierIndex == null, "clean enrollment has no outlier (quality ${"%.3f".format(cal.quality)})")

    var ownerAccepted = 0; var otherAccepted = 0
    for (i in 100 until 300) {
        if (VoiceprintMath.decide(profile, utterance(owner, i), 250, cal.threshold, 100).matched) ownerAccepted++
        if (VoiceprintMath.decide(profile, utterance(other, i), 250, cal.threshold, 100).matched) otherAccepted++
    }
    check(ownerAccepted >= 196, "owner accepted $ownerAccepted/200")
    check(otherAccepted == 0, "other speaker accepted $otherAccepted/200")
    // Ten different impostors.
    var impostors = 0
    for (s in 3..12) for (i in 0 until 20) if (VoiceprintMath.decide(profile, utterance(speaker(s), 1000 + i), 250, cal.threshold, 100).matched) impostors++
    check(impostors == 0, "10 impostors accepted $impostors/200")

    val short = VoiceprintMath.decide(profile, utterance(owner, 5000), 40, cal.threshold, 100)
    check(!short.matched && short.reason == VoiceprintMath.Reason.TOO_SHORT, "too-short utterance is not judged")

    val polluted = enroll.take(4) + listOf(utterance(other, 77))
    val pc = VoiceprintMath.calibrate(polluted)
    check(pc.outlierIndex == 4, "another person's sample during enrollment is flagged (index ${pc.outlierIndex})")

    check(Math.abs(VoiceprintMath.cosine(owner, owner) - 1.0) < 1e-9, "cosine(self) = 1")
    val mean = VoiceprintMath.weightedMean(listOf(utterance(owner, 1) to 100, utterance(owner, 2) to 0))
    check(mean != null && Math.abs(VoiceprintMath.cosine(mean, VoiceprintMath.l2(utterance(owner, 1))) - 1.0) < 1e-6, "zero-frame segments are ignored in weighting")
    var threw = false
    try { VoiceprintMath.l2(FloatArray(128)) } catch (_: IllegalArgumentException) { threw = true }
    check(threw, "all-zero vector is rejected")

    println(if (failures == 0) "PASS VoiceprintMath" else "FAILED $failures")
    if (failures != 0) kotlin.system.exitProcess(1)
}
