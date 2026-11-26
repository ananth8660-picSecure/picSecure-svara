import `in`.picsecure.svara.voice.WakeMatcher
import `in`.picsecure.svara.voice.WakeSegmenter
import java.io.File
import java.nio.ByteBuffer
import java.nio.ByteOrder
import kotlin.math.PI
import kotlin.math.sin
import kotlin.random.Random

private var failures = 0
private fun check(cond: Boolean, msg: String) { if (!cond) { failures++; println("FAIL: $msg") } else println("ok: $msg") }

private lateinit var dir: File
private fun pcm(name: String): ShortArray {
    val b = ByteBuffer.wrap(File(dir, "$name.raw").readBytes()).order(ByteOrder.LITTLE_ENDIAN)
    return ShortArray(b.remaining() / 2) { b.short }
}

/** Streams audio through the live pipeline (segmenter → matcher) like the service does. Returns the best distance. */
private fun live(audio: ShortArray, templates: List<WakeMatcher.Template>): Double? {
    // Lead-in of the clip's own background, as the microphone would have heard before the phrase.
    val lead = audio.copyOfRange(0, 4800)
    val stream = lead + lead + audio + ShortArray(8000) { audio[it % 4800] }
    val seg = WakeSegmenter()
    var best: Double? = null
    var i = 0
    while (i + WakeSegmenter.FRAME_SAMPLES <= stream.size) {
        val window = seg.feed(stream.copyOfRange(i, i + WakeSegmenter.FRAME_SAMPLES))
        if (window != null) WakeMatcher.prepare(window)?.let { q -> val d = WakeMatcher.bestDistance(templates, q); best = minOf(best ?: d, d) }
        i += WakeSegmenter.FRAME_SAMPLES
    }
    return best
}

