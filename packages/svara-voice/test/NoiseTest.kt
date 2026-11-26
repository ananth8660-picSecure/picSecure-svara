import `in`.picsecure.svara.voice.Downsampler3
import `in`.picsecure.svara.voice.RnNoise
import `in`.picsecure.svara.voice.SpeechEndpointer
import `in`.picsecure.svara.voice.Stream16k
import `in`.picsecure.svara.voice.WakeSegmenter
import java.io.File
import java.nio.ByteBuffer
import java.nio.ByteOrder
import kotlin.math.PI
import kotlin.math.log10
import kotlin.math.sin
import kotlin.math.sqrt
import kotlin.random.Random

private var failures = 0
private fun check(cond: Boolean, msg: String) { if (!cond) { failures++; println("FAIL: $msg") } else println("ok: $msg") }
private fun rms(a: ShortArray, from: Int = 0, to: Int = a.size): Double { var s = 0.0; for (i in from until to) s += a[i].toDouble() * a[i]; return sqrt(s / maxOf(1, to - from)) }
private fun db(x: Double) = 20 * log10(maxOf(x, 1e-9))

/** Traffic-like noise at 48 kHz: broadband rumble + engine harmonics + random bursts (horns/wind gusts). */
private fun traffic(n: Int, level: Double, seed: Int = 7): DoubleArray {
    val r = Random(seed); var lp = 0.0; val out = DoubleArray(n)
    for (i in 0 until n) {
        lp = lp * 0.97 + r.nextDouble(-1.0, 1.0) * 0.03 * 6 // rumble
        val engine = 0.35 * sin(2 * PI * 95 * i / 48_000.0) + 0.2 * sin(2 * PI * 190 * i / 48_000.0)
        val hiss = r.nextDouble(-1.0, 1.0) * 0.25
        val gust = if ((i / 24_000) % 5 == 3) r.nextDouble(-1.0, 1.0) * 0.4 else 0.0
        out[i] = (lp + engine + hiss + gust) * level
    }
    return out
}

