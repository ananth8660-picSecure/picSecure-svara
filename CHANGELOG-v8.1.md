# v8.1 Svara SDK, Voice ID and encrypted data

New packages
- `packages/svara-sdk` (@picsecure/svara-sdk): `createSvara()`, skills (`coreSkill`, `messagesSkill`, `pgRentSkill`, `defineSkill`),
  EN/TE/HI pattern router (romanised Telugu/Hindi too), Voice ID gate with lockout, yes/no confirmation bound to the owner's voice,
  per-user AES-256-GCM vault, `setUser()` / `signOut()` isolation, Telugu/Hindi → English name matching, Angular `provideSvara()`,
  `VoiceIdSetup` guided enrollment, `autoVoiceEngine()`.
- `packages/svara-voice` (@picsecure/svara-voice): Capacitor Android plugin — noise-suppressed capture, endpointer with soft-voice
  boost, Vosk recognition, x-vector Voice ID with Keystore-encrypted voiceprints (StrongBox when available), native TTS,
  `svara-install-models` CLI.
- `integrations/`: 3-step guide for PicSecure / PG Management / future apps, drop-in `<svara-mic-button>`.

Svara app
- Voice ID screen (`/voice-profiles`): set up (5 phrases), redo, delete; linked from Settings → Voice.
- Command history and voice recordings now encrypted at rest in the owner's vault; plain data from older versions is migrated once and deleted.

Verification
- SDK: 20 node tests. Kotlin: VoiceprintMath + SpeechEndpointer JVM tests. Plugin compiled against android-33 android.jar with
  signature-accurate Capacitor/Vosk stubs. Browser: Voice ID flow against a mocked native bridge; encryption + migration in Chrome.
- `scripts/test-voice-sdk-v81.mjs` guards all of the above in `npm run verify:all`.

Not done yet: on-device APK build and real-voice threshold tuning; "Hey Svara" background wake word inside the SDK;
Svara app's own spoken commands still run through `voice.service.ts` (moving them onto the SDK is next).

## v8.1.1 Voice ID speaker model bundled
- `offline-models/spk/` = vosk-model-spk-0.4 (Kaldi x-vector, 128-dim output; upload SHA-256 a74d8f51…97b5a7). Per-file SHA-256 pinned in `SHA256SUMS`.
- `install-bundled-vosk-models.py` verifies every speaker-model file against the pinned hash, then stages it with en/hi/te into
  `assets/vosk-models/spk` in the same atomic step; a mismatch aborts without touching installed assets.
- Android preflight and release checklist now require the speaker model; `test-voice-sdk-v81.mjs` re-checks the hashes.
- APK size grows by ~15 MB.
