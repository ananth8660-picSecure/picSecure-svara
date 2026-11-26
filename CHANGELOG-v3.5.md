# v3.5 — TypeScript compile-blocker repair
- Removed literal backslash-n tokens in `voice.service.ts` introduced by the v3.4 alarm branches. They are invalid TypeScript outside string literals.
- Added a regression guard for literal escaped newline tokens and native reminder wiring.
- Kept existing UI, 24 screen routes, disclosure pages and Android bridge sources unchanged.
- This is a source repair, **not** an APK, Windows installer or verified production build.
- Remaining: Android Gradle/Angular build, real-device QA, persistent/reboot-safe reminders, full offline multilingual speech, screen-off wake and incoming call integration.
