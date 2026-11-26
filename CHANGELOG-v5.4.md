# v5.4 — Voice-controlled SMS reply text

- The offline call-reject-and-message intent now accepts an optional custom reply after `saying`, `with message`, or `message as` (up to 300 characters).
- The custom reply survives the follow-up phone-number prompt; cancelling clears it.
- On Android the native SMS composer is opened with the proposed message, never sent automatically.
- **Not implemented:** automatic call rejection, default dialer role / InCallService, screen-off hotword, guaranteed offline speech packs.
- APK and EXE builds and device QA are not verified.
