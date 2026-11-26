# v6.3 — Offline speech lifecycle safety
- On-device SpeechRecognizer now has a 20-second maximum listening window.
- Timed-out recognition cancels the microphone session and rejects with RECOGNITION_TIMEOUT.
- All recognition completion and activity destruction paths remove the timeout callback.
- User-facing speech timeout diagnostic added; duplicate call reply state reset removed.
- 29/29 source contract checks pass; native compilation/device testing not performed.

## Not yet implemented or verified
- Screen-off wake-word detection requires a native always-on model and compliant foreground microphone service.
- On-device Telugu/Hindi/English recognition remains dependent on Android speech engine language packs; not bundled or verified.
- Default-dialer incoming call UI and real-device call-control testing.
- Actual Android APK and Windows EXE builds.
