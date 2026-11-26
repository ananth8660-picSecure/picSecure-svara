# PicSecure Svara v5.5 — call reply flow syntax and state repair

- Fixed a TypeScript syntax error in `VoiceService.handle()` introduced by the earlier call-reply number follow-up.
- Keep the number follow-up active after invalid input; explicit cancellation clears the pending custom reply.
- Valid number is handed to the Android SMS composer with the original custom reply. No call is ended and no SMS is sent automatically.
- Source checks: 25/25 pass; TypeScript syntax parse: 0 errors.

## Still not complete
Always-on screen-off hotword, guaranteed offline Telugu/Hindi/English models, real incoming call answer/reject (requires proper dialer role and InCallService), verified Android APK / Windows installer, and real-device QA. These are not represented as implemented.
