# Native Android bridge integration (manual until Capacitor Android project is generated)

1. Run `npm install`, `npm run build`, `npx cap add android` from the project root. Use a Node version compatible with Angular 20 and the installed CLI.
2. Copy `android-native/kotlin/SvaraAndroidPlugin.kt` and `SvaraNotificationListener.kt` to `android/app/src/main/java/in/picsecure/svara/`.
3. In generated `MainActivity.kt`, register the plugin before `super.onCreate`:

```kotlin
package in.picsecure.svara
import android.os.Bundle
import com.getcapacitor.BridgeActivity
class MainActivity : BridgeActivity() {
  override fun onCreate(savedInstanceState: Bundle?) {
    registerPlugin(SvaraAndroidPlugin::class.java)
    super.onCreate(savedInstanceState)
  }
}
```

4. Add to `android/app/src/main/AndroidManifest.xml` **inside `<application>`**:

```xml
<service android:name=".SvaraNotificationListener"
 android:label="Svara notification access"
 android:permission="android.permission.BIND_NOTIFICATION_LISTENER_SERVICE"
 android:exported="true">
 <intent-filter><action android:name="android.service.notification.NotificationListenerService" /></intent-filter>
</service>
```

5. Do **not** add `READ_SMS` by default. Play restricts SMS access to eligible roles and approved uses. Notification access cannot read WhatsApp's full history. On Android, only the user can enable Notification access in system settings.
6. Build and test on a physical Android device. This source has not been device tested. Notification contents may be redacted by the sender/app; never promise all WhatsApp messages are readable.
7. `getAudioRoute` reports available devices, not the active route. Android manages audio routing; Bluetooth headset microphone capture, SCO and interruption handling require separate device validation.
