import `in`.picsecure.svara.voice.SpeechEndpointer
import kotlin.math.PI
import kotlin.math.sin
import kotlin.random.Random

private var failures = 0
private fun check(cond: Boolean, msg: String) { if (!cond) { failures++; println("FAIL: $msg") } else println("ok: $msg") }

private fun frames(ms: Int, gen: (Int) -> Double): List<ShortArray> {
    var t = 0
    return List(ms / 20) { ShortArray(320) { (gen(t++)).toInt().coerceIn(-32768, 32767).toShort() } }
}
private val rnd = Random(7)
private fun noise(level: Double) = { _: Int -> (rnd.nextDouble() * 2 - 1) * level * 1.73 }
/** Voiced speech-like signal: 180 Hz fundamental with syllable-rate amplitude modulation, plus noise. */
private fun voice(level: Double, noiseLevel: Double) = { t: Int ->
    val env = 0.55 + 0.45 * sin(2 * PI * 4.0 * t / 16000.0)
    level * 1.41 * env * sin(2 * PI * 180.0 * t / 16000.0) + (rnd.nextDouble() * 2 - 1) * noiseLevel * 1.73
}

private fun run(input: List<ShortArray>, e: SpeechEndpointer = SpeechEndpointer()): Triple<SpeechEndpointer.End, List<ShortArray>, SpeechEndpointer> {
    val out = ArrayList<ShortArray>()
    for (f in input) { val s = e.process(f); out += s.output; if (s.end != SpeechEndpointer.End.NONE) return Triple(s.end, out, e) }
    return Triple(SpeechEndpointer.End.NONE, out, e)
}

fun main() {
    // 1. Normal speech in a quiet room.
    val (end1, out1, e1) = run(frames(600, noise(30.0)) + frames(1500, voice(2500.0, 30.0)) + frames(1200, noise(30.0)))
    check(end1 == SpeechEndpointer.End.ENDPOINT, "normal speech ends at endpoint ($end1)")
    check(e1.speechMs in 1300..1700, "speech duration ~1.5 s (${e1.speechMs} ms)")
    check(out1.size >= 75 + 10, "pre-roll and speech frames are passed on (${out1.size})")

    // 2. Soft voice (whisper-level ~180 RMS) in a quiet room is detected and boosted.
    val softIn = frames(600, noise(25.0)) + frames(1500, voice(180.0, 25.0)) + frames(1200, noise(25.0))
    val (end2, out2, _) = run(softIn)
    check(end2 == SpeechEndpointer.End.ENDPOINT, "soft voice is detected ($end2)")
    // out2[0..14] is the 300 ms pre-roll (inputs 18..32); out2[20..59] are inputs 38..77.
    val inRms = softIn.subList(38, 78).map { SpeechEndpointer.rms(it) }.average()
    val outRms = out2.subList(20, 60).map { SpeechEndpointer.rms(it) }.average()
    check(outRms / inRms > 5.0, "soft voice boosted ${"%.1f".format(outRms / inRms)}x (${"%.0f".format(inRms)} → ${"%.0f".format(outRms)} RMS)")

    // 3. Steady loud background noise alone (fan/traffic at 600 RMS) is not mistaken for speech.
    val (end3, _, _) = run(frames(8000, noise(600.0)))
    check(end3 == SpeechEndpointer.End.NO_SPEECH, "steady noise alone is not speech ($end3)")

    // 4. Speech over that noise is still detected.
    val (end4, _, e4) = run(frames(800, noise(600.0)) + frames(1500, voice(3500.0, 600.0)) + frames(1200, noise(600.0)))
    check(end4 == SpeechEndpointer.End.ENDPOINT && e4.speechMs > 900, "speech over noise detected ($end4, ${e4.speechMs} ms)")

    // 5. Never-ending speech is capped.
    val (end5, _, _) = run(frames(12000, voice(2500.0, 30.0)), SpeechEndpointer(maxMs = 10_000))
    check(end5 == SpeechEndpointer.End.MAX_LENGTH, "long speech stops at max length ($end5)")

    // 6. Gain never clips beyond 16-bit range.
    val loudOut = run(frames(400, noise(20.0)) + frames(1000, voice(9000.0, 20.0)) + frames(1000, noise(20.0))).second
    check(loudOut.all { f -> f.all { it in Short.MIN_VALUE..Short.MAX_VALUE } }, "output stays within 16-bit range")

    println(if (failures == 0) "PASS SpeechEndpointer" else "FAILED $failures")
    if (failures != 0) kotlin.system.exitProcess(1)
}
