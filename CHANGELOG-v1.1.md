# v1.1 Offline commands and phone dialer

- Deterministic offline intent parser for typed wake phrase, time, date, alarms, phone-number dialing, offline help, and settings.
- Hey Svara is recognized as a command only after text entry or already-active browser speech recognition. **No always-on offline wake word**.
- Calling a number opens the OS dialer via `tel:`; user must confirm the call. No contact lookup or incoming call answering.
- Browser speech recognition may require internet. Offline text commands do not.
- Browser alarms require an active page; native alarm integration remains pending.
- Real-device Android and Windows verification remains pending.
