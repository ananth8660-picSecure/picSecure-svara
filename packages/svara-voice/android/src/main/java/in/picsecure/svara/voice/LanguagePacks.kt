package `in`.picsecure.svara.voice

import android.content.Context
import com.google.android.play.core.assetpacks.AssetPackManager
import com.google.android.play.core.assetpacks.AssetPackManagerFactory
import com.google.android.play.core.assetpacks.AssetPackState
import com.google.android.play.core.assetpacks.AssetPackStateUpdateListener
import com.google.android.play.core.assetpacks.model.AssetPackStatus
import java.io.File

/**
 * Google Play build: each offline voice language is its own on-demand asset pack (svara_lang_en / _te / _hi), so the
 * Play download stays small and a phone only fetches the language its owner uses. Play stores a downloaded pack as
 * plain files, which Vosk reads directly (no second copy). Sideloaded/debug APKs carry the models in assets instead
 * and never use this; every call here is safe without Play (it reports "unavailable").
 */
class LanguagePacks(private val context: Context) {
    data class Progress(val language: String, val status: String, val downloaded: Long, val total: Long)

    private val manager: AssetPackManager? = try { AssetPackManagerFactory.getInstance(context.applicationContext) } catch (_: Throwable) { null }

    /** Folder holding vosk-models/<code>/ inside the downloaded pack, or null if not downloaded / not a Play install. */
    fun modelDir(code: String): File? = try {
        manager?.getPackLocation(packName(code))?.assetsPath()?.let { File(it, "vosk-models/$code") }?.takeIf { it.isDirectory }
    } catch (_: Throwable) { null }

    /**
     * Downloads the pack (Wi-Fi or mobile data; Play asks the user itself for very large downloads on mobile data).
     * [onUpdate] gets progress; it ends with "completed", "failed", "canceled", "waiting_for_wifi" or "unavailable".
     */
    fun fetch(code: String, onUpdate: (Progress) -> Unit) {
        val m = manager ?: run { onUpdate(Progress(code, "unavailable", 0, 0)); return }
        val pack = packName(code)
        lateinit var listener: AssetPackStateUpdateListener
        listener = AssetPackStateUpdateListener { state: AssetPackState ->
            if (state.name() != pack) return@AssetPackStateUpdateListener
            val status = statusName(state.status())
            onUpdate(Progress(code, status, state.bytesDownloaded(), state.totalBytesToDownload()))
            if (status in FINAL) try { m.unregisterListener(listener) } catch (_: Throwable) {}
        }
        try {
            m.registerListener(listener)
            m.fetch(listOf(pack)).addOnFailureListener {
                try { m.unregisterListener(listener) } catch (_: Throwable) {}
                onUpdate(Progress(code, "unavailable", 0, 0))
            }
        } catch (_: Throwable) { onUpdate(Progress(code, "unavailable", 0, 0)) }
    }

    companion object {
        fun packName(code: String) = "svara_lang_$code"
        private val FINAL = setOf("completed", "failed", "canceled", "waiting_for_wifi", "unavailable", "requires_confirmation")
        fun statusName(s: Int) = when (s) {
            AssetPackStatus.PENDING -> "pending"
            AssetPackStatus.DOWNLOADING -> "downloading"
            AssetPackStatus.TRANSFERRING -> "transferring"
            AssetPackStatus.COMPLETED -> "completed"
            AssetPackStatus.FAILED -> "failed"
            AssetPackStatus.CANCELED -> "canceled"
            AssetPackStatus.WAITING_FOR_WIFI -> "waiting_for_wifi"
            AssetPackStatus.REQUIRES_USER_CONFIRMATION -> "requires_confirmation"
            AssetPackStatus.NOT_INSTALLED -> "not_installed"
            else -> "unknown"
        }
    }
}
