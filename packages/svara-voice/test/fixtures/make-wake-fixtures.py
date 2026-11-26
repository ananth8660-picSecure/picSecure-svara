"""Regenerates the synthetic wake-word fixtures used by WakeMatcherTest (needs espeak-ng + numpy).
16 kHz mono int16 little-endian, each with 300 ms of leading background noise like the live pre-roll.
Synthetic speech only checks the algorithm; real thresholds are calibrated per user at setup."""
import io, subprocess, wave, sys
import numpy as np
SR = 16000
OUT = sys.argv[1] if len(sys.argv) > 1 else 'wake'
rng = np.random.default_rng(2026)
def synth(text, voice='en-in', speed=150, pitch=45):
    raw = subprocess.run(['espeak-ng', '-v', voice, '-s', str(speed), '-p', str(pitch), '--stdout', text], capture_output=True, check=True).stdout
    w = wave.open(io.BytesIO(raw)); sr = w.getframerate()
    a = np.frombuffer(w.readframes(w.getnframes()), dtype=np.int16).astype(np.float64)
    n = int(len(a) * SR / sr); return np.interp(np.linspace(0, len(a) - 1, n), np.arange(len(a)), a)
def utt(text, **k): return np.concatenate([np.zeros(4800), synth(text, **k), np.zeros(3200)])
def room(x): return x + rng.normal(0, 20, len(x))
def noise(x, snr, kind):
    n = rng.normal(0, 1, len(x))
    if kind == 'pink': n = np.cumsum(n); n = n - np.convolve(n, np.ones(400) / 400, 'same')
    speech = x[np.abs(x) > 1]; n = n / np.sqrt(np.mean(n ** 2)) * np.sqrt(np.mean(speech ** 2) / 10 ** (snr / 10)); return x + n
def save(name, x): np.clip(x, -32768, 32767).astype('<i2').tofile(f'{OUT}/{name}.raw')
for s in (140, 155, 170): save(f'enroll-{s}', room(utt('hey svara', speed=s)))
save('pos-slow', room(utt('hey svara', speed=130, pitch=40)))
save('pos-fast', room(utt('hey svara', speed=180, pitch=55)))
save('pos-with-command', room(utt('hey svara, what time is it', speed=150)))
save('pos-white-10db', noise(utt('hey svara', speed=155), 10, 'white'))
save('pos-pink-5db', noise(utt('hey svara', speed=155), 5, 'pink'))
for t in ('hey sarah', 'hey sahara', 'svara', 'hello svara', 'hey siri', 'call amma'): save('neg-' + t.replace(' ', '-'), room(utt(t, speed=150)))
save('neg-hey-sahara-white-10db', noise(utt('hey sahara', speed=150), 10, 'white'))
save('noise-only', room(np.zeros(16000)) + rng.normal(0, 200, 16000))
