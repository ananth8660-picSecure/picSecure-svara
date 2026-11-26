# Add Svara to any PicSecure app (3 steps)

Svara is two packages:

| Package | What it does |
| --- | --- |
| `@picsecure/svara-sdk` | Skills, multilingual intent matching (EN / తెలుగు / हिन्दी), Voice ID gate, per-user encrypted storage, Angular adapter |
| `@picsecure/svara-voice` | Capacitor Android plugin: noise-suppressed capture, soft-voice boost, on-device Vosk recognition, Voice ID, text-to-speech |

Everything runs on the phone. No audio, voiceprint or command leaves the device. Each signed-in user gets their own
encryption key and Voice ID; switching account wipes the conversation, and `signOut()` erases that user's Svara data.

---

## Step 1 — Install

```bash
npm i ../PicSecure-Svara/packages/svara-sdk ../PicSecure-Svara/packages/svara-voice
npx cap sync android
# Licensed, extracted Vosk models (language packs + speaker model for Voice ID):
npx svara-install-models --en ./vosk-model-small-en-in-0.4 --te ./vosk-model-small-te-0.42 --spk ./vosk-model-spk-0.4
```

Capacitor registers the `SvaraVoice` plugin automatically — no `MainActivity` changes.
Ship only the languages you need; the speaker model is required for Voice ID.

## Step 2 — Register Svara with your app's skills

Give Svara a small **port**: 2–3 functions backed by services you already have. Svara never gets your database,
tokens or E2EE keys — only what these functions return for the signed-in user.

### PG Management

```ts
// app.config.ts
import { inject } from '@angular/core';
import { provideSvara } from '@picsecure/svara-sdk/angular';
import { autoVoiceEngine, coreSkill, pgRentSkill } from '@picsecure/svara-sdk';
import { SvaraVoice } from '@picsecure/svara-voice';

providers: [
  provideSvara(() => {
    const rent = inject(RentService);           // your existing service
    const auth = inject(BiometricService);      // your existing fingerprint/PIN prompt
    return {
      appId: 'pg-management',
      user: null,                                // set on login (step 3)
      voice: autoVoiceEngine(SvaraVoice),
      skills: [
        coreSkill(),
        pgRentSkill({
          // The API must already return ONLY this owner's residents (server-side check).
          unpaid: () => rent.unpaidForCurrentOwner(),   // [{ residentId, name, room, amountDue }]
          remind: id => rent.sendReminder(id),          // { sent: boolean }
          paid: () => rent.paidForCurrentOwner(),       // optional: [{ residentId, name, room, amountPaid }]
          // optional: show the list in your app (read-only or an unsaved draft). Never save here.
          showList: async l => { router.navigate(['/rent/list'], { state: l }); return { shown: true }; },
          // optional: open the "record payment" screen prefilled. The user attaches the receipt and taps Save.
          openPayment: async id => { router.navigate(['/rent/pay'], { queryParams: { resident: id } }); return { opened: true }; }
        })
      ],
      security: { authenticate: reason => auth.verify(reason) }
    };
  })
]
```

