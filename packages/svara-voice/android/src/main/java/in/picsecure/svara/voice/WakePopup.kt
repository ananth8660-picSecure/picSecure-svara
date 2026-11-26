package `in`.picsecure.svara.voice

import android.animation.ObjectAnimator
import android.animation.ValueAnimator
import android.content.Context
import android.content.Intent
import android.graphics.PixelFormat
import android.graphics.Typeface
import android.graphics.drawable.GradientDrawable
import android.os.Build
import android.os.Handler
import android.os.Looper
import android.text.TextUtils
import android.util.TypedValue
import android.view.Gravity
import android.view.View
import android.view.WindowManager
import android.widget.FrameLayout
import android.widget.ImageView
import android.widget.LinearLayout
import android.widget.TextView
import org.json.JSONObject

/**
 * The small "Hey Svara" pill shown over any app (Android "Display over other apps"): only Svara's state, one line —
 * "Yes?", "Listening…", "Thinking…", "Svara" while it speaks (the answer is spoken, never printed here). It sits at
 * the top centre just below the camera / status bar and never covers the camera hole. Tapping opens Svara; × only
 * hides the pill — Svara keeps listening and doing what was asked in the background.
 *
 * While a conversation lasts, a 1-pixel see-through [anchor] window stays on screen too (also when the pill is
 * hidden): Android 14 / 15 lets an app with "Display over other apps" open other apps from the background only while
 * one of its overlay windows is visible — without it "open WhatsApp" was silently blocked.
 * Updated by the app (in front / alive) or by [BackgroundAssistant] (app closed); it closes itself after 25 s without news.
 */
object WakePopup {
    private val main = Handler(Looper.getMainLooper())
    private var view: View? = null
    private var title: TextView? = null
    private var body: TextView? = null
    private var heard: TextView? = null
    private var speaker: TextView? = null
    private var pulse: ObjectAnimator? = null
    private var anchor: View? = null
    /** × pressed: the pill stays hidden for the rest of this conversation (the anchor stays). */
    private var userHidden = false
    private val autoHide = Runnable { hideNow(if (nativeHandler != null) "closed" else null) }
    private const val FAILSAFE_MS = 25_000L
    /** Set while [BackgroundAssistant] runs the conversation: it gets the card's taps instead of the app. */
    @Volatile var nativeHandler: ((String) -> Unit)? = null
    private fun tell(action: String) { val h = nativeHandler; if (h != null) h(action) else WakeState.sink?.invoke("wakePopup", JSONObject().put("action", action)) }

    fun show(context: Context, titleText: String, bodyText: String?, state: String = "listening", heardText: String? = null) = main.post {
        val app = context.applicationContext
        if (Build.VERSION.SDK_INT >= 23 && !android.provider.Settings.canDrawOverlays(app)) return@post
        if (anchor == null) addAnchor(app)
        main.removeCallbacks(autoHide); main.postDelayed(autoHide, FAILSAFE_MS)
        if (userHidden) return@post
        if (view == null) create(app)
        // One line, the state only: what was heard and the answer are not printed (the answer is spoken).
        title?.text = titleText
        heard?.visibility = View.GONE
        body?.visibility = View.GONE
        // Listening: the ring pulses; thinking: it pulses faster; answering: still, and 🔊 appears to hear the answer.
        when (state) {
            "listening" -> { pulse?.duration = 1200; if (pulse?.isStarted != true) pulse?.start() }
            "thinking" -> { pulse?.duration = 600; if (pulse?.isStarted != true) pulse?.start() }
            else -> { pulse?.cancel(); view?.findViewWithTag<View>("ring")?.alpha = 0f }
        }
        speaker?.visibility = View.GONE
    }

