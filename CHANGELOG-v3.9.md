# v3.9 Reminder identity safety

- Native reminder IDs are now allocated on Android, avoiding deterministic timestamp/label collisions that could silently overwrite reminders.
- Android schedule result returns the actual saved ID to the UI.
- Retains Android reboot restoration and cancellation APIs from v3.8.
- Still pending: background wake, full multilingual offline ASR, call control, Windows installer, Android APK, production build, device tests.
