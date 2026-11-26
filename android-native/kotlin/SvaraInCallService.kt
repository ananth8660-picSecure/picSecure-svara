package `in`.picsecure.svara

import android.telecom.Call
import android.telecom.InCallService
import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Intent
import android.os.Build
import android.os.Handler
import android.os.Looper

/** Call lifecycle belongs to Android Telecom. Available only after the user explicitly
 * chooses Svara as the default phone app; never persists phone numbers or call logs. */
class SvaraInCallService : InCallService() {
    private val callbacks = mutableMapOf<Call, Call.Callback>()
    override fun onCallAdded(call: Call) {
        super.onCallAdded(call)
        synchronized(lock) { activeCalls.add(call) }
        val callback = object : Call.Callback() {
            override fun onStateChanged(changedCall: Call, state: Int) {
                if (state != Call.STATE_RINGING && incoming() == null)
                    getSystemService(NotificationManager::class.java)?.cancel(7314)
                if (state == Call.STATE_RINGING) showIncomingNotification()
                if (state == Call.STATE_DISCONNECTED) synchronized(lock) { activeCalls.remove(changedCall) }
            }
        }
        synchronized(lock) { callbacks[call] = callback }
        call.registerCallback(callback)
        if (call.state == Call.STATE_RINGING) showIncomingNotification()
    }
    override fun onCallRemoved(call: Call) {
        synchronized(lock) { activeCalls.remove(call); callbacks.remove(call)?.let { call.unregisterCallback(it) } }
        synchronized(dtmfLock) {
            if (toneCall === call) {
                stopTone?.let { dtmfHandler.removeCallbacks(it) }
                try { call.stopDtmfTone() } catch (_: Exception) {}
                toneCall = null
                stopTone = null
            }
        }
        if (incoming() == null) getSystemService(NotificationManager::class.java)?.cancel(7314)
        super.onCallRemoved(call)
    }
    override fun onDestroy() {
        getSystemService(NotificationManager::class.java)?.cancel(7314)
        synchronized(lock) {
            callbacks.forEach { (call, callback) -> call.unregisterCallback(callback) }
            callbacks.clear()
            activeCalls.clear()
        }
        synchronized(dtmfLock) {
            stopTone?.let { dtmfHandler.removeCallbacks(it) }
            try { toneCall?.stopDtmfTone() } catch (_: Exception) {}
            toneCall = null
            stopTone = null
        }
        super.onDestroy()
    }
    private fun showIncomingNotification() {
        val manager = getSystemService(NotificationManager::class.java) ?: return
        val channel = "svara_incoming_calls"
        if (Build.VERSION.SDK_INT >= 26) {
            manager.createNotificationChannel(NotificationChannel(channel, "Incoming calls", NotificationManager.IMPORTANCE_HIGH))
        }
        val intent = Intent(this, SvaraCallActivity::class.java).apply {
            flags = Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_SINGLE_TOP
        }
        val pending = PendingIntent.getActivity(this, 7314, intent,
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)
        val builder = if (Build.VERSION.SDK_INT >= 26) Notification.Builder(this, channel) else Notification.Builder(this)
        val notification = builder.setSmallIcon(android.R.drawable.sym_call_incoming)
            .setContentTitle("Incoming call")
            .setContentText("Tap to answer or decline")
            .setCategory(Notification.CATEGORY_CALL)
            .setContentIntent(pending)
            .setAutoCancel(false)
            .build()
        try { manager.notify(7314, notification) } catch (_: SecurityException) { /* notification permission not granted */ }
    }
    companion object {
        private val lock = Any()
        private val activeCalls = mutableSetOf<Call>()
        private val dtmfHandler = Handler(Looper.getMainLooper())
        private val dtmfLock = Any()
        private var toneCall: Call? = null
        private var stopTone: Runnable? = null
        // Do not mistake a second (outgoing/held) call for the incoming call.
        fun currentCall(): Call? = synchronized(lock) {
            activeCalls.firstOrNull { it.state == Call.STATE_ACTIVE }
                ?: activeCalls.firstOrNull { it.state == Call.STATE_DIALING || it.state == Call.STATE_CONNECTING }
                ?: activeCalls.firstOrNull { it.state == Call.STATE_RINGING }
                ?: activeCalls.firstOrNull { it.state == Call.STATE_HOLDING }
        }
        fun callCount(): Int = synchronized(lock) { activeCalls.count { it.state != Call.STATE_DISCONNECTED } }
        fun disconnectCurrent(): Boolean {
            val call = currentCall() ?: return false
            return try { call.disconnect(); true } catch (_: SecurityException) { false }
                catch (_: IllegalStateException) { false }
        }
        fun sendDtmf(digit: Char): Boolean {
            if (digit !in "0123456789*#") return false
            val call = currentCall()?.takeIf { it.state == Call.STATE_ACTIVE } ?: return false
            return try {
                synchronized(dtmfLock) {
                    stopTone?.let { dtmfHandler.removeCallbacks(it) }
                    toneCall?.let { try { it.stopDtmfTone() } catch (_: Exception) {} }
                    call.playDtmfTone(digit)
                    toneCall = call
                    val stop = Runnable {
                        synchronized(dtmfLock) {
                            if (toneCall === call) {
                                try { call.stopDtmfTone() } catch (_: Exception) {}
                                toneCall = null
                                stopTone = null
                            }
                        }
                    }
                    stopTone = stop
                    dtmfHandler.postDelayed(stop, 180L)
                }
                true
            } catch (_: SecurityException) { false } catch (_: IllegalStateException) { false }
        }
        fun incoming(): Call? = synchronized(lock) {
            activeCalls.firstOrNull { it.state == Call.STATE_RINGING }
        }
        data class RejectedCall(val rejected: Boolean, val number: String?)
        fun rejectIncomingWithCaller(): RejectedCall {
            val call = incoming() ?: return RejectedCall(false, null)
            if (call.state != Call.STATE_RINGING) return RejectedCall(false, null)
            // Read the caller only from the currently ringing Telecom Call. No call-log access.
            val raw = call.details?.handle?.takeIf { it.scheme == "tel" }?.schemeSpecificPart
            val number = raw?.replace(Regex("[\\s().-]"), "")
                ?.takeIf { Regex("\\+?[0-9]{7,15}").matches(it) }
            return try {
                // Telecom methods are asynchronous. Success here means Android accepted
                // the request, not that the call has already disconnected.
                call.reject(false, null)
                RejectedCall(true, number)
            } catch (_: SecurityException) {
                RejectedCall(false, null)
            } catch (_: IllegalStateException) {
                RejectedCall(false, null)
            }
        }
        fun rejectIncoming(): Boolean = rejectIncomingWithCaller().rejected
        fun answerIncoming(): Boolean {
            val call = incoming() ?: return false
            if (call.state != Call.STATE_RINGING) return false
            return try {
                call.answer(android.telecom.VideoProfile.STATE_AUDIO_ONLY)
                true
            } catch (_: SecurityException) {
                false
            } catch (_: IllegalStateException) {
                false
            }
        }
    }
}
