# v1.6 — Native Android offline speech foundation

- Added Android SpeechRecognizer on-device plugin (API 31+ and installed on-device recognizer required). User taps mic to start; permission requested on demand.
- Native speech result routes into existing local intent parser. No audio files stored.
- No cloud speech fallback on Android: unavailable on-device recognizer reports an explicit error.
- Android bridge installer registers both plugins and RECORD_AUDIO permission.
- Alarm cancellation reports success only when local storage writes succeed.

NOT IMPLEMENTED: always-on wake-word, background microphone, full offline Telugu/Hindi model availability, contact name calls, automatic call placement/answer, native background alarms, Windows desktop installer. Android compilation and hardware tests still required.
