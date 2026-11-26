# v4.0 — Android reminders UI and notification status

- Connected Smart Automations screen to native Android reminder creation, list, and cancellation. Browser remains on local in-tab alarm scheduler.
- Added native reminder notification status and direct app notification settings access; scheduling reports when notifications are disabled.
- Added future-date validation, busy/error states and native reminder refresh.
- Android reminder notification posting now tolerates revoked notification permission.
- Added source regression test for native reminder UI wiring.

## Not production validated
Android compilation, actual notification permission UX, reboot recovery, timing in Doze, Android APK, Windows installer, wake word and multilingual offline speech all still need device/build work. The Android reminder scheduler is inexact and OS restrictions may delay or suppress delivery.
