# Svara v8.7.6 — the Svara brain

- **Several free AIs, one Svara**: Gemini (with live Google Search for today's facts) → Groq (gpt-oss-120b, Kimi K2) → Requesty (free models only) → Cloudflare Workers AI. One used up or busy, the next answers — all free tiers, no card. Users only ever see Svara.
- **Thinks when needed**: why / compare / which is better / plan / calculate / advice → Gemini thinking, gpt-oss reasoning, or DeepSeek R1 on Cloudflare; a little more time (up to ~24 s) only for those.
- **Conversation memory like ChatGPT**: the last 4 questions and short answers go with each question (phone app, app-closed card, Windows); the AI decides whether the new question continues them. "Clear conversation" forgets; forgotten after 10 minutes. Answers that needed the conversation are never served to someone else.
- **Setup**: two new optional free keys — Groq (`gsk_…`) and Requesty — `npm run ai:deploy:free -- --skip-deploy --only GROQ_KEY`. `npm run ai:check` now also checks Groq, Requesty and a real follow-up.