fun main(args: Array<String>) {
    val dir = File(args.firstOrNull() ?: "test/fixtures/wake")
    // 48 → 16 kHz keeps speech frequencies and drops what 16 kHz cannot hold (no aliasing into speech).
    fun tone(hz: Double): Double {
        val d = Downsampler3(); val outs = ArrayList<Short>()
        val x = FloatArray(48_000) { (10_000 * sin(2 * PI * hz * it / 48_000.0)).toFloat() }
        d.process(x, x.size) { outs += it }
        val o = outs.drop(200).toShortArray(); return rms(o)
    }
    check(kotlin.math.abs(tone(1_000.0) - 7_071) < 7_071 * 0.05, "1 kHz passes at full level (${tone(1_000.0).toInt()})")
    check(tone(12_000.0) < 7_071 * 0.03, "12 kHz removed before 16 kHz (no aliasing) (${tone(12_000.0).toInt()})")
    val pass = Stream16k(null); pass.push48k(ShortArray(48_000) { (it % 100).toShort() }, 48_000)
    check(pass.available() == 16_000, "1 s at 48 kHz → 1 s at 16 kHz")

    // Endpointer/segmenter: a command barely louder than traffic still starts (ratio falls as noise rises).
    val ep = SpeechEndpointer(noSpeechMs = 4_000)
    val r = Random(3); var started = false
    for (f in 0 until 300) {
        val loud = f in 100..160
        val frame = ShortArray(320) { ((if (loud) 2_200.0 * sin(2 * PI * 220 * it / 16_000.0) * 1.41 else 0.0) + r.nextDouble(-1.0, 1.0) * 1_200 * 1.73).toInt().coerceIn(-32768, 32767).toShort() }
        val s = ep.process(frame); if (s.speaking || ep.state == SpeechEndpointer.State.SPEECH) started = true
        if (s.end != SpeechEndpointer.End.NONE) break
    }
    check(started, "speech at ~1.9× traffic noise is heard (old fixed 2.8× missed it)")
    val quiet = SpeechEndpointer(noSpeechMs = 3_000); var falseStart = false
    for (f in 0 until 200) { val frame = ShortArray(320) { (r.nextDouble(-1.0, 1.0) * 1_200 * 1.73).toInt().toShort() }; quiet.process(frame); if (quiet.state == SpeechEndpointer.State.SPEECH) falseStart = true }
    check(!falseStart, "steady traffic alone never counts as speech")

    // RNNoise (real network, host build): speech kept, traffic pushed down.
    if (!RnNoise.available) { println("skip: RNNoise native library not built on this computer"); finish(); return }
    val b = ByteBuffer.wrap(File(dir, "enroll-155.raw").readBytes()).order(ByteOrder.LITTLE_ENDIAN)
    val speech16 = ShortArray(b.remaining() / 2) { b.short }
    // 1 s noise only, then the phrase, then 0.5 s noise; at 48 kHz (linear upsampling of the 16 kHz recording).
    val lead = 48_000; val n = lead + speech16.size * 3 + 24_000
    val noise = traffic(n, 2_000.0)
    val clean = DoubleArray(n); for (i in speech16.indices) for (k in 0 until 3) {
        val a = speech16[i].toDouble(); val c = if (i + 1 < speech16.size) speech16[i + 1].toDouble() else a
        clean[lead + i * 3 + k] = (a + (c - a) * k / 3.0) * 1.6
    }
    val mixed = ShortArray(n) { (clean[it] + noise[it]).toInt().coerceIn(-32768, 32767).toShort() }
    fun run(filter: Boolean): ShortArray {
        val st = if (filter) RnNoise.open() else null
        val s = Stream16k(st?.let { f -> { i: FloatArray, o: FloatArray -> f.process(i, o) } })
        // Real time: 10 ms in, read out as it comes (the queue holds 1 s).
        val out = ArrayList<Short>(mixed.size / 3); val buf = ShortArray(480); val tmp = ShortArray(160)
        var i = 0
        while (i < mixed.size) { val n = minOf(480, mixed.size - i); System.arraycopy(mixed, i, buf, 0, n); s.push48k(buf, n); i += n
            var k: Int; do { k = s.pop(tmp, 0, tmp.size); for (j in 0 until k) out += tmp[j] } while (k > 0) }
        st?.close(); return out.toShortArray()
    }
    val plain = run(false); val filtered = run(true)
    // Noise-only part (skip the first 0.3 s while the network settles) vs the spoken part.
    val nA = 4_800; val nB = 15_000; val sA = 16_000; val sB = 16_000 + speech16.size
    val snrIn = db(rms(plain, sA, sB)) - db(rms(plain, nA, nB))
    val snrOut = db(rms(filtered, sA, sB)) - db(rms(filtered, nA, nB))
    println("   speech-to-noise: ${"%.1f".format(snrIn)} dB → ${"%.1f".format(snrOut)} dB; noise ${"%.0f".format(rms(plain, nA, nB))} → ${"%.0f".format(rms(filtered, nA, nB))} rms")
    check(snrOut - snrIn >= 10, "RNNoise improves speech-to-noise by ≥ 10 dB in traffic")
    check(rms(filtered, sA, sB) >= rms(plain, sA, sB) * 0.3, "the spoken part is kept")
    // The filtered stream is quieter between words, so the segmenter finds the phrase in traffic.
    val seg = WakeSegmenter(); var found = false; var i = 0
    while (i + 320 <= filtered.size) { if (seg.feed(filtered.copyOfRange(i, i + 320)) != null) found = true; i += 320 }
    check(found, "\"Hey Svara\" is cut out of filtered traffic audio")
    finish()
}
private fun finish() { if (failures > 0) { println("$failures failure(s)"); kotlin.system.exitProcess(1) }; println("PASS Noise") }
