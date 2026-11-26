# “Hey Svara” wake model (Svara’s own, on-device)

`packages/svara-voice/android/src/main/assets/svara-wake.bin` is built here. The phone runs it in native code
(`android/src/main/cpp/wakenet/wakenet.c`): log-mel → speech embedding (openWakeWord v0.5.1 feature models,
Apache-2.0) → Svara’s classifier over the last 16 embeddings (~1.3 s). No Google recogniser, nothing leaves the phone.

Rebuild (Linux, Python 3.11+, `pip install onnx onnxruntime piper-tts wordfreq numpy`, `espeak-ng`):

```
export WAKE_DATA=wake-data/            # big, not in git
mkdir -p wake-data/models wake-data/voices
# feature models: https://github.com/dscripka/openWakeWord/releases/tag/v0.5.1 (melspectrogram.onnx, embedding_model.onnx)
# training voice: https://github.com/rhasspy/piper/releases/tag/v0.0.2 voice-en-us-libritts-high (904 speakers, CC BY 4.0)
python3 synth.py espeak && python3 synth.py pos && python3 synth.py conf && python3 synth.py speech && python3 synth.py speech2
python3 synth_espeak.py 3000                 # extra Indian-language / accent negatives
python3 build.py && python3 build.py bg      # 3 s examples: phrase + noise / reverb / phone mic / talking before & after
python3 build_stream.py 900 40 11 && python3 build_stream.py 0 40 9 speechonly   # hours of talking: negatives
python3 build_posstream.py 500               # "Hey Svara" inside talking: positives
python3 synth.py pos2 && python3 synth.py conf2 && python3 synth.py conf3
python3 build.py v2 && python3 build_posstream.py 500 v2   # v2: "Svara" / "OK Svara" alone + one-word look-alikes
python3 build.py v3                          # v3: hard look-alikes said in India (savaari, swarna, swaram ...)
python3 train.py 64 16                       # -> $WAKE_DATA/clf.npz
WITH_ALONE=1 python3 eval_stream.py clf.npz 80 && python3 rules2.py $WAKE_DATA/evalcache_1clf.npz_80.pkl
python3 export.py $WAKE_DATA/clf.npz ../../packages/svara-voice/android/src/main/assets/svara-wake.bin
python3 export.py $WAKE_DATA/clf.npz ../../packages/svara-voice/android/src/main/assets/svara-wake.bin
```

Held-out voices (speakers never used in training), 30 s streams of people talking + noise + room echo, the phone’s
rule (average of the last 4 scores ≥ 0.88): ~83 % of single “Hey Svara” tries caught in hard noise, ~87 % in quiet,
0–3 false wakes per hour of non-stop talking. Synthetic voices only — real recordings of Indian speakers would raise
it further; the personal setup (3 recordings) adds the owner’s own voice on top.
