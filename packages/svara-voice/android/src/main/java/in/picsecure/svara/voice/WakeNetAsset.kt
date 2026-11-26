package `in`.picsecure.svara.voice

import android.content.Context

/** Loads Svara's wake model from the plugin assets once (WakeNet stays free of Android types, for JVM tests). */
internal object WakeNetAsset {
    @Volatile private var blob: ByteArray? = null

    /** The model is in the app and the native library loaded (every ABI the APK is built for). */
    fun available(context: Context): Boolean = RnNoise.available && load(context) != null

    fun open(context: Context): WakeNet.Detector? = load(context)?.let(WakeNet::open)

    private fun load(context: Context): ByteArray? = blob ?: try {
        context.assets.open(WakeNet.ASSET).use { it.readBytes() }.also { blob = it }
    } catch (_: Exception) { null }
}
