# v7.2 offline model download status
- Android 14+ offline model downloads now emit `offlinePackProgress` and `offlinePackStatus` native events for progress, scheduling, completion, and errors.
- Android 13 still requests downloads without claiming completion; `checkLanguage` must verify installation.
- Native Kotlin compilation and on-device testing have not been performed; source tests alone cannot establish full offline language support.
