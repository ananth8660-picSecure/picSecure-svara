# Standalone offline speech provisioning

1. Obtain appropriately licensed, Vosk-compatible **extracted** model directories for each language. Name directories `en`, `hi`, and `te`; each must contain `am/` and `conf/` at its root. A Telugu model must actually support Telugu; do not substitute another language.
2. Run `npx cap add android` and `node scripts/install-android-bridge.mjs` if not yet prepared.
3. Run `python scripts/install-vosk-assets.py --models /path/to/extracted-models`.
4. Run `npm run build`, `npx cap sync android`, then compile using Android Gradle.
5. On first standalone recognition request, the Kotlin plugin copies the selected bundled model into private app storage, checks its structure, and then starts Vosk. No network recognition fallback is used in standalone mode.

**Not completed:** no actual model binaries are bundled with this source archive. The Telugu Vosk-compatible model has not been independently verified. Android compilation and physical-device speech recognition have not been demonstrated. `installedStandaloneModels` checks private storage; it may report false before first-use provisioning even when assets are bundled.
