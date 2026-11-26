import `in`.picsecure.svara.voice.WakeDecision
import `in`.picsecure.svara.voice.WakeMatcher
import `in`.picsecure.svara.voice.WakeSegmenter
import java.io.File
import java.nio.ByteBuffer
import java.nio.ByteOrder

private var failures = 0
private fun check(cond: Boolean, msg: String) { if (!cond) { failures++; println("FAIL: $msg") } else println("ok: $msg") }
private lateinit var dir: File
private fun pcm(name: String): ShortArray {
    val b = ByteBuffer.wrap(File(dir, "$name.raw").readBytes()).order(ByteOrder.LITTLE_ENDIAN)
    return ShortArray(b.remaining() / 2) { b.short }
}
private fun live(audio: ShortArray, templates: List<WakeMatcher.Template>): Double? {
    val lead = audio.copyOfRange(0, 4800)
    val stream = lead + lead + audio + ShortArray(8000) { audio[it % 4800] }
    val seg = WakeSegmenter(); var best: Double? = null; var i = 0
    while (i + WakeSegmenter.FRAME_SAMPLES <= stream.size) {
        seg.feed(stream.copyOfRange(i, i + WakeSegmenter.FRAME_SAMPLES))?.let { w -> WakeMatcher.prepare(w)?.let { q -> val d = WakeMatcher.bestDistance(templates, q); best = minOf(best ?: d, d) } }
        i += WakeSegmenter.FRAME_SAMPLES
    }
    return best
}

fun main(args: Array<String>) {
    dir = File(args.firstOrNull() ?: "test/fixtures/wake")
    val t = listOf(140, 155, 170).mapNotNull { WakeMatcher.prepare(pcm("enroll-$it")) }
    val th = WakeMatcher.calibrate(t).threshold
    // Similar phrases stay asleep even when the wake network (wrongly) agrees and when repeated.
    for (name in listOf("neg-hey-sarah", "neg-hey-sahara", "neg-svara", "neg-hello-svara", "neg-hey-siri", "neg-call-amma", "neg-hey-sahara-white-10db")) {
        val d = live(pcm(name), t) ?: continue
        val dec = WakeDecision()
        val woke = dec.decide(d, th, 0, { true }) || dec.decide(d, th, 2_000, { true })
        check(!woke, "$name stays asleep with backups (d=${"%.3f".format(d)}, near limit ${"%.3f".format(th * WakeDecision.NEAR_FACTOR)})")
    }
    // A near miss wakes when the words were heard, or on a quick repeat; not on a single unheard try.
    val near = th * 1.2
    check(WakeDecision().decide(near, th, 0, { true }), "near miss + words heard → wake")
    val rep = WakeDecision()
    check(!rep.decide(near, th, 0, { false }), "single near miss, words not heard → no wake")
    check(rep.decide(near, th, 3_000, { false }), "said again within 6 s → wake")
    val late = WakeDecision(); late.decide(near, th, 0, { false })
    check(!late.decide(near, th, 9_000, { false }), "repeat after 9 s is a new first try")
    // A relaxed setup (wide threshold) still never stretches the backups to "Hey Sahara".
    check(!WakeDecision().decide(0.178, WakeMatcher.RELAXED_MAX_THRESHOLD, 0, { true }), "relaxed setup: Hey Sahara (0.178) stays asleep")
    var asked = false
    WakeDecision().decide(th * 0.5, th, 0, { asked = true; true })
    check(!asked, "a clear match never runs the recogniser")
    asked = false
    WakeDecision().decide(th * 3, th, 0, { asked = true; true })
    check(!asked, "far phrases never run the recogniser (battery)")
    // Personal setup never gets stuck: three takes said very differently still finish setup.
    val far = listOf("neg-hey-siri", "neg-call-amma", "enroll-140").mapNotNull { WakeMatcher.prepare(pcm(it)) }
    val forced = WakeMatcher.select(far, 3, finalTake = true)
    check(forced != null && forced.relaxed && forced.threshold == WakeMatcher.RELAXED_MAX_THRESHOLD, "3 very different takes are accepted (relaxed, widest limit)")
    if (failures > 0) { println("$failures failure(s)"); kotlin.system.exitProcess(1) }
    println("PASS WakeDecision")
}
