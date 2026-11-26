# v3.6 — Native reminder persistence and reboot restore
- App-private SharedPreferences store for native Android inexact reminders.
- Native list and cancellation plugin APIs; remove fired reminder metadata.
- BOOT_COMPLETED receiver attempts to reschedule future reminders after device reboot.
- No exact-alarm privileges requested; Android Doze, notification permission, force-stop, OEM policies can delay or prevent delivery.
- Native UI list/cancel commands still need integration; Android Gradle and physical device verification not performed.
- Background always-on wake, complete offline multilingual speech, incoming-call controls, APK and Windows installer remain pending.
