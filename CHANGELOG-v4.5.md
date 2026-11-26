# v4.5 — Android notification permission flow

- Added explicit Android 13+ POST_NOTIFICATIONS runtime permission request to native Capacitor plugin.
- Added permission request control to Smart Automations; never auto-prompts on app launch.
- Native response reports actual permission and system notification enablement.
- Kept Settings fallback for denied permissions.
- Android native compile and device testing remain unverified; Angular dependencies unavailable offline.
