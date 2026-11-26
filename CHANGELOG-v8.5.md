# Svara 8.5.0

## Answers for anything asked
- Wikipedia (in the chosen language), then DuckDuckGo Instant Answers — free, no account. Questions about now
  (prices, scores, news, "today") go to the web first.
- Optional full-web search: add your own Brave Search API key in Settings → Voice (stored encrypted in the vault).
  Google’s own search API is closed to new developers and shuts down on 1 January 2027.
- Right answers only: the top few results are checked and an answer is used only if it is really about what was
  asked (all key words present, Telugu/Hindi word endings allowed). An unrelated hit is never read out.
- Users never see or hear which site an answer came from — not even when they ask (“ee answer ekkada nundi?”).
  Nothing found → a polite “Sorry, I can’t answer that about …”.
- No sexual content: sexual, nude, porn or “hot photos/videos” requests (English, Telugu, Hindi) get “Sorry, I can’t
  help with that” and are never searched; any such text in a result is dropped. Safe search is strict everywhere.
- Android and Windows fetch from native code (no browser limits),
  only from fixed HTTPS hosts, without cookies.
- The whole answer is spoken exactly as shown (no cut-off, no extra English sentence).

## Telugu / Hindi voice
- Android: if the phone's default speech engine has no Telugu/Hindi voice, Svara switches to Google's speech engine
  automatically. If no Telugu voice exists at all, it no longer reads Telugu with an English voice: the answer is shown
  and an **Install Telugu voice** button opens the free voice download.
- Browser/Windows: a clear note when the system has no Telugu voice (Microsoft Edge has natural Indian voices).
- "Telugu lo matladu", "Hindi mein bolo", "English lo matladu": switches and answers aloud in the new language.

## "Hey Svara"
- Lock-screen path now says "Yes?" ("చెప్పండి" / "जी, बोलिए") in the chosen language instead of a beep.
- If the language voice is missing, "Yes?" is said in English rather than nothing.

## Only my voice (Settings → Voice)
- On (default) with Voice ID set up: Svara obeys only the owner's voice — commands, small talk and "Hey Svara".
- Off, or no Voice ID: anyone's voice works.

