# v2.0 — Multilingual offline command and call-safety fixes
- Added 10 executable offline intent regression cases, covering English, Telugu and Hindi command forms.
- Fixed wake phrase handling after the prefix is stripped.
- Added Telugu/Hindi alarm listing and cancellation phrases.
- Dialer handoff no longer implies a phone call was completed; failure is reported.
- Kept all existing 24 lazy routes and PWA scaffolding.

## Not complete
Always-on offline wake word, installed offline speech models, contact-based calls, call answering, native date-specific alarms, Windows installer, Android APK, and real-device QA. Source tests are not substitutes for a production build.
