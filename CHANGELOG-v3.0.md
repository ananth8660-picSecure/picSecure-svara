# v3.0 — Real Android contact-picker result handling
- Replace fire-and-forget contact picker with Capacitor ActivityCallback.
- Read only the explicitly selected phone contact URI; return name and number to the app.
- No READ_CONTACTS permission, bulk address book access or automatic call.
- Add `choose contact` command, display selected contact and require a separate dialer action.
- Existing 24 screens, four trust-center pages and premium styles preserved.
- Pending: native APK/build verification, screen-off wake, fully offline ASR, incoming-call role, date-aware native alarms, Windows installer and real-device QA.
