# Svara v8.7.2 — phone-test fixes

1–2. **Notification access**: Messages & Calls now says when this install has no notification reading (shared APKs leave it out — Play Protect blocks such files) instead of a "Grant access" that opened a list without Svara. With it in the build, the Android 13 "Allow restricted settings" step is shown with an App info button. `npm run android:phone` builds with notification reading and installs over USB.
3. **Tirupati / Ongole answered**: the adult-word guard no longer blocks "sex ratio" (census lines), "naked eye" or శృంగార కీర్తనలు; written answers are blocked for crime only when they teach one. Old wrong blocks are not served again (cache v2) and a block is kept 1 hour, not a week.
4. **Notifications follow-ups**: "any notifications is there" works; "clear" right after means those notifications (EN/TE/HI); "No new notifications right now." when there are none.
5. **Voice stage**: one full-width column (no one-letter-per-line Telugu, no cut-off "Thinking…"), one "Thinking" (in the bubble), smaller orb when the keyboard is open.
6. **Wake card**: a small pill at the top centre just under the camera, as wide as its words (app and over other apps).
7, 9, 10, 11. **"Hey Svara" with the app closed / in the background** is answered right there — nothing opens: open apps (Poweramp, YouTube…), play / pause / stop / next / previous, play a song, YouTube search, volume, torch, time, date, battery, and questions (answer server), in English, Telugu and Hindi. Calls, WhatsApp, notifications and alarms open Svara and are done at once. "Stop" pauses what's playing; "play song" with no music app open starts one.
8. **Wake level**: soft / far calls are raised and shouts lowered before the wake network (tested: 12 % level and clipped shouts still wake; look-alikes still don't). The voice engine starts with the app, so "Yes?" is never silent; a tone if a voice is missing.
12. **Closes itself**: 20 s with nothing said, the card stops listening and goes away. The listening notification is minimum priority (no status-bar icon; Android requires one while the mic listens in the background); the "Svara is ready — tap" notification is gone.

Rebuild the APK (native changes) and redeploy the answer server (`npm run ai:deploy:free -- --skip-keys`).