## Phone
- "Any notifications?" / "notifications emaina vachaya?": count per app with senders ("WhatsApp 3 (Ravi, Amma),
  LinkedIn 2"), then offers to read the top app's. "Read WhatsApp notifications" reads that app's.
- "Open WhatsApp" / "YouTube open cheyi" / "వాట్సాప్ తెరువు" / "यूट्यूब खोलो": opens the app (several matches → asks
  which). Windows opens known apps or the website; a browser tab opens the website.
- "Call" alone asks whom (name or number) and listens for the answer. Several contacts → asks for the full name.
- Every permission is still asked only when that feature is first used.

## Smaller Android download
- ARM phones only; the test APK is built for one CPU type (the connected phone's).
- `npm run android:apk -- --langs te,en` bundles only chosen voice languages.
- Play build: Voice ID model install-time, each language its own on-demand pack, downloaded the first time it is
  used (progress on screen), and read in place (no second copy on the phone).

## PG Management integration (SDK `pgRentSkill`)
- "Rent pay chesara?" → who paid and who hasn't, with amounts and total pending.
- "Rent list prepare chey" → the list shown inside the host app; nothing changed.
- "Suresh rent pay cheyinchuko" → opens the host app's payment screen for that resident and tells the user to attach
  the receipt and tap Save themselves. Svara never saves records on its own.

## Firebase
- Not needed in the app: no `google-services.json`, no Firebase SDK. Firebase is used only by the release script
  (Hosting) to publish live updates.

## More (8.5.0, part 2)
- **No crime or violence content:** questions about killing, bombs, weapons, drugs, theft, hacking accounts, fraud
  (English, Telugu, Hindi) get “Sorry, I can’t help with that” and are never searched. Someone who talks about ending
  their life gets help numbers (Tele-MANAS 14416) instead.
- **Software questions answered correctly:** ~90 technologies are tied to their exact article (“Angular” = the web
  framework, never “angular momentum”). “Learn Angular” / “python nerchukovali” → short intro plus buttons: official
  guide, W3Schools/MDN where they teach it, and YouTube lessons in the asker’s language.
- **Distance without any API:** “Hyderabad nundi Vizag ki entha duram”, “दिल्ली से आगरा कितनी दूर है” → approximate road
  km and car time, worked out on the phone from a built-in list of 7,000+ Indian places (GeoNames, CC BY). “How far is
  Tirupati” uses your location only then. Buttons: exact route, bus/train, trains, buses, flights (long trips),
  hotels at the destination. Maps now opens in a new tab/app, never replacing Svara.
- **Products:** “iPhone 16 ekkada konali”, “buy a mixer grinder” → Amazon, Flipkart, Meesho, Google Shopping buttons
  (each store's own search). With a Brave key, product pictures too. Svara never states a price it has not seen.
- **Indian voices only:** English also needs an Indian (en-IN) voice — never US/UK. Settings → Voice lists this
  device's Indian voices (woman/man where the system names it) with ▶ preview; “Hey Svara” → “Yes?” uses the same voice.
- **Any language understood:** the same sentence is heard in Telugu, Hindi and English; when it isn't a command, the
  reading the recogniser was most sure of wins (word confidence, Android and Windows).
- **All of India for distances:** any village or town not in the built-in list is found online from its encyclopedia
  coordinates (English, Telugu and Hindi editions) — only places inside India whose name matches are accepted.
- **Best answer from many sources:** Wikipedia, Brave, DuckDuckGo — and for software the technology's own docs site
  (angular.dev, react.dev, docs.python.org…) plus MDN — are asked at the same time; each answer is scored (covers the
  question, agrees with the others, right source for the kind of question, right language, readable length) and the
  best one is said. Faster too: sources run in parallel.
- **Brave for every user:** optional search server (`npm run search:deploy -- --project <id>`, Firebase Blaze) keeps
  the Brave key in Google Secret Manager, caches answers, rate-limits, strict safe search. The app never holds a key.
- **No cost by default:** Wikipedia, DuckDuckGo and MDN are asked first; Brave (paid) only last, when they have no good
  answer. "Now" questions (today's price, news) are never answered from the encyclopedia.
- **Answer cache:** answers are kept on the phone inside the encrypted vault (7 days; 30 minutes for "now" answers;
  pictures 3 days; 300 max), so a repeated question costs nothing and works offline. Clearing history clears it.
  The search server also shares a Firestore cache across all users (TTL field `expireAt`).
- **Distances closer to real roads:** the road factor is calibrated on real Indian routes (long highway trips wind
  less than town roads), e.g. Guntur–Hyderabad ≈ 290 km, Ongole–Hyderabad ≈ 310 km. Svara shows “searching…” first.
- **How to get there:** road (car/bus), train between the main railway stations of both places (looked up online), and
  for long trips the nearest airports with scheduled flights (built-in list from OurAirports, public domain).
- **One command, every update:** `npm run release:live` ships screen/logic changes as before, and when native code
  changed it builds a signed APK and publishes it too. The app shows “New version — Update”; tap → (once) allow
  installs from Svara → download checked (SHA-256, same key, newer) → Android installer (Update → Open). Data stays.
  Test builds are signed with the same upload key so updates install over them. Off for Play installs.

## Phone test fixes
- Shared APKs install on any phone: Play Protect's fraud protection blocked sideloads that declare the notification
  listener ("App not installed"). APKs leave it out (`--notifications` keeps it for USB installs); the Play build keeps it.
- Onboarding "Allow microphone" uses Android's own permission dialog and moves on by itself; "Don't ask again" offers
  the app settings.
- "Hey Svara" setup offered at the end of onboarding and on the home screen until it is set up.
- "Could not check for updates": the update manifest is now served with CORS (the app WebView was blocked);
  nothing published yet counts as up to date.
- Updates are checked on every return to the app and every 5 minutes; "Later" snoozes 4 hours; About shows the waiting
  version with Update.

## Assistant feel (phone test 2)
- "Hey Svara" setup: three similar takes always finish setup (no "try again" on the third); listening turns on by itself.
- Detection: a near miss now also wakes when the on-device recogniser hears "hey svara" (Telugu/Hindi: the name) in the
  same audio, or when the owner says it again within 6 s. "Hey Sahara", "Hey Siri" etc. still never wake (tests).
- After "Hey Svara" Svara keeps the conversation going: it listens again after each answer until silence, "thanks"/"bye",
  or a tap. With the app closed and no "Display over other apps", it says "Yes? Tap the notification" and the setup
  screen shows that permission as needed.
- "hello hello" etc. are greetings; one or two bare words are never searched blindly — Svara asks what you want to
  know ("yes" / "tell me" then answers).
- Natural phrasings: "is there any notifications", "naaku emaina notifications vachaya", "WhatsApp lo …",
  "amma ki call cheyyi", "make a call to …".
- Missing permission: Svara says what is missing, opens its settings, and says how to do it by hand.
- Call card: calling needs no setup; default phone app shown as optional (only for answering/declining by voice).

## Accuracy (phone test 3)
- "No" / "no thanks" / "nothing" / "ledu" / "vaddu" / "nahi" → "Okay." and the conversation ends (was: ".no is the
  Internet domain…" and "You're welcome!"). One- or two-word inputs never sound-match a longer intent.
- Festival and occasion wishes (Happy Diwali/New Year/Sankranti/Ugadi/Holi, birthday, Merry Christmas, Eid Mubarak,
  शुभकामनाएं, శుభాకాంక్షలు) and congratulations are wished back.
- Shopping by name: "iPhone 70", "Moto mobiles kavali", "Samsung phone kavali", "naaku shoes kavali", "मुझे मोबाइल
  चाहिए" → store buttons. "phone" in a sentence is no longer a call; only "call/dial/phone cheyyi/… ki call".
- After "Whom should I call?", only a name or number is taken as the callee; anything else is a new request.
- "Clear notifications" / "WhatsApp notifications clear cheyyi" / "नोटिफिकेशन हटाओ": clears them (only clearable
  ones; music, calls, navigation and Svara's own stay).
- Notifications are read without emoji and stray symbols.
- "Ela adagali" / "how should I ask" → what Svara can do.

## Listening in noise (traffic, bike, crowds)
- **AI noise filter (RNNoise, on the phone):** traffic, engine, wind and crowd sound removed before Svara listens
  (JVM test with the real network: speech-to-noise 11 dB → 48 dB in simulated traffic). Built from source with the NDK.
- **Headset microphone:** Bluetooth (helmet headset) or wired headset mic used for commands automatically; optionally
  also for "Hey Svara" (Settings → Listening in noise).
- **Android's on-device speech engine** (Android 12+, on-device mode only) for commands when "Only my voice" is off —
  best in loud places; falls back to Svara's engine without asking you to repeat.
- **Speech detection adapts to noise:** a command barely louder than traffic still starts (was: never started →
  "nothing happens"). Same for "Hey Svara".
- **Loud places remembered:** for 10 minutes commands use the phone's multi-microphone call mode.
- **"Sorry, I didn't catch that clearly"** once when the words were unclear, instead of acting on a guess.
- **Beep before listening**; Svara waits longer for the first word after "Hey Svara".
- **Diagnostics:** "Hey Svara" screen shows how close each phrase was, the limit, background noise and the last
  listening events (engine, microphone, clarity) — so a problem in a real place can be seen and fixed.
- Start-up download smaller (legal text loads only when opened): 999 kB → 815 kB.
- Privacy Policy 1.2: noise filter, on-device recogniser and headset microphone described.

## "Hey Svara" without setup + installs everywhere
- Android: turn on "Hey Svara" and it works for anyone — no recording. The on-device recogniser checks each phrase
  against the wake words (EN/TE/HI spellings + "[unk]"), each word confident (sensitivity sets how confident).
- "Only my voice" is an optional card: record it 3 times; three real takes always finish setup (any tone), the
  word check backs it up while listening. With Voice ID + "Only my voice" the speaker check still applies.
- APK: both ARM CPU types by default (installs on any phone); `--abi phone` for a smaller own-phone build; a named
  copy `Svara-<version>.apk` to share; warnings for a missing upload key and for `--notifications` builds.
- `npm run android:install` explains Android's refusal (11 codes) and fixes what it can: version downgrade
  automatically, a different signing key with `--replace`.

## People by voice ("Hey Svara, this is Ananth")
- Anyone can introduce themselves by voice in EN/TE/HI ("this is Ananth", "my name is…", "call me…", "nenu Ananth",
  "naa peru…", "నా పేరు…", "mera naam … hai", "main … hoon"); Svara asks for three short sentences after beeps and
  saves a voiceprint under that name (numbers only, encrypted with the phone's hardware key).
- Next "Hey Svara" from that person: "Yes, Ananth?" (EN) / "చెప్పండి Ananth" / "जी Ananth, बोलिए". Commands also
  know who is speaking; "who am I?" answers. Two similar voices → no name rather than a wrong name.
- Voice ID screen lists the people; "Forget" deletes one. Privacy Policy section 4 updated (EN/TE/HI).
- Sentences like "I am hungry", "nenu market ki veltunna", "main ghar par hoon" are never taken as names.

