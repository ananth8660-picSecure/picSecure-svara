package `in`.picsecure.svara

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.os.Build
import android.service.notification.NotificationListenerService
import android.service.notification.StatusBarNotification
import android.speech.tts.TextToSpeech
import com.getcapacitor.JSObject
import java.util.Locale

/**
 * Never persists notifications and never logs message bodies. With announcements on, a new notification is announced
 * by sender and app only ("New message from Ravi on WhatsApp. Should I read it?"); the text is read aloud only after
 * the owner says yes (app open) or taps "Read aloud" (app in background). "No" / "Stay silent" reads nothing.
 */
class SvaraNotificationListener : NotificationListenerService() {
    companion object {
        @Volatile var current: SvaraNotificationListener? = null
        private const val CHANNEL = "svara_announce"
        const val ACTION_READ = "in.picsecure.svara.READ_NOTIFICATION"
        const val ACTION_SILENT = "in.picsecure.svara.SILENT_NOTIFICATION"
        const val EXTRA_KEY = "key"

        fun idFor(key: String) = 7000 + (key.hashCode() and 0x3ff)
    }

    override fun onListenerConnected() { super.onListenerConnected(); current = this }
    override fun onListenerDisconnected() { if (current === this) current = null; super.onListenerDisconnected() }
    override fun onDestroy() { if (current === this) current = null; super.onDestroy() }

    fun readOnDemand(limit: Int): List<Map<String, String>> = try {
        activeNotifications.orEmpty().take(limit.coerceIn(1, 30)).mapNotNull { row(it) }
    } catch (_: SecurityException) { emptyList() }

    /**
     * "Any notifications?": how many messages per app right now (WhatsApp 3, LinkedIn 2), newest app first.
     * Skips Svara's own, ongoing ones (music, downloads, "listening") and group summaries, so nothing is counted
     * twice. A chat notification that holds several messages counts each one. Read live; nothing is stored.
     */
    fun summary(): List<Triple<String, Int, List<String>>> = try {
        val byApp = LinkedHashMap<String, Pair<Int, LinkedHashSet<String>>>()
        for (n in activeNotifications.orEmpty().sortedByDescending { it.postTime }) {
            if (!countable(n)) continue
            val extras = n.notification.extras ?: continue
            val who = (extras.getCharSequence(Notification.EXTRA_CONVERSATION_TITLE) ?: extras.getCharSequence(Notification.EXTRA_TITLE))?.toString().orEmpty().trim()
            @Suppress("DEPRECATION") val messages = extras.getParcelableArray(Notification.EXTRA_MESSAGES)?.size ?: 0
            val label = appLabel(n.packageName)
            val (count, senders) = byApp[label] ?: (0 to LinkedHashSet())
            if (who.isNotEmpty() && senders.size < 5) senders.add(who.take(40))
            byApp[label] = (count + maxOf(1, messages)) to senders
        }
        byApp.map { (app, v) -> Triple(app, v.first, v.second.toList()) }
    } catch (_: SecurityException) { emptyList() }

    /** The current notifications of one app (by its name as the user says it), newest first, at most [limit]. */
    fun forApp(app: String, limit: Int): List<Map<String, String>> = try {
        val want = app.lowercase().replace(Regex("[^\\p{L}\\p{N}]"), "")
        activeNotifications.orEmpty().sortedByDescending { it.postTime }.filter { countable(it) }
            .filter { appLabel(it.packageName).lowercase().replace(Regex("[^\\p{L}\\p{N}]"), "").let { l -> want.isNotEmpty() && (l.contains(want) || want.contains(l)) } }
            .mapNotNull { row(it) }.take(limit.coerceIn(1, 10))
    } catch (_: SecurityException) { emptyList() }

    /**
     * "Clear notifications" / "clear WhatsApp notifications": dismisses the clearable ones (all apps, or the named app)
     * like swiping them away. Ongoing ones (music, calls, navigation, downloads) and Svara's own are never touched.
     * Returns how many were cleared.
     */
    fun clear(app: String?): Int = try {
        val want = app?.lowercase()?.replace(Regex("[^\\p{L}\\p{N}]"), "")?.takeIf { it.isNotEmpty() }
        val gone = activeNotifications.orEmpty().filter { n ->
            n.isClearable && n.packageName != packageName &&
                (want == null || appLabel(n.packageName).lowercase().replace(Regex("[^\\p{L}\\p{N}]"), "").let { l -> l.contains(want) || want.contains(l) })
        }
        if (gone.isNotEmpty()) cancelNotifications(gone.map { it.key }.toTypedArray())
        gone.count { countable(it) }
    } catch (_: SecurityException) { 0 }

    private fun countable(n: StatusBarNotification): Boolean {
        if (n.packageName == packageName) return false
        val f = n.notification.flags
        if (f and Notification.FLAG_GROUP_SUMMARY != 0) return false
        if (f and (Notification.FLAG_ONGOING_EVENT or Notification.FLAG_FOREGROUND_SERVICE) != 0) return false
        val e = n.notification.extras ?: return false
        return !(e.getCharSequence(Notification.EXTRA_TITLE).isNullOrBlank() && e.getCharSequence(Notification.EXTRA_TEXT).isNullOrBlank())
    }

    /** Looked up live from the status bar each time, so a dismissed notification can no longer be read. */
    fun textFor(key: String): Map<String, String>? = try {
        activeNotifications.orEmpty().firstOrNull { it.key == key }?.let { row(it) }
    } catch (_: SecurityException) { null }

