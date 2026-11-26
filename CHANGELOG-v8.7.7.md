# PicSecure Svara v8.7.7

## Assistant on the phone
- **Close apps**: "close YouTube", "YouTube close cheyi / band cheyi", "యూట్యూబ్ మూసేయి", "यूट्यूब बंद करो" — in the app and with the app closed ("Hey Svara").
  Svara sends the app off the screen (Home) and, on Android 13 and older, ends its background process (Android 14+ allows that only for Svara itself).
  "song band", "video band", "stop the song" still pause what is playing; "close it" / "close Svara" never close an app.
- "Telugulo cheppu" / "in Hindi" right after an answer: Svara re-asks the same question itself in that language, with no conversation sent — usually a cache hit, no AI used.
- Professional note under the conversation: "Svara can make mistakes. Check important info." (English, Telugu, Hindi).

## Listening — never "Listening…" without hearing
- **Root cause fixed:** the v8.7.5 phone-listening fixes (phone recogniser after "Hey Svara", 30 s never-stuck limit, "nothing heard" said aloud, "not clear — say it again") were only on the Windows path; the Android phone used an older listener without them. Phone and Windows now share one listener (`svaraListen`).
- Phone recogniser that never starts (4 s) is handed over to the phone's speech service / Svara's own listener; a hard cap ends every request.
- Words already shown while listening are kept when the recogniser then reports "no match" — they are acted on, not dropped.
- "Recogniser busy" (the last one still closing): tried once more after 0.4 s.
- App closed: no more silent re-listening loop — no internet / microphone trouble is said out loud and Svara opens to listen with its own engine.

## Spoken commands — typed worked, spoken didn't
- **Root cause:** Telugu / Hindi recognisers write English words in their own letters ("ఓపెన్ ది యూట్యూబ్", "స్విచ్ ఆన్ ది టార్చ్ లైట్", "ఫ్లిప్‌కార్ట్ ఓపెన్ చై"); the command parsers only knew English letters. New `Romanize` (Kotlin + TypeScript, same word list, test-enforced): command words back to English, other words letter by letter — tried whenever the words as heard aren't a command (app open and app closed).
- App names heard in any script find the launcher app by consonant outline (ఫ్లిప్‌కార్ట్ → Flipkart, అమెజాన్ → Amazon Shopping, जोमैटो → Zomato, ఫోన్ పే → PhonePe).
- Mic button: the phone's recogniser whenever Voice ID isn't required (the small offline models only without it / offline).
- App closed: every recogniser guess is used (5 asked for); a guess that is a phone command wins over a first guess that isn't.
- "Hey Svara" said again in a conversation: "Yes?" and listening (was sent as a question, or opened the app); "stop the listening" ends it.

## Personal + normal wake
- With the personal setup done, the network alone wakes Svara only when it is all but certain (score ≥ 0.97, clear speech, phone silent); otherwise the owner's own recordings must agree too (1.3× their limit, since the network already heard it). A TV or other people the network half-hears no longer wake it. Without a setup, the silent-wake rule above applies. Recordings stay encrypted on the phone; nothing goes to a server.

## Phone test round 5 — no false "Yes", sleeps after silence
- A wake Svara isn't sure of (just over the line, a faint rise / TV / far voice, or the phone playing sound) no longer says "Yes?" out loud: the pill shows "Listening…", and with nothing said it sleeps again after 8 s without a word. Clear, strong calls still get "Yes?".
- Nothing said after "Hey Svara": back to sleep after ~20 s, silently (like Alexa) — pill, invisible screen and the "listening to you" state close; only "Hey Svara" wakes it again. ("I didn't catch that" removed: it spoke after false wakes.)
- FAQ, Capabilities and Privacy Policy 2.3 (EN/TE/HI): sleeping after silence, silent wakes, the one-pixel assistant screen, × hides only, "Svara" interrupts, commands in Telugu/Hindi letters.

## Phone test round 4 — "Yes?" then silence with the app closed
- **Root cause:** with Svara in the background, Android gives the phone's speech recogniser silenced audio (and blocks opening apps): "Hey Svara" was heard by Svara's own microphone service, but every command after "Yes?" reached the recogniser as silence, until the conversation closed quietly.
- **Fix:** `AssistActivity` — while "Yes?" is said, Svara comes in front the way Alexa / Google Assistant do: an invisible 1 × 1 px see-through screen that lets every touch pass, in its own task, never in Recents, closed with the conversation. The recogniser hears, apps open, torch / volume / media work.
- Never silent: if nothing at all was heard, Svara says "I didn't catch that" before it closes.

## Phone test round 3
- **"Open WhatsApp" said "Opening…" but nothing opened (app closed):** Android 14/15 silently blocks opening apps from the background unless one of Svara's overlay windows is visible at that moment. A 1-pixel see-through overlay now stays for the whole conversation (also when the pill is hidden).
- **"Svara" while it speaks:** the wake detector listens again during answers (its stricter check for the phone's own sound); saying "Svara" stops the answer and listens — then "stop" ends it. A second wake mid-conversation keeps the microphone for the new turn (it used to be handed back to the wake detector).
- **× hides the pill only:** listening, opening apps and answering go on in the background (it used to end the conversation; in the app path it opened Home).
- **Pill shows the state only:** "Yes?", "Listening…", "Thinking…", "Svara" — what was heard and the answer are not printed (the answer is spoken).

## Answers (server)
- More free writers in turn: Gemini → Gemma (same Gemini key) → Groq → Mistral → SambaNova → Requesty → Cloudflare. Mistral and SambaNova keys are optional.
- Gemini models heal themselves when Google retires one (`gemini-2.5-flash, gemini-flash-latest, gemini-flash-lite-latest, gemini-2.5-flash-lite`); `ai:check` shows whether live Google Search works.
- When no Telugu/Hindi-capable writer is free, a correct English answer with a one-line note (kept 1 hour only), never broken Telugu.
- "Not sure" instead of guessing; fewer tokens (4–5 short notes, earlier answers as one sentence).

## Web search
- Exa (free monthly credit, no card) after Tavily, before Firecrawl. Brave Search API not used (card required on every plan).
- `ai:deploy`: keys shown as ***** while typed or pasted.

## Health check for the Renewal app
- `/health?deep=1` needs the owner token (`HEALTH_TOKEN` Worker secret, made by `ai:deploy:free`, kept in the
  gitignored `cloud/svara-ask/.health-token`); the result is kept 5 minutes (`&fresh=1` re-checks); readable from any
  origin so the PicSecure Renewal app can show it. `npm run ai:token` copies the token without printing it.

## Privacy
- Privacy Policy 2.2 (EN/TE/HI): Gemma, Mistral AI, SambaNova, the English fallback and the accuracy note. `KILL_BACKGROUND_PROCESSES` documented.

## Tests
- `scripts/test-v877-assistant.mjs`, new NativeCommands cases; new listening checks; 79/79 source checks, 18/18 server tests, all Kotlin tests, initial bundle 899.5 kB.
