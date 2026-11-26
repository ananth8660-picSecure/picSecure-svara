# v6.1 Android bridge safety
- Fail native bridge setup if MainActivity is missing or self-closing rather than silently omitting ACTION_DIAL.
- Confirm ACTION_DIAL is inserted in Java/Kotlin bridge fixtures and remains idempotent.
- Check Android dialer role availability before requesting it.
- Source checks: 28/28; no APK, EXE, or real-device verification.
