package `in`.picsecure.svara.voice

/**
 * Final "did the owner say Hey Svara?" decision (pure, JVM-testable). The phrase templates alone miss real calls —
 * said softly, faster, in traffic — so two backups apply to a near miss (a phrase close to the owner's recordings,
 * but not inside the threshold):
 *  1. Svara's own wake network (WakeNet) scored that same moment as "Hey Svara", or
 *  2. the owner said it again within a few seconds (people repeat when nothing happens).
 * Phrases far from the recordings ("Hey Sahara", "Hey Siri", "call Amma") never wake, whatever was heard.
 */
class WakeDecision(
    private val nearFactor: Double = NEAR_FACTOR,
    private val repeatFactor: Double = REPEAT_FACTOR,
    private val repeatWindowMs: Long = 6_000,
) {
    private var lastNearMiss = Long.MIN_VALUE / 2

    /** [words] = the wake network's verdict; asked only for a near miss. */
    fun decide(distance: Double, threshold: Double, nowMs: Long, words: () -> Boolean): Boolean {
        if (distance <= threshold) { lastNearMiss = Long.MIN_VALUE / 2; return true }
        // Absolute caps too: a relaxed (wider) setup threshold must not stretch the backups to "Hey Sahara" (≈0.178).
        if (distance > minOf(threshold * nearFactor, NEAR_CAP)) return false
        val repeated = distance <= minOf(threshold * repeatFactor, REPEAT_CAP) && nowMs - lastNearMiss <= repeatWindowMs
        lastNearMiss = nowMs
        if (repeated || words()) { lastNearMiss = Long.MIN_VALUE / 2; return true }
        return false
    }

    companion object {
        const val NEAR_FACTOR = 1.6
        const val REPEAT_FACTOR = 1.3
        const val NEAR_CAP = 0.165
        const val REPEAT_CAP = 0.15
    }
}
