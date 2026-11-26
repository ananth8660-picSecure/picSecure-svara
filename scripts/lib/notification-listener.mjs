// The notification listener ("read my WhatsApp notifications") declares BIND_NOTIFICATION_LISTENER_SERVICE. Google Play
// Protect's enhanced fraud protection (India and other regions) blocks installs of such apps from browsers, messaging
// apps and file managers — it shows "App not installed". So sideloaded APKs leave the listener out (the app then says
// the feature comes with the Play Store version); the Play Store AAB keeps it. `--notifications` keeps it in an APK
// installed over USB (adb is not blocked).
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
export const LISTENER_BLOCK = `\n        <service android:name=".SvaraNotificationListener" android:label="Svara notification access" android:permission="android.permission.BIND_NOTIFICATION_LISTENER_SERVICE" android:exported="true">
            <intent-filter><action android:name="android.service.notification.NotificationListenerService" /></intent-filter>
        </service>\n`;
const RE = /\s*<service android:name="\.SvaraNotificationListener"[\s\S]*?<\/service>\n?/;
/** Adds or removes the listener in a manifest string. */
export function withListener(xml, on) {
  const has = RE.test(xml);
  if (on && !has) return xml.replace('</application>', LISTENER_BLOCK + '    </application>');
  if (!on && has) return xml.replace(RE, '\n');
  return xml;
}
/** Remembers whether the last APK installed on your phone had notification reading, so release:live keeps it. */
export const rememberChoice = (androidDir, on) => { try { writeFileSync(androidDir + '/.svara-notifications', on ? '1' : '0'); } catch { /* no android project */ } };
export const lastChoice = androidDir => { try { return readFileSync(androidDir + '/.svara-notifications', 'utf8').trim() === '1'; } catch { return false; } };

/** Applies it to android/app/src/main/AndroidManifest.xml; returns whether the listener is in the build. */
export function setListener(manifestPath, on) {
  if (!existsSync(manifestPath)) return on;
  const xml = readFileSync(manifestPath, 'utf8'); const next = withListener(xml, on);
  if (next !== xml) writeFileSync(manifestPath, next);
  return on;
}
