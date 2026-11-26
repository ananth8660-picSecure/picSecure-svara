package `in`.picsecure.svara

import android.annotation.SuppressLint
import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.content.Context
import android.content.Intent
import android.graphics.PixelFormat
import android.graphics.drawable.GradientDrawable
import android.os.Build
import android.os.IBinder
import android.provider.Settings
import android.view.Gravity
import android.view.MotionEvent
import android.view.View
import android.view.WindowManager
import android.widget.ImageView
import kotlin.math.abs

/**
 * Floating assistant bubble: a small Svara button over other apps. Tap → Svara opens, says "Yes?" and listens (same
 * path as "Hey Svara"). Drag to move; long-press to hide it. Uses the "Display over other apps" permission the owner
 * grants. A quiet notification shows while it is on (Android requires it so the bubble isn't stopped in the background).
 * The bubble never listens by itself and records nothing.
 */
class SvaraBubbleService : Service() {
    companion object {
        private const val CHANNEL = "svara_bubble"
        private const val NOTIFICATION_ID = 4711
        const val ACTION_STOP = "in.picsecure.svara.BUBBLE_STOP"
        @Volatile var running = false
        /** ServiceInfo.FOREGROUND_SERVICE_TYPE_SPECIAL_USE (API 34). */
        private const val FGS_SPECIAL_USE = 1 shl 30
        fun canShow(context: Context) = Settings.canDrawOverlays(context)
    }

    private var wm: WindowManager? = null
    private var bubble: View? = null

    override fun onBind(intent: Intent?): IBinder? = null

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        if (intent?.action == ACTION_STOP || !canShow(this)) { SvaraAndroidPlugin.setBubblePref(this, intent?.action != ACTION_STOP && SvaraAndroidPlugin.bubblePref(this)); stopSelf(); return START_NOT_STICKY }
        startInForeground()
        if (bubble == null) show()
        running = true
        return START_STICKY
    }

    private fun startInForeground() {
        val nm = getSystemService(NotificationManager::class.java)
        if (Build.VERSION.SDK_INT >= 26 && nm.getNotificationChannel(CHANNEL) == null)
            nm.createNotificationChannel(NotificationChannel(CHANNEL, "Svara bubble", NotificationManager.IMPORTANCE_MIN).apply { setShowBadge(false) })
        val flags = PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        val stop = PendingIntent.getService(this, 1, Intent(this, SvaraBubbleService::class.java).setAction(ACTION_STOP), flags)
        val n = (if (Build.VERSION.SDK_INT >= 26) Notification.Builder(this, CHANNEL) else @Suppress("DEPRECATION") Notification.Builder(this))
            .setSmallIcon(applicationInfo.icon).setContentTitle("Svara bubble is on").setContentText("Tap the bubble to talk to Svara.")
            .setOngoing(true).addAction(Notification.Action.Builder(null, "Hide bubble", stop).build()).build()
        if (Build.VERSION.SDK_INT >= 34) startForeground(NOTIFICATION_ID, n, FGS_SPECIAL_USE)
        else startForeground(NOTIFICATION_ID, n)
    }

    @SuppressLint("ClickableViewAccessibility")
    private fun show() {
        val w = getSystemService(WindowManager::class.java) ?: return
        val size = (56 * resources.displayMetrics.density).toInt()
        val view = ImageView(this).apply {
            setImageResource(applicationInfo.icon)
            val pad = size / 8; setPadding(pad, pad, pad, pad)
            background = GradientDrawable().apply { shape = GradientDrawable.OVAL; setColor(0xFF0B1630.toInt()); setStroke(size / 28, 0xFF6D8BFF.toInt()) }
            elevation = 12f
            contentDescription = "Svara — tap to talk"
        }
        val type = if (Build.VERSION.SDK_INT >= 26) WindowManager.LayoutParams.TYPE_APPLICATION_OVERLAY else @Suppress("DEPRECATION") WindowManager.LayoutParams.TYPE_PHONE
        val lp = WindowManager.LayoutParams(size, size, type, WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE or WindowManager.LayoutParams.FLAG_LAYOUT_NO_LIMITS, PixelFormat.TRANSLUCENT).apply {
            gravity = Gravity.TOP or Gravity.START; x = resources.displayMetrics.widthPixels - size - size / 4; y = resources.displayMetrics.heightPixels / 3
        }
        var downX = 0f; var downY = 0f; var startX = 0; var startY = 0; var moved = false; var downAt = 0L
        view.setOnTouchListener { _, e ->
            when (e.actionMasked) {
                MotionEvent.ACTION_DOWN -> { downX = e.rawX; downY = e.rawY; startX = lp.x; startY = lp.y; moved = false; downAt = e.eventTime; true }
                MotionEvent.ACTION_MOVE -> {
                    val dx = e.rawX - downX; val dy = e.rawY - downY
                    if (abs(dx) > size / 6 || abs(dy) > size / 6) moved = true
                    if (moved) { lp.x = startX + dx.toInt(); lp.y = startY + dy.toInt(); try { w.updateViewLayout(view, lp) } catch (_: Exception) {} }
                    true
                }
                MotionEvent.ACTION_UP -> {
                    when {
                        moved -> {}
                        e.eventTime - downAt > 700 -> { SvaraAndroidPlugin.setBubblePref(this, false); stopSelf() }
                        else -> openSvara()
                    }
                    true
                }
                else -> false
            }
        }
        try { w.addView(view, lp); wm = w; bubble = view } catch (_: Exception) { stopSelf() }
    }

    /** Same as "Hey Svara": the app opens, answers "Yes?" and listens. */
    private fun openSvara() {
        val launch = packageManager.getLaunchIntentForPackage(packageName) ?: return
        launch.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_SINGLE_TOP or Intent.FLAG_ACTIVITY_REORDER_TO_FRONT)
            .putExtra(`in`.picsecure.svara.voice.WakeState.EXTRA_WAKE, true)
        try { startActivity(launch) } catch (_: Exception) {}
    }

    override fun onDestroy() {
        running = false
        try { bubble?.let { wm?.removeView(it) } } catch (_: Exception) {}
        bubble = null
        super.onDestroy()
    }
}
