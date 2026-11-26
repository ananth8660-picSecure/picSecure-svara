# v6.2 — Build pipeline delivery

- Added Windows GitHub Actions workflow to compile and upload an actual NSIS EXE installer when run on Windows CI.
- Android CI dependency install now prefers npm ci only when a lockfile exists, otherwise uses npm install (previous project had no lockfile).
- Both workflows run source checks before packaging and fail if artifacts are missing.

**Not yet validated:** No successful CI run, Android APK, Windows EXE, screen-off wake-word, fully bundled offline models, or physical-device tests are claimed.
