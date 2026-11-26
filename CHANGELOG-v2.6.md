# v2.6 — Regression runner and wake-prefixed alarm fix
- Fixed v2.0 regression runner to run on Node 22.16 without native TypeScript loading.
- Fixed wake-prefixed alarm parsing, e.g. "Hey Svara alarm tomorrow at 7 AM".
- Kept full policy answers visible but limited spoken responses to avoid lengthy speech synthesis.
- Preserved existing 24 routes, 4 trust pages and premium theme.
- Full native Android/Windows implementation, compiled build, APK and physical-device validation are NOT complete.
