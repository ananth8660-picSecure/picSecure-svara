import `in`.picsecure.svara.voice.speechParts

private fun check(ok: Boolean, what: String) { if (!ok) { System.err.println("FAIL: $what"); kotlin.system.exitProcess(1) } }

fun main() {
    val te = "హైదరాబాద్ తెలంగాణ రాజధాని. ఇది చార్మినార్‌కు ప్రసిద్ధి! జనాభా సుమారు కోటి."
    check(speechParts(te, 4000) == listOf(te), "short Telugu text is one piece, unchanged")
    val long = (1..120).joinToString(" ") { "Sentence number $it is here." }
    val parts = speechParts(long, 200)
    check(parts.all { it.length <= 200 }, "every piece fits the engine limit")
    check(parts.joinToString(" ") == long, "pieces join back to exactly the original text")
    val noStops = (1..300).joinToString(" ") { "పదం$it" }
    val p2 = speechParts(noStops, 100)
    check(p2.all { it.length <= 100 } && p2.joinToString(" ") == noStops, "text without full stops is cut at spaces, nothing lost")
    check(speechParts("  \n ", 100).isEmpty(), "blank text has nothing to speak")
    println("SpeechText: all passed")
}
