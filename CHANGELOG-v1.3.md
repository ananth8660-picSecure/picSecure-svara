# v1.3 Reliability and Windows developer setup
- Fixed browser speech-recognition error handling: permission denied, internet-dependent speech recognition, and no speech.
- Replaced POSIX-only Android preparation command with a Node cross-platform orchestrator for Windows/macOS/Linux.
- Added focused regression checks.
- Existing offline typed intents, 24 lazy-loaded routes, and privacy constraints preserved.

Limitations: This does not add true always-on offline wake-word detection, offline ASR, Android native calling, native alarms, or a tested APK.
