package `in`.picsecure.svara.voice

import android.media.AudioManager
import android.media.ToneGenerator

/**
 * Short "speak now" tone before listening, like Google Assistant/Siri: on a bike or in traffic you can't watch the
 * screen. Played on the stream the person hears (headset call audio when the helmet microphone is in use).
 */
object Tones {
    /** Plays the start tone and returns how long to ignore the microphone for (its echo), in ms. */
    fun start(route: String): Int = try {
        val stream = if (route == "bluetooth") AudioManager.STREAM_VOICE_CALL else AudioManager.STREAM_MUSIC
        val tg = ToneGenerator(stream, 70)
        tg.startTone(ToneGenerator.TONE_PROP_BEEP, 120)
        Thread.sleep(150)
        tg.release()
        200
    } catch (_: Exception) { 0 }
}