    /** The 1-pixel see-through overlay that lets Svara open apps while it works in the background (see above). */
    private fun addAnchor(c: Context) {
        val wm = c.getSystemService(Context.WINDOW_SERVICE) as WindowManager
        val v = View(c)
        val type = if (Build.VERSION.SDK_INT >= 26) WindowManager.LayoutParams.TYPE_APPLICATION_OVERLAY else @Suppress("DEPRECATION") WindowManager.LayoutParams.TYPE_PHONE
        val lp = WindowManager.LayoutParams(1, 1, type,
            WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE or WindowManager.LayoutParams.FLAG_NOT_TOUCHABLE or WindowManager.LayoutParams.FLAG_LAYOUT_IN_SCREEN,
            PixelFormat.TRANSLUCENT).apply { gravity = Gravity.TOP or Gravity.START }
        try { wm.addView(v, lp); anchor = v } catch (_: Exception) { anchor = null }
    }

    /** × : hide the pill only; the conversation (listening, opening apps, answering) goes on. */
    private fun collapse() {
        userHidden = true
        pulse?.cancel()
        val v = view ?: return
        view = null; title = null; body = null; heard = null; speaker = null; pulse = null
        try { (v.context.getSystemService(Context.WINDOW_SERVICE) as WindowManager).removeView(v) } catch (_: Exception) {}
        tell("hidden")
    }

    fun hide() = main.post { hideNow(null) }

    val showing: Boolean get() = view != null || anchor != null

    private fun dp(c: Context, v: Float) = TypedValue.applyDimension(TypedValue.COMPLEX_UNIT_DIP, v, c.resources.displayMetrics).toInt()

