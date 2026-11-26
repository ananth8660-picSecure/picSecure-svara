# v1.9 — wake-prefix commands and call safety

- Local command parser accepts `Hey Svara, call 9876543210` and other wake-prefixed intents without cloud AI.
- Explicit cancel during phone-number follow-up does not open a dialer.
- Android Clock day comparison uses calendar days (not elapsed milliseconds), avoiding daylight-saving misclassification.
- Android on-device recognizer reports missing language packs distinctly.
- Preserves 24 lazy routes and existing offline PWA shell.

## Not complete / not verified
Always-on wake word, screen-off voice, contact lookup/call control, native date-specific alarms, Windows installer, full UI polish, Angular production build, APK, and physical device tests.
