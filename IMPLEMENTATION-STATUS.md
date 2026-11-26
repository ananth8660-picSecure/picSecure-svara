# Implementation status (v5.0)

Source-level verification: 23/23 checks passed. New offline multilingual commands tested with executable parser tests. Android APK, Windows EXE and physical-device testing: NOT performed. Native Android Kotlin compile: NOT performed. Screen-off wake word, full offline language models and incoming call control: NOT implemented. Android OS permissions and Google Play policy must be addressed before release.

## v5.2
Android call-control diagnostics and user-initiated default-app settings handoff added. No incoming-call answer/reject implementation. Native compilation/device testing still pending.


## v5.5 verified correction
Fixed call-reply follow-up TypeScript parse error and invalid-number state handling. 25/25 source checks and 0 TypeScript parse errors. Native call controls, screen-off hotword, offline pack validation, builds, and device QA remain pending.

## v5.7 experimental native call integration
Added InCallService and explicit role-gated call answer/reject hooks plus SMS draft handoff. These are source-only and not compiled or verified on a phone. Default dialer role eligibility and required dialer UI are incomplete. Screen-off hotword, offline speech model validation, Android APK, Windows EXE, and device tests remain pending. Do not deploy as the default dialer.

## v5.8 caller-aware reject-and-reply
Native Telecom ringing-call number is passed back only after a user-requested reject attempt, and used for an SMS composer draft. No silent SMS sending. Role-gated; not compiled or device-tested. Screen-off hotword, full offline language model availability, APK/EXE and real-device verification remain outstanding.
