# Point 2: Offline trilingual wake engine

`auto` mode feeds the same 16 kHz microphone PCM samples to English, Hindi and Telugu Vosk recognizers concurrently. A single language can be selected to save CPU and memory. Android NoiseSuppressor and AcousticEchoCanceler are enabled if the device provides them; VOICE_RECOGNITION audio source is used. Phrase boundary matching and cooldown reduce false wake triggers.

**Limitations:** no guaranteed detection of whispers or speech while riding a motorcycle in heavy wind; built-in noise effects are device dependent. Three models concurrently use significant CPU/RAM/battery. Native Android compilation, latency/accuracy benchmarking and real-device noise testing have not been run.
