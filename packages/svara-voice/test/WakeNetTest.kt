import `in`.picsecure.svara.voice.LevelControl
import `in`.picsecure.svara.voice.WakeGate
import `in`.picsecure.svara.voice.WakeSegmenter
import `in`.picsecure.svara.voice.WakeNet
import java.io.File
import java.nio.ByteBuffer
import java.nio.ByteOrder

private var failures = 0
private fun check(ok: Boolean, what: String) { if (ok) println("ok: $what") else { failures++; println("FAIL: $what") } }

private fun pcm(f: File): ShortArray {
    val b = ByteBuffer.wrap(f.readBytes()).order(ByteOrder.LITTLE_ENDIAN)
    return ShortArray(b.remaining() / 2) { b.short }
}

/** Runs a clip through the network like the wake service: 80 ms chunks, the normal-sensitivity trigger. */
private fun wakes(net: WakeNet.Detector, audio: ShortArray, sensitivity: String = "normal", level: LevelControl? = null): Pair<Boolean, Float> {
    net.reset()
    val trigger = WakeNet.Trigger(); val th = WakeNet.thresholds(sensitivity)
    var woke = false; var best = 0f
    var i = 0
    val out = ShortArray(WakeNet.CHUNK)
    while (i + WakeNet.CHUNK <= audio.size) {
        val raw = audio.copyOfRange(i, i + WakeNet.CHUNK)
        val s = net.push(if (level != null) { level.apply(raw, out); out } else raw, true)
        if (s > best) best = s
        if (trigger.feed(s, th)) woke = true
        i += WakeNet.CHUNK
    }
    return woke to best
}


/** Like the phone's wake service: the gate decides when the network looks (1.5 s hold), the level is evened first. */
/** Exactly like the phone's wake service: segmenter (clear speech → normal check), gate (faint rise → stricter
 *  check), level control, 1.5 s hold. */
private fun wakesLikePhone(net: WakeNet.Detector, audio: ShortArray): Boolean {
    net.reset()
    val trigger = WakeNet.Trigger(); val th = WakeNet.thresholds("normal"); val strict = WakeNet.playingThresholds(th)
    val gate = WakeGate(); val level = LevelControl(); val seg = WakeSegmenter()
    val out = ShortArray(WakeNet.CHUNK); var lastRise = -100_000L; var lastSpeech = -100_000L; var woke = false; var i = 0; var t = 0L
    val frame = ShortArray(WakeSegmenter.FRAME_SAMPLES)
    while (i + WakeNet.CHUNK <= audio.size) {
        val raw = audio.copyOfRange(i, i + WakeNet.CHUNK)
        for (f in 0 until WakeNet.CHUNK / WakeSegmenter.FRAME_SAMPLES) { raw.copyInto(frame, 0, f * frame.size, (f + 1) * frame.size); seg.feed(frame); if (seg.speaking) lastSpeech = t }
        if (gate.active(raw)) lastRise = t
        level.apply(raw, out)
        val sc = net.push(out, t - lastSpeech < 1_500 || t - lastRise < 1_500)
        if (trigger.feed(sc, if (t - lastSpeech < 1_500) th else strict)) woke = true
        i += WakeNet.CHUNK; t += 80
    }
    return woke
}
private fun rmsOf(a: ShortArray) = kotlin.math.sqrt(a.sumOf { it.toDouble() * it } / a.size.coerceAtLeast(1))
/** [speech] with [noise] (looped) underneath at [snrDb]; 1.5 s of the noise alone first (the room before you speak). */
private fun mix(speech: ShortArray, noise: ShortArray, snrDb: Double, speechGain: Double = 1.0): ShortArray {
    val lead = 24_000; val out = ShortArray(lead + speech.size)
    val sp = rmsOf(speech) * speechGain; val nz = rmsOf(noise).coerceAtLeast(1.0)
    val k = sp / Math.pow(10.0, snrDb / 20) / nz
    for (j in out.indices) {
        val v = (if (j >= lead) speech[j - lead] * speechGain else 0.0) + noise[j % noise.size] * k
        out[j] = v.coerceIn(-32768.0, 32767.0).toInt().toShort()
    }
    return out
}

