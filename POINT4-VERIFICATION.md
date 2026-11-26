# Point 4 — Background Reliability

Implemented: user-visible microphone foreground service, bounded CPU wake lock, wake-lock release on stop, microphone read interruption detection, native audio-effect cleanup, explicit microphone permission and foreground-service failure statuses, battery optimization settings shortcut, status query API, and user-controlled stop. No forced restart after OS or user stop.

Verified locally: 39/39 source checks, synthetic Vosk installer tests. Android compilation and screen-off, background restriction, motorcycle, and real-device runtime tests NOT performed. Android battery policy and force-stop cannot be bypassed reliably or legitimately.
