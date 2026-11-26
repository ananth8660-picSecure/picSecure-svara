# v5.7 — Experimental Android Telecom integration

- Added `SvaraInCallService` and Android role-gated `answerIncomingCall`/`rejectIncomingCall` native methods.
- Added explicit Android default dialer role request and call status diagnostics.
- Added user-initiated voice intents for answer, reject, and role setup; reject-and-message now attempts rejection before opening the SMS composer. SMS still requires pressing Send.
- Native installer now registers InCallService and ACTION_DIAL intent filter; bridge test fixture updated.
- 26/26 source tests passed; no Android compilation or device verification.

**Important:** A fully functional default dialer must provide an actual incoming-call UI, dialing UI, emergency calling support and satisfy device/Android role requirements. These are not implemented here. Role eligibility and call-control operation are unverified; never replace a working phone app with this experimental build. Always-on screen-off hotword, fully offline multilingual recognition, APK, EXE and real-device validation remain pending.