Users can then say: *“who hasn’t paid rent”*, *“రెంట్ కట్టని వాళ్ళు ఎవరు”*, *“किराया किसने नहीं दिया”*,
*“how much rent is pending”*, *“remind Suresh”*, *“అందరికీ రిమైండర్ పంపు”*,
*“rent pay chesara”* (who paid / who didn't), *“rent list prepare chey”* (list shown in your app),
*“Suresh rent pay cheyinchuko”* (opens the payment screen; Svara tells the user to attach the receipt and save
by hand). Svara never changes records by itself: reads are answers, reminders need the owner's “yes”, and
payments are only opened for the user to finish.

### PicSecure (messages)

```ts
import { messagesSkill } from '@picsecure/svara-sdk';

messagesSkill({
  unread: n => chat.unreadForSpeech(n),        // newest first, ALREADY DECRYPTED by your E2EE layer:
                                               // [{ id, from: { id, name }, text, at, kind?: 'text'|'media' }]
  findContacts: name => friends.search(name),  // [{ id, name }]
  send: (contactId, text) => chat.sendText(contactId, text)   // your normal encrypted send path
}, { markReadAfterReading: false })            // true = also send read receipts
```

Users can say: *“read my messages”*, *“send I’m on my way to Ravi”*, *“అమ్మకి ఆరు గంటలకు వస్తాను అని పంపు”*,
*“Amma को मैं आ रहा हूँ भेजो”*, then *“reply saying okay”*. Names spoken in Telugu/Hindi match contacts saved in English.
Every send asks *“Send … to …?”* and only a **yes from the owner’s voice** sends it.

### Your own skill (any future app)

```ts
import { defineSkill } from '@picsecure/svara-sdk';

export const harvesterSkill = (api: HarvesterApi) => defineSkill({
  id: 'harvester',
  intents: {
    idleMachines: {
      access: 'personal',                       // public | personal | sensitive
      patterns: { en: ['which machines are idle'], te: ['ఏ మెషీన్లు ఖాళీగా ఉన్నాయి'], hi: ['कौन सी मशीनें खाली हैं'] },
      run: async ({ t }) => {
        const list = await api.idle();
        return { text: t({ en: `${list.length} machines are idle.`, te: `${list.length} మెషీన్లు ఖాళీగా ఉన్నాయి.`, hi: `${list.length} मशीनें खाली हैं.` }) };
      }
    }
  }
});
```

Pattern syntax: `{slot}` captures words, `(a|b)` alternatives, `[word]` optional. Return
`{ text, confirm: { onYes } }` for anything that changes data — Svara asks yes/no for you.

## Step 3 — Login, logout, and the button

```ts
const svara = injectSvara();
await svara.setUser({ id: user.uid, displayName: user.name });   // after login
await svara.signOut({ forgetVoice: true });                       // on logout: erases this user's Svara data
```

```html
<svara-mic-button />   <!-- copy integrations/angular/svara-mic-button.component.ts into your app -->
```

Voice ID setup screen (once per user):

```ts
import { VoiceIdSetup } from '@picsecure/svara-sdk';
const setup = new VoiceIdSetup(SvaraVoice, svara.assistant, 'te');
let step = await setup.start();                         // show step.phrase, user reads it
while (step.kind !== 'done') step = await setup.next(); // 5 short phrases; retries are handled
```

---

## Who can do what

| Access | Example | Typed in the signed-in app | Spoken |
| --- | --- | --- | --- |
| `public` | time, date | anyone | anyone |
| `personal` | read messages, unpaid rent | the user | owner's Voice ID match (or `authenticate()` if Voice ID isn't set up) |
| `sensitive` | send, reply, remind | the user + “yes” | owner's Voice ID + “yes” from the owner's voice |

- A different voice gets **“Voice not recognised.”** After 5 mismatches personal commands lock for 60 s; only device authentication unlocks.
- Too short or too quiet: *“please say that again a little longer”* — the owner is not rejected for a mumble.
- `security.deviceAuthFor: ['sensitive']` additionally requires fingerprint/PIN for every sensitive action (use for payments).
- Voice match is strong but not a password: a recording of the owner can fool it. Keep `deviceAuthFor` for money.

## Limits to know

- Voice ID, offline recognition and noise suppression are Android-only. In a browser Svara uses Web Speech (online in Chrome)
  and spoken personal commands need `authenticate()`.
- Thresholds were validated on synthetic vectors; tune `VoiceprintMath.MIN_THRESHOLD/MAX_THRESHOLD` with real users on
  your target phones before release.
- Language packs are large (EN ≈ 55 MB, HI ≈ 79 MB, TE ≈ 123 MB in the current bundle). Above ~150 MB use Play Asset Delivery.
- “Hey Svara” background wake word is not part of this SDK yet; Svara listens when the button is tapped.
