# Point 4 background reliability

Implemented: foreground microphone service with user-visible Stop action, bounded partial WakeLock, microphone read-error detection, stop cleanup, Vosk recognition, status/error API, battery optimization status and a user-initiated system settings link.

Android background microphone restrictions, OEM battery management and user force-stop cannot be bypassed. The service intentionally does not auto-restart after force-stop/task removal; user must start it from the app. Screen-off and long-duration testing require a physical Android device. Kotlin/Gradle compilation has not been verified.
