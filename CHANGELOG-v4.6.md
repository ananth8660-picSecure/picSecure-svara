# v4.6 — Reproducible Android build verification

- Added a GitHub Actions workflow to install dependencies, run all source regression tests, build Angular for production, generate the Capacitor Android project, install native bridge, compile a debug APK, and upload it as an artifact **only if the build succeeds**.
- Added `npm run verify:all` to run the full source-check suite with fail-fast reporting at the end.
- No compiled APK or device testing is claimed from this environment. The workflow must be run on GitHub Actions; failures are possible and must be fixed before release.
- Still not implemented: background screen-off hotword, guaranteed offline Telugu/Hindi/English ASR packs, incoming call answer/reject, Windows native installer.
