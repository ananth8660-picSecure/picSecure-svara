package `in`.picsecure.svara

import android.app.Activity
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.content.Intent
import android.graphics.Color
import android.graphics.Typeface
import android.view.Gravity
import android.view.ViewGroup
import android.widget.Button
import android.widget.LinearLayout
import android.widget.TextView
import android.widget.GridLayout
import android.telecom.Call
import android.telecom.TelecomManager
import android.content.Context

/** Native, accessible call controls. No contact/phone-log permissions or hidden call actions. */
class SvaraCallActivity : Activity() {
    private lateinit var status: TextView
    private lateinit var answerButton: Button
    private lateinit var rejectButton: Button
    private lateinit var hangupButton: Button
    private val handler = Handler(Looper.getMainLooper())
    private val refresh = object : Runnable {
        override fun run() {
            refreshCallState()
            handler.postDelayed(this, 500L)
        }
    }
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        val telecom = getSystemService(Context.TELECOM_SERVICE) as? TelecomManager
        if (telecom?.defaultDialerPackage != packageName) { finish(); return }
        window.addFlags(android.view.WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
        val root = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            gravity = Gravity.CENTER
            setPadding(36, 40, 36, 40)
            setBackgroundColor(Color.rgb(16, 22, 37))
        }
        status = TextView(this).apply {
            text = "Incoming call"
            textSize = 27f
            setTypeface(null, Typeface.BOLD)
            setTextColor(Color.WHITE)
            gravity = Gravity.CENTER
        }
        root.addView(status, LinearLayout.LayoutParams(-1, -2))
        val answer = Button(this).apply { text = "Answer call"; contentDescription = "Answer incoming call" }
        val reject = Button(this).apply { text = "Decline call"; contentDescription = "Reject incoming call" }
        val hangup = Button(this).apply { text = "End call"; contentDescription = "Disconnect current call" }
        answerButton = answer
        rejectButton = reject
        hangupButton = hangup
        val openDialer = Button(this).apply { text = "Open phone dialer" }
        for (button in listOf(answer, reject, hangup, openDialer)) {
            root.addView(button, LinearLayout.LayoutParams(-1, ViewGroup.LayoutParams.WRAP_CONTENT))
        }
        answer.setOnClickListener {
            if (SvaraInCallService.answerIncoming()) finish()
            else status.text = "Call no longer available"
        }
        reject.setOnClickListener {
            if (SvaraInCallService.rejectIncoming()) finish()
            else status.text = "Call no longer available"
        }
        hangup.setOnClickListener {
            if (SvaraInCallService.disconnectCurrent()) finish()
            else status.text = "Call no longer available"
        }
        val keypad = GridLayout(this).apply { columnCount = 3 }
        for (digit in "123456789*0#") {
            val key = Button(this).apply {
                text = digit.toString()
                contentDescription = "Send tone $digit"
                setOnClickListener {
                    status.text = if (SvaraInCallService.sendDtmf(digit)) "Tone sent" else "No active call"
                }
            }
            keypad.addView(key, GridLayout.LayoutParams().apply {
                width = 0
                height = ViewGroup.LayoutParams.WRAP_CONTENT
                columnSpec = GridLayout.spec(GridLayout.UNDEFINED, 1f)
            })
        }
        root.addView(keypad, LinearLayout.LayoutParams(-1, -2))
        openDialer.setOnClickListener {
            startActivity(Intent(Intent.ACTION_DIAL))
        }
        setContentView(root)
    }
    override fun onResume() {
        super.onResume()
        handler.removeCallbacks(refresh)
        refresh.run()
    }
    override fun onPause() {
        handler.removeCallbacks(refresh)
        super.onPause()
    }
    private fun refreshCallState() {
        val state = SvaraInCallService.currentCall()?.state
        answerButton.isEnabled = SvaraInCallService.incoming() != null
        rejectButton.isEnabled = SvaraInCallService.incoming() != null
        hangupButton.isEnabled = state != null && state != Call.STATE_DISCONNECTED
        status.text = when (state) {
            Call.STATE_RINGING -> "Incoming call"
            Call.STATE_ACTIVE -> "Call connected"
            Call.STATE_DIALING, Call.STATE_CONNECTING -> "Calling…"
            Call.STATE_HOLDING -> "Call on hold"
            else -> "No active call"
        }
    }
}
