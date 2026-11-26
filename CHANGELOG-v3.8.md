# v3.8 — Android reminder lifecycle safety
- Boot receiver exported for Android system boot broadcast; handle app update rescheduling too.
- Ignore stale reminder broadcasts when an ID was cancelled or rescheduled.
- Cancellation returns false if no saved reminder exists.
- Added lifecycle regression checks.
- Remaining: native Android compilation, device validation, background hotword, full multilingual ASR, incoming calls, Windows installer and APK.
