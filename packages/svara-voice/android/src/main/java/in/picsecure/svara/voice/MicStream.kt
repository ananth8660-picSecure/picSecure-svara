package `in`.picsecure.svara.voice

import android.content.Context
import android.media.AudioDeviceInfo
import android.media.AudioFormat
import android.media.AudioManager
import android.media.AudioRecord
import android.media.MediaRecorder
import android.media.audiofx.AcousticEchoCanceler
import android.media.audiofx.AudioEffect
import android.media.audiofx.AutomaticGainControl
import android.media.audiofx.NoiseSuppressor
import android.os.Build
import android.os.SystemClock

/** Listening settings shared by the app's listening and the "Hey Svara" service (non-secret, SharedPreferences). */
object AudioOptions {
    private const val PREFS = "svara_audio"
    data class Values(
        /** Neural noise filter (RNNoise) for commands and setup. */
        val denoise: Boolean,
        /** Use a connected Bluetooth / wired headset's microphone for commands. */
        val headsetMic: Boolean,
        /** Also listen for "Hey Svara" through the headset (keeps the headset in call mode; music sounds flatter). */
        val wakeHeadset: Boolean,
        /** Whether the owner's "Hey Svara" recordings went through the noise filter (live audio must match them). */
        val wakeDenoise: Boolean,
        /** "auto": Android's own on-device recogniser when available (best in noise), else Vosk. "vosk": always Vosk. */
        val engine: String,
        /** Beep before listening (off by default: Svara says "Yes? I'm listening." instead). */
        val tones: Boolean,
    )
    fun read(c: Context): Values = c.getSharedPreferences(PREFS, Context.MODE_PRIVATE).let { p ->
        Values(p.getBoolean("denoise", true), p.getBoolean("headsetMic", true), p.getBoolean("wakeHeadset", false),
            p.getBoolean("wakeDenoise", false), p.getString("engine", "auto") ?: "auto", p.getBoolean("tones", false))
    }
    fun write(c: Context, denoise: Boolean?, headsetMic: Boolean?, wakeHeadset: Boolean?, engine: String?, tones: Boolean?) {
        c.getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit().apply {
            denoise?.let { putBoolean("denoise", it) }; headsetMic?.let { putBoolean("headsetMic", it) }
            wakeHeadset?.let { putBoolean("wakeHeadset", it) }; tones?.let { putBoolean("tones", it) }
            engine?.takeIf { it == "auto" || it == "vosk" }?.let { putString("engine", it) }
        }.apply()
    }
    fun setWakeDenoise(c: Context, on: Boolean) = c.getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit().putBoolean("wakeDenoise", on).apply()

    /** Loud surroundings in the last 10 minutes: the next command uses the phone's multi-microphone call mode. */
    fun noteNoise(c: Context, noiseFloorRms: Double) {
        if (noiseFloorRms >= NOISY_RMS) c.getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit().putLong("noisyAt", System.currentTimeMillis()).apply()
    }
    fun noisyRecently(c: Context) = System.currentTimeMillis() - c.getSharedPreferences(PREFS, Context.MODE_PRIVATE).getLong("noisyAt", 0) < 10 * 60_000
    const val NOISY_RMS = 700.0
}

/**
 * One microphone stream at 16 kHz for the recognisers, set up for the place you are in:
 *  - a connected headset microphone (wired/USB, or Bluetooth through call-mode audio) when allowed — on a bike the
 *    helmet microphone is the single biggest improvement;
 *  - Android's own noise suppressor, gain control and echo canceller where the phone has them;
 *  - the RNNoise neural filter (48 kHz → filter → 16 kHz) when on;
 *  - in recently loud places, the phone's call-mode source (several microphones, voice in front).
 */
