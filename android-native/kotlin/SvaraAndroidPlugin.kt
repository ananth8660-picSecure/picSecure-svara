package `in`.picsecure.svara

import android.Manifest
import android.content.Intent
import android.content.ComponentName
import android.content.pm.PackageManager
import android.media.AudioDeviceInfo
import android.media.AudioManager
import android.os.Build
import android.provider.Settings
import android.provider.AlarmClock
import android.content.Context
import androidx.core.content.ContextCompat
import com.getcapacitor.JSArray
import com.getcapacitor.JSObject
import com.getcapacitor.Plugin
import com.getcapacitor.PluginCall
import com.getcapacitor.PluginMethod
import com.getcapacitor.annotation.ActivityCallback
import com.getcapacitor.annotation.Permission
import com.getcapacitor.annotation.PermissionCallback
import com.getcapacitor.PermissionState
import com.getcapacitor.annotation.CapacitorPlugin
import android.app.Activity

/** User-initiated, in-memory access only. No SMS policy bypass, no notification cache. */
@CapacitorPlugin(name = "SvaraAndroid", permissions = [
    Permission(alias = "reminderNotifications", strings = [Manifest.permission.POST_NOTIFICATIONS]),
    Permission(alias = "phone", strings = [Manifest.permission.CALL_PHONE]),
    Permission(alias = "answerCalls", strings = [Manifest.permission.ANSWER_PHONE_CALLS]),
    Permission(alias = "contacts", strings = [Manifest.permission.READ_CONTACTS]),
    Permission(alias = "bluetooth", strings = ["android.permission.BLUETOOTH_CONNECT"])
])
class SvaraAndroidPlugin : Plugin() {
    companion object {
        /** Set while the app's WebView is in front, so new notifications can be announced by voice instead of as a card. */
        @Volatile var visible: SvaraAndroidPlugin? = null
        /** Only the on/off choice is stored; notifications themselves never are. */
        fun announceEnabled(context: Context) = context.getSharedPreferences("svara.settings", Context.MODE_PRIVATE).getBoolean("announceNotifications", false)
        fun bubblePref(context: Context) = context.getSharedPreferences("svara.settings", Context.MODE_PRIVATE).getBoolean("bubble", false)
        fun setBubblePref(context: Context, on: Boolean) = context.getSharedPreferences("svara.settings", Context.MODE_PRIVATE).edit().putBoolean("bubble", on).apply()
        fun setAnnounce(context: Context, on: Boolean) = context.getSharedPreferences("svara.settings", Context.MODE_PRIVATE).edit().putBoolean("announceNotifications", on).apply()
    }
    override fun load() { applySystemBars() }
    override fun handleOnResume() { visible = this; applySystemBars() }

    // ───────── Status / navigation bar icons follow the app theme ─────────

    /**
     * Light theme → dark status-bar icons (clock, battery) and a light bar; dark theme → light icons. Without this
     * Android kept white icons over the light theme, so the clock and battery were invisible. The choice is kept so the
     * next start is right before the web app loads.
     */
    @PluginMethod fun setSystemBars(call: PluginCall) {
        context.getSharedPreferences("svara.settings", Context.MODE_PRIVATE).edit().putBoolean("lightBars", call.getBoolean("light", false) == true).apply()
        applySystemBars()
        call.resolve()
    }

    private fun applySystemBars() {
        val act = activity ?: return
        val prefs = context.getSharedPreferences("svara.settings", Context.MODE_PRIVATE)
        // Before the app has said (first start): the app's default theme is dark.
        val light = prefs.getBoolean("lightBars", false)
        act.runOnUiThread {
            val window = act.window ?: return@runOnUiThread
            if (Build.VERSION.SDK_INT < 35) {
                // Android 15+ draws the app behind transparent bars; older versions paint the bar: use the app background.
                @Suppress("DEPRECATION") window.statusBarColor = if (light) 0xFFF4F7FC.toInt() else 0xFF060D1C.toInt()
                @Suppress("DEPRECATION") window.navigationBarColor = if (light) 0xFFF4F7FC.toInt() else 0xFF060D1C.toInt()
            }
            if (Build.VERSION.SDK_INT >= 30) {
                val mask = android.view.WindowInsetsController.APPEARANCE_LIGHT_STATUS_BARS or android.view.WindowInsetsController.APPEARANCE_LIGHT_NAVIGATION_BARS
                window.insetsController?.setSystemBarsAppearance(if (light) mask else 0, mask)
            } else if (Build.VERSION.SDK_INT >= 23) {
                @Suppress("DEPRECATION") run {
                    var flags = window.decorView.systemUiVisibility
                    val bits = android.view.View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR or (if (Build.VERSION.SDK_INT >= 26) android.view.View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR else 0)
                    flags = if (light) flags or bits else flags and bits.inv()
                    window.decorView.systemUiVisibility = flags
                }
            }
        }
    }
    override fun handleOnPause() { if (visible === this) visible = null }
    override fun handleOnDestroy() { if (visible === this) visible = null }
    internal fun emitNotification(data: JSObject) { notifyListeners("notification", data) }

    // ───────── Device control (each one is asked for by the owner and confirmed in the app first) ─────────

    /** Stops the alarm that is ringing now (or, with mode "next", the next upcoming one) in the phone's clock app. */
    @PluginMethod fun dismissAlarm(call: PluginCall) {
        val snooze = call.getBoolean("snooze", false) == true
        val intent = Intent(if (snooze) AlarmClock.ACTION_SNOOZE_ALARM else AlarmClock.ACTION_DISMISS_ALARM).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        if (!snooze && call.getString("mode") == "next") intent.putExtra(AlarmClock.EXTRA_ALARM_SEARCH_MODE, AlarmClock.ALARM_SEARCH_MODE_NEXT)
        if (intent.resolveActivity(context.packageManager) == null) { call.resolve(JSObject().put("handled", false).put("reason", "no_clock_app")); return }
        try { context.startActivity(intent); call.resolve(JSObject().put("handled", true)) }
        catch (e: Exception) { call.resolve(JSObject().put("handled", false).put("reason", "clock_app_refused")) }
    }

    /** Places the call directly once CALL_PHONE is granted; otherwise opens the dialer with the number filled in. */
    @PluginMethod fun placeCall(call: PluginCall) {
        val number = (call.getString("number") ?: "").replace(Regex("[\\s().-]"), "")
        if (!Regex("^\\+?[0-9]{3,15}$").matches(number)) { call.reject("INVALID_PHONE_NUMBER"); return }
        if (getPermissionState("phone") != PermissionState.GRANTED && call.getBoolean("asked", false) != true) {
            call.data.put("asked", true); requestPermissionForAlias("phone", call, "phonePermission"); return
        }
        val direct = getPermissionState("phone") == PermissionState.GRANTED
        val intent = Intent(if (direct) Intent.ACTION_CALL else Intent.ACTION_DIAL, android.net.Uri.parse("tel:" + android.net.Uri.encode(number))).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        try { context.startActivity(intent); call.resolve(JSObject().put("placed", direct).put("dialerOpened", !direct)) }
        catch (e: Exception) { call.reject("CALL_UNAVAILABLE", e) }
    }
    @PermissionCallback private fun phonePermission(call: PluginCall) { placeCall(call) }

