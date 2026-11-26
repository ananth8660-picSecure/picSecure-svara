# Standalone offline speech (Vosk)

Native Android bridge includes a Vosk recognizer path, separate from Android SpeechRecognizer. It performs recognition locally with no internet fallback.

**Model files are NOT bundled.** Supply appropriately licensed Vosk-compatible acoustic models and copy each extracted model directory into the app private storage under `files/vosk-models/en`, `files/vosk-models/hi`, `files/vosk-models/te`. Each model must contain `am/` and `conf/`. Do not rename an incompatible model to make it appear supported. Verify an actual Telugu Vosk model exists and its license before distributing.

Native API: `installedStandaloneModels()` reports model presence; `listenStandalone({language:'en-IN'|'hi-IN'|'te-IN'})` uses Vosk exclusively and fails closed if absent. A production release still needs a secure model installer, download integrity verification, model licenses, JS UI wiring, compilation and device tests.
