# Svara v8.7.5 — answers and listening like a real assistant

Answers
- **Today's facts**: elections, news, prices, "when", distances use Gemini with live Google Search (free: 500 a day on Gemini 2.5 Flash / Flash-Lite, never charged) while the free sources are read as backup; web search adds this year ("AP panchayat elections eppudu" → this year's news, not 2021).
- **Follow-ups**: "Telugulo cheppu", "inka cheppu", "adi ekkada", "in Hindi" carry the question before (2 minutes) — the same subject, in the asked language. "Telugu lo cheppu" after an answer no longer switches the app language.
- **Reply language**: Telugu / Hindi written in English letters gets a Telugu / Hindi (script) answer — read in the right voice.
- **No false "sorry"**: a writer's own safety stop or "I can't help" (Gemini on elections, distances) passes the question to the next writer; only Svara's own lists refuse. Gemini's filters at "medium" (sexual content stays strict).
- **Never slow**: every answer within ~16 s (each writer gets only the time left); Gemini 2.5 first (fast, no "thinking").
- **Any distance**: "… ikkade chepu, maps open cheyaku" is understood; a village not in the app's list or the encyclopedia is asked of the answer server.
- **"No, clear"** after "Should I read them?": no to reading, then clears those notifications.
- **"Svara is thinking"**: one premium line with Svara's own mark turning; nothing repeated above; the stage is always one clean column.

Listening
- **Commands after "Hey Svara"** are heard by the phone's recogniser (on-device, else the phone's speech service) instead of the small offline models — "open Poweramp", "notifications unnaya", "YouTube open" are understood. Voice ID is checked on the "Hey Svara" phrase.
- **Fewer false "Yes?"**: a faint sound (no clear speech) needs a clearer "Hey Svara"; tested: a minute of faint talking far away never wakes it; soft calls 7/7, traffic 7/7, someone talking nearby 5/7.
- **"Silent avvu" / "ninnu kaadu" / "okay"** end the conversation quietly until the next "Hey Svara".
- **The "Listening" notification** (Android requires it while any app listens in the background) can be swiped away or hidden (Hey Svara → Hide it); listening goes on.

Redeploy the server (`npm run ai:deploy:free -- --skip-keys`), `npm run ai:check`, then `npm run android:phone`.
