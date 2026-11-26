# Svara 8.4.0

Native code changed (new Android permissions and plugin methods): install the new APK/AAB once; live updates resume after.

## Answers
- Removed the catch-all greeting: “Hello! I am Svara…” no longer answers every sentence containing “hi”/“hey”.
- New SDK skills: small talk (greetings, how are you, what are you doing, who are you, thanks, jokes, help, bye) and an
  offline calculator (digits, symbols, words, lakh/crore, %, powers, square roots) in English, Telugu, Hindi and
  romanised Telugu/Hindi. Replies are spoken in the language of the reply.
- “Who founded/made you” → Svara by PicSecure, founded by Ananth Reddy Chandragiri (EN/TE/HI). Greetings follow the
  real time of day (“good morning” at 8 PM is answered kindly with “it’s evening here”). Also: are you a robot, age,
  name meaning, languages, are you there, privacy, I’m tired/bored/fine, sorry, praise, facts, motivation, and a
  helpline answer (Tele-MANAS 14416) for crisis phrases.
- Anything not understood gets “I didn’t understand — here is what I can do”, plus a note that general-knowledge
  questions need an online AI provider.
- Fixed: “Hey Swara” spelling; pattern compiler bug with two leading optional words.

## Understanding real speech
- Asks in any language get answers in that language, whatever the setting: Telugu/Hindi script or romanised
  (“time entha aindi”, “kitne baje hain”, “ela unnav ra”). Android and Windows listen to the same sentence in all
  installed languages at once (one extra on low-memory phones) and keep the reading Svara understands.
- Misheard words match by sound (“who funded you”, “hu founded u”, “హూ ఫౌండెడ్ యు”); noise is not guessed.
- Slow speech: pauses up to 1.5 s stay in one sentence (1.8 s in the browser, which now keeps listening through
  pauses); quieter laptop microphones start a sentence more easily.
- Svara speaks slower by default; Settings → Voice → Speaking speed (Slow / Normal / Fast).

## Language and general questions
- The voice language chosen in Settings is the language Svara answers and speaks in (Telugu → Telugu replies and
  Telugu voice), including alarm, dialer, maps and call replies. A question clearly asked in another language
  (its script, or romanised Telugu/Hindi) is answered in that language.
- General questions (“who is Abdul Kalam”, “Hyderabad ante enti”, “ताजमहल क्या है”) are answered from Wikipedia
  when online — only the topic words are sent over HTTPS. Settings → Online answers turns it off.

- Anything Svara's own skills don't cover goes to Wikipedia (the whole question when it isn't phrased as “what is…”),
  found in the chosen language through Wikipedia's language links (English article → its Telugu/Hindi version), and
  the whole introduction (up to ~1,500 characters) is read aloud.
- “Who built PicSecure?” → founded and built by Ananth Reddy Chandragiri (EN/TE/HI).
- Indian voices everywhere: en-IN / te-IN / hi-IN; Android picks an installed Indian voice, browser and Windows pick
  Google/Microsoft Indian voices, and long answers are spoken sentence by sentence so nothing is cut off.

## Former “Coming soon” items, now done
- Phone controls: Wi-Fi, Bluetooth, flashlight, brightness, Do Not Disturb, battery, airplane/data/location/hotspot.
  Android 10+ does not let apps switch Wi-Fi, mobile data or airplane mode themselves: Svara opens the system panel
  so it is one tap. Flashlight, brightness, Do Not Disturb, battery and (Android 12 and older) Bluetooth off are direct.
- Floating Svara bubble (Android over other apps; Windows always-on-top): tap → “Yes?” and listening.
- Encrypted backup and restore with a passphrase (file saved where you choose).
- Browser “Hey Svara” shows when it heard you but the phrase didn't match, and explains when the page isn't secure.

## “Hey Svara” setup
- Up to six takes; the three that agree are kept, an odd take only asks for “once more” (never a mismatch error).
- After six takes the closest group is saved with a wider but bounded threshold (below “Hey Sahara”).
- Identical on Android, Windows and (new) the browser.

## Owner check when Voice ID can’t decide
- Android: fingerprint/face or the phone’s screen lock (BiometricPrompt / device credential, Android 6+).
- Windows and browser: Svara PIN (PBKDF2-SHA256 310k, salted, in the encrypted vault; 5 tries then 5 minutes).
- Used for unmatched, too-short and locked-out voices, and by SDK skills (`security.authenticate`).

## Device control
- Android: stop/snooze ringing alarm, call by number or contact name (confirm first), end/decline calls (Android 9+),
  play/pause/next/previous for any media app, volume up/down/mute/set %, notification announcements with yes/no
  (background: Read aloud / Stay silent card). Android cannot close other apps — Svara says so and offers pause/mute.
- Windows: media keys, volume keys, close a known app gracefully after confirmation.
- After each action: “Anything else?” and one follow-up listen for spoken commands.

## Web
- “Hey Svara” while the tab is open (generated from the same matcher), profile sealed in IndexedDB.
- Bottom navigation stays pinned (no sideways scroll dragging it).

## Fixes
- `npx cap add/sync android` failed with “Package could not be parsed from Android plugin”: the voice plugin is now
  registered by a small Java class (Kotlin must write the `in` package as `` `in` ``, which Capacitor's CLI can't read).
- Android build: Kotlin plugin applied after the Android plugin, Kotlin 2.0.21, JVM target 21 (older runs repaired).
- `npm run android:sdk` no longer prints the full licence texts.
- Voice plugin compile error “Cannot access class AppCompatActivity”: the plugin now declares AppCompat and AndroidX Core itself.
- Android native files used `package in.picsecure.svara`; `in` is a Kotlin keyword, so they are now escaped.
