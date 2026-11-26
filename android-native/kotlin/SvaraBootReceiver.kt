package `in`.picsecure.svara

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent

/** Restore only still-future user-requested reminders after device restart. */
class SvaraBootReceiver : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent) {
        if (intent.action != Intent.ACTION_BOOT_COMPLETED && intent.action != Intent.ACTION_MY_PACKAGE_REPLACED) return
        for ((id, at, label) in SvaraReminderStore.entries(context)) {
            if (at <= System.currentTimeMillis()) {
                SvaraReminderStore.remove(context, id)
            } else {
                try { SvaraReminderStore.schedule(context, id, at, label) }
                catch (_: Exception) { /* OS restrictions may prevent restoration */ }
            }
        }
    }
}
