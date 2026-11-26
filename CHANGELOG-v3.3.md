# v3.3 Native calendar reminders (inexact)
- Add Android AlarmManager setAndAllowWhileIdle one-shot calendar reminder with a notification receiver.
- Date-specific requests no longer incorrectly use a time-only Clock handoff.
- Register Android reminder receiver and POST_NOTIFICATIONS manifest permission.
- Expose native reminder scheduling and cancellation plugin APIs.
- Limitations: Android can delay inexact delivery; notification permission required; reminders do not survive reboot; app has no durable native alarm list or cancellation UI yet.
- Native Android build, background wake, offline speech packs, incoming-call controls, Windows installer and real-device QA remain unverified/pending.