fun main(args: Array<String>) {
    dir = File(args.firstOrNull() ?: "test/fixtures/wake")
    check(dir.isDirectory, "fixtures at ${dir.path}")

    // 1. Setup: three recordings → consistent, threshold inside the safe range.
    val templates = listOf(140, 155, 170).map { WakeMatcher.prepare(pcm("enroll-$it")) }
    check(templates.all { it != null }, "all setup recordings contain speech")
    val t = templates.filterNotNull()
    val cal = WakeMatcher.calibrate(t)
    check(cal.outlierIndex == null, "consistent setup has no outlier")
    check(cal.threshold in WakeMatcher.MIN_THRESHOLD..WakeMatcher.MAX_THRESHOLD, "threshold ${"%.3f".format(cal.threshold)} clamped to safe range")
    // Python reference (make-wake-fixtures.py / prototype): threshold 0.0753.
    check(kotlin.math.abs(cal.threshold - 0.0753) < 0.01, "matches the reference implementation")

    // 2. The owner saying it differently, with a command after it, and in noise → wakes.
    for (name in listOf("pos-slow", "pos-fast", "pos-with-command", "pos-white-10db", "pos-pink-5db")) {
        val d = live(pcm(name), t)
        check(d != null && d <= cal.threshold, "$name wakes (${d?.let { "%.3f".format(it) }})")
    }
    // 3. Similar-sounding and other phrases → never wake, even at high sensitivity.
    val high = cal.threshold * WakeMatcher.Sensitivity.HIGH.factor
    for (name in listOf("neg-hey-sarah", "neg-hey-sahara", "neg-svara", "neg-hello-svara", "neg-hey-siri", "neg-call-amma", "neg-hey-sahara-white-10db")) {
        val d = live(pcm(name), t)
        check(d == null || d > high, "$name does not wake (${d?.let { "%.3f".format(it) }})")
    }
    // 4. Background noise alone produces no candidate (no CPU spent on matching).
    check(live(pcm("noise-only"), t) == null, "steady noise alone is not speech")

    // 5. Inconsistent setup (one recording is a different phrase) → that recording is flagged to redo.
    val bad = listOf(t[0], t[1], WakeMatcher.prepare(pcm("neg-call-amma"))!!)
    check(WakeMatcher.calibrate(bad).outlierIndex == 2, "a different phrase in setup is detected")

    // 5b. Setup tolerance: an odd take among good ones is skipped (never "mismatch"); odd takes only ask for one more.
    val amma = WakeMatcher.prepare(pcm("neg-call-amma"))!!
    val siri = WakeMatcher.prepare(pcm("neg-hey-siri"))!!
    val sel = WakeMatcher.select(listOf(t[0], amma, t[1], t[2]), 3, finalTake = false)
    check(sel != null && sel.indices == listOf(0, 2, 3) && !sel.relaxed, "the three agreeing takes are kept, the odd one skipped")
    check(sel != null && kotlin.math.abs(sel.threshold - cal.threshold) < 1e-9, "same threshold as a clean setup")
    check(WakeMatcher.select(listOf(t[0], amma, siri), 3, finalTake = false) == null, "no agreeing group yet → ask for one more take")
    check(WakeMatcher.select(t, 3, finalTake = false)?.indices == listOf(0, 1, 2), "clean setup keeps all three")
    val relaxed = WakeMatcher.select(listOf(t[0], amma, siri, WakeMatcher.prepare(pcm("neg-hey-sarah"))!!, WakeMatcher.prepare(pcm("neg-svara"))!!, t[1]), 3, finalTake = true)
    check(relaxed == null || (relaxed.threshold <= WakeMatcher.RELAXED_MAX_THRESHOLD && relaxed.threshold >= WakeMatcher.MAX_THRESHOLD), "final take: relaxed group, if any, keeps a bounded threshold")

    // 6. Storage round-trip keeps decisions identical.
    val profile = WakeMatcher.Profile(t, cal.threshold, 0.42, "te", 1234L)
    val back = WakeMatcher.decode(WakeMatcher.encode(profile))
    check(back.language == "te" && back.threshold == cal.threshold && back.speakerThreshold == 0.42 && back.templates.size == 3, "profile round-trip")
    val q = WakeMatcher.prepare(pcm("pos-slow"))!!
    check(WakeMatcher.bestDistance(back.templates, q) == WakeMatcher.bestDistance(t, q), "decoded templates give identical distances")
    var rejected = false
    try { WakeMatcher.decode(byteArrayOf(9, 0, 0)) } catch (_: Exception) { rejected = true }
    check(rejected, "unknown format rejected")

    // 7. Segmenter: a mid-sentence phrase is rescanned; candidates always start with background.
    val rnd = Random(3)
    val tone = { ms: Int, amp: Double -> ShortArray(ms * 16) { (amp * (0.6 + 0.4 * sin(2 * PI * 4 * it / 16000.0)) * sin(2 * PI * 200 * it / 16000.0) + rnd.nextDouble(-40.0, 40.0)).toInt().toShort() } }
    val quiet = { ms: Int -> ShortArray(ms * 16) { rnd.nextDouble(-40.0, 40.0).toInt().toShort() } }
    val seg = WakeSegmenter()
    val longTalk = quiet(800) + tone(3_000, 3000.0) + quiet(600)
    val windows = mutableListOf<ShortArray>()
    var i = 0
    while (i + 320 <= longTalk.size) { seg.feed(longTalk.copyOfRange(i, i + 320))?.let(windows::add); i += 320 }
    check(windows.size >= 3, "long speech is rescanned (${windows.size} windows)")
    check(windows.all { it.size <= (300 + 2_200 + 20) * 16 }, "windows are bounded to 2.5 s")
    check(windows.all { WakeSegmenter.rms(it.copyOfRange(0, 4000)) < 100 }, "every window starts with background")
    val start = System.nanoTime()
    repeat(20) { WakeMatcher.bestDistance(t, q) }
    val ms = (System.nanoTime() - start) / 20 / 1e6
    check(ms < 50, "one check costs ${"%.1f".format(ms)} ms on the JVM")

    if (failures > 0) { println("$failures failure(s)"); kotlin.system.exitProcess(1) }
    println("PASS WakeMatcher")
}
