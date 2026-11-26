package `in`.picsecure.svara.voice

import android.Manifest
import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.content.pm.PackageManager
import android.content.pm.ServiceInfo
import android.media.AudioFormat
import android.media.AudioManager
import android.media.AudioRecord
import android.media.MediaRecorder
import android.media.ToneGenerator
import android.media.audiofx.AcousticEchoCanceler
import android.media.audiofx.AutomaticGainControl
import android.media.audiofx.NoiseSuppressor
import android.os.BatteryManager
import android.os.Build
import android.os.IBinder
import android.os.PowerManager
import android.os.SystemClock
import android.provider.Settings
import java.util.concurrent.atomic.AtomicBoolean

/**
 * "Hey Svara" while the app is closed: a visible foreground microphone service, started only by the user.
 *
 * Battery: between utterances only an RMS per 20 ms frame is computed; the matcher runs when someone speaks, and the
 * speaker model only when the phrase already matched. It pauses during calls, at low battery and in battery saver,
 * and while the app itself is recording. No wake lock is held: Android keeps an active recording running.
 *
 * Privacy: audio stays in memory (at most ~2.5 s) and is discarded; nothing is written or sent. Only the owner's
 * phrase (their own setup recordings) wakes it, and Voice ID is checked when the phrase is long enough for it.
 *
 * Android rules respected: started from the app in the foreground; never restarted silently (START_NOT_STICKY); after
 * a reboot the user gets a "tap to turn on" notification instead of a hidden microphone start.
 */
class SvaraWakeService : Service() {
    private val running = AtomicBoolean(false)
    private var worker: Thread? = null
    private lateinit var config: WakeState.Config
    private var profile: WakeMatcher.Profile? = null
    private var voiceprint: VoiceprintStore.Profile? = null
    private var shownPause: String? = "init"
    private val decision = WakeDecision()
    /** Svara's own "Hey Svara" network (WakeNet): anyone's phrase without setup, and the backup for a near miss. */
    private var net: WakeNet.Detector? = null
    @Volatile private var battery = 100
    @Volatile private var charging = false

    private val batteryReceiver = object : BroadcastReceiver() {
        override fun onReceive(context: Context, intent: Intent) {
            val level = intent.getIntExtra(BatteryManager.EXTRA_LEVEL, -1); val scale = intent.getIntExtra(BatteryManager.EXTRA_SCALE, 100)
            if (level >= 0 && scale > 0) battery = level * 100 / scale
            val plugged = intent.getIntExtra(BatteryManager.EXTRA_PLUGGED, 0)
            charging = plugged != 0
        }
    }

