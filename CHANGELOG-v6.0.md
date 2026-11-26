# v6.0 call reply safety
- Do not open SMS composer when call rejection fails or there is no ringing call.
- After a successful rejection with unavailable caller number, a subsequent number supplies only the SMS draft; never rejects a second incoming call.
- Explicitly distinguishes draft preparation from sending.
- Source tests only; native APK/EXE and real device tests remain unverified.
