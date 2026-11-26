# v4.3 — On-device language-pack request bridge
- Android 13+ `requestLanguagePack` requests English, Hindi or Telugu on-device speech pack from Android speech engine.
- `VoiceService.requestOfflineLanguagePack()` exposes the request and accurately states that installation is not confirmed.
- No bundled language models; engine support, download, and recognition vary by device.
- Added visible buttons in language/settings/voice studio screens for requesting a pack and opening Android voice settings.
- Still pending: screen-off hotword, incoming call controls, Android and Windows production builds, real device QA.
