# v3.7 — Android reminder list and cancellation UI integration
- Voice commands to list upcoming alarms now call native persisted reminder list on Android.
- Voice command to cancel next alarm now calls native cancellation by returned reminder ID.
- Correct misleading statement that reboot restore is absent: restore is attempted but not guaranteed.
- No exact-alarm timing guarantee. Android Gradle build and real-device tests still needed.
- Background hotword, full offline speech packs, incoming-call controls, Windows installer and APK remain pending.
