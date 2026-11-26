# PicSecure Svara v0.9 — Browser reliability pass

- Removed 15-second periodic alarm polling. Alarms now schedule a timer for the next due event and recheck when the page becomes visible. This reduces idle work.
- Validate alarm records when reading browser storage.
- Warn explicitly that browser alarms are not guaranteed after closing or suspending the app.
- Improved PWA navigation fallback and constrained asset caching to successful same-origin responses.
- Preserved 24 screen routes and all previous privacy restrictions.

## Still not implemented or verified
Native Android alarm delivery, offline speech models, actual Windows installer, WhatsApp replies, Maps distance speech, wake word, Kotlin build and physical-device verification.
