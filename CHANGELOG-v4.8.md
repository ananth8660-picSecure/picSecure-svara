# v4.8 — Windows desktop security hardening
- Electron protocol restricts host to svara://app and guards local path traversal, invalid URL encoding and backslash paths.
- Electron media permission is limited to audio from bundled app; camera and other permission requests are denied.
- Adds desktop source security regression test.
- Windows installer and Android APK are **not** built or device-tested. No new always-on wake word or call controls claimed.
