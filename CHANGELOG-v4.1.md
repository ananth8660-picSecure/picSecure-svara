# v4.1 — Android offline language diagnostics
- Added Android 13+ SpeechRecognizer recognition-support check for en-IN, hi-IN, te-IN, without microphone activation.
- Report unavailable language packs before attempting recognition; older Android devices still attempt on-device recognition and report runtime errors.
- Added user-triggered Android voice-input settings bridge for installing language packs (availability depends on OEM).
- Restricted language codes to the supported locale allowlist.
- Source-only changes; Android compilation and physical device checks are pending.
- No background always-on listening, third-party call control, Windows installer, or offline language model binaries are included.
