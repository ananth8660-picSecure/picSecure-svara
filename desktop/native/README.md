# Vosk native library for the Windows desktop app

`win32-x64/` holds the official Vosk 0.3.45 Windows build (alphacep/vosk-api release `vosk-win64-0.3.45.zip`,
sha256 f1dcc9cca460630f81ea8f71794f69c80bed6556d2a4e6237b5785e1d2dff34b), Apache-2.0.
`SHA256SUMS` pins each DLL; the app refuses to load files that do not match.
The desktop app calls it through koffi (no compiler needed) with the same models as Android (`offline-models/`).