fun main(args: Array<String>) {
    val blob = File(args.getOrElse(0) { "android/src/main/assets/svara-wake.bin" })
    val dir = File(args.getOrElse(1) { "test/fixtures/wakenet" })
    check(blob.isFile && blob.length() > 2_000_000, "wake model present (${blob.length()} bytes)")
    val net = WakeNet.open(blob.readBytes())
    if (net == null) {
        // No C compiler on this computer: the native part can't run here (the APK build still compiles it).
        println("SKIP WakeNet: native library not built on this computer")
        return
    }
    check(WakeNet.open(ByteArray(64)) == null, "a broken model file is refused, not crashed on")
    val files = dir.listFiles { f -> f.name.endsWith(".raw") }.orEmpty().sortedBy { it.name }
    check(files.count { it.name.startsWith("pos-") } >= 4 && files.count { it.name.startsWith("neg-") } >= 4, "fixtures: held-out voices and look-alikes")
    for (f in files) {
        val (woke, best) = wakes(net, pcm(f))
        val want = f.name.startsWith("pos-")
        check(woke == want, "${f.name}: ${if (want) "wakes" else "stays asleep"} (best score ${"%.3f".format(best)})")
    }
    // The service evens out the level first (LevelControl): a soft / far call and a shout both wake; look-alikes don't.
    val scaled = { a: ShortArray, k: Double -> ShortArray(a.size) { (a[it] * k).coerceIn(-32768.0, 32767.0).toInt().toShort() } }
    for (f in files) {
        val want = f.name.startsWith("pos-")
        val a = pcm(f)
        check(wakes(net, a, level = LevelControl()).first == want, "${f.name} with level control: ${if (want) "wakes" else "stays asleep"}")
        if (want) {
            check(wakes(net, scaled(a, 0.12), level = LevelControl()).first, "${f.name} said softly or far away (12 percent level): wakes")
            check(wakes(net, scaled(a, 2.5), level = LevelControl()).first, "${f.name} shouted (2.5x, peaks clipped): wakes")
        } else check(!wakes(net, scaled(a, 4.0), level = LevelControl()).first, "${f.name} loud: still stays asleep")
    }
    // Like the phone (gate + level): soft from across a room, and in noise — people talking nearby (babble) and
    // traffic-like hiss — at 6 dB (the voice only twice as loud as the noise); look-alikes in the same noise don't wake.
    val babble = pcm(files.first { it.name == "neg-speech.raw" })
    val rnd = java.util.Random(7); val hiss = ShortArray(48_000) { (rnd.nextGaussian() * 900).toInt().toShort() }
    var softOk = 0; var babbleOk = 0; var hissOk = 0; var loudHissOk = 0; var posN = 0
    for (f in files) {
        val a = pcm(f); val want = f.name.startsWith("pos-")
        if (want) {
            posN++
            if (wakesLikePhone(net, mix(a, hiss, 30.0, speechGain = 0.05))) softOk++
            if (wakesLikePhone(net, mix(a, babble, 10.0))) babbleOk++
            if (wakesLikePhone(net, mix(a, hiss, 6.0))) hissOk++
            // Very loud traffic: the voice no louder than the noise.
            if (wakesLikePhone(net, mix(a, hiss, 0.0))) loudHissOk++
        } else if (f.name != "neg-speech.raw") {
            check(!wakesLikePhone(net, mix(a, hiss, 6.0)), "${f.name} in noise: stays asleep")
            check(!wakesLikePhone(net, mix(a, babble, 6.0)), "${f.name} with people talking: stays asleep")
            // (At 0 dB "Hey Sahara" sounds like "Hey Svara" even to the plain network: look-alikes are checked at 6 dB.)
        }
    }
    println("   soft call (5 % level): $softOk/$posN · traffic 6 dB: $hissOk/$posN · very loud traffic 0 dB: $loudHissOk/$posN · a person talking nearby 10 dB: $babbleOk/$posN")
    check(softOk == posN, "a soft call from across the room always wakes")
    check(hissOk == posN, "in traffic noise (voice twice the noise): always wakes")
    // (The RNNoise filter in front of the wake network was tried: it made "Hey Sahara" in loud traffic wake it, so the
    // wake word listens unfiltered; commands after it do use the filter.)
    check(loudHissOk >= posN - 2, "in very loud traffic (voice = noise): wakes in most tries")
    check(babbleOk >= 4, "with someone talking nearby: wakes in most tries (a voice as loud as yours stays hard)")
    // Faint talking far away (a TV in the next room, people outside) for a long time, raised by the level control:
    // never "Yes?" by itself.
    val longTalk = ShortArray(16_000 * 60) { (babble[it % babble.size] * 0.06).toInt().toShort() }
    check(!wakesLikePhone(net, longTalk), "a minute of faint talking far away never wakes it")
    check(!wakesLikePhone(net, mix(ShortArray(16_000 * 3), babble, 0.0, 0.0).also { for (j in it.indices) it[j] = (babble[j % babble.size] * 1.0).toInt().toShort() }), "people talking alone never wake it")
    // Silence and quiet room: nothing to compute, never wakes.
    check(!wakes(net, ShortArray(16000 * 4)).first, "silence never wakes")
    // Battery: skipping the network during silence, then speech: the missing history is filled in, so a phrase right
    // after silence is still caught.
    val pos = files.first { it.name.startsWith("pos-") }
    net.reset()
    val audio = pcm(pos); val trigger = WakeNet.Trigger(); val th = WakeNet.thresholds("normal")
    var woke = false; var i = 0; val speechFrom = audio.size - 2 * 16000
    while (i + WakeNet.CHUNK <= audio.size) {
        if (trigger.feed(net.push(audio.copyOfRange(i, i + WakeNet.CHUNK), i >= speechFrom), th)) woke = true
        i += WakeNet.CHUNK
    }
    check(woke, "network off in silence, on for the last 2 s: still wakes")
    // Speed of one 80 ms step with the network running (the phone is slower than a PC, but this catches regressions).
    val noise = ShortArray(WakeNet.CHUNK) { ((it * 7919) % 2000 - 1000).toShort() }
    repeat(30) { net.push(noise, true) }
    val t0 = System.nanoTime(); repeat(100) { net.push(noise, true) }
    val ms = (System.nanoTime() - t0) / 1e6 / 100
    println("   one 80 ms step: ${"%.1f".format(ms)} ms on this computer")
    check(ms < 40, "fast enough to run in real time")
    net.close()
    if (failures > 0) { println("$failures failure(s)"); kotlin.system.exitProcess(1) }
    // Sure enough to say "Yes?" aloud only for a clear, strong call with the phone silent; else a silent wake.
    val normal = WakeNet.thresholds("normal")
    check(WakeNet.sure(0.97f, normal, clear = true, playing = false)) { "clear strong call → Yes?" }
    check(!WakeNet.sure(0.87f, normal, clear = true, playing = false)) { "just over the line → silent wake" }
    check(!WakeNet.sure(0.99f, normal, clear = false, playing = false)) { "faint rise (TV / far) → silent wake" }
    check(!WakeNet.sure(0.99f, normal, clear = true, playing = true)) { "phone playing sound → silent wake" }
    val tr = WakeNet.Trigger(); repeat(3) { tr.feed(0.9f, normal) }; check(tr.feed(0.9f, normal) && kotlin.math.abs(tr.lastAverage - 0.9f) < 1e-4f) { "average reported" }
    // Personal setup: the network alone wakes only when all but certain; else the owner's recordings must agree.
    check(WakeNet.certain(0.98f, clear = true, playing = false)) { "certain clear call" }
    check(!WakeNet.certain(0.93f, clear = true, playing = false)) { "strong but not certain → recordings must agree" }
    check(!WakeNet.certain(0.99f, clear = false, playing = false) && !WakeNet.certain(0.99f, clear = true, playing = true)) { "faint / phone playing → recordings must agree" }
    check(WakeNet.PERSONAL_ASSIST in 1.1..1.5) { "lenient, not loose" }
    println("PASS WakeNet")
}
