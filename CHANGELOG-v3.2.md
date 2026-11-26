# v3.2 — Contact safety and offline speech lifecycle fixes

- Normalize and validate phone numbers returned from Android's contact picker before allowing dialer handoff.
- Clear selected contact state on cancellation and service destruction.
- Guard on-device speech recognition against stale callbacks from an earlier session after cancel/restart.
- Keep Android offline speech user-initiated; no hidden background microphone service.
- Preserve existing premium UI, 24 screens and trust-center pages.

## Unverified or pending
Android APK and Gradle compilation, physical device tests, background screen-off wake word, guaranteed offline Telugu/Hindi/English speech models, incoming-call role controls, calendar-date-specific native alarms, Windows installer and production build.
