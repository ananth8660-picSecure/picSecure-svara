# PicSecure Svara v2.7 — Android native bridge hardening

- Fixed the native bridge installer to support Capacitor-generated Java MainActivity as well as Kotlin MainActivity.
- Registers both SvaraAndroid and SvaraOfflineSpeech plugins exactly once; rerunning installation is idempotent.
- Adds the Android Kotlin Gradle plugin for the native Kotlin source, only when absent.
- Adds Android speech-recognition service visibility query and RECORD_AUDIO permission without requesting SMS or background microphone access.
- Adds executable Java/Kotlin Android-project fixture tests that run the installer twice and validate manifest, plugin registration, Gradle and permissions.
- Existing offline intent, help/legal, 24-screen UI and privacy behavior preserved.

## Verification
14 Node source/fixture suites pass. Full Angular production compilation, Android Gradle build and actual device behavior were NOT tested; npm dependencies and Android SDK are not installed here.

## Remaining
Background/screen-off wake word, full offline multilingual speech language models, contact-name and incoming-call support, exact date-specific native alarms, Windows installer, APK, visual device QA, legal review and production release.
