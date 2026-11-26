package `in`.picsecure.svara.voice

import android.app.Activity
import android.content.Context
import android.content.Intent
import android.graphics.Color
import android.graphics.drawable.ColorDrawable
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.view.Gravity
import android.view.WindowManager

/**
 * The invisible "assistant screen" opened when "Hey Svara" is heard while Svara is in the background — what Alexa /
 * Google Assistant do. Android gives the microphone to the phone's speech recogniser, and lets an app open other
 * apps, only while that app is in front. Without it, Svara said "Yes?" and then heard nothing (the recogniser got
 * silenced audio) and "open WhatsApp" was blocked. With it, Svara is "in front" for the few seconds of a request,
 * while the screen the person was on stays visible: the window is 1 × 1 pixel, see-through and lets every touch pass.
 * Its own task (not the app's), never in Recents, no animation; closed as soon as the conversation ends.
 */
class AssistActivity : Activity() {

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        window.setBackgroundDrawable(ColorDrawable(Color.TRANSPARENT))
        window.setDimAmount(0f)
        window.addFlags(WindowManager.LayoutParams.FLAG_NOT_TOUCHABLE or WindowManager.LayoutParams.FLAG_NOT_TOUCH_MODAL)
        window.attributes = window.attributes.apply { width = 1; height = 1; gravity = Gravity.TOP or Gravity.START }
        if (closing) { closing = false; finishQuietly() }
    }

    override fun onResume() {
        super.onResume()
        current = this
        val r = ready; ready = null
        r?.invoke()
    }

    override fun onDestroy() {
        if (current === this) current = null
        super.onDestroy()
    }

    @Suppress("DEPRECATION")
    private fun finishQuietly() { finish(); overridePendingTransition(0, 0) }

    companion object {
        private val main = Handler(Looper.getMainLooper())
        @Volatile private var current: AssistActivity? = null
        private var ready: (() -> Unit)? = null
        private var closing = false

        /** Svara in front now? (the recogniser hears, other apps open) */
        val inFront: Boolean get() = current != null

        /**
         * Brings Svara in front without covering the screen; [onReady] runs once it is (or never, if Android refuses —
         * the caller has its own short timeout). Needs "Display over other apps" (and Svara's overlay on screen).
         */
        fun open(context: Context, onReady: () -> Unit): Boolean {
            closing = false
            if (current != null) { onReady(); return true }
            ready = onReady
            return try {
                context.startActivity(Intent(context, AssistActivity::class.java).addFlags(
                    Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_NO_ANIMATION or Intent.FLAG_ACTIVITY_EXCLUDE_FROM_RECENTS or Intent.FLAG_ACTIVITY_NO_USER_ACTION))
                true
            } catch (_: Exception) { ready = null; false }
        }

        /** The conversation is over: gone at once (and if it is still opening, as soon as it opens). */
        fun close() = main.post {
            ready = null
            val a = current
            if (a == null) { closing = true; main.postDelayed({ closing = false }, 3_000); return@post }
            current = null
            a.finishQuietly()
        }
    }
}
