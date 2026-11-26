# v1.7 — Reliability corrections
- Fixed alarm scheduling reentrancy: due alarms are marked complete before notification dispatch; avoids recursive schedule/persist loop and duplicate notifications.
- Browser notification constructor failures are handled without crashing alarm processing.
- Android offline speech unavailable state now resets to idle and native recognition errors give actionable feedback.
- Android SpeechRecognizer availability check executes on UI thread.
- No claim of always-on offline wake word, automatic phone calls, native background alarms, or production build.
- `npm install` was attempted but timed out in this environment; Angular compilation and APK are **not verified**.