    private fun row(n: StatusBarNotification): Map<String, String>? {
        val extras = n.notification.extras ?: return null
        val title = extras.getCharSequence(Notification.EXTRA_TITLE)?.toString().orEmpty()
        val body = (extras.getCharSequence(Notification.EXTRA_BIG_TEXT) ?: extras.getCharSequence(Notification.EXTRA_TEXT))?.toString().orEmpty()
        if (title.isBlank() && body.isBlank()) return null
        return mapOf("app" to appLabel(n.packageName), "title" to title, "text" to body.take(600))
    }

    private fun appLabel(pkg: String): String = try {
        packageManager.getApplicationLabel(packageManager.getApplicationInfo(pkg, 0)).toString()
    } catch (_: Exception) { pkg }

    override fun onNotificationPosted(sbn: StatusBarNotification) {
        if (!SvaraAndroidPlugin.announceEnabled(this) || sbn.packageName == packageName) return
        val n = sbn.notification
        // Only things a person sent or wrote: no ongoing (music, downloads), no silent group summaries, no foreground services.
        if (sbn.isOngoing || (n.flags and Notification.FLAG_GROUP_SUMMARY) != 0 || (n.flags and Notification.FLAG_FOREGROUND_SERVICE) != 0) return
        if (n.category == Notification.CATEGORY_TRANSPORT || n.category == Notification.CATEGORY_PROGRESS || n.category == Notification.CATEGORY_SERVICE) return
        val r = row(sbn) ?: return
        val visible = SvaraAndroidPlugin.visible
        if (visible != null) {
            visible.emitNotification(JSObject().put("key", sbn.key).put("app", r["app"]).put("title", r["title"]))
            return
        }
        postChoice(sbn.key, r["app"].orEmpty(), r["title"].orEmpty())
    }

    /** App not in front: a quiet card with "Read aloud" / "Stay silent". Nothing is spoken until the owner taps. */
    private fun postChoice(key: String, app: String, title: String) {
        val nm = getSystemService(NotificationManager::class.java) ?: return
        if (Build.VERSION.SDK_INT >= 26 && nm.getNotificationChannel(CHANNEL) == null)
            nm.createNotificationChannel(NotificationChannel(CHANNEL, "Svara announcements", NotificationManager.IMPORTANCE_DEFAULT).apply { setSound(null, null) })
        val flags = PendingIntent.FLAG_UPDATE_CURRENT or (if (Build.VERSION.SDK_INT >= 23) PendingIntent.FLAG_IMMUTABLE else 0)
        fun action(a: String) = PendingIntent.getBroadcast(this, idFor(key) * 2 + (if (a == ACTION_READ) 0 else 1),
            Intent(this, SvaraNotificationActionReceiver::class.java).setAction(a).putExtra(EXTRA_KEY, key), flags)
        val who = title.ifBlank { app }
        val b = (if (Build.VERSION.SDK_INT >= 26) Notification.Builder(this, CHANNEL) else @Suppress("DEPRECATION") Notification.Builder(this))
            .setSmallIcon(applicationInfo.icon)
            .setContentTitle("Svara")
            .setContentText("New from $who on $app. Read it aloud?")
            .setAutoCancel(true)
            .setTimeoutAfter(10 * 60_000L)
            .addAction(Notification.Action.Builder(null, "Read aloud", action(ACTION_READ)).build())
            .addAction(Notification.Action.Builder(null, "Stay silent", action(ACTION_SILENT)).build())
        try { nm.notify(idFor(key), b.build()) } catch (_: SecurityException) { /* notifications off: stay silent */ }
    }
}

/** "Read aloud" reads that one notification with the system voice; "Stay silent" just clears the card. */
class SvaraNotificationActionReceiver : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent) {
        val key = intent.getStringExtra(SvaraNotificationListener.EXTRA_KEY) ?: return
        context.getSystemService(NotificationManager::class.java)?.cancel(SvaraNotificationListener.idFor(key))
        if (intent.action != SvaraNotificationListener.ACTION_READ) return
        val row = SvaraNotificationListener.current?.textFor(key) ?: return
        val text = listOf(row["title"], row["text"]).filter { !it.isNullOrBlank() }.joinToString(". ")
        if (text.isBlank()) return
        val pending = goAsync()
        val app = context.applicationContext
        var tts: TextToSpeech? = null
        tts = TextToSpeech(app) { status ->
            val engine = tts
            if (status != TextToSpeech.SUCCESS || engine == null) { engine?.shutdown(); pending.finish(); return@TextToSpeech }
            engine.language = Locale.getDefault()
            // The broadcast is released as soon as speech starts (the TTS service plays it), well inside the receiver time limit.
            var released = false
            val release = { if (!released) { released = true; pending.finish() } }
            engine.setOnUtteranceProgressListener(object : android.speech.tts.UtteranceProgressListener() {
                override fun onStart(id: String?) = release()
                override fun onDone(id: String?) { engine.shutdown(); release() }
                @Deprecated("Deprecated in Java") override fun onError(id: String?) { engine.shutdown(); release() }
            })
            if (engine.speak(text, TextToSpeech.QUEUE_FLUSH, null, "svara-notification") != TextToSpeech.SUCCESS) { engine.shutdown(); release() }
        }
    }
}
