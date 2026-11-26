# v6.5 — Native incoming-call screen (source-only)

- Added a native incoming-call screen with Answer, Decline, and Open dial pad controls.
- InCallService now posts a call notification linking to the native screen; removes it when the ringing call ends.
- No automatic background activity launch. Android notification permission and default-dialer role are required.
- Not a complete default dialer: emergency calling, outgoing in-call UI, conference and Bluetooth routes are not implemented. Do not select as the primary phone app.
- Screen-off hotword and bundled offline Telugu/Hindi/English speech models remain unimplemented. Native build/device testing not performed.
