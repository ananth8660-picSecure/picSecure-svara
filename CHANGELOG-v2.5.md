# v2.5 — Source correctness and calendar parsing
- Repaired an invalid literal newline in voice.service.ts import statements that would prevent TypeScript compilation.
- Added strict YYYY-MM-DD alarm-date parsing and invalid calendar date detection to the local parser.
- Preserved the 24 existing routes and four FAQ/legal/capabilities routes.
- Source-level verification is not equivalent to an Angular build or device testing.
- Remaining: production build, APK/Windows packaging, screen-off wake word, true multilingual offline speech, phone-call integration, reliable date-specific native alarms, end-to-end device validation.
