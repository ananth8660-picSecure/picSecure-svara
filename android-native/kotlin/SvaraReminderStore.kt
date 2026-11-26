package `in`.picsecure.svara

import android.app.AlarmManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import org.json.JSONObject

/** App-private metadata for user-requested inexact reminders. */
object SvaraReminderStore {
    private const val PREFS = "svara_native_reminders"
    fun schedule(context: Context, id: Int, at: Long, label: String) {
        val intent = Intent(context, SvaraReminderReceiver::class.java).apply {
            putExtra("id", id); putExtra("label", label)
        }
        val pending = PendingIntent.getBroadcast(context, id, intent,
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)
        (context.getSystemService(Context.ALARM_SERVICE) as AlarmManager)
            .setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, at, pending)
    }
    fun save(context: Context, id: Int, at: Long, label: String) {
        val stored = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit()
            .putString(id.toString(), JSONObject().put("at", at).put("label", label).toString()).commit()
        if (!stored) throw IllegalStateException("REMINDER_PERSISTENCE_FAILED")
    }
    fun remove(context: Context, id: Int) {
        context.getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit().remove(id.toString()).apply()
    }
    fun entries(context: Context): List<Triple<Int, Long, String>> =
        context.getSharedPreferences(PREFS, Context.MODE_PRIVATE).all.mapNotNull { (key, value) ->
            try {
                val obj = JSONObject(value as String)
                Triple(key.toInt(), obj.getLong("at"), obj.getString("label"))
            } catch (_: Exception) { null }
        }
    fun cancel(context: Context, id: Int) {
        val pending = PendingIntent.getBroadcast(context, id,
            Intent(context, SvaraReminderReceiver::class.java),
            PendingIntent.FLAG_NO_CREATE or PendingIntent.FLAG_IMMUTABLE)
        if (pending != null) {
            (context.getSystemService(Context.ALARM_SERVICE) as AlarmManager).cancel(pending)
            pending.cancel()
        }
        remove(context, id)
    }
}
