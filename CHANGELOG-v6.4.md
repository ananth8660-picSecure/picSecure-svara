# v6.4 — Android Telecom state-race hardening

- Reject and answer now recheck that the selected call is still ringing immediately before the action.
- Handle Android Telecom `SecurityException` and `IllegalStateException` as failed actions, not successful outcomes.
- New source regression check for call-state races.

**Not complete:** No bundled offline Telugu/Hindi/English ASR models or wake-word inference engine exists in this source. Android screen-off wake-word detection is not implemented. Android dialer UI and real-device call control verification are missing. Source checks do not constitute Kotlin compilation or device tests. Do not set as default dialer.
