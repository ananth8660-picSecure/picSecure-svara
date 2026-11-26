# PicSecure Svara 8.5.0 — install on your laptop

This zip contains everything: the app, the Svara SDK + voice plugin (Voice ID, background “Hey Svara”), the new
brand, live updates, the Windows desktop voice engine, and the en / hi / te offline models + Voice ID model.
Nothing else to download.

## 1. Requirements
- Node.js 20 or 22, Python 3 (only for the icon generator)
- Android Studio (Android SDK + platform-tools), JDK 21
- An Android phone with USB debugging on

## 2. Install and check (any OS)
Extract into a **new, empty folder**. Extracted over an older Svara folder? `verify:all` removes the old files itself
(or run `npm run clean:stale`).
```bash
npm install
npm run build
npm run verify:all           # should end with "N/N source checks passed" (every check passing)
```

## 3. Live updates — one time setup (before the build you install)
Updates are signed with a key on this laptop and hosted on Firebase Hosting in your PicSecure Firebase project.
```bash
npm run live:init -- --project <firebase-project-id> --site <hosting-site-name>
npx firebase-tools login     # once
```
Back up `~/.svara/live-update-ed25519.pem` (Windows: `C:\Users\<you>\.svara\`). Without it you cannot publish updates.

## 4. Build the Android app (commands only — no Android Studio)
```bash
npm run android:sdk          # first time only (~10 min): JDK 21 if needed + Android SDK into ~/.svara
npm run android:keystore     # first time only: your signing key in ~/.svara (back it up) — needed for in-app updates
npm run android:add          # first time only: creates the android/ project
npm run android:apk          # version 8.5.0 (versionCode 80500), models, branding, then the APK
npm run android:install      # phone on USB with USB debugging on → installs the APK
```
APK: `android/app/build/outputs/apk/debug/app-debug.apk` (you can also copy it to the phone and tap it).
Size: the APK is built for your phone's CPU only (connected phone, else 64-bit ARM). Most of it is the offline voice
models (Telugu 123 MB, Hindi 79 MB, English 55 MB unpacked). For a small test APK with only the languages you need:
`npm run android:apk -- --langs te,en`. With no phone on USB the APK keeps both ARM types (installs on any phone, incl. 32-bit Android); with the phone on USB it is built only for that phone.
The Play Store build is small: Play sends one CPU type, and each phone downloads only the voice language its owner
picks (the first time it is used, with progress on screen).
For Google Play, once: `npm run android:keystore` (creates your upload key in `~/.svara/` — back up
`svara-upload.p12` and `upload-keystore.properties`). Then `npm run android:release-aab` builds a signed bundle.

## 5. Ship every change without reinstalling (one command)
```bash
npm run release:live -- --notes "What changed" --notes-te "ఏమి మారింది" --notes-hi "क्या बदला"
```
Version goes up (8.5.0 → 8.5.1) and it is uploaded. Phones show the update **inside the app** next time it opens:
- **Only screens/logic changed:** downloaded in the background → **“Update ready — Restart”**.
- **Native code changed** (new permission, plugin, Kotlin): the same command builds a signed APK and uploads it →
  **“New version 8.5.1 — Update”**. Tap Update → (first time only) Android asks to allow installs from Svara → the
  download is checked (SHA-256, same signing key, newer version) → Android's installer opens: **Update → Open**.
  Your data stays.
- Settings → Check for updates does the same on demand. A web version that does not start is rolled back by itself.

One-time rule: Android only updates an app signed with the **same key**. After `npm run android:keystore`, every
`npm run android:apk` is signed with it. If your phone still has an older test build signed differently, uninstall it
once and install the new APK (`npm run android:install`); from then on updates install in place.
**First build after v8.5 noise update:** Gradle downloads the Android NDK and CMake once (for the AI noise filter). If
it can't, open Android Studio → SDK Manager → SDK Tools → tick "NDK (Side by side)" and "CMake" → Apply, then build again.
**Bike / traffic:** connect a helmet Bluetooth headset with a microphone — Svara uses it automatically. After updating,
set up "Hey Svara" again once (Settings → Hey Svara) so it learns your voice through the new noise filter.

**APK shared on WhatsApp / Drive / a website shows "App not installed"?** Google Play Protect (India) blocks such installs
of apps that can read notifications. So `android:apk` and `release:live` APKs leave notification reading out and install
on any phone; "read my notifications" then says it comes with the Play Store version. Your own phone over USB can keep
it: `npm run android:apk -- --notifications` then `adb install -r …` (adb is not blocked); add `--notifications` to
`release:live` too so updates keep it. The Play Store build always has it.
Google Play installs are updated by Play (Play builds can't install APKs: `npm run android:release-aab`).

## 6. Windows desktop app ("Hey Svara" on the laptop)
```bash
npm run desktop:start        # run it now
npm run desktop:package      # installer: dist-desktop/PicSecure Svara Setup 8.5.0.exe
```
Same offline voice as Android (English, Telugu, Hindi, Voice ID) — no internet needed.
Settings → Voice → Voice ID, then “Hey Svara” → record 3 times → turn on listening → turn on **Start with Windows**.
Close the window: Svara stays in the tray near the clock. Say “Hey Svara” → the window opens, Svara says “Yes?” and
listens. It pauses while the PC is locked. Right-click the tray icon → Quit to stop completely.
If Windows blocks the microphone: Settings → Privacy & security → Microphone → allow desktop apps.

## 7. Test on the phone
- **Voice ID:** Settings → Voice → Voice ID, read the 5 phrases. Another person's voice → “Voice not recognised”.
- **“Hey Svara”:** Settings → Voice → “Hey Svara” → record 3 times → turn on listening → close the app and say it.
  Allow “Open Svara instantly” and set battery to Unrestricted for best results. Try quiet, noisy, another person.
  An odd take only asks for “once more”; after six very different takes it starts again.
- **Questions:** “how are you”, “what is 25 times 4”, “12% of 4500”, “tell me a joke”, “ela unnav”, “कैसे हो”.
- **Svara PIN:** Settings → Voice → Svara PIN. When your voice isn't recognised, Android asks for your fingerprint /
  screen lock (PIN on Windows and in the browser), then runs the command.
- **Device control (Android):** “stop the alarm”, “call Ravi” / “call 98480…” (asks yes/no), “cut the call”,
  “pause the video”, “next song”, “mute”, “volume 40”, “announce notifications” (then a new notification asks
  “read it?” — say “vaddu” and it stays silent; app in background → a card with Read aloud / Stay silent).
  Android does not let any app close other apps: Svara says so and offers pause/mute.
- **Windows:** “pause”, “next song”, “volume up”, “mute”, “close Chrome” (asks yes/no; closes like clicking ✕).
- **Browser:** “Hey Svara” works while the tab is open (Chrome/Edge/Firefox); set a Svara PIN there.

Send back: wrong rejections / wrong wakes, and any build error text.

Before publishing: add your registered address in `src/app/core/legal-entity.ts` and have the legal text reviewed.

## Docs
- `CHANGELOG-v7.8.md`, `CHANGELOG-v8.1.md`, `CHANGELOG-v8.2.md`, `CHANGELOG-v8.3.md`, `CHANGELOG-v8.4.md` — what changed
- `integrations/INTEGRATION.md` — add Svara to PicSecure / PG Management (3 steps)

## 6. Brave answers (optional — Svara works free without this)
Svara answers from Wikipedia, DuckDuckGo and MDN for free, and keeps answers on the phone (encrypted) so a repeated
question costs nothing. Brave is asked **only last**, when those free sources have no good answer. To turn Brave on
for every user, without your Brave key ever being in the app:
1. Firebase console → your project → **Upgrade to Blaze** (card needed; this small server stays inside the free
   monthly allowance for normal use). Set a budget alert in Google Cloud → Billing → Budgets.
2. Brave Search API dashboard (https://api-dashboard.search.brave.com) → subscribe → create an API key → set a
   **monthly spending limit** (e.g. the $5 free credit only).
3. `npm run search:deploy -- --project <firebase-project-id>` (paste the Brave key when asked; it goes to Google
   Secret Manager). It deploys to Mumbai and points the app at it.
4. Shared cache (optional, saves more Brave calls): Firebase console → **Firestore Database** → create (location
   asia-south1) if you have none → Google Cloud console → Firestore → **Time-to-live** → create policy: collection group
   `searchCache`, field `expireAt`.
5. Rebuild: `npm run android:apk` (or `npm run release:live`).
