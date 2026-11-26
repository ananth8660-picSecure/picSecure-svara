# PicSecure Svara v1.2 — Offline reliability

- Added explicit offline battery status response rather than inventing a percentage.
- Added permission-specific, network-specific, and no-speech microphone errors.
- Preserved offline wake phrase recognition for text or already-active browser speech recognition; not an always-on native wake-word engine.
- Preserved dialer handoff only (does not automatically place or answer phone calls).
- No new personal data collection or message storage.

## Still required
Native offline speech-to-text model, Android foreground/background wake-word service with clear microphone indicator and battery tests, contact permission flow, headset input/output tests, call role eligibility, native alarm scheduling, real device validation, Angular production build.