    /** Ends the current call or declines a ringing one. Needs the "Phone calls: answer" permission (Android 9+), or Svara as the phone app. */
    @PluginMethod fun endCall(call: PluginCall) {
        val telecom = context.getSystemService(Context.TELECOM_SERVICE) as? android.telecom.TelecomManager
        if (telecom == null) { call.resolve(JSObject().put("ended", false).put("reason", "unavailable")); return }
        if (telecom.defaultDialerPackage == context.packageName) {
            val ended = try { SvaraInCallService.disconnectCurrent() || SvaraInCallService.rejectIncomingWithCaller().rejected } catch (_: Exception) { false }
            call.resolve(JSObject().put("ended", ended).also { if (!ended) it.put("reason", "no_call") }); return
        }
        if (Build.VERSION.SDK_INT < 28) { call.resolve(JSObject().put("ended", false).put("reason", "android_too_old")); return }
        if (getPermissionState("answerCalls") != PermissionState.GRANTED) {
            if (call.getBoolean("asked", false) == true) { call.resolve(JSObject().put("ended", false).put("reason", "permission_denied")); return }
            call.data.put("asked", true); requestPermissionForAlias("answerCalls", call, "answerCallsPermission"); return
        }
        val ended = try { @Suppress("DEPRECATION") telecom.endCall() } catch (_: SecurityException) { false }
        call.resolve(JSObject().put("ended", ended).also { if (!ended) it.put("reason", "no_call") })
    }
    @PermissionCallback private fun answerCallsPermission(call: PluginCall) { endCall(call) }

    /** Contacts whose name contains the query (up to 5), for "call Ravi". Read on demand, nothing kept. */
    @PluginMethod fun findContacts(call: PluginCall) {
        val query = (call.getString("query") ?: "").trim().take(60)
        if (query.length < 2) { call.reject("QUERY_TOO_SHORT"); return }
        if (getPermissionState("contacts") != PermissionState.GRANTED) {
            if (call.getBoolean("asked", false) == true) { call.resolve(JSObject().put("permission", false).put("items", JSArray())); return }
            call.data.put("asked", true); requestPermissionForAlias("contacts", call, "contactsPermission"); return
        }
        val items = JSArray()
        val seen = mutableSetOf<String>()
        try {
            context.contentResolver.query(
                android.provider.ContactsContract.CommonDataKinds.Phone.CONTENT_URI,
                arrayOf(android.provider.ContactsContract.CommonDataKinds.Phone.DISPLAY_NAME, android.provider.ContactsContract.CommonDataKinds.Phone.NUMBER),
                android.provider.ContactsContract.CommonDataKinds.Phone.DISPLAY_NAME + " LIKE ?", arrayOf("%" + query.replace("%", "").replace("_", "") + "%"),
                android.provider.ContactsContract.CommonDataKinds.Phone.DISPLAY_NAME + " ASC"
            )?.use { c ->
                while (c.moveToNext() && items.length() < 5) {
                    val name = c.getString(0) ?: continue
                    val number = (c.getString(1) ?: "").replace(Regex("[\\s().-]"), "")
                    if (!Regex("^\\+?[0-9]{3,15}$").matches(number) || !seen.add(name.lowercase())) continue
                    items.put(JSObject().put("name", name).put("number", number))
                }
            }
        } catch (e: Exception) { call.reject("CONTACTS_READ_FAILED", e); return }
        call.resolve(JSObject().put("permission", true).put("items", items))
    }
    @PermissionCallback private fun contactsPermission(call: PluginCall) { findContacts(call) }

    /**
     * Every contact name with its first callable number (at most 5000), for matching a spoken name that is spelled
     * differently ("శ్రీను" → "Srinu", "Laxmi" → "Lakshmi"). The list stays inside the app, used only for that match.
     */
    @PluginMethod fun listContacts(call: PluginCall) {
        if (getPermissionState("contacts") != PermissionState.GRANTED) {
            if (call.getBoolean("asked", false) == true) { call.resolve(JSObject().put("permission", false).put("items", JSArray())); return }
            call.data.put("asked", true); requestPermissionForAlias("contacts", call, "listContactsPermission"); return
        }
        val items = JSArray(); val seen = mutableSetOf<String>()
        try {
            context.contentResolver.query(
                android.provider.ContactsContract.CommonDataKinds.Phone.CONTENT_URI,
                arrayOf(android.provider.ContactsContract.CommonDataKinds.Phone.DISPLAY_NAME, android.provider.ContactsContract.CommonDataKinds.Phone.NUMBER),
                null, null, android.provider.ContactsContract.CommonDataKinds.Phone.DISPLAY_NAME + " ASC"
            )?.use { c ->
                while (c.moveToNext() && items.length() < 5000) {
                    val name = c.getString(0) ?: continue
                    val number = (c.getString(1) ?: "").replace(Regex("[\\s().-]"), "")
                    if (!Regex("^\\+?[0-9]{3,15}$").matches(number) || !seen.add(name.lowercase())) continue
                    items.put(JSObject().put("name", name).put("number", number))
                }
            }
        } catch (e: Exception) { call.reject("CONTACTS_READ_FAILED", e); return }
        call.resolve(JSObject().put("permission", true).put("items", items))
    }
    @PermissionCallback private fun listContactsPermission(call: PluginCall) { listContacts(call) }

