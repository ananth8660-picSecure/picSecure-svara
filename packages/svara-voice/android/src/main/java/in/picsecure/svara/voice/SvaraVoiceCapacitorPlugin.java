package in.picsecure.svara.voice;

import android.Manifest;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;

/**
 * Capacitor registration for the Kotlin {@link SvaraVoicePlugin}. Java (not Kotlin) on purpose: `in` is a keyword in
 * Kotlin, so its package line reads package `in`.picsecure..., which `npx cap sync` cannot parse ("Package could not
 * be parsed from Android plugin"). Java accepts the plain package name. All @PluginMethod, @PermissionCallback and
 * @ActivityCallback methods are inherited; Capacitor scans superclasses for them.
 */
@CapacitorPlugin(
    name = "SvaraVoice",
    permissions = {
        @Permission(alias = "microphone", strings = { Manifest.permission.RECORD_AUDIO }),
        @Permission(alias = "notifications", strings = { "android.permission.POST_NOTIFICATIONS" })
    }
)
public class SvaraVoiceCapacitorPlugin extends SvaraVoicePlugin {}
