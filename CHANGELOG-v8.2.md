# v8.2 — remaining audit items closed

Voice (Android)
- Listening now goes through svara-voice: noise suppression, echo cancellation, auto gain, soft-voice boost, live partial
  transcript. Falls back to the previous recognisers if a language pack is missing.
- Replies are spoken with the device text-to-speech engine (Android WebView has no speechSynthesis, so replies were silent).
- Voice ID protects Svara's own commands: once set up, an unrecognised voice can only ask time/date/help; 5 mismatches
  lock personal commands for 60 s; too-short speech asks to repeat.
- The orb and waveform follow the real microphone level on Android.

Legal and Trust Center (EN / TE / HI)
- Final Privacy Policy (14 sections) and Terms (16 sections): no draft banner, numbered 1..n, DPDP Act 2023 rights
  (access, correction, erasure, withdraw consent, nominate, grievance, Data Protection Board), Grievance Officer,
  effective date + version, retention, children (18+), Voice ID disclosure, gstatic connectivity check disclosed,
  governing law, liability, indemnity, termination.
- 15 FAQs and 11 capabilities rewritten to match the app exactly (wake word "Coming soon" everywhere).
- One source (`src/app/core/legal-content.ts` + `legal-entity.ts`) drives the screens and spoken answers.
- Release checklist flags the missing registered address. Have the text reviewed by a lawyer before publishing.

Brand
- One master mark (circular emblem) for launcher, splash, PWA, favicon and in-app. Old framed icon, shield SVG and
  CSS "S" removed.
- Adaptive launcher icon with foreground in the 66 dp safe zone, navy background and an Android 13 themed (monochrome)
  layer; legacy square/round icons; Play Store 512 px icon.
- Android 12+ system splash and pre-12 window background use the same colour and mark; installed automatically by
  `npm run android:prepare`. `scripts/generate-brand-assets.py` regenerates everything from the master artwork.
- In-app 1.3 s brand reveal (mark → sound ripples → "Svara by PicSecure"), once per session, skipped for reduced motion.

Play size
- `npm run android:release-aab` moves the 269 MB of voice models into an install-time asset pack
  (`svara_voice_models`), keeping the base module far below Play's 200 MB limit; code reads them unchanged.

Regression protection: `test-legal-v82.mjs`, `test-v82-app.mjs`, `test-windows-portability.mjs` (46/46 source checks).

Windows (v8.2.1)
- `npm run verify:all` failed on Windows with `C:\C:\…` MODULE_NOT_FOUND: scripts used `URL.pathname`; now `fileURLToPath`.
- `android:prepare`, `android:apk`, `android:release-aab` started npm/npx/gradlew.bat without a shell, which Node 22 refuses
  on Windows; fixed. Kotlin test runner no longer needs `sh`. Offline precache excludes sw.js on both separators.

Still open (cannot be done from code alone)
- New master artwork without camera-aperture blades (use the audit's ChatGPT prompt 1; then rerun the generator).
- Real-device testing: APK/AAB build, Voice ID threshold tuning with real voices, noise tests.
- Registered address in legal-entity.ts and a lawyer's review of the legal text.
- Background "Hey Svara" wake word (shown as Coming soon).
