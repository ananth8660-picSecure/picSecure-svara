# Point 2: Vosk offline wake service

Replaced the Android platform SpeechRecognizer polling implementation with Vosk's local SpeechService and bundled Indian English model. The foreground service requires explicit microphone permission and shows a Stop action. Detects "hey svara" or "hey swara" in Vosk JSON partial/final recognition results and posts a notification; it does not automatically launch a background activity.

## Limitations / test gates
- This is continuous local speech recognition, not a low-power DSP hotword engine; microphone/battery use may be high.
- Screen-off/background microphone availability varies by Android version and OEM; not yet tested.
- Android compilation and actual microphone recognition are not verified in this environment.
- English model wake phrase accuracy must be validated on device; Hindi/Telugu wake phrase detection is not implemented in this service.
- Model files remain bundled in offline-models/{en,hi,te}; after `npx cap add android` run `python scripts/install-bundled-vosk-models.py`.
