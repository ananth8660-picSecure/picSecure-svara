# v4.4 — Reminder data consistency and privacy hardening
- Persist reminder metadata synchronously before scheduling native broadcast, preventing alarms that fire before metadata exists.
- Roll back persisted reminder if Android alarm scheduling fails.
- Do not deliver an inexact reminder ahead of its scheduled time; use stored label rather than untrusted intent extras.
- Validate speech language before requesting microphone permission.
- Disable Android app backup for locally stored reminder labels and other app-private state when no explicit allowBackup setting exists.
- Add executable source regression test for the above.

Still unverified: Android compilation, native device tests, actual multilingual recognition, always-on screen-off wake, incoming-call integration, Windows installer. No claim of production readiness.