    override fun onBind(intent: Intent?): IBinder? = null

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        if (intent?.action == ACTION_STOP) { WakeState.saveConfig(this, null); stopSelf(); return START_NOT_STICKY }
        val cfg = intent?.let {
            WakeState.Config(it.getStringExtra("userKey") ?: "", it.getStringExtra("language") ?: "en", it.getStringExtra("sensitivity") ?: "normal", it.getBooleanExtra("requireVoiceId", true), it.getBooleanExtra("pauseScreenOff", true))
        }
        if (cfg == null || !VoiceprintStore.USER_KEY.matches(cfg.userKey) || cfg.language !in VoiceModels.LANGS) return fail("INVALID_CONFIG")
        if (checkSelfPermission(Manifest.permission.RECORD_AUDIO) != PackageManager.PERMISSION_GRANTED) return fail("MICROPHONE_DENIED")
        if (running.get()) { if (cfg == config) return START_NOT_STICKY; stopWorker() }
        config = cfg
        val store = VoiceprintStore(this)
        // Recorded "Hey Svara" = personal (owner's voice); none = anyone's "Hey Svara" via the recogniser's word check.
        profile = store.loadSealed(cfg.userKey, WAKE_BLOB)?.let { try { WakeMatcher.decode(it) } catch (_: Exception) { null } }
        // Svara's own wake network hears anyone's "Hey Svara"; recordings (personal mode) are optional.
        net?.close(); net = WakeNetAsset.open(this)
        if (profile == null && net == null) return fail(SETUP_NEEDED)
        voiceprint = if (cfg.requireVoiceId) store.load(cfg.userKey) else null
        createChannels()
        manager().cancel(NOTIFY_READY)   // the old "Svara is ready — tap" card is never used any more
        BackgroundAssistant.warm(this)
        try {
            val n = listeningNotification(null)
            if (Build.VERSION.SDK_INT >= 29) startForeground(NOTIFY_LISTENING, n, ServiceInfo.FOREGROUND_SERVICE_TYPE_MICROPHONE)
            else startForeground(NOTIFY_LISTENING, n)
        } catch (e: RuntimeException) {
            // Android 12+: a microphone service may only start while the app is in front.
            return fail("START_NOT_ALLOWED")
        }
        WakeState.saveConfig(this, cfg)
        registerReceiver(batteryReceiver, IntentFilter(Intent.ACTION_BATTERY_CHANGED))
        running.set(true); WakeState.running = true
        shownPause = "init"
        worker = Thread({ loop() }, "svara-wake").apply { priority = Thread.NORM_PRIORITY - 1; start() }
        return START_NOT_STICKY
    }

    private fun fail(code: String): Int {
        WakeState.update("error", code)
        stopSelf()
        return START_NOT_STICKY
    }

    // ───────────────────────── capture loop ─────────────────────────

    private fun pauseReason(audio: AudioManager, power: PowerManager): String? = when {
        WakeState.pausedBy() != null -> "paused_app"
        audio.mode == AudioManager.MODE_IN_CALL || audio.mode == AudioManager.MODE_IN_COMMUNICATION || audio.mode == AudioManager.MODE_RINGTONE -> "paused_call"
        lowBattery() -> "paused_battery"
        power.isPowerSaveMode && !charging -> "paused_saver"
        // Battery: nobody can be talking to a phone in a pocket — the microphone is closed while the screen is off
        // (unless the owner chose "keep listening with the screen off").
        config.pauseScreenOff && !power.isInteractive && !charging -> "paused_screen"
        else -> null
    }

    /** Pauses at 15 % and resumes at 20 % (or when charging), so it does not flip on and off at the edge. */
    private var batteryPaused = false
    private fun lowBattery(): Boolean {
        batteryPaused = !charging && (battery <= LOW_BATTERY || (batteryPaused && battery < LOW_BATTERY + 5))
        return batteryPaused
    }

    private fun loop() {
        val audio = getSystemService(Context.AUDIO_SERVICE) as AudioManager
        val power = getSystemService(Context.POWER_SERVICE) as PowerManager
        val models = VoiceModels.shared(this)
        val p = profile
        val sensitivity = when (config.sensitivity) { "low" -> WakeMatcher.Sensitivity.LOW; "high" -> WakeMatcher.Sensitivity.HIGH; else -> WakeMatcher.Sensitivity.NORMAL }
        var mic: MicStream? = null
        val segmenter = WakeSegmenter()
        val frame = ShortArray(WakeSegmenter.FRAME_SAMPLES)
        var frames = 0; var lastWake = 0L; var resumeAt = 0L
        // WakeNet works on 80 ms chunks; a ring of the last 2 s is the phrase for Voice ID / "who said it".
        val history = ShortArray(HISTORY_SAMPLES); var historyPos = 0; var historyFull = false
        var lastSpeechAt = 0L; var lastNetHigh = Long.MIN_VALUE / 2
        val th = WakeNet.thresholds(config.sensitivity)
        // The phone's own speaker playing (songs, videos, Svara's voice) reaches the microphone: a stricter check then,
        // so a song or a video saying something like "Svara" doesn't wake it by itself.
        val thPlaying = WakeNet.playingThresholds(th)
        val chunk = ShortArray(WakeNet.CHUNK); var chunkLen = 0
        // Soft / far calls raised, shouts lowered, before the network hears them (the raw sound stays for Voice ID).
        val level = LevelControl(); val levelled = ShortArray(WakeNet.CHUNK)
        // Soft calls and calls in traffic: the network looks whenever the sound rises above the room (not only at clear speech).
        val gate = WakeGate(); var lastRise = Long.MIN_VALUE / 2
        val trigger = WakeNet.Trigger()
        var sureWake = true
        var clearNow = false; var playingNow = false
        fun recent(): ShortArray {
            val n = if (historyFull) HISTORY_SAMPLES else historyPos
            val out = ShortArray(n)
            if (historyFull) { history.copyInto(out, 0, historyPos, HISTORY_SAMPLES); history.copyInto(out, HISTORY_SAMPLES - historyPos, 0, historyPos) }
            else history.copyInto(out, 0, 0, n)
            return out
        }
        fun release() {
            mic?.close(); mic = null
            segmenter.reset()
            chunkLen = 0; net?.reset(); trigger.reset(); level.reset(); gate.reset()
            WakeState.micHeld(false)
        }
        try {
            while (running.get()) {
                if (BackgroundAssistant.stale()) WakeState.resume(BackgroundAssistant.PAUSE)
                val reason = if (SystemClock.elapsedRealtime() < maxOf(resumeAt, WakeState.quietUntil)) "paused_app" else pauseReason(audio, power)
                if (reason != null) {
                    if (mic != null) release()
                    show(reason)
                    // App recording: wake as soon as it is done. Calls/battery: re-check once a second.
                    if (reason == "paused_app") { WakeState.waitWhilePaused(500); Thread.sleep(50) } else Thread.sleep(1_000)
                    continue
                }
                if (mic == null) {
                    WakeState.micHeld(true)
                    // Same microphone set-up as the owner's setup recordings (filter on/off), headset if allowed.
                    mic = MicStream.open(this, MicStream.Purpose.WAKE)
                    if (mic == null) { WakeState.micHeld(false); show("paused_mic"); Thread.sleep(3_000); continue }
                }
                show(null)
                if (!mic!!.read(frame) { running.get() }) continue
                if (++frames % 50 == 0 && isSilenced(audio, mic!!.record)) { release(); show("paused_mic"); Thread.sleep(2_000); continue }
                val now = SystemClock.elapsedRealtime()
                val window = segmenter.feed(frame)
                if (segmenter.speaking) lastSpeechAt = now
                for (v in frame) { history[historyPos] = v; historyPos = (historyPos + 1) % HISTORY_SAMPLES; if (historyPos == 0) historyFull = true }
                frame.copyInto(chunk, chunkLen); chunkLen += frame.size
                // Svara's network: only while someone may be speaking (it fills in the missed second when speech starts).
                var netWake = false
                if (chunkLen == WakeNet.CHUNK) {
                    chunkLen = 0
                    if (gate.active(chunk)) lastRise = now
                    level.apply(chunk, levelled)
                    val look = now - lastSpeechAt < SPEECH_HOLD_MS || now - lastRise < SPEECH_HOLD_MS || charging
                    val score = net?.push(levelled, look) ?: -1f
                    if (score >= th.score) lastNetHigh = now
                    // Clear speech: the normal check. Only a faint rise (soft call, far away, a TV in another room) or the
                    // phone's own sound playing: the stricter check — a soft "Hey Svara" still scores ~1.0, faint chatter doesn't.
                    val clear = now - lastSpeechAt < SPEECH_HOLD_MS
                    netWake = trigger.feed(score, if (audio.isMusicActive || !clear) thPlaying else th)
                    clearNow = clear; playingNow = audio.isMusicActive
                    if (netWake) sureWake = WakeNet.sure(trigger.lastAverage, th, clear, audio.isMusicActive)
                    if (WakeState.appVisible && score >= 0.2f) WakeState.heard(netWake, score.toDouble(), th.score.toDouble(), netWake, segmenter.noiseFloor, "net")
                }
                if (now - lastWake < WAKE_COOLDOWN_MS) continue
                val phrase: ShortArray
                if (p == null) {
                    // Anyone: Svara's network decides.
                    if (!netWake) continue
                    phrase = recent()
                } else if (netWake) {
                    // Personal setup done: the network alone wakes only when it is all but certain (a clear, strong
                    // call). Otherwise the owner's own recordings must agree too (a little more leniently, since the
                    // network already heard it) — so a TV or other people's talk that the network half-hears doesn't wake.
                    val heard = recent()
                    if (!WakeNet.certain(trigger.lastAverage, clearNow, playingNow)) {
                        val query = WakeMatcher.prepare(heard) ?: continue
                        val distance = WakeMatcher.bestDistance(p.templates, query)
                        val limit = p.threshold * sensitivity.factor * WakeNet.PERSONAL_ASSIST
                        if (WakeState.appVisible) WakeState.heard(distance <= limit, distance, limit, true, segmenter.noiseFloor, "net+personal")
                        if (distance > limit) continue
                    }
                    sureWake = true
                    phrase = heard
                } else {
                    // Personal: the owner's own recordings decide; the network backs up a near miss (said softly, in traffic).
                    sureWake = true
                    val candidate = window ?: continue
                    val query = WakeMatcher.prepare(candidate) ?: continue
                    val distance = WakeMatcher.bestDistance(p.templates, query)
                    val limit = p.threshold * sensitivity.factor
                    val woke = decision.decide(distance, limit, now) { now - lastNetHigh < NET_RECENT_MS }
                    // Setup screen open: show "heard you" / "not quite" with the numbers, so it can be tuned in the real place.
                    if (WakeState.appVisible) WakeState.heard(woke, distance, limit, now - lastNetHigh < NET_RECENT_MS, segmenter.noiseFloor)
                    if (!woke) continue
                    phrase = candidate
                }
                if (!speakerAccepted(models, phrase, p?.speakerThreshold, noisy = segmenter.noiseFloor > NOISY_FLOOR)) { if (WakeState.appVisible) WakeState.heard(false, 0.0, 0.0, true, segmenter.noiseFloor, "voice_id"); continue }
                lastWake = now
                // Free the microphone for the app's own listening right away; resume after a short pause.
                release()
                resumeAt = SystemClock.elapsedRealtime() + RESUME_AFTER_WAKE_MS
                net?.reset(); trigger.reset()
                VolumeBoost.raise(this, noisy = segmenter.noiseFloor > NOISY_FLOOR)
                onWake(whoSaid(models, phrase), sureWake)
            }
        } catch (_: InterruptedException) {
        } catch (e: Exception) {
            if (running.get()) {
                WakeState.update("error", e.message?.substringBefore(':') ?: "CAPTURE_FAILED")
                notifyStopped()
                running.set(false)
                stopSelf()
            }
        } finally {
            release()
        }
    }

    /** Android 10+ silences a background recorder when a foreground app (e.g. a call app) takes the microphone. */
    private fun isSilenced(audio: AudioManager, r: AudioRecord): Boolean {
        if (Build.VERSION.SDK_INT < 29) return false
        return try { audio.activeRecordingConfigurations.any { it.clientAudioSessionId == r.audioSessionId && it.isClientSilenced } } catch (_: Exception) { false }
    }

    private fun speakerAccepted(models: VoiceModels, window: ShortArray, phraseThreshold: Double?, noisy: Boolean = false): Boolean {
        val vp = voiceprint ?: return true // Voice ID not required or not set up; the phrase templates are personal.
        // Only the part where the voice is (not the room noise around a soft or quick "Svara").
        val v = try { SpeakerVector.of(models, config.language, loudestSpan(window, VOICE_SPAN)) } catch (_: Exception) { null }
        // Too short for the speaker model: accept; the command that follows is always Voice ID-checked by the app.
        if (v == null || v.frames < MIN_SPEAKER_FRAMES) return true
        // Personal setup measured the owner's own phrases; anyone-mode uses the Voice ID threshold a little lower (short phrase).
        // A soft, shouted or noisy "Hey Svara" scores lower than the calm setup phrases: a little more room then (the
        // command that follows is checked again by the app when it is on screen).
        val margin = if (noisy) 0.04 else 0.0
        return VoiceprintMath.cosine(vp.centroid, v.vector) >= (phraseThreshold ?: (vp.threshold - 0.08)) - margin
    }

    // ───────────────────────── waking the app ─────────────────────────

    /** "Yes, Ananth?": the person whose voice this was, if they introduced themselves and the phrase is long enough. */
    private fun whoSaid(models: VoiceModels, window: ShortArray): String? {
        val people = try { VoiceprintStore(this).loadSealed(config.userKey, SvaraVoicePlugin.PEOPLE_BLOB)?.let(People::decode) } catch (_: Exception) { null }
        if (people.isNullOrEmpty()) return null
        val v = try { SpeakerVector.of(models, config.language, window) } catch (_: Exception) { null } ?: return null
        return People.identify(people, v.vector, v.frames, MIN_SPEAKER_FRAMES)?.person?.name
    }

    private fun onWake(person: String?, sure: Boolean = true) {
        // App on screen: it answers "Yes?" by voice in its small card.
        if (WakeState.appVisible && WakeState.sink != null) { WakeState.woke("service", person); return }
        // App closed or in the background: Svara answers right here, over whatever is on screen (or by voice on the
        // lock screen) — nothing opens, no "tap to open" notification. Only requests that need the app open it.
        if (BackgroundAssistant.supported(this)) { BackgroundAssistant.start(this, config.language, person, quiet = !sure); return }
        // No speech recogniser on this phone at all: open the app, which listens with its own offline recogniser.
        WakeState.pendingPerson = person
        BackgroundAssistant.openSvara(this, null)
        sayYes()
    }

    // ───────────────────────── notifications ─────────────────────────

    private fun text(key: WakeText.Key) = WakeText.get(if (::config.isInitialized) config.language else "en", key)
    private fun manager() = getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager

    private fun createChannels() {
        val m = manager()
        // Android requires a notification while the microphone listens in the background; MIN keeps it out of the status
        // bar and folded at the bottom of the shade. (Older builds used a LOW channel: removed.)
        try { m.deleteNotificationChannel(OLD_CHANNEL_LISTENING) } catch (_: Exception) {}
        m.createNotificationChannel(NotificationChannel(CHANNEL_LISTENING, text(WakeText.Key.CHANNEL_LISTENING), NotificationManager.IMPORTANCE_MIN).apply { setShowBadge(false); setSound(null, null); enableVibration(false) })
        m.createNotificationChannel(NotificationChannel(CHANNEL_ALERTS, text(WakeText.Key.CHANNEL_ALERTS), NotificationManager.IMPORTANCE_HIGH).apply { setSound(null, null); enableVibration(false) })
    }

    private fun listeningNotification(reason: String?): Notification {
        val stop = PendingIntent.getService(this, 1, Intent(this, SvaraWakeService::class.java).setAction(ACTION_STOP), PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)
        val open = packageManager.getLaunchIntentForPackage(packageName)?.let { PendingIntent.getActivity(this, 3, it, PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE) }
        val body = when (reason) {
            "paused_call" -> text(WakeText.Key.PAUSED_CALL)
            "paused_battery" -> text(WakeText.Key.PAUSED_BATTERY)
            "paused_saver" -> text(WakeText.Key.PAUSED_SAVER)
            "paused_mic" -> text(WakeText.Key.PAUSED_MIC)
            "paused_app" -> text(WakeText.Key.PAUSED_APP)
            "paused_screen" -> text(WakeText.Key.PAUSED_SCREEN)
            else -> text(WakeText.Key.LISTENING_TEXT)
        }
        return Notification.Builder(this, CHANNEL_LISTENING)
            .setSmallIcon(R.drawable.svara_wake_notification)
            .setContentTitle(text(WakeText.Key.LISTENING_TITLE)).setContentText(body)
            // Not "ongoing": it can be swiped away and listening goes on (Android 13+).
            .setOngoing(false).setOnlyAlertOnce(true).setShowWhen(false).setCategory(Notification.CATEGORY_SERVICE)
            .apply { if (Build.VERSION.SDK_INT >= 31) setForegroundServiceBehavior(Notification.FOREGROUND_SERVICE_DEFERRED) }
            .apply { open?.let(::setContentIntent) }
            .addAction(Notification.Action.Builder(null, text(WakeText.Key.STOP), stop).build())
            .build()
    }

    private fun show(reason: String?) {
        if (reason == shownPause) return
        shownPause = reason
        WakeState.update(reason ?: "listening")
        try { manager().notify(NOTIFY_LISTENING, listeningNotification(reason)) } catch (_: Exception) {}
    }

    private fun notifyStopped() {
        val open = packageManager.getLaunchIntentForPackage(packageName)?.let { PendingIntent.getActivity(this, 4, it, PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE) }
        try {
            manager().notify(NOTIFY_STOPPED, Notification.Builder(this, CHANNEL_ALERTS).setSmallIcon(R.drawable.svara_wake_notification)
                .setContentTitle(text(WakeText.Key.STOPPED_TITLE)).setContentText(text(WakeText.Key.STOPPED_TEXT))
                .apply { open?.let(::setContentIntent) }.setAutoCancel(true).build())
        } catch (_: Exception) {}
    }

    private fun stopWorker() {
        running.set(false)
        worker?.interrupt()
        try { worker?.join(1_000) } catch (_: InterruptedException) {}
        worker = null
    }

    /**
     * Phone locked / app can't open itself: say "Yes?" in the chosen language so the user hears Svara answered,
     * the same word the app says. A short tone if no voice for that language is installed.
     */
    private fun sayYes(key: WakeText.Key = WakeText.Key.ACK) {
        val lang = if (::config.isInitialized) config.language else "en"
        val tone = { try { ToneGenerator(AudioManager.STREAM_NOTIFICATION, 70).apply { startTone(ToneGenerator.TONE_PROP_ACK, 150) }.also { t -> Thread { Thread.sleep(400); t.release() }.start() } } catch (_: Exception) {} }
        var engine: android.speech.tts.TextToSpeech? = null
        engine = try {
            android.speech.tts.TextToSpeech(applicationContext) { status ->
                val e = engine
                val locale = when (lang) { "te" -> java.util.Locale("te", "IN"); "hi" -> java.util.Locale("hi", "IN"); else -> java.util.Locale("en", "IN") }
                if (status != android.speech.tts.TextToSpeech.SUCCESS || e == null || e.setLanguage(locale) < android.speech.tts.TextToSpeech.LANG_COUNTRY_AVAILABLE) { tone(); e?.shutdown(); return@TextToSpeech }
                // The voice the owner chose in Settings for this language, if this phone has it.
                try {
                    val chosen = getSharedPreferences("svara.tts", Context.MODE_PRIVATE).getString("voice.$lang", null)
                    e.voices.orEmpty().firstOrNull { it.name == chosen }?.let { e.voice = it }
                        ?: e.voices.orEmpty().filter { it.locale.language == locale.language && it.locale.country == "IN" && !it.isNetworkConnectionRequired }.maxByOrNull { it.quality }?.let { e.voice = it }
                } catch (_: Exception) {}
                e.setOnUtteranceProgressListener(object : android.speech.tts.UtteranceProgressListener() {
                    override fun onStart(id: String?) {}
                    override fun onDone(id: String?) { e.shutdown() }
                    @Deprecated("Deprecated in Java") override fun onError(id: String?) { e.shutdown() }
                })
                e.speak(WakeText.get(lang, key), android.speech.tts.TextToSpeech.QUEUE_FLUSH, null, "svara-ack")
            }
        } catch (_: Exception) { tone(); null }
    }

    override fun onDestroy() {
        val wasRunning = WakeState.running
        stopWorker()
        net?.close(); net = null
        WakeState.running = false
        WakeState.micHeld(false)
        if (wasRunning) try { unregisterReceiver(batteryReceiver) } catch (_: Exception) {}
        if (WakeState.status != "error") WakeState.update("stopped")
        VoiceModels.shared(this).releaseIdle(keepSpeaker = false)
        BackgroundAssistant.shutdown()
        super.onDestroy()
    }

    companion object {
        const val SETUP_NEEDED = "SETUP_NEEDED"
        /** "Hey Svara" for anyone without recordings: Svara's own network (in every APK with the native library). */
        fun anyoneSupported(context: Context): Boolean = WakeNetAsset.available(context)
        private const val HISTORY_SAMPLES = 32_000
        /** The network keeps running this long after the last loud frame (the end of "…Svara" is quiet). */
        private const val SPEECH_HOLD_MS = 1_500L
        private const val NET_RECENT_MS = 1_500L
        /** Background noise (RMS) above which Svara speaks louder after "Hey Svara" (traffic, crowd, fan). */
        private const val NOISY_FLOOR = 250.0

        const val ACTION_STOP = "in.picsecure.svara.voice.WAKE_STOP"
        const val WAKE_BLOB = "wake"
        const val CHANNEL_LISTENING = "svara_wake_listening_min"
        private const val OLD_CHANNEL_LISTENING = "svara_wake_listening"
        const val CHANNEL_ALERTS = "svara_wake_alerts"
        const val NOTIFY_LISTENING = 4207
        const val NOTIFY_READY = 4208
        const val NOTIFY_STOPPED = 4209
        const val NOTIFY_RESTART = 4210
        private const val LOW_BATTERY = 15
        private const val WAKE_COOLDOWN_MS = 3_000L
        private const val RESUME_AFTER_WAKE_MS = 8_000L
        private const val MIN_SPEAKER_FRAMES = 60
        /** 1.4 s: "Hey Svara" said at any speed fits. */
        private const val VOICE_SPAN = 22_400
    }
}