class MicStream private constructor(
    val record: AudioRecord,
    private val effects: List<AudioEffect>,
    private val stream: Stream16k?,
    private val filter: RnNoise.State?,
    private val releaseRoute: () -> Unit,
    /** "phone", "wired" or "bluetooth". */
    val route: String,
) : AutoCloseable {
    val denoised get() = filter != null
    private val raw = ShortArray(Stream16k.FRAME_48K)

    /** Fills [frame] with 16 kHz audio. false = [keepGoing] said stop. Throws on a dead microphone. */
    fun read(frame: ShortArray, keepGoing: () -> Boolean): Boolean {
        var filled = 0; var zeros = 0
        while (filled < frame.size) {
            if (stream != null) {
                filled += stream.pop(frame, filled, frame.size - filled)
                if (filled >= frame.size) break
            }
            if (!keepGoing()) return false
            val n = if (stream != null) record.read(raw, 0, raw.size) else record.read(frame, filled, frame.size - filled)
            if (n < 0) throw IllegalStateException("MIC_READ_FAILED")
            if (n == 0) { if (++zeros > 100) throw IllegalStateException("MIC_SILENT"); continue }
            zeros = 0
            if (stream != null) stream.push48k(raw, n) else filled += n
        }
        return true
    }

    override fun close() {
        try { record.stop() } catch (_: Exception) {}
        effects.forEach { try { it.release() } catch (_: Exception) {} }
        try { record.release() } catch (_: Exception) {}
        filter?.close()
        try { releaseRoute() } catch (_: Exception) {}
    }

    enum class Purpose { COMMAND, WAKE, SETUP }

    companion object {
        /** Opens and starts the microphone; null if it is busy or unavailable. */
        fun open(context: Context, purpose: Purpose): MicStream? {
            val opts = AudioOptions.read(context)
            val am = context.getSystemService(Context.AUDIO_SERVICE) as AudioManager
            // Wake listening must sound like its setup recordings: same filter choice as when they were made.
            val wantFilter = if (purpose == Purpose.WAKE) opts.wakeDenoise else opts.denoise
            val filter = if (wantFilter) RnNoise.open() else null
            val rate = if (filter != null) 48_000 else 16_000

            var route = "phone"; var device: AudioDeviceInfo? = null; var releaseRoute: () -> Unit = {}
            val useHeadset = opts.headsetMic && (purpose != Purpose.WAKE || opts.wakeHeadset)
            if (useHeadset) {
                val inputs = try { am.getDevices(AudioManager.GET_DEVICES_INPUTS).toList() } catch (_: Exception) { emptyList() }
                val wired = inputs.firstOrNull { it.type == AudioDeviceInfo.TYPE_WIRED_HEADSET || it.type == AudioDeviceInfo.TYPE_USB_HEADSET }
                if (wired != null) { device = wired; route = "wired" }
                else bluetooth(am, inputs)?.let { (d, release) -> device = d; route = "bluetooth"; releaseRoute = release }
            }
            val source = when {
                route == "bluetooth" -> MediaRecorder.AudioSource.VOICE_COMMUNICATION
                purpose == Purpose.COMMAND && AudioOptions.noisyRecently(context) -> MediaRecorder.AudioSource.VOICE_COMMUNICATION
                else -> MediaRecorder.AudioSource.VOICE_RECOGNITION
            }
            val min = AudioRecord.getMinBufferSize(rate, AudioFormat.CHANNEL_IN_MONO, AudioFormat.ENCODING_PCM_16BIT)
            if (min <= 0) { filter?.close(); releaseRoute(); return null }
            val r = try { AudioRecord(source, rate, AudioFormat.CHANNEL_IN_MONO, AudioFormat.ENCODING_PCM_16BIT, maxOf(min * 4, rate / 2)) }
                catch (_: Exception) { filter?.close(); releaseRoute(); return null }
            if (r.state != AudioRecord.STATE_INITIALIZED) { r.release(); filter?.close(); releaseRoute(); return null }
            device?.let { try { r.setPreferredDevice(it) } catch (_: Exception) {} }
            val fx = listOfNotNull(
                if (NoiseSuppressor.isAvailable()) NoiseSuppressor.create(r.audioSessionId)?.apply { enabled = true } else null,
                if (AutomaticGainControl.isAvailable()) AutomaticGainControl.create(r.audioSessionId)?.apply { enabled = true } else null,
                if (AcousticEchoCanceler.isAvailable()) AcousticEchoCanceler.create(r.audioSessionId)?.apply { enabled = true } else null,
            )
            val ok = try { r.startRecording(); r.recordingState == AudioRecord.RECORDSTATE_RECORDING } catch (_: Exception) { false }
            if (!ok) { fx.forEach { it.release() }; r.release(); filter?.close(); releaseRoute(); return null }
            val stream = filter?.let { f -> Stream16k { input, output -> f.process(input, output) } }
            return MicStream(r, fx, stream, filter, releaseRoute, route)
        }

        /** Routes the microphone to a Bluetooth headset (call-mode audio). Returns the device and how to undo it. */
        private fun bluetooth(am: AudioManager, inputs: List<AudioDeviceInfo>): Pair<AudioDeviceInfo?, () -> Unit>? {
            if (Build.VERSION.SDK_INT >= 31) {
                val bt = try { am.availableCommunicationDevices.firstOrNull { it.type == AudioDeviceInfo.TYPE_BLUETOOTH_SCO || it.type == AudioDeviceInfo.TYPE_BLE_HEADSET } } catch (_: Exception) { null } ?: return null
                if (!try { am.setCommunicationDevice(bt) } catch (_: Exception) { false }) return null
                waitForInput(am, bt.type)
                val input = try { am.getDevices(AudioManager.GET_DEVICES_INPUTS).firstOrNull { it.type == bt.type } } catch (_: Exception) { null }
                return input to { try { am.clearCommunicationDevice() } catch (_: Exception) {} }
            }
            @Suppress("DEPRECATION")
            if (inputs.none { it.type == AudioDeviceInfo.TYPE_BLUETOOTH_SCO } || !am.isBluetoothScoAvailableOffCall) return null
            @Suppress("DEPRECATION")
            try { am.startBluetoothSco(); am.isBluetoothScoOn = true } catch (_: Exception) { return null }
            // The headset needs a moment to switch to its microphone.
            Thread.sleep(700)
            @Suppress("DEPRECATION")
            return inputs.firstOrNull { it.type == AudioDeviceInfo.TYPE_BLUETOOTH_SCO } to { try { am.isBluetoothScoOn = false; am.stopBluetoothSco() } catch (_: Exception) {} }
        }

        private fun waitForInput(am: AudioManager, type: Int) {
            val end = SystemClock.elapsedRealtime() + 1_200
            while (SystemClock.elapsedRealtime() < end) {
                if (try { am.getDevices(AudioManager.GET_DEVICES_INPUTS).any { it.type == type } } catch (_: Exception) { false }) { Thread.sleep(250); return }
                Thread.sleep(60)
            }
        }
    }
}
