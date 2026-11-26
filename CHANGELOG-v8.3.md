# v8.3.0 — "Hey Svara", new brand, one version, live updates

"Hey Svara" with the app closed (Android)
- Personal wake phrase: the owner says "Hey Svara" 3 times; Svara learns their way of saying it (MFCC + noise-compensated
  subsequence DTW). Works in English, Telugu and Hindi, needs no word in a recogniser vocabulary (the English model has
  no "Svara", which is why the old wake service could never match it), and the phrase is personal.
- Voice ID on the phrase when it is long enough; the command after it is always Voice ID-checked as before.
- Visible foreground microphone service, started only by the user; Stop in the notification; never restarts silently;
  after a reboot one tap turns it back on. Opens the app directly (with "Display over other apps") or via a notification.
- Battery: only an RMS per frame between utterances, matcher only when someone speaks; pauses for calls, below 15 %
  battery, in battery saver, and while another app or Svara itself uses the microphone. No wake lock.
- Audio stays in memory (≤ 2.5 s) and is discarded. Phrase templates are AES-256-GCM sealed per user in the Keystore and
  deleted with Voice ID.
- Settings → Voice → "Hey Svara": setup, on/off, sensitivity, helpers for overlay / battery / notifications. EN/TE/HI.
- Legal: FAQ, Privacy (permissions) and Capabilities updated in all three languages.
- Old app-level wake service removed (and stripped from existing Android projects).

"Hey Svara" and Voice ID on Windows
- The desktop app runs the same offline engine as Android: Vosk 0.3.45 (official Windows DLLs, SHA-256 pinned, loaded via
  koffi) with the same en/te/hi and speaker models, and exact JavaScript ports of the Android matcher, endpointer and
  Voice ID math (identical results on the shared test recordings).
- A hidden capture window owns the microphone (noise suppression, echo cancellation, auto gain); decoding runs in a
  worker thread so the window stays smooth. Closing the window keeps Svara in the tray; "Hey Svara" opens it.
  Pauses while the PC is locked or asleep. Optional "Start with Windows" (starts hidden in the tray).
- Voice data encrypted per user (AES-256-GCM, key protected by Windows DPAPI), bound to the user, deleted with Voice ID.
- Tap-to-talk on Windows now uses the offline engine too (the browser speech service does not work in desktop apps).

"Yes?" when woken
- Android and Windows answer "Yes?" / "చెప్పండి" / "जी, बोलिए" by voice, then listen. Android plays a tone only when it
  can just show a notification. Speaking never blocks listening if a system voice is missing.

Brand
- Your icon artwork (`branding/svara-master.png`: silver S, speaking face, sound waves, blue disc) is the single master.
  Launcher, adaptive, themed, splash, store, PWA, favicon and in-app logo are all generated from its circular emblem.

Version
- 8.3.0 everywhere (was 5.7.0). package.json is the single source: app text, Android versionName and
  versionCode (8.3.0 → 80300) are set on every build.

Live updates (no reinstall)
- `npm run release:live` bumps the version, builds, zips, signs (Ed25519) and uploads (Firebase Hosting or your command).
- The app verifies the signature before downloading, the native updater verifies SHA-256, and a version that does not
  start rolls back. Native changes are detected and refused (they need an APK/AAB). No third-party update server or
  statistics (all Capgo URLs disabled).
- "Update ready — Restart" banner with "What's new" (EN/TE/HI); Settings → Check for updates.

Play release
- `npm run android:keystore` creates the upload key outside the project; `android:release-aab` adds the signing config
  to Gradle, refuses to start without a key, and verifies the bundle is signed (Play rejects unsigned bundles).

Windows fixes
- `test-legal-v82` imported a `C:\` path directly (fails on Windows); now uses `pathToFileURL`, and the portability
  guard catches this pattern.
- `npm run clean:stale` removes files left by older versions when a new zip is extracted over an old folder;
  `verify:all` names any leftovers instead of failing in old tests.
- Live-update code loads on demand (smaller start bundle). Initial-bundle warning budget is 700 kB: EN/TE/HI legal
  text ships inside the app so it works offline (≈149 kB compressed, read from the device, not downloaded).

Verification: real Electron app run with a simulated microphone (setup → "Hey Svara" → answer and listen → window closed
→ "Hey Svara" reopens it), Kotlin wake matcher tests on synthetic speech (owner, noise down to 0–5 dB, similar phrases, mid-sentence),
end-to-end signed release test against the app's own verifier, browser runs of setup and update flows.
Real-device tuning of the wake threshold is still needed.
