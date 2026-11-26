# Svara v8.7.1

## Ask anything — free, several sources
- New free server (Cloudflare Worker, free plan; `npm run ai:deploy:free`): Wikipedia (Telugu/Hindi/English) + DuckDuckGo instant answers, and for current / local questions a web search that reads several websites (Tavily, then Firecrawl). Gemini (free tier) understands the question and writes one answer in the user's language; Workers AI is the backup.
- D1 SQL answer store: the same question is answered once for everybody; answers are also kept on the phone (encrypted) for offline.
- No card anywhere → never charged. Phone numbers / e-mails are removed before a question leaves the server.

## Panchangam on the phone (offline)
- Tithi, nakshatram, yogam, karanam with end times, vaaram, masam, paksham, samvatsaram, sunrise / sunset, rahu kalam, yamagandam, gulika, abhijit; next amavasya / pournami / ekadashi; today / tomorrow / yesterday. EN / TE / HI.
- Checked against an independent ephemeris: Moon within 0.006°, tithi end within ~1.5 min (`python3 tools/panchangam/check.py`).
- Uses the town in the question, else Settings → Your town (towns outside the built-in list are looked up once and kept).

## Answers
- Thinking animation: orbiting light points with steps ("Understanding your question" → "Checking several sources" → "Putting the answer together").
- Tap any answer to hear it; tap again to stop. 🔊 on the small card (also over other apps).
- One-tap switch "Reading answers aloud" / "Answers on screen only".

## Policy
- Privacy policy 1.6 (EN/TE/HI): the free answer server, Gemini free tier, offline panchangam.
