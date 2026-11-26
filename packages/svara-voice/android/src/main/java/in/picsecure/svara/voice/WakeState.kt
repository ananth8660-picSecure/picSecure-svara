package `in`.picsecure.svara.voice

import android.content.Context
import android.os.SystemClock
import org.json.JSONObject

/**
 * In-process coordination between the background wake service and the plugin (same app process).
 * - The plugin pauses wake listening while it records (only one recorder may use the microphone) and waits until the
 *   service has actually released it.
 * - The service reports status and "woke" events back to the plugin, which forwards them to JavaScript.
 */
object WakeState {
    const val EXTRA_WAKE = "in.picsecure.svara.voice.WAKE"
    /** When the wake launch was sent (elapsedRealtime). Android re-opens an app from Recents with its old launch
     *  intent, extras included — without this, opening Svara later would say "Yes? Listening" with nobody asking. */
    const val EXTRA_AT = "in.picsecure.svara.voice.AT"
    private const val FRESH_MS = 15_000L
    @Volatile private var pendingAt = 0L
    /** The service just asked the app to open for "Hey Svara" (or for a request only the app can do). */
    fun markPending(wake: Boolean, command: String?) { pendingAt = SystemClock.elapsedRealtime(); pendingLaunchWake = wake; pendingCommand = command }
    /** Pending only for a few seconds: an open that Android blocked must not fire later when the user opens Svara. */
    fun pendingFresh() = SystemClock.elapsedRealtime() - pendingAt in 0..FRESH_MS
    fun freshIntent(intent: android.content.Intent?): Boolean = intent != null &&
        (intent.flags and android.content.Intent.FLAG_ACTIVITY_LAUNCHED_FROM_HISTORY) == 0 &&
        SystemClock.elapsedRealtime() - intent.getLongExtra(EXTRA_AT, -1L) in 0..FRESH_MS
    /** After a conversation ends (or the card is closed) the wake word rests briefly, so its own last words, a
     *  closing sound or the room can't start a new one by itself. */
    @Volatile var quietUntil = 0L
    const val PREFS = "svara_wake"

    @Volatile var status: String = "stopped"; private set
    @Volatile var error: String? = null; private set
    @Volatile var running = false
    /** True while the app's screen is in front (set by the plugin from activity lifecycle callbacks). */
    @Volatile var appVisible = false
    /** Set when the service opened the app because of "Hey Svara"; consumed once by the app. */
    @Volatile var pendingLaunchWake = false
    /** A request heard with the app closed that only the app can do ("call Amma"); consumed once by the app. */
    @Volatile var pendingCommand: String? = null
    /** Who said "Hey Svara", when their voice was recognised (people list); consumed with the launch wake. */
    @Volatile var pendingPerson: String? = null
    @Volatile var sink: ((event: String, data: JSONObject) -> Unit)? = null
    /** Media volume before "Hey Svara" raised it, and the level Svara set (restored only if the user didn't change it). */
    @Volatile var volumeBefore = -1
    @Volatile var volumeSet = -1

    private val lock = Object()
    private val pauses = HashSet<String>()
    private var micHeld = false

    fun update(newStatus: String, newError: String? = null) {
        status = newStatus; error = newError
        sink?.invoke("wakeStatus", JSONObject().put("status", newStatus).put("error", newError ?: ""))
    }

    fun woke(source: String, person: String? = null) { sink?.invoke("wake", JSONObject().put("source", source).put("person", person ?: "")) }

    /** Each phrase the service compared (only while the app is open): drives the setup screen's live feedback. */
    fun heard(matched: Boolean, distance: Double, limit: Double, words: Boolean, noise: Double, reason: String? = null) {
        sink?.invoke("wakeHeard", JSONObject().put("matched", matched).put("distance", Math.round(distance * 1000) / 1000.0)
            .put("limit", Math.round(limit * 1000) / 1000.0).put("words", words).put("noise", Math.round(noise)).put("reason", reason ?: ""))
    }

    /** Stops wake capture for [reason] and waits (bounded) until the microphone is free. */
    fun pause(reason: String, waitMs: Long = 600) {
        synchronized(lock) {
            pauses += reason
            val end = SystemClock.elapsedRealtime() + waitMs
            while (running && micHeld) {
                val left = end - SystemClock.elapsedRealtime()
                if (left <= 0) break
                lock.wait(left)
            }
        }
    }

    /** Listening (or Svara's own voice) just ended: rest 1.5 s, so the end of an answer can't wake it again by itself. */
    fun resume(reason: String) = synchronized(lock) {
        if (pauses.remove(reason)) quietUntil = maxOf(quietUntil, SystemClock.elapsedRealtime() + 1_500L)
        lock.notifyAll()
    }

    fun pausedBy(): String? = synchronized(lock) { pauses.firstOrNull() }

    fun micHeld(held: Boolean) = synchronized(lock) { micHeld = held; lock.notifyAll() }

    /** Sleeps until resumed or [ms] elapse (used by the service while paused). */
    fun waitWhilePaused(ms: Long) = synchronized(lock) { if (pauses.isNotEmpty()) lock.wait(ms) }

    // Non-secret settings, so the phone can offer to turn listening back on after a restart.
    data class Config(val userKey: String, val language: String, val sensitivity: String, val requireVoiceId: Boolean, val pauseScreenOff: Boolean = true)

    fun saveConfig(context: Context, config: Config?) {
        val p = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit()
        if (config == null) p.putBoolean("enabled", false)
        else p.putBoolean("enabled", true).putString("userKey", config.userKey).putString("language", config.language)
            .putString("sensitivity", config.sensitivity).putBoolean("requireVoiceId", config.requireVoiceId).putBoolean("pauseScreenOff", config.pauseScreenOff)
        p.apply()
    }

    fun config(context: Context): Config? {
        val p = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
        if (!p.getBoolean("enabled", false)) return null
        val key = p.getString("userKey", null) ?: return null
        return Config(key, p.getString("language", "en") ?: "en", p.getString("sensitivity", "normal") ?: "normal", p.getBoolean("requireVoiceId", true), p.getBoolean("pauseScreenOff", true))
    }
}
