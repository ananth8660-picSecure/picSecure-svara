package `in`.picsecure.svara

import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.os.Build
import androidx.core.app.NotificationCompat
import androidx.core.app.NotificationManagerCompat
import android.Manifest
import android.content.pm.PackageManager
import androidx.core.content.ContextCompat

/** No background microphone. Notification is posted only when Android permits it. */
class SvaraReminderReceiver : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent) {
        val id = intent.getIntExtra("id", -1)
        if (id < 0) return
        // Ignore cancelled or replaced alarms; old broadcasts must not erase newer reminders.
        val scheduled = SvaraReminderStore.entries(context).firstOrNull { it.first == id } ?: return
        // Never deliver a stale alarm early. Some Android devices deliver inexact alarms late.
        if (scheduled.second > System.currentTimeMillis() + 1_000L) return
        SvaraReminderStore.remove(context, id)
        val manager = context.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
        val channelId = "svara_reminders"
        if (Build.VERSION.SDK_INT >= 26) {
            manager.createNotificationChannel(NotificationChannel(
                channelId, "Svara reminders", NotificationManager.IMPORTANCE_HIGH
            ))
        }
        if (Build.VERSION.SDK_INT >= 33 &&
            ContextCompat.checkSelfPermission(context, Manifest.permission.POST_NOTIFICATIONS)
            != PackageManager.PERMISSION_GRANTED) return
        val launch = context.packageManager.getLaunchIntentForPackage(context.packageName)
        val pending = launch?.let {
            PendingIntent.getActivity(context, 0, it,
                PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)
        }
        val notification = NotificationCompat.Builder(context, channelId)
            .setSmallIcon(android.R.drawable.ic_lock_idle_alarm)
            .setContentTitle("PicSecure Svara reminder")
            .setContentText(scheduled.third)
            .setAutoCancel(true)
            .setPriority(NotificationCompat.PRIORITY_HIGH)
            .apply { if (pending != null) setContentIntent(pending) }
            .build()
        try { NotificationManagerCompat.from(context).notify(id, notification) }
        catch (_: SecurityException) { /* Notifications disabled by user or device policy. */ }
    }
}
