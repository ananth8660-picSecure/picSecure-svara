# Svara v8.7.4 — every call answered

- **Soft and loud calls**: the wake network now looks whenever the sound rises a little above the room (not only when the segmenter hears clear speech). A soft call across the room and "Hey Svara" in traffic used to never reach it — no reply at all. Tested: 5 % level 7/7, traffic at 6 dB 7/7, very loud traffic (voice = noise) 5/7, someone talking nearby 4/7; look-alikes stay asleep in noise.
- **Never deaf**: a conversation always ends (14 s per listen, 3 min at most, any error) and "Hey Svara" listens again; the wake service also un-sticks itself; the app's own listening can't get stuck either.
- **Screen off / locked**: listening with the screen off is now the default (Settings → Hey Svara switch to save battery). Opening an app on the lock screen says "unlock first".
- **Voice ID**: checks only the part where your voice is (not the room noise around it), with a little more room in noise — the owner's soft / shouted call is no longer silently refused.
- **Like Siri**: music and videos go quiet (duck) while Svara listens and answers; on Android 14+ Telugu, Hindi and English are recognised in one request.
- **Noise**: Android's noise suppressor and echo canceller on the wake mic, level control, and the neural filter for commands. The neural filter in front of the wake word was tested and left out: it made "Hey Sahara" in loud traffic wake Svara.
