package `in`.picsecure.svara.voice

import android.content.Context
import android.media.AudioDeviceInfo
import android.media.AudioManager
import kotlin.math.ceil

/**
 * "Hey Svara" with the media volume turned low: Svara raises it so its answer is heard — to 50 % on a headset /
 * Bluetooth or in a quiet room, 70 % on the speaker in noise (traffic, crowd, fan). Never lowers it; louder already
 * is left alone. When the conversation ends the volume goes back, unless the user changed it meanwhile.
 */
object VolumeBoost {
    private const val HEADSET = 0.5
    private const val QUIET = 0.5
    private const val NOISY = 0.7

    fun raise(context: Context, noisy: Boolean) {
        val am = context.getSystemService(Context.AUDIO_SERVICE) as? AudioManager ?: return
        try {
            val max = am.getStreamMaxVolume(AudioManager.STREAM_MUSIC)
            val cur = am.getStreamVolume(AudioManager.STREAM_MUSIC)
            if (max <= 0) return
            val target = ceil(max * (if (headset(am)) HEADSET else if (noisy) NOISY else QUIET)).toInt().coerceIn(1, max)
            if (cur >= target) return
            am.setStreamVolume(AudioManager.STREAM_MUSIC, target, 0)
            if (WakeState.volumeBefore < 0) WakeState.volumeBefore = cur
            WakeState.volumeSet = target
        } catch (_: Exception) { /* Do Not Disturb / fixed-volume device: speak at the current level */ }
    }

    fun restore(context: Context) {
        val before = WakeState.volumeBefore; val set = WakeState.volumeSet
        WakeState.volumeBefore = -1; WakeState.volumeSet = -1
        if (before < 0) return
        val am = context.getSystemService(Context.AUDIO_SERVICE) as? AudioManager ?: return
        try { if (am.getStreamVolume(AudioManager.STREAM_MUSIC) == set) am.setStreamVolume(AudioManager.STREAM_MUSIC, before, 0) } catch (_: Exception) {}
    }

    private fun headset(am: AudioManager): Boolean = try {
        am.getDevices(AudioManager.GET_DEVICES_OUTPUTS).any {
            it.type in setOf(AudioDeviceInfo.TYPE_WIRED_HEADSET, AudioDeviceInfo.TYPE_WIRED_HEADPHONES, AudioDeviceInfo.TYPE_BLUETOOTH_A2DP,
                AudioDeviceInfo.TYPE_BLUETOOTH_SCO, AudioDeviceInfo.TYPE_USB_HEADSET) || (android.os.Build.VERSION.SDK_INT >= 31 && it.type in setOf(26, 27)) // BLE headset/speaker
        }
    } catch (_: Exception) { false }
}
