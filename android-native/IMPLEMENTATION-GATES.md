# Native Android integration gates

1. **Wake word:** explicit opt-in, foreground-service microphone notification, offline model, OS version and battery tests; never claim always-on operation on every Android device.
2. **Calls:** verify default dialer / call screening role requirements and OEM restrictions. No silent answer/end implementation.
3. **WhatsApp:** notification listener with user-granted access; RemoteInput only when notification exposes a reply action; never promise all messages or chats are accessible.
4. **Settings:** use public Android intents / panels for protected Wi-Fi, Bluetooth and power controls. Never fake a toggle.
5. **Lock screen:** only Android-supported DevicePolicyManager role with user consent; cannot unlock arbitrary devices.
6. **Privacy:** explicit microphone indicators, retention/deletion policy, scoped media access, encrypted data where appropriate.
7. **Testing:** physical device across Android 13–16, permissions denied/granted, background restrictions, screen lock, incoming calls and low battery.
