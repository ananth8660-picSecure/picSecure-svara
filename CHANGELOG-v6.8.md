# v6.8 Wake-service session safety
- Added a 15-second recognizer watchdog for engines that do not return callbacks.
- Stale callbacks from cancelled/replaced recognition sessions are ignored.
- Added a five-second wake notification debounce.
- Added English alternative spelling and Telugu/Hindi wake phrase matching.
- On service destruction, scheduled watchdogs and sessions are invalidated.
- Source tests: 30/30. This is not a verified screen-off hotword implementation: Android recognizer behavior is vendor-dependent, and no bundled DSP wake-word or speech models are present.
