# @picsecure/svara-voice (Capacitor 7, Android)

On-device voice for Svara: `VOICE_RECOGNITION` capture with NoiseSuppressor / AGC / echo cancellation, a software
endpointer with soft-voice gain (up to +15.6 dB) and noise-floor tracking, Vosk recognition, Voice ID (x-vector speaker
verification against a per-user voiceprint encrypted with an Android Keystore key), and system text-to-speech.
Audio is processed in memory only. Voiceprints never reach JavaScript.

Models are not bundled. Install licensed, extracted Vosk models into your app:

```bash
npx svara-install-models --en <dir> --te <dir> --hi <dir> --spk <vosk-model-spk dir>
```

Tests (pure Kotlin, JVM): `KOTLINC=/path/to/kotlinc npm run test:kotlin`.
