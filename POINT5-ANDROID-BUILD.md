# Point 5 — Android build readiness

Run on a machine with Node compatible with Angular 20, JDK 17+, Android SDK and Android platform/build tools installed:

```bash
npm install
npm run android:prepare
npm run android:preflight
cd android
./gradlew assembleDebug   # Windows: gradlew.bat assembleDebug
```

`android:prepare` builds the web app, generates the Android project if needed, installs the Kotlin/manifest bridge, syncs Capacitor, **copies all three actual Vosk models** to `android/app/src/main/assets/vosk-models/`, then checks required Android files and assets. Models are copied with staging/rollback so a failed copy does not delete the prior working set.

The build prerequisites check intentionally fails if the generated Android project or models are absent. Android Gradle compilation has not been run in this environment because Android SDK/Gradle tools are not installed. Device QA remains separate. `npm install` may require network access; package-lock.json is not supplied.
