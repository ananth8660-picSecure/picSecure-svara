package `in`.picsecure.svara.voice

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.os.Build

/**
 * After a restart or app update Android does not allow a microphone service to start by itself (and Svara would not
 * want to listen without the user knowing). If "Hey Svara" was on, offer one tap to turn it back on.
 */
class WakeBootReceiver : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent) {
        if (intent.action != Intent.ACTION_BOOT_COMPLETED && intent.action != Intent.ACTION_MY_PACKAGE_REPLACED) return
        if (Build.VERSION.SDK_INT < 26) return
        val config = WakeState.config(context) ?: return
        val manager = context.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
        if (!manager.areNotificationsEnabled()) return
        val t = { k: WakeText.Key -> WakeText.get(config.language, k) }
        manager.createNotificationChannel(NotificationChannel(SvaraWakeService.CHANNEL_ALERTS, t(WakeText.Key.CHANNEL_ALERTS), NotificationManager.IMPORTANCE_HIGH).apply { setSound(null, null) })
        val launch = context.packageManager.getLaunchIntentForPackage(context.packageName) ?: return
        val tap = PendingIntent.getActivity(context, 5, launch, PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)
        manager.notify(SvaraWakeService.NOTIFY_RESTART, Notification.Builder(context, SvaraWakeService.CHANNEL_ALERTS)
            .setSmallIcon(R.drawable.svara_wake_notification)
            .setContentTitle(t(WakeText.Key.RESTART_TITLE)).setContentText(t(WakeText.Key.RESTART_TEXT))
            .setContentIntent(tap).setAutoCancel(true).build())
    }
}
