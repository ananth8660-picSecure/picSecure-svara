package `in`.picsecure.svara.voice

import org.json.JSONObject
import org.vosk.Recognizer

/** x-vector of a short clip (for Voice ID on "Hey Svara"). Null when the clip is too short for the speaker model. */
internal object SpeakerVector {
    class Result(val vector: FloatArray, val frames: Int)

    fun of(models: VoiceModels, language: String, pcm: ShortArray): Result? {
        val spk = models.speakerModel() ?: return null
        val model = models.acquire(language)
        try {
            Recognizer(model, WakeMatcher.SAMPLE_RATE.toFloat(), spk).use { rec ->
                val vectors = mutableListOf<Pair<FloatArray, Int>>()
                fun collect(json: String?) {
                    val o = try { JSONObject(json ?: return) } catch (_: Exception) { return }
                    val arr = o.optJSONArray("spk") ?: return
                    val frames = o.optInt("spk_frames", 0)
                    if (arr.length() > 0 && frames > 0) vectors += FloatArray(arr.length()) { arr.getDouble(it).toFloat() } to frames
                }
                val chunk = ByteArray(640)
                var i = 0
                while (i < pcm.size) {
                    val n = minOf(320, pcm.size - i)
                    for (k in 0 until n) { val v = pcm[i + k].toInt(); chunk[2 * k] = v.toByte(); chunk[2 * k + 1] = (v shr 8).toByte() }
                    if (rec.acceptWaveForm(chunk, n * 2)) collect(rec.result)
                    i += n
                }
                collect(rec.finalResult)
                val v = VoiceprintMath.weightedMean(vectors) ?: return null
                return Result(v, vectors.sumOf { it.second })
            }
        } finally {
            models.release(language)
        }
    }
}
