# v3.1 — Contact picker command and explicit dialer flow

- Fix regex escaping so `choose contact` and `Hey Svara choose contact` actually match.
- Keep selected contact only in transient memory, not persistent preferences.
- Add `call selected contact` command; opens Android dialer for explicit confirmation, never places a call silently.
- Contact selection remains opt-in, and no READ_CONTACTS permission is requested.
- Full production build, native integration and device tests are still pending.
