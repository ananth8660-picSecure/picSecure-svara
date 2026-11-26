# v4.2 - Offline voice lifecycle and native compile repair
- Added missing `ContextCompat` Kotlin import in Android on-device language diagnostics (compile blocker).
- Guarded async native voice availability, language-pack diagnostics and recognition results against stale callbacks after Stop / destroy.
- Updated request cancellation semantics: Stop invalidates outstanding voice operations.
- Added source regression test for the voice lifecycle.
- Does not supply speech language packs, continuous hotword, incoming call role, Android build or Windows installer.
