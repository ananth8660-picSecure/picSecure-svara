# v4.9 — Recording lifecycle and local privacy hardening

- Route data subscription now terminates on Angular component destruction.
- Microphone recording is discarded instead of saved if its page is destroyed while recording; mic tracks are stopped.
- Missing/deleted recordings and audio playback failures report a visible error instead of throwing unhandled exceptions.
- Offline language diagnostic now returns an explicit reason when Android API 33 or on-device engine is missing.
- No claim of APK/EXE builds or real-device QA.
