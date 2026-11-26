# v6.7 – Step 1 experimental wake listener
- Opt-in Android microphone foreground service, persistent notification and Stop action.
- Uses Android on-device recognizer only; refuses network fallback.
- Recognizes "hey svara" and Telugu variant and posts a tap-to-open notification.
- Native bridge startWakeListening/stopWakeListening methods.
- Limitations: Android background speech recognizer may stop on screen-off, device offline model availability varies, no DSP wake-word model, no continuous reliability claim. Must be started by visible user action; do not start from background or boot.
- Not device tested; no APK built.
