import `in`.picsecure.svara.voice.People
import kotlin.random.Random

private var failures = 0
private fun check(cond: Boolean, msg: String) { if (!cond) { failures++; println("FAIL: $msg") } else println("ok: $msg") }
private fun unit(v: FloatArray): FloatArray { val n = kotlin.math.sqrt(v.sumOf { it.toDouble() * it }).toFloat(); return FloatArray(v.size) { v[it] / n } }
private fun near(base: FloatArray, noise: Float, r: Random) = unit(FloatArray(base.size) { base[it] + r.nextFloat() * noise - noise / 2 })

fun main() {
    val r = Random(11)
    val ananth = unit(FloatArray(128) { r.nextFloat() - 0.5f })
    val priya = unit(FloatArray(128) { r.nextFloat() - 0.5f })
    val people = listOf(People.Person("1", "Ananth", ananth, 0.6, 1), People.Person("2", "Priya", priya, 0.6, 2))
    check(People.identify(people, near(ananth, 0.05f, r), 120)?.person?.name == "Ananth", "Ananth's voice → Ananth")
    check(People.identify(people, near(priya, 0.05f, r), 120)?.person?.name == "Priya", "Priya's voice → Priya")
    val stranger = unit(FloatArray(128) { r.nextFloat() - 0.5f })
    check(People.identify(people, stranger, 120) == null, "a stranger is nobody (no guessing)")
    check(People.identify(people, near(ananth, 0.05f, r), 30) == null, "too short a clip is not identified")
    // Two very similar voices: no name rather than the wrong name.
    val twin = People.Person("3", "Twin", near(ananth, 0.02f, r), 0.6, 3)
    check(People.identify(people + twin, near(ananth, 0.05f, r), 120) == null, "too close to call between two people → no name")
    val again = People.upsert(people, People.Person("9", "ananth", ananth, 0.62, 9))
    check(again.size == 2 && again.count { it.name.equals("ananth", true) } == 1, "re-introducing replaces, never duplicates")
    val back = People.decode(People.encode(people))
    check(back.map { it.name } == listOf("Ananth", "Priya") && back[0].centroid.contentEquals(ananth) && back[1].threshold == 0.6, "sealed bytes round-trip")
    check(People.cleanName("  ravi   teja!! ") == "Ravi Teja", "names tidied")
    check(People.cleanName("అనంత్") == "అనంత్", "Telugu names kept")
    check(People.cleanName("123") == null, "digits only is not a name")
    var many = emptyList<People.Person>(); for (i in 0 until 20) many = People.upsert(many, People.Person("$i", "P$i", ananth, 0.6, i.toLong()))
    check(many.size == People.MAX_PEOPLE && many.first().name == "P8", "at most ${People.MAX_PEOPLE}, oldest dropped")
    if (failures > 0) { println("$failures failure(s)"); kotlin.system.exitProcess(1) }
    println("PASS People")
}
