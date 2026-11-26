# v5.1 — Maps handoff and command parsing

- Added explicit destination-based Maps intent in English, Telugu, Hindi.
- Opens Google Maps search from a user-issued command; user must initiate navigation.
- Does not request or claim location permission or location tracking.
- Added executable parser regression tests.

## Still unverified / pending
- Screen-off always-on wake word (foreground microphone service, policy and battery QA required).
- Offline speech pack installation and accuracy on each target Android device.
- Incoming call answer/reject requires eligible Android dialer role/Telecom integration and testing.
- Actual signed APK/Windows EXE builds and device QA.
