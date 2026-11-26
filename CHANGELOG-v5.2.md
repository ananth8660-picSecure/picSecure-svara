# v5.2 Android call-control readiness diagnostics

- Added native `getCallControlStatus()` returning default dialer package and explicitly reporting unavailable incoming-call controls.
- Added `openDefaultDialerSettings()` user-initiated settings handoff, without changing any role.
- Added a source contract test.

**Not completed:** `InCallService`, default-dialer role implementation, screen-off wake word, verified offline speech packs, Android APK, Windows EXE, physical device QA. The new diagnostics are not a substitute for call control.
