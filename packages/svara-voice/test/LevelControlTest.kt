import `in`.picsecure.svara.voice.LevelControl
import kotlin.math.sin
import kotlin.math.sqrt

private fun check(ok: Boolean, what: String) { if (!ok) { System.err.println("FAIL: $what"); kotlin.system.exitProcess(1) } }
private fun tone(amp: Double) = ShortArray(1280) { (amp * sin(it * 0.2)).toInt().toShort() }
private fun rms(a: ShortArray) = sqrt(a.sumOf { it.toDouble() * it } / a.size)

fun main() {
    val out = ShortArray(1280)
    // A far / soft "Hey Svara" (RMS ~ 400) is raised toward a normal voice.
    val soft = LevelControl(); repeat(20) { soft.apply(tone(560.0), out) }
    check(rms(out) in 1_100.0..3_300.0, "soft call raised (rms ${rms(out)})")
    // A shout near the phone (RMS ~ 15 000) is lowered quickly (within 3 chunks = 240 ms) and never clips.
    val loud = LevelControl(); repeat(3) { loud.apply(tone(21_000.0), out) }
    check(rms(out) < 7_000 && out.all { it in -32_000..32_000 }, "shout lowered (rms ${rms(out)})")
    // Quiet background is left alone (no pumped-up fan or traffic hiss).
    val quiet = LevelControl(); repeat(20) { quiet.apply(tone(100.0), out) }
    check(quiet.gain in 0.99..1.01, "background not amplified")
    println("LevelControl: all passed")
}
