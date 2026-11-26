package `in`.picsecure.svara.voice

import java.io.ByteArrayInputStream
import java.io.ByteArrayOutputStream
import java.io.DataInputStream
import java.io.DataOutputStream

/**
 * People Svara knows by voice ("Hey Svara, this is Ananth") — pure, JVM-testable. Each person is a name and a
 * voiceprint (x-vector centroid, numbers, never audio) with their own threshold. Stored sealed with the phone's
 * hardware key (VoiceprintStore.saveSealed, name "people"); deletable one by one.
 */
object People {
    data class Person(val id: String, val name: String, val centroid: FloatArray, val threshold: Double, val createdAt: Long)
    data class Match(val person: Person, val score: Double)

    const val MAX_PEOPLE = 12
    /** Needed lead over the next most similar person, so two family members are never confused. */
    const val MARGIN = 0.05
    private const val FORMAT = 1

    /** A spoken name, tidied: letters (any script), spaces, dot, hyphen, apostrophe; at most 40 characters. */
    fun cleanName(raw: String): String? {
        val n = raw.trim().replace(Regex("[^\\p{L}\\p{M} .'-]"), "").replace(Regex("\\s+"), " ").trim().take(40)
        return n.takeIf { it.isNotEmpty() && Regex("\\p{L}").containsMatchIn(it) }
            ?.split(' ')?.joinToString(" ") { w -> w.replaceFirstChar { it.uppercaseChar() } }
    }

    /**
     * The best-matching person when they are clearly that person: score at or above their own threshold, and ahead of
     * the next person by [MARGIN]. Clips shorter than [minFrames] are never identified (too little voice).
     */
    fun identify(people: List<Person>, vector: FloatArray, frames: Int, minFrames: Int = 60): Match? {
        if (people.isEmpty() || frames < minFrames) return null
        val scored = people.map { Match(it, VoiceprintMath.cosine(it.centroid, vector)) }.sortedByDescending { it.score }
        val best = scored[0]
        if (best.score < best.person.threshold) return null
        if (scored.size > 1 && best.score - scored[1].score < MARGIN) return null
        return best
    }

    /** Adds or replaces (same name, case-insensitive) a person; oldest dropped beyond [MAX_PEOPLE]. */
    fun upsert(people: List<Person>, person: Person): List<Person> =
        (people.filterNot { it.name.equals(person.name, ignoreCase = true) } + person).sortedBy { it.createdAt }.takeLast(MAX_PEOPLE)

    fun encode(people: List<Person>): ByteArray {
        val bytes = ByteArrayOutputStream()
        DataOutputStream(bytes).use { o ->
            o.writeByte(FORMAT); o.writeInt(people.size)
            for (p in people) {
                o.writeUTF(p.id); o.writeUTF(p.name); o.writeDouble(p.threshold); o.writeLong(p.createdAt)
                o.writeInt(p.centroid.size); p.centroid.forEach(o::writeFloat)
            }
        }
        return bytes.toByteArray()
    }

    fun decode(data: ByteArray): List<Person> = DataInputStream(ByteArrayInputStream(data)).use { i ->
        require(i.readByte().toInt() == FORMAT) { "Unknown people format" }
        val n = i.readInt(); require(n in 0..MAX_PEOPLE) { "Bad people count" }
        List(n) {
            val id = i.readUTF(); val name = i.readUTF(); val threshold = i.readDouble(); val created = i.readLong()
            val dim = i.readInt(); require(dim in 1..2048) { "Bad voiceprint size" }
            Person(id, name, FloatArray(dim) { i.readFloat() }, threshold, created)
        }
    }
}
