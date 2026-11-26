package `in`.picsecure.svara.voice

import android.content.Context
import org.vosk.Model
import org.vosk.SpeakerModel
import java.io.File
import java.io.FileOutputStream

/**
 * Locates (and on first use, copies out of the APK/asset pack) the on-device Vosk models:
 *   assets/vosk-models/{en,te,hi}/  language models
 *   assets/vosk-models/spk/          speaker (x-vector) model for Voice ID
 * Copies are staged and validated before they replace anything, so a failed copy is never treated as installed.
 * Google Play installs download each language as its own pack ([LanguagePacks]); those files are used in place.
 * Loaded models are shared and leased ([acquire]/[release]) because loading takes seconds and 50–120 MB of RAM.
 */
class VoiceModels(private val context: Context) {
    private val root = File(context.filesDir, "vosk-models")
    private val loaded = HashMap<String, Model>()
    private val leases = HashMap<String, Int>()
    private var lastUsed: String? = null
    private var speaker: SpeakerModel? = null
    val packs = LanguagePacks(context)

    private fun langValid(dir: File) = File(dir, "am/final.mdl").isFile && File(dir, "conf/model.conf").isFile
    private fun spkValid(dir: File) = listOf("mfcc.conf", "final.ext.raw", "mean.vec", "transform.mat").all { File(dir, it).isFile }

    fun hasLanguage(code: String): Boolean = langValid(File(root, code)) || packModel(code) != null || assetExists("vosk-models/$code/am/final.mdl")
    /** Bundled in this APK (debug/sideload) — as opposed to a Play pack that may still need downloading. */
    fun bundled(code: String): Boolean = langValid(File(root, code)) || assetExists("vosk-models/$code/am/final.mdl")
    private fun packModel(code: String): File? = packs.modelDir(code)?.takeIf(::langValid)
    fun hasSpeakerModel(): Boolean = spkValid(File(root, "spk")) || assetExists("vosk-models/spk/final.ext.raw")

    private fun assetExists(path: String) = try { context.assets.open(path).close(); true } catch (_: Exception) { false }

    private fun provision(code: String, valid: (File) -> Boolean): File {
        val dest = File(root, code)
        if (valid(dest)) return dest
        val staging = File(root, "$code.installing").apply { deleteRecursively() }
        fun copy(asset: String, target: File) {
            val children = context.assets.list(asset) ?: emptyArray()
            if (children.isNotEmpty()) { target.mkdirs(); children.forEach { copy("$asset/$it", File(target, it)) } }
            else { target.parentFile?.mkdirs(); context.assets.open(asset).use { i -> FileOutputStream(target).use { o -> i.copyTo(o) } } }
        }
        copy("vosk-models/$code", staging)
        check(valid(staging)) { "MODEL_INCOMPLETE:$code" }
        dest.deleteRecursively()
        check(staging.renameTo(dest)) { "MODEL_INSTALL_FAILED:$code" }
        return dest
    }

    /**
     * Borrows a language model; pair every call with [release]. The app's listening and the background wake service
     * share one loaded copy, and a model in use is never closed under another caller.
     */
    @Synchronized
    fun acquire(code: String): Model {
        require(code in LANGS) { "Unsupported language $code" }
        val dir = File(root, code).takeIf(::langValid) ?: packModel(code) ?: provision(code, ::langValid)
        val model = loaded[code] ?: Model(dir.absolutePath).also { loaded[code] = it }
        leases[code] = (leases[code] ?: 0) + 1
        lastUsed = code
        closeIdle(keepLast = true)
        return model
    }

    @Synchronized
    fun release(code: String) {
        leases[code] = maxOf(0, (leases[code] ?: 1) - 1)
        closeIdle(keepLast = true)
    }

    /** Keeps at most the most recently used idle model loaded (each is 50–120 MB). */
    private fun closeIdle(keepLast: Boolean) {
        for (code in loaded.keys.toList()) if ((leases[code] ?: 0) == 0 && !(keepLast && code == lastUsed)) loaded.remove(code)?.close()
    }

    @Synchronized
    fun speakerModel(): SpeakerModel? {
        speaker?.let { return it }
        if (!hasSpeakerModel()) return null
        val dir = provision("spk", ::spkValid)
        return SpeakerModel(dir.absolutePath).also { speaker = it }
    }

    /** Frees memory that nobody is using (models in use, e.g. by the wake service, stay loaded). */
    @Synchronized
    fun releaseIdle(keepSpeaker: Boolean) {
        closeIdle(keepLast = false)
        if (!keepSpeaker && leases.values.all { it == 0 }) { speaker?.close(); speaker = null }
    }

    companion object {
        val LANGS = setOf("en", "te", "hi")
        @Volatile private var instance: VoiceModels? = null
        /** One process-wide instance shared by the plugin and the wake service. */
        fun shared(context: Context): VoiceModels =
            instance ?: synchronized(this) { instance ?: VoiceModels(context.applicationContext).also { instance = it } }
    }
}
