# Svara v8.7.0

## "Hey Svara" — Svara's own wake model (no Google recogniser)
- WakeNet: a small neural network that runs in native code on the phone (openWakeWord feature models, Apache-2.0, plus Svara's own classifier trained on 904 synthetic voices + Indian accents, noise, traffic, reverb and talking).
- Wakes on "Hey Svara", "Svara" alone and "OK Svara", soft or loud, for anyone, with no setup.
- Held-out voices, normal sensitivity: ≈ 87 % of single tries caught in noise / non-stop talking, ≈ 94 % in quiet rooms; 0 false wakes in 40 min of non-stop talking.
- Trained against words that sound like the name in India (savaari, swarna, swaram, swami, swaraj, sarva ...) in English, Telugu and Hindi voices: ≈ 1 in 75 still wakes it (was ≈ 1 in 20).
- Personal mode: the network alone also wakes it (fixes "closeness 0.239 (needs ≤ 0.194)").
- Battery: the network runs only while someone is speaking; by default the mic rests while the screen is off (still listens while charging). A setting turns screen-off listening on.
- "Don't listen" / "vinaku" / "मत सुनो": goes quiet until called again.

## Card over other apps + volume
- A small card answers over the current app; the app is not opened. Needs "Display over other apps".
- Low volume is raised: 50 % with a headset or Bluetooth or in a quiet room, 70 % on the speaker in noise. It is never lowered and is restored afterwards.

## Commands (Telugu / Hindi / English)
- Music: "music off chai", "next song play chai", "<song> play chai" (opens the music app with the search), YouTube search.
- Calls: "Amma ki call chai", "call Ravi"; contact names are matched across scripts and by sound.
- Navigation and WhatsApp messages (a prefilled message; you tap Send).

## Ask anything
- Answers come from Google Gemini with live Google Search through the PicSecure server (several sources, current info such as panchangam). Deploy with `npm run ai:deploy -- --project picsecure-svara`.

## Build
- Release builds no longer fail in lintVitalAnalyzeRelease (NullSafeMutableLiveData crash).
