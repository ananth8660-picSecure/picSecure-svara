# Svara v8.7.3

- **Closed stays closed**: × (or Back / Stop) while Svara says "Yes?" or right after an answer no longer starts listening again. Opening Svara from Recents, or by hand after an open Android blocked, never replays an old "Hey Svara" ("Yes? Listening" with nobody asking). After every conversation the wake word rests 1.5–3 s, and while the phone itself plays a song or video it needs a clearer "Hey Svara".
- **Songs are songs**: song and film requests or questions ("Chori Chori Chupke Chupke", "Bomb Diggy", "Sexy Lady", "Killer Killer", "who sang …") play / are answered. Only plainly pornographic words refuse (porn, nude, blue film, sex videos, hot scenes …) — same list in the app, the answer server and the app-closed path.
- **Clearer answers**: the encyclopedia search now uses the subject only ("Tirupati gurinchi chepu" → "Tirupati"), the writer is told to give the key facts first in 2–4 clear sentences and never say "no information" for well-known things, and the backup writer is the larger multilingual model (better Telugu / Hindi). Old answers are not served again (cache v3).
- **See that it really works**: `npm run ai:check` tries every service of your server (ok / fail / off — never a key) and asks real Telugu / English / Hindi questions, printing the answers and what to fix.

Redeploy the server (`npm run ai:deploy:free -- --skip-keys`), then `npm run ai:check`, then rebuild the APK (`npm run android:phone`).