    /** Play/pause/next/previous for whatever app is playing (YouTube, music, podcasts) via the system media keys. */
    @PluginMethod fun mediaControl(call: PluginCall) {
        val am = context.getSystemService(Context.AUDIO_SERVICE) as AudioManager
        val code = when (call.getString("action")) {
            "pause" -> android.view.KeyEvent.KEYCODE_MEDIA_PAUSE
            "play" -> android.view.KeyEvent.KEYCODE_MEDIA_PLAY
            "toggle" -> android.view.KeyEvent.KEYCODE_MEDIA_PLAY_PAUSE
            "next" -> android.view.KeyEvent.KEYCODE_MEDIA_NEXT
            "previous" -> android.view.KeyEvent.KEYCODE_MEDIA_PREVIOUS
            "stop" -> android.view.KeyEvent.KEYCODE_MEDIA_STOP
            else -> { call.reject("INVALID_MEDIA_ACTION"); return }
        }
        val wasPlaying = am.isMusicActive
        // A bare "stop" with nothing playing is not a media command (it cancels whatever Svara was doing).
        if (call.getBoolean("onlyIfPlaying", false) == true && !wasPlaying) { call.resolve(JSObject().put("sent", false).put("wasPlaying", false)); return }
        sendMediaKey(am, code)
        // "Play song" with no music app holding a media session: the key reaches nobody. Ask the phone's music app to
        // play something (an empty "play from search" = "play some music"; YouTube Music, Spotify, Poweramp… take it).
        if (code == android.view.KeyEvent.KEYCODE_MEDIA_PLAY && !wasPlaying) {
            android.os.Handler(android.os.Looper.getMainLooper()).postDelayed({
                var started = am.isMusicActive
                if (!started) started = playSomething()
                call.resolve(JSObject().put("sent", true).put("wasPlaying", false).put("started", started))
            }, 800)
            return
        }
        call.resolve(JSObject().put("sent", true).put("wasPlaying", wasPlaying))
    }
    private fun sendMediaKey(am: AudioManager, code: Int) {
        am.dispatchMediaKeyEvent(android.view.KeyEvent(android.view.KeyEvent.ACTION_DOWN, code))
        am.dispatchMediaKeyEvent(android.view.KeyEvent(android.view.KeyEvent.ACTION_UP, code))
    }
    private fun playSomething(): Boolean = try {
        context.startActivity(Intent(android.provider.MediaStore.INTENT_ACTION_MEDIA_PLAY_FROM_SEARCH)
            .putExtra(android.app.SearchManager.QUERY, "").addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)); true
    } catch (_: Exception) { false }

    /** Media volume: up, down, mute, unmute, or set to a percentage. Android has no per-app mute, so "mute" mutes media. */
    @PluginMethod fun setVolume(call: PluginCall) {
        val am = context.getSystemService(Context.AUDIO_SERVICE) as AudioManager
        val stream = AudioManager.STREAM_MUSIC
        val max = am.getStreamMaxVolume(stream).coerceAtLeast(1)
        val flags = AudioManager.FLAG_SHOW_UI
        try {
            when (call.getString("action")) {
                "up" -> am.adjustStreamVolume(stream, AudioManager.ADJUST_RAISE, flags)
                "down" -> am.adjustStreamVolume(stream, AudioManager.ADJUST_LOWER, flags)
                "mute" -> am.adjustStreamVolume(stream, AudioManager.ADJUST_MUTE, flags)
                "unmute" -> am.adjustStreamVolume(stream, AudioManager.ADJUST_UNMUTE, flags)
                "set" -> {
                    val pct = (call.getInt("percent") ?: -1)
                    if (pct !in 0..100) { call.reject("INVALID_VOLUME"); return }
                    am.setStreamVolume(stream, Math.round(pct / 100f * max), flags)
                }
                else -> { call.reject("INVALID_VOLUME_ACTION"); return }
            }
        } catch (_: SecurityException) { call.resolve(JSObject().put("changed", false).put("reason", "do_not_disturb")); return }
        val now = am.getStreamVolume(stream)
        call.resolve(JSObject().put("changed", true).put("percent", Math.round(now * 100f / max)).put("muted", if (Build.VERSION.SDK_INT >= 23) am.isStreamMute(stream) else now == 0))
    }

    // ───────── Phone controls: Wi-Fi, Bluetooth, flashlight, brightness, Do Not Disturb, battery ─────────
    // Android 10+ does not let apps switch Wi-Fi, mobile data or airplane mode themselves: Svara opens the system
    // quick panel for those so it is one tap. Everything else here is switched directly.

    private fun open(intent: Intent): Boolean = try { context.startActivity(intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)); true } catch (_: Exception) { false }

    /** wifi | internet | bluetooth | airplane | location | nfc | hotspot | battery | display | sound */
    @PluginMethod fun openPanel(call: PluginCall) {
        val q29 = Build.VERSION.SDK_INT >= 29
        val intent = when (call.getString("panel")) {
            "wifi" -> Intent(if (q29) Settings.Panel.ACTION_WIFI else Settings.ACTION_WIFI_SETTINGS)
            "internet" -> Intent(if (q29) Settings.Panel.ACTION_INTERNET_CONNECTIVITY else Settings.ACTION_WIRELESS_SETTINGS)
            "bluetooth" -> Intent(Settings.ACTION_BLUETOOTH_SETTINGS)
            "airplane" -> Intent(Settings.ACTION_AIRPLANE_MODE_SETTINGS)
            "location" -> Intent(Settings.ACTION_LOCATION_SOURCE_SETTINGS)
            "nfc" -> Intent(if (q29) Settings.Panel.ACTION_NFC else Settings.ACTION_NFC_SETTINGS)
            "hotspot" -> Intent(Settings.ACTION_WIRELESS_SETTINGS)
            "battery" -> Intent(Settings.ACTION_BATTERY_SAVER_SETTINGS)
            "display" -> Intent(Settings.ACTION_DISPLAY_SETTINGS)
            "sound" -> Intent(if (q29) Settings.Panel.ACTION_VOLUME else Settings.ACTION_SOUND_SETTINGS)
            else -> { call.reject("INVALID_PANEL"); return }
        }
        call.resolve(JSObject().put("opened", open(intent) || open(Intent(Settings.ACTION_SETTINGS))))
    }

    /** Android 9 and older switch directly; 10+ opens the Wi-Fi quick panel (one tap for the owner). */
    @PluginMethod fun setWifi(call: PluginCall) {
        val on = call.getBoolean("enabled", true) == true
        val wifi = context.applicationContext.getSystemService(Context.WIFI_SERVICE) as? android.net.wifi.WifiManager
        if (wifi != null && Build.VERSION.SDK_INT < 29) {
            @Suppress("DEPRECATION") val ok = try { wifi.setWifiEnabled(on) } catch (_: SecurityException) { false }
            if (ok) { call.resolve(JSObject().put("changed", true).put("panelOpened", false)); return }
        }
        if (wifi != null && wifi.isWifiEnabled == on) { call.resolve(JSObject().put("changed", false).put("already", true).put("panelOpened", false)); return }
        val opened = open(Intent(if (Build.VERSION.SDK_INT >= 29) Settings.Panel.ACTION_WIFI else Settings.ACTION_WIFI_SETTINGS))
        call.resolve(JSObject().put("changed", false).put("panelOpened", opened))
    }

    /** On: Android's own "Allow Bluetooth?" prompt. Off: direct on Android 12 and older, the Bluetooth screen on 13+. */
    @PluginMethod fun setBluetooth(call: PluginCall) {
        val on = call.getBoolean("enabled", true) == true
        val adapter = (context.getSystemService(Context.BLUETOOTH_SERVICE) as? android.bluetooth.BluetoothManager)?.adapter
        if (adapter == null) { call.resolve(JSObject().put("changed", false).put("reason", "no_bluetooth")); return }
        if (Build.VERSION.SDK_INT >= 31 && getPermissionState("bluetooth") != PermissionState.GRANTED) {
            if (call.getBoolean("asked", false) == true) { call.resolve(JSObject().put("changed", false).put("reason", "permission_denied")); return }
            call.data.put("asked", true); requestPermissionForAlias("bluetooth", call, "bluetoothPermission"); return
        }
        try {
            if (adapter.isEnabled == on) { call.resolve(JSObject().put("changed", false).put("already", true)); return }
            if (on) { call.resolve(JSObject().put("changed", false).put("promptShown", open(Intent(android.bluetooth.BluetoothAdapter.ACTION_REQUEST_ENABLE)))); return }
            if (Build.VERSION.SDK_INT < 33) { @Suppress("DEPRECATION") val ok = adapter.disable(); call.resolve(JSObject().put("changed", ok)); return }
            call.resolve(JSObject().put("changed", false).put("panelOpened", open(Intent(Settings.ACTION_BLUETOOTH_SETTINGS))))
        } catch (_: SecurityException) { call.resolve(JSObject().put("changed", false).put("reason", "permission_denied")) }
    }
    @PermissionCallback private fun bluetoothPermission(call: PluginCall) { setBluetooth(call) }

    /** Torch on/off with the camera flash (no camera permission needed, nothing is captured). */
    @PluginMethod fun setFlashlight(call: PluginCall) {
        val on = call.getBoolean("enabled", true) == true
        val cm = context.getSystemService(Context.CAMERA_SERVICE) as? android.hardware.camera2.CameraManager
        val id = try { cm?.cameraIdList?.firstOrNull { cm.getCameraCharacteristics(it).get(android.hardware.camera2.CameraCharacteristics.FLASH_INFO_AVAILABLE) == true } } catch (_: Exception) { null }
        if (cm == null || id == null) { call.resolve(JSObject().put("changed", false).put("reason", "no_flash")); return }
        try { cm.setTorchMode(id, on); call.resolve(JSObject().put("changed", true)) }
        catch (_: Exception) { call.resolve(JSObject().put("changed", false).put("reason", "camera_in_use")) }
    }

    /** Screen brightness up/down/set %. Needs "Modify system settings" once; without it the switch screen opens. */
    @PluginMethod fun setBrightness(call: PluginCall) {
        if (!Settings.System.canWrite(context)) {
            val opened = open(Intent(Settings.ACTION_MANAGE_WRITE_SETTINGS, android.net.Uri.parse("package:" + context.packageName)))
            call.resolve(JSObject().put("changed", false).put("reason", "needs_permission").put("panelOpened", opened)); return
        }
        val cr = context.contentResolver
        val now = try { Settings.System.getInt(cr, Settings.System.SCREEN_BRIGHTNESS) } catch (_: Exception) { 128 }
        val target = when (call.getString("action")) {
            "up" -> now + 64
            "down" -> now - 64
            "max" -> 255
            "min" -> 10
            "set" -> { val p = call.getInt("percent") ?: -1; if (p !in 0..100) { call.reject("INVALID_BRIGHTNESS"); return }; Math.round(p * 2.55f) }
            else -> { call.reject("INVALID_BRIGHTNESS_ACTION"); return }
        }.coerceIn(5, 255)
        Settings.System.putInt(cr, Settings.System.SCREEN_BRIGHTNESS_MODE, Settings.System.SCREEN_BRIGHTNESS_MODE_MANUAL)
        Settings.System.putInt(cr, Settings.System.SCREEN_BRIGHTNESS, target)
        call.resolve(JSObject().put("changed", true).put("percent", Math.round(target / 2.55f)))
    }

    /** Do Not Disturb on (priority only) / off. Needs "Do Not Disturb access" once; without it that screen opens. */
    @PluginMethod fun setDoNotDisturb(call: PluginCall) {
        val nm = context.getSystemService(Context.NOTIFICATION_SERVICE) as android.app.NotificationManager
        if (!nm.isNotificationPolicyAccessGranted) {
            val opened = open(Intent(Settings.ACTION_NOTIFICATION_POLICY_ACCESS_SETTINGS))
            call.resolve(JSObject().put("changed", false).put("reason", "needs_permission").put("panelOpened", opened)); return
        }
        val on = call.getBoolean("enabled", true) == true
        nm.setInterruptionFilter(if (on) android.app.NotificationManager.INTERRUPTION_FILTER_PRIORITY else android.app.NotificationManager.INTERRUPTION_FILTER_ALL)
        call.resolve(JSObject().put("changed", true))
    }

    /** Battery %, charging, Wi-Fi and Bluetooth state — read on demand, nothing stored. */
    @PluginMethod fun getDeviceState(call: PluginCall) {
        val bm = context.getSystemService(Context.BATTERY_SERVICE) as android.os.BatteryManager
        val wifi = context.applicationContext.getSystemService(Context.WIFI_SERVICE) as? android.net.wifi.WifiManager
        val bt = (context.getSystemService(Context.BLUETOOTH_SERVICE) as? android.bluetooth.BluetoothManager)?.adapter
        val o = JSObject().put("battery", bm.getIntProperty(android.os.BatteryManager.BATTERY_PROPERTY_CAPACITY))
            .put("charging", if (Build.VERSION.SDK_INT >= 23) bm.isCharging else false)
            .put("wifi", wifi?.isWifiEnabled ?: false)
        try { o.put("bluetooth", bt?.isEnabled ?: false) } catch (_: SecurityException) { }
        call.resolve(o)
    }

    // ───────── Encrypted backup file (already encrypted by the app; Android only stores/opens it where the owner picks) ─────────
    @Volatile private var pendingBackup: ByteArray? = null
    @PluginMethod fun saveBackup(call: PluginCall) {
        val bytes = try { android.util.Base64.decode(call.getString("base64") ?: "", android.util.Base64.DEFAULT) } catch (_: Exception) { null }
        if (bytes == null || bytes.isEmpty() || bytes.size > 20_000_000) { call.reject("INVALID_BACKUP"); return }
        pendingBackup = bytes
        val name = (call.getString("name") ?: "svara-backup.svarabackup").replace(Regex("[^A-Za-z0-9._-]"), "_").take(80)
        startActivityForResult(call, Intent(Intent.ACTION_CREATE_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE).setType("application/octet-stream").putExtra(Intent.EXTRA_TITLE, name), "backupSaved")
    }
    @ActivityCallback private fun backupSaved(call: PluginCall?, result: androidx.activity.result.ActivityResult) {
        val bytes = pendingBackup; pendingBackup = null
        val uri = result.data?.data
        if (call == null) return
        if (result.resultCode != Activity.RESULT_OK || uri == null || bytes == null) { call.resolve(JSObject().put("saved", false)); return }
        try { context.contentResolver.openOutputStream(uri, "wt")?.use { it.write(bytes) } ?: throw IllegalStateException(); call.resolve(JSObject().put("saved", true)) }
        catch (e: Exception) { call.reject("BACKUP_WRITE_FAILED", e) }
    }
    @PluginMethod fun openBackup(call: PluginCall) {
        startActivityForResult(call, Intent(Intent.ACTION_OPEN_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE).setType("*/*"), "backupOpened")
    }
    @ActivityCallback private fun backupOpened(call: PluginCall?, result: androidx.activity.result.ActivityResult) {
        if (call == null) return
        val uri = result.data?.data
        if (result.resultCode != Activity.RESULT_OK || uri == null) { call.reject("BACKUP_CANCELLED"); return }
        try {
            val bytes = context.contentResolver.openInputStream(uri)?.use { input ->
                val out = java.io.ByteArrayOutputStream(); val buf = ByteArray(65536); var total = 0
                while (true) { val n = input.read(buf); if (n < 0) break; total += n; if (total > 20_000_000) throw IllegalStateException("too large"); out.write(buf, 0, n) }
                out.toByteArray()
            } ?: throw IllegalStateException()
            call.resolve(JSObject().put("base64", android.util.Base64.encodeToString(bytes, android.util.Base64.NO_WRAP)))
        } catch (e: Exception) { call.reject("BACKUP_READ_FAILED", e) }
    }

    /** Floating bubble on/off. Needs "Display over other apps" once; without it that screen opens. */
    @PluginMethod fun setBubble(call: PluginCall) {
        val on = call.getBoolean("enabled", false) == true
        setBubblePref(context, on)
        if (!on) { context.stopService(Intent(context, SvaraBubbleService::class.java)); call.resolve(JSObject().put("enabled", false).put("showing", false)); return }
        if (!SvaraBubbleService.canShow(context)) {
            val opened = open(Intent(Settings.ACTION_MANAGE_OVERLAY_PERMISSION, android.net.Uri.parse("package:" + context.packageName)))
            call.resolve(JSObject().put("enabled", true).put("showing", false).put("reason", "needs_permission").put("panelOpened", opened)); return
        }
        try {
            val i = Intent(context, SvaraBubbleService::class.java)
            if (Build.VERSION.SDK_INT >= 26) context.startForegroundService(i) else context.startService(i)
            call.resolve(JSObject().put("enabled", true).put("showing", true))
        } catch (e: Exception) { call.resolve(JSObject().put("enabled", true).put("showing", false).put("reason", "start_failed")) }
    }
    @PluginMethod fun getBubble(call: PluginCall) {
        call.resolve(JSObject().put("enabled", bubblePref(context)).put("showing", SvaraBubbleService.running).put("permission", SvaraBubbleService.canShow(context)))
    }

    /** On/off for announcing new notifications ("New message from Ravi on WhatsApp. Should I read it?"). */
    @PluginMethod fun setNotificationAnnouncements(call: PluginCall) {
        val on = call.getBoolean("enabled", false) == true
        setAnnounce(context, on)
        call.resolve(JSObject().put("enabled", on).put("access", hasNotificationAccess()))
    }

    /** Text of one notification Svara announced, read only when the owner said "yes". */
    @PluginMethod fun readNotification(call: PluginCall) {
        val key = call.getString("key") ?: run { call.reject("MISSING_KEY"); return }
        val row = SvaraNotificationListener.current?.textFor(key)
        if (row == null) { call.resolve(JSObject().put("found", false)); return }
        call.resolve(JSObject().put("found", true).put("app", row["app"]).put("title", row["title"]).put("text", row["text"]))
    }
    // "Hey Svara" (background wake word) lives in the svara-voice plugin: SvaraVoice.startWake / stopWake / getWakeStatus.
    @PluginMethod fun openBatteryOptimizationSettings(call: PluginCall) {
        try {
            val intent = Intent(Settings.ACTION_IGNORE_BATTERY_OPTIMIZATION_SETTINGS)
                .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
            context.startActivity(intent)
            call.resolve(JSObject().apply { put("opened", true) })
        } catch (e: Exception) { call.reject("BATTERY_SETTINGS_UNAVAILABLE", e) }
    }
    /** Sideloaded APKs leave the listener out (Play Protect blocks web/WhatsApp installs of apps that declare it). */
    private fun listenerInBuild(): Boolean = try {
        context.packageManager.getServiceInfo(ComponentName(context, SvaraNotificationListener::class.java), 0); true
    } catch (_: PackageManager.NameNotFoundException) { false }
    private fun hasNotificationAccess(): Boolean {
        val enabled = Settings.Secure.getString(context.contentResolver, "enabled_notification_listeners") ?: ""
        val component = ComponentName(context, SvaraNotificationListener::class.java)
        return enabled.split(':').any { ComponentName.unflattenFromString(it) == component }
    }
    /** Default dialer is an explicit Android role choice, never silently assigned. */
    @PluginMethod fun getCallControlStatus(call: PluginCall) {
        val telecom = context.getSystemService(Context.TELECOM_SERVICE) as? android.telecom.TelecomManager
        val isDialer = Build.VERSION.SDK_INT >= 23 && telecom?.defaultDialerPackage == context.packageName
        call.resolve(JSObject().apply {
            put("isDefaultDialer", isDialer)
            put("defaultDialerPackage", telecom?.defaultDialerPackage ?: "")
            put("incomingCallControlAvailable", isDialer && SvaraInCallService.incoming() != null)
            put("hasRingingCall", SvaraInCallService.incoming() != null)
            put("activeCallCount", if (isDialer) SvaraInCallService.callCount() else 0)
            put("requiresUserRoleConsent", !isDialer)
        })
    }
    @PluginMethod fun openDefaultDialerSettings(call: PluginCall) {
        try {
            val intent = if (Build.VERSION.SDK_INT >= 29) {
                (context.getSystemService(Context.ROLE_SERVICE) as android.app.role.RoleManager)
                    .let { manager ->
                        if (!manager.isRoleAvailable(android.app.role.RoleManager.ROLE_DIALER)) {
                            call.reject("DIALER_ROLE_NOT_AVAILABLE")
                            return
                        }
                        manager.createRequestRoleIntent(android.app.role.RoleManager.ROLE_DIALER)
                    }
            } else {
                Intent(android.telecom.TelecomManager.ACTION_CHANGE_DEFAULT_DIALER).apply {
                    putExtra(android.telecom.TelecomManager.EXTRA_CHANGE_DEFAULT_DIALER_PACKAGE_NAME, context.packageName)
                }
            }
            activity.startActivity(intent)
            call.resolve(JSObject().apply { put("opened", true); put("changedRole", false) })
        } catch (e: Exception) { call.reject("DIALER_ROLE_REQUEST_UNAVAILABLE", e) }
    }
    /** Explicit user-initiated operation; only for the active ringing call. */
    @PluginMethod fun rejectIncomingCall(call: PluginCall) {
        val telecom = context.getSystemService(Context.TELECOM_SERVICE) as? android.telecom.TelecomManager
        if (telecom?.defaultDialerPackage != context.packageName) { call.reject("DEFAULT_DIALER_ROLE_REQUIRED"); return }
        try {
            val result = SvaraInCallService.rejectIncomingWithCaller()
            call.resolve(JSObject().apply {
                put("rejected", result.rejected)
                put("callerNumber", result.number ?: "")
            })
        }
        catch (e: Exception) { call.reject("CALL_REJECT_FAILED", e) }
    }
    @PluginMethod fun answerIncomingCall(call: PluginCall) {
        val telecom = context.getSystemService(Context.TELECOM_SERVICE) as? android.telecom.TelecomManager
        if (telecom?.defaultDialerPackage != context.packageName) { call.reject("DEFAULT_DIALER_ROLE_REQUIRED"); return }
        try { call.resolve(JSObject().apply { put("answered", SvaraInCallService.answerIncoming()) }) }
        catch (e: Exception) { call.reject("CALL_ANSWER_FAILED", e) }
    }
    @PluginMethod fun disconnectCurrentCall(call: PluginCall) {
        val telecom = context.getSystemService(Context.TELECOM_SERVICE) as? android.telecom.TelecomManager
        if (telecom?.defaultDialerPackage != context.packageName) { call.reject("DEFAULT_DIALER_ROLE_REQUIRED"); return }
        call.resolve(JSObject().apply { put("disconnected", SvaraInCallService.disconnectCurrent()) })
    }
    @PluginMethod fun sendCallDtmf(call: PluginCall) {
        val telecom = context.getSystemService(Context.TELECOM_SERVICE) as? android.telecom.TelecomManager
        if (telecom?.defaultDialerPackage != context.packageName) { call.reject("DEFAULT_DIALER_ROLE_REQUIRED"); return }
        val digit = call.getString("digit")
        if (digit == null || digit.length != 1 || digit[0] !in "0123456789*#") { call.reject("INVALID_DTMF_DIGIT"); return }
        call.resolve(JSObject().apply { put("sent", SvaraInCallService.sendDtmf(digit[0])) })
    }
    /** SMS compose handoff only: never SEND_SMS, never reject an active call. */
    @PluginMethod fun composeSms(call: PluginCall) {
        val number = (call.getString("number") ?: "").replace(Regex("[\\s().-]"), "")
        if (!Regex("^\\+?[0-9]{7,15}$").matches(number)) { call.reject("INVALID_PHONE_NUMBER"); return }
        val message = (call.getString("message") ?: "I cannot take your call right now. I will get back to you soon.").take(500)
        val intent = Intent(Intent.ACTION_SENDTO, android.net.Uri.parse("smsto:$number")).apply {
            putExtra("sms_body", message)
        }
        if (intent.resolveActivity(context.packageManager) == null) { call.reject("NO_SMS_APP"); return }
        try {
            activity.startActivity(intent)
            call.resolve(JSObject().apply { put("opened", true); put("sent", false); put("callEnded", false) })
        } catch (e: Exception) { call.reject("SMS_COMPOSER_UNAVAILABLE", e) }
    }
    @PluginMethod fun getPermissionStatus(call: PluginCall) {
        val o = JSObject()
        o.put("notificationListener", hasNotificationAccess())
        o.put("notificationInBuild", listenerInBuild())
        o.put("smsRead", ContextCompat.checkSelfPermission(context, Manifest.permission.READ_SMS) == PackageManager.PERMISSION_GRANTED)
        o.put("location", ContextCompat.checkSelfPermission(context, Manifest.permission.ACCESS_COARSE_LOCATION) == PackageManager.PERMISSION_GRANTED || ContextCompat.checkSelfPermission(context, Manifest.permission.ACCESS_FINE_LOCATION) == PackageManager.PERMISSION_GRANTED)
        call.resolve(o)
    }
    @PluginMethod fun openPermissionSettings(call: PluginCall) {
        val target = call.getString("target") ?: "app"
        val intent = when (target) {
            "notifications" -> Intent(Settings.ACTION_NOTIFICATION_LISTENER_SETTINGS)
            "location", "sms", "app" -> Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS).apply {
                data = android.net.Uri.parse("package:${context.packageName}")
            }
            else -> { call.reject("Unsupported settings target"); return }
        }
        try { intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK); context.startActivity(intent); call.resolve() }
        catch (e: Exception) { call.reject("Unable to open Android settings", e) }
    }
    @PluginMethod fun readRecentNotifications(call: PluginCall) {
        if (!hasNotificationAccess()) { call.reject("NOTIFICATION_ACCESS_REQUIRED"); return }
        val listener = SvaraNotificationListener.current
        if (listener == null) { call.reject("NOTIFICATION_LISTENER_NOT_CONNECTED"); return }
        val rows = listener.readOnDemand(call.getInt("limit", 10) ?: 10)
        val result = JSObject(); val items = JSArray()
        rows.forEach { row -> items.put(JSObject().apply {
            put("app", row["app"]); put("title", row["title"]); put("text", row["text"])
        }) }
        result.put("items", items); call.resolve(result)
    }
    // ───────── full app updates (sideloaded installs; see SvaraAppUpdater) ─────────

    @PluginMethod fun appUpdateStatus(call: PluginCall) {
        call.resolve(JSObject().put("supported", SvaraAppUpdater.supported(context)).put("allowed", SvaraAppUpdater.allowed(context))
            .put("fromPlay", SvaraAppUpdater.fromPlay(context)).put("versionCode", SvaraAppUpdater.installedVersionCode(context)))
    }
    /** Opens "Install unknown apps" for Svara (Android asks once). */
    @PluginMethod fun openInstallPermission(call: PluginCall) {
        try { context.startActivity(SvaraAppUpdater.permissionIntent(context)); call.resolve() } catch (e: Exception) { call.reject("Could not open settings", "UNAVAILABLE") }
    }
    /** Downloads and checks the APK; "appUpdateProgress" events carry the percent. */
    @PluginMethod fun downloadAppUpdate(call: PluginCall) {
        if (!SvaraAppUpdater.supported(context)) { call.reject("App updates come from Google Play", "UNSUPPORTED"); return }
        val url = call.getString("url") ?: ""; val sha = call.getString("sha256") ?: ""; val size = call.getLong("size") ?: 0L
        Thread {
            try {
                val apk = SvaraAppUpdater.download(context, url, sha, size) { pct -> notifyListeners("appUpdateProgress", JSObject().put("percent", pct)) }
                SvaraAppUpdater.check(context, apk)
                call.resolve(JSObject().put("ready", true))
            } catch (e: SvaraAppUpdater.UpdateError) { SvaraAppUpdater.clear(context); call.reject(e.message, e.code) }
            catch (e: Exception) { SvaraAppUpdater.clear(context); call.reject(e.message ?: "Update failed", "FAILED") }
        }.apply { name = "svara-app-update" }.start()
    }
    /** Opens Android's installer ("Update", then "Open / Done"). */
    @PluginMethod fun installAppUpdate(call: PluginCall) {
        if (!SvaraAppUpdater.allowed(context)) { call.reject("Allow installs from Svara first", "NOT_ALLOWED"); return }
        try { SvaraAppUpdater.install(context); call.resolve() }
        catch (e: SvaraAppUpdater.UpdateError) { call.reject(e.message, e.code) }
        catch (e: Exception) { call.reject(e.message ?: "Could not open the installer", "FAILED") }
    }
    @PluginMethod fun clearAppUpdate(call: PluginCall) { SvaraAppUpdater.clear(context); call.resolve() }

    /** "Any notifications?" → per-app counts. Needs notification access (the settings screen opens if it is off). */
    @PluginMethod fun notificationSummary(call: PluginCall) {
        if (!listenerInBuild()) { call.resolve(JSObject().put("access", false).put("available", false).put("apps", JSArray()).put("total", 0)); return }
        if (!hasNotificationAccess()) { call.resolve(JSObject().put("access", false).put("apps", JSArray()).put("total", 0)); return }
        val listener = SvaraNotificationListener.current ?: run { call.resolve(JSObject().put("access", true).put("connected", false).put("apps", JSArray()).put("total", 0)); return }
        val apps = JSArray(); var total = 0
        listener.summary().forEach { (app, count, senders) ->
            total += count
            apps.put(JSObject().put("app", app).put("count", count).put("senders", JSArray().apply { senders.forEach { put(it) } }))
        }
        call.resolve(JSObject().put("access", true).put("connected", true).put("apps", apps).put("total", total))
    }
    /** One app's notifications, read on demand ("read WhatsApp notifications"). Nothing is kept. */
    @PluginMethod fun clearNotifications(call: PluginCall) {
        if (!listenerInBuild()) { call.resolve(JSObject().put("access", false).put("available", false).put("cleared", 0)); return }
        if (!hasNotificationAccess()) { call.resolve(JSObject().put("access", false).put("cleared", 0)); return }
        val listener = SvaraNotificationListener.current ?: run { call.resolve(JSObject().put("access", true).put("cleared", 0)); return }
        call.resolve(JSObject().put("access", true).put("cleared", listener.clear(call.getString("app")?.takeIf { it.isNotBlank() })))
    }

    @PluginMethod fun readAppNotifications(call: PluginCall) {
        if (!listenerInBuild()) { call.resolve(JSObject().put("access", false).put("available", false).put("items", JSArray())); return }
        if (!hasNotificationAccess()) { call.resolve(JSObject().put("access", false).put("items", JSArray())); return }
        val listener = SvaraNotificationListener.current ?: run { call.resolve(JSObject().put("access", true).put("items", JSArray())); return }
        val items = JSArray()
        listener.forApp(call.getString("app") ?: "", call.getInt("limit", 5) ?: 5).forEach { row ->
            items.put(JSObject().put("app", row["app"]).put("title", row["title"]).put("text", row["text"]))
        }
        call.resolve(JSObject().put("access", true).put("items", items))
    }

    /**
     * "Open WhatsApp": finds the launcher app whose name matches (exact, then starts-with, then contains) and opens
     * it. Several equally good matches come back as `matches` so Svara can ask which one. Only launcher apps are
     * visible (manifest <queries>), no QUERY_ALL_PACKAGES.
     */
    @PluginMethod fun openApp(call: PluginCall) {
        val raw = (call.getString("name") ?: "").trim().lowercase()
        if (raw.isEmpty() || raw.length > 40) { call.reject("INVALID_APP_NAME"); return }
        fun go(intent: Intent, label: String) = try { context.startActivity(intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)); call.resolve(JSObject().put("opened", true).put("label", label)) } catch (_: Exception) { call.resolve(JSObject().put("opened", false).put("reason", "failed")) }
        when (raw) {
            "settings" -> { go(Intent(Settings.ACTION_SETTINGS), "Settings"); return }
            "camera" -> { go(Intent(android.provider.MediaStore.INTENT_ACTION_STILL_IMAGE_CAMERA), "Camera"); return }
            "phone", "dialer" -> { go(Intent(Intent.ACTION_DIAL), "Phone"); return }
        }
        val norm = { s: String -> s.lowercase().replace(Regex("[^\\p{L}\\p{N}]"), "") }
        val want = norm(raw)
        val pm = context.packageManager
        val launcher = Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_LAUNCHER)
        @Suppress("DEPRECATION") val apps = pm.queryIntentActivities(launcher, 0)
            .map { it.activityInfo.packageName to it.loadLabel(pm).toString() }
            .filter { it.first != context.packageName }.distinctBy { it.first }
        val alias = mapOf("googlepay" to listOf("gpay", "googlepay"), "gallery" to listOf("gallery", "photos"), "maps" to listOf("maps", "googlemaps"), "messages" to listOf("messages", "messaging", "sms"), "clock" to listOf("clock", "alarm"))
        val wants = alias[want] ?: listOf(want)
        val exact = apps.filter { a -> norm(a.second) in wants }
        val found = exact.ifEmpty { apps.filter { a -> wants.any { norm(a.second).startsWith(it) } } }
            .ifEmpty { apps.filter { a -> wants.any { w -> w.length >= 3 && norm(a.second).contains(w) } } }
        if (found.isEmpty()) {
            // Heard in Telugu / Hindi letters ("ఫ్లిప్‌కార్ట్") or spelled differently: Svara's own matcher (consonant outline).
            val (pkg, label) = `in`.picsecure.svara.voice.NativeCommands.pickApp(raw, apps) ?: run { call.resolve(JSObject().put("opened", false).put("reason", "not_found")); return }
            val intent = pm.getLaunchIntentForPackage(pkg) ?: run { call.resolve(JSObject().put("opened", false).put("reason", "failed")); return }
            go(intent, label); return
        }
        if (found.size > 1 && exact.size != 1) { call.resolve(JSObject().put("opened", false).put("reason", "several").put("matches", JSArray().apply { found.take(4).forEach { put(it.second) } })); return }
        val (pkg, label) = exact.singleOrNull() ?: found.first()
        val intent = pm.getLaunchIntentForPackage(pkg) ?: run { call.resolve(JSObject().put("opened", false).put("reason", "failed")); return }
        go(intent, label)
    }

    /**
     * "Close YouTube": Android lets no app close another app's screen, so Svara does what a person does — goes to the
     * Home screen (the app leaves the screen) and, on Android 13 and older, ends that app's background process.
     * Android 14+ allows ending only Svara's own processes, so there the app is just sent away (it stops by itself).
     */
    @PluginMethod fun closeApp(call: PluginCall) {
        val raw = (call.getString("name") ?: "").trim().lowercase()
        if (raw.isEmpty() || raw.length > 40) { call.reject("INVALID_APP_NAME"); return }
        val norm = { s: String -> s.lowercase().replace(Regex("[^\\p{L}\\p{N}]"), "") }
        val want = norm(raw)
        val pm = context.packageManager
        @Suppress("DEPRECATION") val apps = pm.queryIntentActivities(Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_LAUNCHER), 0)
            .map { it.activityInfo.packageName to it.loadLabel(pm).toString() }.filter { it.first != context.packageName }.distinctBy { it.first }
        val found = apps.filter { norm(it.second) == want }.ifEmpty { apps.filter { norm(it.second).startsWith(want) } }.ifEmpty { apps.filter { want.length >= 3 && norm(it.second).contains(want) } }
        val (pkg, label) = found.minByOrNull { it.second.length } ?: `in`.picsecure.svara.voice.NativeCommands.pickApp(raw, apps) ?: run { call.resolve(JSObject().put("closed", false).put("reason", "not_found")); return }
        val home = Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_HOME).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        try { context.startActivity(home) } catch (_: Exception) {}
        var ended = false
        if (Build.VERSION.SDK_INT < 34) {
            try {
                Thread.sleep(400)
                (context.getSystemService(Context.ACTIVITY_SERVICE) as android.app.ActivityManager).killBackgroundProcesses(pkg); ended = true
            } catch (_: Exception) {}
        }
        call.resolve(JSObject().put("closed", true).put("label", label).put("ended", ended))
    }

    /**
     * Hands a spoken request to the right app (the "do it in other apps" part of Svara):
     *  play    — "play <title>" in the phone's music app (YouTube Music, Spotify, JioSaavn… whichever handles
     *            MEDIA_PLAY_FROM_SEARCH; it starts playing), else a YouTube search
     *  youtube — YouTube search results for the words
     *  navigate— turn-by-turn navigation in Google Maps (or any maps app) to the place
     *  whatsapp— the contact's WhatsApp chat with the message typed in; the user taps Send (WhatsApp does not let other
     *            apps send on their own)
     */
    @PluginMethod fun launchAction(call: PluginCall) {
        val kind = call.getString("kind") ?: ""
        val query = (call.getString("query") ?: "").trim().take(200)
        fun start(intent: Intent): Boolean = try { context.startActivity(intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)); true } catch (_: Exception) { false }
        val enc = android.net.Uri.encode(query)
        fun youtube(): Boolean = start(Intent(Intent.ACTION_SEARCH).setPackage("com.google.android.youtube").putExtra("query", query))
            || start(Intent(Intent.ACTION_VIEW, android.net.Uri.parse("https://www.youtube.com/results?search_query=$enc")))
        val done = when (kind) {
            "play" -> query.isNotEmpty() && (start(Intent(android.provider.MediaStore.INTENT_ACTION_MEDIA_PLAY_FROM_SEARCH)
                .putExtra(android.app.SearchManager.QUERY, query).putExtra(android.provider.MediaStore.EXTRA_MEDIA_FOCUS, "vnd.android.cursor.item/*")) || youtube())
            "youtube" -> query.isNotEmpty() && youtube()
            "navigate" -> query.isNotEmpty() && (start(Intent(Intent.ACTION_VIEW, android.net.Uri.parse("google.navigation:q=$enc")))
                || start(Intent(Intent.ACTION_VIEW, android.net.Uri.parse("geo:0,0?q=$enc"))))
            "whatsapp" -> {
                var digits = (call.getString("number") ?: "").replace(Regex("[^0-9+]"), "").removePrefix("+")
                if (digits.length == 10) digits = "91$digits"           // Indian mobile saved without the country code
                if (digits.startsWith("0") && digits.length == 11) digits = "91" + digits.drop(1)
                digits.length in 8..15 && start(Intent(Intent.ACTION_VIEW, android.net.Uri.parse("https://wa.me/$digits?text=" + android.net.Uri.encode(call.getString("text") ?: "").take(1500))))
            }
            else -> { call.reject("UNKNOWN_ACTION"); return }
        }
        call.resolve(JSObject().put("opened", done))
    }

    /** Opens the system alarm creation UI. The user confirms the alarm in their clock app. */
    @PluginMethod fun openAlarmSetup(call: PluginCall) {
        val hour = call.getInt("hour")
        val minute = call.getInt("minute")
        if (hour == null || minute == null || hour !in 0..23 || minute !in 0..59) {
            call.reject("INVALID_ALARM_TIME"); return
        }
        val intent = Intent(AlarmClock.ACTION_SET_ALARM).apply {
            putExtra(AlarmClock.EXTRA_HOUR, hour)
            putExtra(AlarmClock.EXTRA_MINUTES, minute)
            putExtra(AlarmClock.EXTRA_MESSAGE, call.getString("label") ?: "Svara alarm")
            putExtra(AlarmClock.EXTRA_SKIP_UI, false)
        }
        if (intent.resolveActivity(context.packageManager) == null) {
            call.reject("NO_SYSTEM_CLOCK_APP"); return
        }
        try {
            activity.startActivity(intent)
            call.resolve(JSObject().apply { put("opened", true); put("requiresConfirmation", true) })
        } catch (e: Exception) { call.reject("ALARM_SETUP_UNAVAILABLE", e) }
    }
    /** Schedules a user-requested one-shot calendar alarm without exact-alarm special access.
     *  Android may delay inexact alarms under Doze; delivery is NOT guaranteed to the minute. */
    @PluginMethod fun scheduleCalendarReminder(call: PluginCall) {
        val at = call.getLong("atEpochMillis")
        if (at == null || at <= System.currentTimeMillis() + 1000L) {
            call.reject("INVALID_FUTURE_REMINDER"); return
        }
        val label = (call.getString("label") ?: "Svara reminder").take(160)
        try {
            // Allocate a distinct ID for reminders at the same timestamp.
            val existing = SvaraReminderStore.entries(context).map { it.first }.toHashSet()
            var id = (System.currentTimeMillis() and 0x7fffffffL).toInt()
            if (id == 0) id = 1
            while (existing.contains(id)) id = if (id == Int.MAX_VALUE) 1 else id + 1
            // Persist before scheduling, so the broadcast receiver can verify the record.
            // Roll back the saved record if Android refuses the alarm.
            SvaraReminderStore.save(context, id, at, label)
            try { SvaraReminderStore.schedule(context, id, at, label) }
            catch (e: Exception) { SvaraReminderStore.cancel(context, id); throw e }
            call.resolve(JSObject().apply {
                put("scheduled", true)
                put("id", id)
                put("exact", false)
                put("mayBeDelayed", true)
                put("rebootRestoreAttempted", true)
                put("notificationsEnabled", (Build.VERSION.SDK_INT < 33 || ContextCompat.checkSelfPermission(context, Manifest.permission.POST_NOTIFICATIONS) == PackageManager.PERMISSION_GRANTED) && androidx.core.app.NotificationManagerCompat.from(context).areNotificationsEnabled())
            })
        } catch (e: Exception) { call.reject("REMINDER_SCHEDULE_FAILED", e) }
    }
    /** Expose real notification availability, rather than implying an alarm will display. */
    @PluginMethod fun getReminderNotificationStatus(call: PluginCall) {
        val granted = Build.VERSION.SDK_INT < 33 ||
            ContextCompat.checkSelfPermission(context, Manifest.permission.POST_NOTIFICATIONS) == PackageManager.PERMISSION_GRANTED
        val enabled = granted && androidx.core.app.NotificationManagerCompat.from(context).areNotificationsEnabled()
        call.resolve(JSObject().apply {
            put("permissionGranted", granted)
            put("enabled", enabled)
        })
    }
    /** Explicit user-initiated Android 13+ notification permission request. */
    @PluginMethod fun requestReminderNotificationPermission(call: PluginCall) {
        if (Build.VERSION.SDK_INT < 33 || getPermissionState("reminderNotifications") == PermissionState.GRANTED) {
            getReminderNotificationStatus(call)
            return
        }
        requestPermissionForAlias("reminderNotifications", call, "reminderNotificationPermissionResult")
    }
    @PermissionCallback
    private fun reminderNotificationPermissionResult(call: PluginCall) {
        getReminderNotificationStatus(call)
    }
    @PluginMethod fun openReminderNotificationSettings(call: PluginCall) {
        val intent = Intent(Settings.ACTION_APP_NOTIFICATION_SETTINGS).apply {
            putExtra(Settings.EXTRA_APP_PACKAGE, context.packageName)
            addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        }
        try { context.startActivity(intent); call.resolve() }
        catch (e: Exception) { call.reject("NOTIFICATION_SETTINGS_UNAVAILABLE", e) }
    }
    @PluginMethod fun cancelCalendarReminder(call: PluginCall) {
        val id = call.getInt("id")
        if (id == null || id < 0) { call.reject("INVALID_REMINDER_ID"); return }
        val exists = SvaraReminderStore.entries(context).any { it.first == id }
        if (exists) SvaraReminderStore.cancel(context, id)
        call.resolve(JSObject().apply { put("cancelled", exists) })
    }
    @PluginMethod fun listCalendarReminders(call: PluginCall) {
        val result = JSArray()
        SvaraReminderStore.entries(context).filter { it.second > System.currentTimeMillis() }
            .sortedBy { it.second }.forEach { (id, at, label) ->
                result.put(JSObject().apply {
                    put("id", id); put("atEpochMillis", at); put("label", label)
                })
            }
        call.resolve(JSObject().apply { put("items", result) })
    }
    /** Opens Android's contacts picker; user selects a contact in the system UI.
     *  Does not read or retain contacts or silently initiate a call. */
    @PluginMethod fun openContactsPicker(call: PluginCall) {
        val intent = Intent(Intent.ACTION_PICK, android.provider.ContactsContract.CommonDataKinds.Phone.CONTENT_URI)
        if (intent.resolveActivity(context.packageManager) == null) {
            call.reject("NO_CONTACTS_APP"); return
        }
        try {
            startActivityForResult(call, intent, "contactPicked")
        } catch (e: Exception) { call.reject("CONTACT_PICKER_UNAVAILABLE", e) }
    }
    @ActivityCallback
    private fun contactPicked(call: PluginCall?, result: androidx.activity.result.ActivityResult) {
        if (call == null) return
        if (result.resultCode != Activity.RESULT_OK || result.data?.data == null) {
            call.reject("CONTACT_SELECTION_CANCELLED")
            return
        }
        val uri = result.data?.data ?: run { call.reject("CONTACT_SELECTION_CANCELLED"); return }
        try {
            context.contentResolver.query(
                uri,
                arrayOf(
                    android.provider.ContactsContract.CommonDataKinds.Phone.DISPLAY_NAME,
                    android.provider.ContactsContract.CommonDataKinds.Phone.NUMBER
                ), null, null, null
            )?.use { cursor ->
                if (!cursor.moveToFirst()) { call.reject("CONTACT_NOT_FOUND"); return }
                val name = cursor.getString(0) ?: "Selected contact"
                val number = cursor.getString(1) ?: ""
                val dialable = number.replace(Regex("[\\s().-]"), "")
                if (!dialable.matches(Regex("\\+?[0-9]{7,15}"))) { call.reject("CONTACT_HAS_NO_VALID_PHONE_NUMBER"); return }
                call.resolve(JSObject().apply {
                    put("name", name)
                    put("number", dialable)
                    put("numberReturned", true)
                    put("callPlaced", false)
                })
                return
            }
            call.reject("CONTACT_NOT_FOUND")
        } catch (e: Exception) { call.reject("CONTACT_PICKER_READ_FAILED", e) }
    }
    @PluginMethod fun readRecentSms(call: PluginCall) {
        // Restricted by Play policy; intentionally not implemented without approved role/flow.
        call.reject("SMS_REQUIRES_ELIGIBLE_ROLE_AND_PLAY_POLICY_APPROVAL")
    }
    @PluginMethod fun getAudioRoute(call: PluginCall) {
        val manager = context.getSystemService(Context.AUDIO_SERVICE) as AudioManager
        val devices = manager.getDevices(AudioManager.GET_DEVICES_OUTPUTS)
        val route = when {
            devices.any { it.type == AudioDeviceInfo.TYPE_BLE_HEADSET || it.type == AudioDeviceInfo.TYPE_BLUETOOTH_A2DP || it.type == AudioDeviceInfo.TYPE_BLUETOOTH_SCO } -> "bluetooth_available"
            devices.any { it.type == AudioDeviceInfo.TYPE_WIRED_HEADPHONES || it.type == AudioDeviceInfo.TYPE_WIRED_HEADSET || it.type == AudioDeviceInfo.TYPE_USB_HEADSET } -> "wired_available"
            else -> "speaker_available"
        }
        call.resolve(JSObject().apply { put("route", route); put("note", "Available output devices; active speech route is controlled by Android") })
    }
}
