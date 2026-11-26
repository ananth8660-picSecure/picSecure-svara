# v2.3 — Offline test runner and UI accessibility
- Repaired offline-intent tests on Node 22.16 without experimental TS loader flags. Tests execute the parser source after removing only TypeScript type declarations.
- Updated sidebar version label from stale v0.8 to v2.3.
- Added navigation landmark label and expanded state to mobile menu toggle.
- Improved connectivity probe copy to avoid implying all services are reachable.
- Preserved 24 routes, offline alarm features, theme tokens, and privacy defaults.

## Still pending
Android screen-off wake word, full offline ASR, contact-name calling, call answering, native date-specific alarms, APK, Windows installer, production build, device/visual QA.
