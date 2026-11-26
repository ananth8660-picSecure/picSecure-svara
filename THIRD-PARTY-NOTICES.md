# Third-party components

| Component | Used for | License |
|---|---|---|
| RNNoise v0.1.1 (Xiph.Org, Mozilla) | Noise filter for listening in traffic | BSD-3-Clause (`packages/svara-voice/android/src/main/cpp/rnnoise/COPYING`) |
| openWakeWord v0.5.1 feature models (`melspectrogram`, `embedding_model`, David Scripka; the embedding network is Google's `speech_embedding`) | Inside `svara-wake.bin`: spectrogram and speech-embedding stages of the “Hey Svara” wake model | Apache-2.0 |
| LibriTTS (Zen et al., OpenSLR 60) via the Piper `en-us-libritts-high` voice (Rhasspy) | Only to synthesise training audio for Svara’s wake classifier (no audio ships in the app) | CC BY 4.0 / MIT |
| Vosk models (Alpha Cephei) | Offline speech recognition | Apache-2.0 |
