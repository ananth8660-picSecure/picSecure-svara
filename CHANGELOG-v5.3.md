# v5.3 — Reject call and reply handoff
- Added offline Telugu/Hindi/English reject-call-and-message intent recognition.
- Android SMS composer handoff via ACTION_SENDTO, prefilled polite message.
- Explicitly does not end calls or send messages silently; default dialer/InCallService is not implemented.
- Existing 5 production blockers remain.
