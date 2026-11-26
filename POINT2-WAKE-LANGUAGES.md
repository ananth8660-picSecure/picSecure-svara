# Point 2 wake language support
`startWakeListening({language:'en'|'hi'|'te'})` selects a Vosk model for a single language at service startup. Stop/restart to switch. Phrase matching is exact or at utterance start, with cooldown.

This does NOT provide simultaneous three-language listening, acoustic noise cancellation, whispered speech guarantees, or reliable recognition in motorcycle wind. These need audio DSP, calibration, and actual device field tests. Android compilation not verified.
