# Point 4 — background reliability

Implemented: foreground microphone service, visible stop action, capture-state validation, audio read failure detection, explicit error notification, cleanup, bounded partial CPU wake lock released on service destruction, and Android WAKE_LOCK manifest permission injection. Three offline Vosk models remain bundled.

Limitations: Android 12+ foreground-service start restrictions and Android 14+ while-in-use microphone rules prohibit reliably restarting microphone listening after arbitrary process kills or device reboot. This patch intentionally does not auto-start a microphone service at boot or silently bypass OS permissions. Battery optimization exemption is not silently requested. Screen-off, OEM battery management, resource pressure, CPU/battery drain, Android compilation and physical device tests remain unverified. Do not claim 24/7 wake detection reliability.
