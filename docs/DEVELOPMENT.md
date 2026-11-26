# PicSecure Svara — Your Voice. Your Control.

A **new, isolated Angular + Capacitor** project with 24 lazy-loaded routes, premium responsive Dark/Light design, local preferences, browser speech-recognition / TTS preview, command history and locally stored microphone recordings (IndexedDB).

## Requirements
- Node.js supported by Angular 20 (Node 22.12+ or supported 20.x/24.x); Java 17 and Android Studio for Android builds.
- npm access to install dependencies. Android SDK required for a real APK.

## Windows setup (PowerShell)
```powershell
cd C:\Users\anant\Desktop\Projects\picSecure-Svara
npm install
npm run test
npm run build
npm start
```
Unzip the project to that folder first. Then browse `http://localhost:4200`.

## Android build
```powershell
npm run android:add
npm run android:sync
npm run android:open
```
Build an APK from Android Studio after syncing. Never change unrelated PicSecure or PG Management projects.

## What's implemented
- 24 routes defined as `loadComponent` dynamic imports (screen bundle loaded on demand).
- Premium responsive layouts with Dark / Light / System selection, reduced-motion support, accessible focus styles and no polling.
- Browser speech recognition when available; browser speech synthesis; text commands with truthful, limited local intents.
- Device-local command history with clear option.
- Microphone recording with explicit permission and IndexedDB storage, play and delete.
- Permission-first UI explaining what Android integrations still require.

## What is **not** implemented
- On-device always-on 'Hey Svara' wake-word model, real-time native DSP/noise suppression, or guaranteed quiet-speech detection.
- Native Android device toggles, notification listener, WhatsApp send/reply, phone answer/end, overlay service, voice biometric identity.
- Real Firebase Auth, Cloudflare R2, LLM provider, remote messaging, sync, or offline multilingual ASR.
- Real 3D renderer (orb uses CSS lighting), true audio-reactive waveform (animated decorative waveform only), or fully interactive Figma prototype.
- Native Android release signing / device testing; no APK is included.

These require Android Kotlin plugins, permissions, credentials, and physical-device testing. No simulated feature is represented as a working native integration. The current UI is a **functional starter / prototype**, not a production release.

## Privacy and architecture
- All command history and recordings are local; no Firebase or AI secrets are embedded.
- Voice recording requires user interaction and browser permission.
- No unbounded Firestore listeners, no background microphone service, no speculative cloud calls.
- Angular routes lazy-load the shared screen component, but the 24 pages share one component chunk; for large production modules, split by feature and use per-feature lazy imports.
- Do not add unrestricted accessibility automation or unofficial WhatsApp integrations.

## Next development gates
1. Run `npm install`, `npm run build` and test on Android Chrome.
2. Add Android Kotlin bridges, permission-by-permission, and explicit capability checks.
3. Integrate opt-in voice models, multilingual ASR/TTS and secure AI backend.
4. Run accessibility, battery, latency, native permissions and real-device regression tests.
5. Build and sign APK with production credentials only after approval.

## v0.3 Android native source (not yet compiled)

Includes a Kotlin Capacitor plugin for explicit notification-listener settings, current active notification read-on-demand, permission status, and headset device availability. See `android-native/INSTALL.md`. SMS reading is deliberately blocked pending eligible Android role and Google Play policy approval. Messages and coordinates are not written to disk by the native bridge. On screen navigation, sensitive message display is cleared. Sensitive command text is excluded from local command history. **Do not claim physical-device or Android build success until tested.**

## v0.4 Native integration preparation

After installing dependencies, run `npm run build`, `npx cap add android`, `npm run android:bridge`, and `npx cap sync android`. The idempotent `android:bridge` script copies the Kotlin plugin and notification listener, registers the plugin in MainActivity, and adds the listener service to AndroidManifest. It deliberately does not add restricted SMS access or an always-on microphone permission. Android Studio and a real device are required for compilation and runtime validation. No WhatsApp chat-history access is possible from notification access alone. Maps opens Google Maps for real route distance; Svara cannot yet read a verified numeric route distance aloud.

## v0.5 browser/PWA update
- Installable web manifest and SVG icon; same-origin static assets cached for repeat/offline visits after an online load.
- Offline navigation falls back to cached app shell; external AI, maps, web speech and Android-only actions are **not** available offline by default.
- Browser connection indicator uses `navigator.onLine`, which **does not prove** the internet is reachable.
- On-device alarm scheduler added to Automations: requires future date/time; alerts only while browser/app JavaScript runs. It is **not** a reliable closed-browser alarm. Native Android AlarmManager remains pending.
- Focus-visible and reduced-motion accessibility rules added.
- Service worker does not cache API responses, messages, speech or coordinates. Existing opt-in voice recordings and local preferences are stored locally as before.
- Browser cannot force-close arbitrary other apps. Android also restricts third-party app termination.
- `npm install`, `npm run build`, `npm test` should be run on a supported Node version before deployment; browser and Android device QA still required.

## v0.6 browser and Windows readiness
- The same responsive Angular PWA runs in modern browsers on Android and Windows; Windows is browser/PWA installation, not a native Windows executable.
- Network banner distinguishes device-reported offline from failed same-origin reachability and provides a manual retry. Same-origin reachability cannot guarantee access to third-party services.
- Cached shell is available after an initial successful load; never cache private messages, location, or API responses.
- Alarms run only while the app is actively executing; browser suspension, closed windows, sleep, and OS restrictions can prevent timely alerts.
- A browser cannot close arbitrary apps or set system alarms; Android native integrations require separate implementation and testing.
- The 24 routes are distinct but currently share a single lazy component chunk. This is a functional prototype, not a fully modular 24-feature implementation.

## v0.7 Offline reliability updates
- Build-time precache list includes generated hashed JavaScript/CSS bundles, so previously installed PWA screens can open offline after successful caching. The browser may evict cached content; first installation requires internet.
- Connectivity uses an external no-cors probe and explicitly distinguishes interface status from verified connectivity. This probe sends a normal request to a Google endpoint; no messages or coordinates are included.
- Alarm voice commands request an exact date/time; the app does **not** pretend to schedule a closed-browser alarm. Browser alarms require the page open.
- Voice requests to force-close apps explain platform limitations rather than pretending success.
- Windows support means Chromium/Edge PWA in a browser or installed PWA window, **not** a native Windows background assistant.
- Speech recognition may require online browser services; offline voice recognition is **not** implemented. Offline text commands, saved alarms while page open, and previously cached screens are supported.


## Windows desktop build (v4.7)
Run `npm install`, then `npm run desktop:start` to launch the local Angular build, or `npm run desktop:package` on Windows for a NSIS installer. The workflow `.github/workflows/windows-desktop.yml` can produce an artifact when run on GitHub. The desktop shell is not a background wake-word service.
