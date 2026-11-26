# v3.4 — Android manifest correctness and alarm transparency
- Rebuilt native bridge manifest injection so permissions and queries are before `<application>`, while service/receiver remain inside it.
- Idempotent Android Java and Kotlin bridge fixture tests verify manifest placement.
- Android alarm list/cancel commands no longer misleadingly show or cancel browser-local alarms instead of native scheduled reminders.
- Native reminders remain inexact and nonpersistent after reboot; no production APK or device validation.
- Remaining: reliable exact alarm policy-compliant implementation, reboot reschedule, native alarm list/cancel persistence, background wake, full offline multilingual ASR, incoming call integration, Windows installer and builds.