    private fun create(c: Context) {
        val wm = c.getSystemService(Context.WINDOW_SERVICE) as WindowManager
        val screenW = c.resources.displayMetrics.widthPixels
        val card = LinearLayout(c).apply {
            orientation = LinearLayout.HORIZONTAL; gravity = Gravity.CENTER_VERTICAL
            setPadding(dp(c, 6f), dp(c, 6f), dp(c, 4f), dp(c, 6f))
            background = GradientDrawable().apply { cornerRadius = dp(c, 28f).toFloat(); setColor(0xF20B1220.toInt()); setStroke(dp(c, 1f), 0x447C9CFF) }
            elevation = dp(c, 10f).toFloat()
            minimumHeight = dp(c, 44f)
        }
        val mark = FrameLayout(c).apply { layoutParams = LinearLayout.LayoutParams(dp(c, 34f), dp(c, 34f)) }
        val ring = View(c).apply {
            tag = "ring"; alpha = 0f
            background = GradientDrawable().apply { shape = GradientDrawable.OVAL; setStroke(dp(c, 2f), 0xFF22D3EE.toInt()) }
            layoutParams = FrameLayout.LayoutParams(dp(c, 34f), dp(c, 34f))
        }
        val icon = ImageView(c).apply {
            setImageDrawable(try { c.packageManager.getApplicationIcon(c.packageName) } catch (_: Exception) { null })
            layoutParams = FrameLayout.LayoutParams(dp(c, 28f), dp(c, 28f), Gravity.CENTER)
        }
        mark.addView(ring); mark.addView(icon)
        pulse = ObjectAnimator.ofFloat(ring, View.ALPHA, 0.9f, 0f).apply { duration = 1200; repeatCount = ValueAnimator.INFINITE }
        // As wide as the words, at most ~86 % of the screen: a small pill for "Yes?", a short card for an answer.
        val maxText = (screenW * 0.86f).toInt() - dp(c, 34f + 36f + 36f + 24f)
        val texts = LinearLayout(c).apply {
            orientation = LinearLayout.VERTICAL
            layoutParams = LinearLayout.LayoutParams(LinearLayout.LayoutParams.WRAP_CONTENT, LinearLayout.LayoutParams.WRAP_CONTENT).apply { marginStart = dp(c, 10f); marginEnd = dp(c, 4f) }
        }
        title = TextView(c).apply { setTextColor(0xFFF8FAFC.toInt()); textSize = 14f; typeface = Typeface.DEFAULT_BOLD; maxLines = 1; ellipsize = TextUtils.TruncateAt.END; maxWidth = maxText }
        heard = TextView(c).apply { setTextColor(0xFF94A3B8.toInt()); textSize = 13f; setTypeface(null, Typeface.ITALIC); maxLines = 1; ellipsize = TextUtils.TruncateAt.END; visibility = View.GONE; maxWidth = maxText }
        body = TextView(c).apply { setTextColor(0xFFE2E8F0.toInt()); textSize = 13.5f; maxLines = 4; ellipsize = TextUtils.TruncateAt.END; visibility = View.GONE; maxWidth = maxText }
        texts.addView(title); texts.addView(heard); texts.addView(body)
        val close = TextView(c).apply {
            text = "✕"; setTextColor(0xFF94A3B8.toInt()); textSize = 16f; gravity = Gravity.CENTER
            layoutParams = LinearLayout.LayoutParams(dp(c, 34f), dp(c, 34f))
            contentDescription = "Hide"
            setOnClickListener { collapse() }
        }
        speaker = TextView(c).apply {
            text = "🔊"; textSize = 15f; gravity = Gravity.CENTER; visibility = View.GONE
            layoutParams = LinearLayout.LayoutParams(dp(c, 34f), dp(c, 34f))
            background = GradientDrawable().apply { shape = GradientDrawable.OVAL; setColor(0x3322D3EE) }
            contentDescription = "Read aloud"
            // Reads (or stops reading) the answer; the card stays.
            setOnClickListener { tell("speak"); main.removeCallbacks(autoHide); main.postDelayed(autoHide, FAILSAFE_MS) }
        }
        card.addView(mark); card.addView(texts); card.addView(speaker); card.addView(close)
        card.setOnClickListener {
            hideNow("opened")
            c.packageManager.getLaunchIntentForPackage(c.packageName)?.let { it.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_REORDER_TO_FRONT); try { c.startActivity(it) } catch (_: Exception) {} }
        }
        val type = if (Build.VERSION.SDK_INT >= 26) WindowManager.LayoutParams.TYPE_APPLICATION_OVERLAY else @Suppress("DEPRECATION") WindowManager.LayoutParams.TYPE_PHONE
        val lp = WindowManager.LayoutParams(
            WindowManager.LayoutParams.WRAP_CONTENT, WindowManager.LayoutParams.WRAP_CONTENT, type,
            WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE or WindowManager.LayoutParams.FLAG_LAYOUT_IN_SCREEN, PixelFormat.TRANSLUCENT
        ).apply {
            // Top centre, just below the status bar (where the camera hole is): never over the camera itself.
            gravity = Gravity.TOP or Gravity.CENTER_HORIZONTAL; y = statusBar(c) + dp(c, 6f)
            windowAnimations = android.R.style.Animation_Toast
        }
        try { wm.addView(card, lp); view = card } catch (_: Exception) { view = null }
    }

    private fun statusBar(c: Context): Int {
        val id = c.resources.getIdentifier("status_bar_height", "dimen", "android")
        return if (id > 0) c.resources.getDimensionPixelSize(id) else dp(c, 28f)
    }

    private fun hideNow(reason: String?) {
        main.removeCallbacks(autoHide)
        pulse?.cancel()
        userHidden = false
        // A launch that was just asked for gets a moment to start before the anchor goes.
        anchor?.let { a -> anchor = null; main.postDelayed({ try { (a.context.getSystemService(Context.WINDOW_SERVICE) as WindowManager).removeView(a) } catch (_: Exception) {} }, 1_500) }
        val v = view ?: run { if (reason != null) tell(reason); return }
        view = null; title = null; body = null; heard = null; speaker = null; pulse = null
        try { (v.context.getSystemService(Context.WINDOW_SERVICE) as WindowManager).removeView(v) } catch (_: Exception) {}
        // Tell the app: × stops the conversation; tapping opens the full assistant.
        if (reason != null) tell(reason)
    }
}
