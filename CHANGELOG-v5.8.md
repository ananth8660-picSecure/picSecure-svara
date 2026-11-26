# v5.8 — Ringing caller reply flow

- When user explicitly says reject/cut call and message, Android Telecom rejects a ringing call only with default-dialer role.
- The ringing caller number, when provided by Telecom and valid, is used to open an SMS draft; no need to dictate it.
- Missing/withheld caller number falls back to asking for a recipient after attempting rejection.
- SMS is **never sent automatically**; no call-log or SMS-read permissions added.
- This is source-only, not compiled or device-tested. Screen-off wake word, offline packs and distributable builds remain pending.
