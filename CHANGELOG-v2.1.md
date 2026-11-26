# v2.1 — Verified offline intents and safer cancellations
- Added cancel/stop/never mind handling in English, Telugu, Hindi, including an active phone-number follow-up.
- Added 20 executable intent parser tests using Node TypeScript type stripping, rather than only checking source strings.
- Kept dialer handoff explicit: the user must confirm a call; no direct call or call answering.
- Android Clock handoff still cannot guarantee a calendar-date alarm. No unsupported background alarm claim.
- No always-on wake-word, Windows installer, offline ASR model, contact-name lookup or Android APK is included.
