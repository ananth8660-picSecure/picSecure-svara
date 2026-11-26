# v5.9 — Telecom multi-call safety

- Track multiple Android Telecom calls rather than overwriting the current call when call waiting occurs.
- Only answer/reject a call whose current state is RINGING.
- Clear call references when removed or service is destroyed.

Not completed: full default-dialer UI, screen-off hotword, guaranteed offline recognition, APK/EXE builds, real-device tests. No SMS is sent without user confirmation.
