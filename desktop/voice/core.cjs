'use strict';
// Pure voice logic for the desktop app: exact ports of the Android plugin's Kotlin (VoiceprintMath, SpeechEndpointer,
// WakeMatcher, WakeSegmenter) so Windows and Android decide the same way. Tested against the same fixtures.

const SAMPLE_RATE = 16000;
const FRAME_SAMPLES = 320; // 20 ms

function rms(frame) { if (!frame.length) return 0; let s = 0; for (let i = 0; i < frame.length; i++) s += frame[i] * frame[i]; return Math.sqrt(s / frame.length); }

// ───────────────────────── Voice ID (VoiceprintMath.kt) ─────────────────────────
const VP = { MIN_THRESHOLD: 0.40, MAX_THRESHOLD: 0.72, OUTLIER_SIMILARITY: 0.30 };
function l2(v) {
  let s = 0; for (const x of v) s += x * x; const n = Math.sqrt(s);
  if (!(n > 1e-9 && Number.isFinite(n))) throw new Error('Empty or invalid voice vector');
  return Float32Array.from(v, x => x / n);
}
function cosine(a, b) {
  if (a.length !== b.length || !a.length) throw new Error('Voice vectors differ in size');
  let dot = 0, na = 0, nb = 0;
  for (let i = 0; i < a.length; i++) { dot += a[i] * b[i]; na += a[i] * a[i]; nb += b[i] * b[i]; }
  if (na <= 1e-12 || nb <= 1e-12) return 0;
  return Math.min(1, Math.max(-1, dot / (Math.sqrt(na) * Math.sqrt(nb))));
}
function centroid(samples) {
  if (!samples.length) throw new Error('No samples');
  const dim = samples[0].length, acc = new Float64Array(dim);
  for (const s of samples) { if (s.length !== dim) throw new Error('Voice vectors differ in size'); const u = l2(s); for (let i = 0; i < dim; i++) acc[i] += u[i]; }
  return l2(Float32Array.from(acc, x => x / samples.length));
}
function weightedMean(vectors) {
  const usable = vectors.filter(([, f]) => f > 0);
  if (!usable.length) return null;
  const dim = usable[0][0].length, acc = new Float64Array(dim); let total = 0;
  for (const [v, f] of usable) { if (v.length !== dim) continue; const u = l2(v); for (let i = 0; i < dim; i++) acc[i] += u[i] * f; total += f; }
  if (total <= 0) return null;
  return l2(Float32Array.from(acc, x => x / total));
}
function calibrateVoice(samples) {
  if (samples.length < 3) throw new Error('At least 3 samples are required');
  const loo = samples.map((s, i) => cosine(l2(s), centroid(samples.filter((_, j) => j !== i))));
  let worst = 0; loo.forEach((v, i) => { if (v < loo[worst]) worst = i; });
  const mean = loo.reduce((a, b) => a + b, 0) / loo.length;
  const sd = Math.sqrt(loo.reduce((a, v) => a + (v - mean) ** 2, 0) / loo.length);
  const outlier = (loo[worst] < VP.OUTLIER_SIMILARITY || (samples.length >= 4 && loo[worst] < mean - 3 * sd && mean - loo[worst] > 0.15)) ? worst : null;
  const threshold = Math.min(VP.MAX_THRESHOLD, Math.max(VP.MIN_THRESHOLD, mean - 2 * sd - 0.08));
  return { threshold, quality: mean, outlierIndex: outlier };
}
function decide(profile, probe, frames, threshold, minFrames) {
  if (frames < minFrames) return { matched: false, score: 0, reason: 'TOO_SHORT' };
  const score = cosine(profile, l2(probe));
  return score >= threshold ? { matched: true, score, reason: 'MATCH' } : { matched: false, score, reason: 'MISMATCH' };
}

// ───────────────────────── Endpointing + soft-voice gain (SpeechEndpointer.kt) ─────────────────────────
class SpeechEndpointer {
  constructor({ maxMs = 10000, noSpeechMs = 7000, endSilenceMs = 900, minSpeechRms = 110, targetRms = 3000, maxGain = 6 } = {}) {
    Object.assign(this, { maxMs, noSpeechMs, endSilenceMs, minSpeechRms, targetRms, maxGain });
    this.state = 'WAITING'; this.speechMs = 0; this.peakSpeechRms = 0; this.noiseFloor = 0;
    this.elapsedMs = 0; this.loudRun = 0; this.silenceRun = 0; this.speechLevel = 0; this.gain = 1; this.preRoll = [];
  }
  process(frame) {
    if (this.state === 'DONE') return { output: [], rms: 0, speaking: false, end: 'NONE' };
    const ms = Math.floor(frame.length * 1000 / SAMPLE_RATE);
    this.elapsedMs += ms;
    const r = rms(frame);
    if (this.noiseFloor === 0) this.noiseFloor = r;
    else if (this.state === 'WAITING') this.noiseFloor = r < this.noiseFloor ? this.noiseFloor * 0.9 + r * 0.1 : this.noiseFloor * 0.985 + r * 0.015;
    const loud = r > Math.max(this.noiseFloor * 2.8, this.minSpeechRms);
    const out = [];
    if (this.state === 'WAITING') {
      this.preRoll.push(Int16Array.from(frame));
      while (this.preRoll.length > 15) this.preRoll.shift();
      this.loudRun = loud ? this.loudRun + 1 : 0;
      if (this.loudRun >= 3) {
        this.state = 'SPEECH'; this.speechLevel = r;
        this.gain = Math.min(this.maxGain, Math.max(1, this.targetRms / Math.max(this.speechLevel, 1)));
        for (const f of this.preRoll) out.push(this.applyGain(f));
        this.preRoll = []; this.speechMs += this.loudRun * ms;
      } else if (this.elapsedMs >= this.noSpeechMs) { this.state = 'DONE'; return { output: out, rms: r, speaking: false, end: 'NO_SPEECH' }; }
    } else if (this.state === 'SPEECH') {
      this.speechMs += ms;
      if (loud) {
        this.silenceRun = 0; this.speechLevel = this.speechLevel * 0.9 + r * 0.1; this.peakSpeechRms = Math.max(this.peakSpeechRms, r);
        const wanted = Math.min(this.maxGain, Math.max(1, this.targetRms / Math.max(this.speechLevel, 1)));
        this.gain = this.gain * 0.8 + wanted * 0.2;
      } else this.silenceRun += ms;
      out.push(this.applyGain(frame));
      if (this.silenceRun >= this.endSilenceMs) { this.state = 'DONE'; this.speechMs -= this.silenceRun; return { output: out, rms: r, speaking: false, end: 'ENDPOINT' }; }
    }
    if (this.elapsedMs >= this.maxMs) { const sp = this.state === 'SPEECH'; this.state = 'DONE'; return { output: out, rms: r, speaking: sp, end: this.speechMs > 0 ? 'MAX_LENGTH' : 'NO_SPEECH' }; }
    if (this.peakSpeechRms === 0 && this.state === 'SPEECH') this.peakSpeechRms = r;
    return { output: out, rms: r, speaking: this.state === 'SPEECH' && this.silenceRun === 0, end: 'NONE' };
  }
  applyGain(frame) {
    if (this.gain <= 1.01) return frame;
    const g = this.gain; const o = new Int16Array(frame.length);
    for (let i = 0; i < frame.length; i++) o[i] = Math.trunc(Math.min(32767, Math.max(-32768, frame[i] * g)));
    return o;
  }
}

// ───────────────────────── "Hey Svara" matcher (WakeMatcher.kt) ─────────────────────────
const WM = { BANDS: 26, CEPS: 13, WIN: 400, HOP: 160, NFFT: 512, NOISE_FRAMES: 20, SPEECH_SNR: 0.8, MIN_SPEECH_FRAMES: 8, MIN_THRESHOLD: 0.07, MAX_THRESHOLD: 0.14, OUTLIER_DISTANCE: 0.12, RELAXED_DISTANCE: 0.18, RELAXED_MAX_THRESHOLD: 0.155 };
const SENSITIVITY = { low: 0.8, normal: 1.0, high: 1.25 };
const WINDOW = Float64Array.from({ length: WM.WIN }, (_, i) => 0.54 - 0.46 * Math.cos(2 * Math.PI * i / (WM.WIN - 1)));
const FILTERS = (() => {
  const mel = f => 2595 * Math.log10(1 + f / 700), imel = m => 700 * (10 ** (m / 2595) - 1);
  const lo = mel(80), hi = mel(7600);
  const bins = Array.from({ length: WM.BANDS + 2 }, (_, i) => Math.floor((WM.NFFT + 1) * imel(lo + (hi - lo) * i / (WM.BANDS + 1)) / SAMPLE_RATE));
  return Array.from({ length: WM.BANDS }, (_, m) => {
    const l = bins[m], c = bins[m + 1], r = bins[m + 2];
    return Float64Array.from({ length: WM.NFFT / 2 + 1 }, (_, k) => k >= l && k < c ? (k - l) / Math.max(c - l, 1) : k >= c && k < r ? (r - k) / Math.max(r - c, 1) : 0);
  });
})();
const DCT = Array.from({ length: WM.CEPS }, (_, i) => Float64Array.from({ length: WM.BANDS }, (_, j) => Math.cos(Math.PI * i * (j + 0.5) / WM.BANDS)));

function fft(re, im) {
  const n = re.length;
  for (let i = 1, j = 0; i < n; i++) {
    let bit = n >> 1; while (j & bit) { j ^= bit; bit >>= 1; } j ^= bit;
    if (i < j) { let t = re[i]; re[i] = re[j]; re[j] = t; t = im[i]; im[i] = im[j]; im[j] = t; }
  }
  for (let len = 2; len <= n; len <<= 1) {
    const ang = -2 * Math.PI / len, wr = Math.cos(ang), wi = Math.sin(ang);
    for (let i = 0; i < n; i += len) {
      let cr = 1, ci = 0;
      for (let k = 0; k < len / 2; k++) {
        const a = i + k, b = a + len / 2;
        const tr = re[b] * cr - im[b] * ci, ti = re[b] * ci + im[b] * cr;
        re[b] = re[a] - tr; im[b] = im[a] - ti; re[a] += tr; im[a] += ti;
        const ncr = cr * wr - ci * wi; ci = cr * wi + ci * wr; cr = ncr;
      }
    }
  }
}

function melSpectrogram(pcm) {
  const len = pcm.length;
  if (len <= WM.WIN) return [];
  const x = new Float64Array(len); x[0] = pcm[0];
  for (let i = 1; i < len; i++) x[i] = pcm[i] - 0.97 * pcm[i - 1];
  const count = Math.floor((len - WM.WIN + WM.HOP - 1) / WM.HOP);
  const re = new Float64Array(WM.NFFT), im = new Float64Array(WM.NFFT), power = new Float64Array(WM.NFFT / 2 + 1);
  const out = [];
  for (let f = 0; f < count; f++) {
    const start = f * WM.HOP;
    for (let i = 0; i < WM.NFFT; i++) { re[i] = i < WM.WIN ? x[start + i] * WINDOW[i] : 0; im[i] = 0; }
    fft(re, im);
    for (let k = 0; k < power.length; k++) power[k] = re[k] * re[k] + im[k] * im[k];
    // Float32 like the Kotlin FloatArray, so both platforms store and compare the same numbers.
    out.push(Float32Array.from(FILTERS, w => { let s = 0; for (let k = 0; k < power.length; k++) if (w[k] !== 0) s += w[k] * power[k]; return s; }));
  }
  return out;
}

function prepare(input) {
  const mel = Array.isArray(input) ? input : melSpectrogram(input);
  if (mel.length < WM.NOISE_FRAMES + WM.MIN_SPEECH_FRAMES) return null;
  const noise = Float32Array.from({ length: WM.BANDS }, (_, b) => { let s = 0; for (let i = 0; i < WM.NOISE_FRAMES; i++) s += mel[i][b]; return s / WM.NOISE_FRAMES + 1e-3; });
  let first = -1, last = -1, count = 0;
  mel.forEach((row, i) => {
    let snr = 0; for (let b = 0; b < WM.BANDS; b++) snr += Math.max(0, Math.log(row[b] / noise[b]));
    if (snr / WM.BANDS > WM.SPEECH_SNR) { if (first < 0) first = i; last = i; count++; }
  });
  if (count < WM.MIN_SPEECH_FRAMES) return null;
  return { mel: mel.slice(Math.max(first - 3, 0), Math.min(last + 4, mel.length)), noise };
}

function cepstra(mel, addNoise) {
  const out = mel.map(row => {
    const log = Float64Array.from({ length: WM.BANDS }, (_, b) => Math.log(row[b] + addNoise[b] + 1e-3));
    return Float64Array.from({ length: WM.CEPS - 1 }, (_, i) => { let s = 0; const d = DCT[i + 1]; for (let b = 0; b < WM.BANDS; b++) s += d[b] * log[b]; return s; });
  });
  for (let c = 0; c < WM.CEPS - 1; c++) { let mean = 0; for (const r of out) mean += r[c]; mean /= out.length; for (const r of out) r[c] -= mean; }
  for (const r of out) { let n = 0; for (const v of r) n += v * v; n = Math.sqrt(n); if (n > 0) for (let i = 0; i < r.length; i++) r[i] /= n; }
  return out;
}

function subsequenceDtw(t, q) {
  const n = t.length, m = q.length;
  if (!n || !m) return Number.MAX_VALUE;
  const cost = (i, j) => { let s = 0; const a = t[i], b = q[j]; for (let k = 0; k < a.length; k++) s += a[k] * b[k]; return 1 - s; };
  let prevD = Float64Array.from({ length: m }, (_, j) => cost(0, j)), prevL = new Int32Array(m).fill(1);
  let curD = new Float64Array(m), curL = new Int32Array(m);
  for (let i = 1; i < n; i++) {
    for (let j = 0; j < m; j++) {
      let best = prevD[j], len = prevL[j];
      if (j > 0) {
        if (prevD[j - 1] < best) { best = prevD[j - 1]; len = prevL[j - 1]; }
        if (curD[j - 1] < best) { best = curD[j - 1]; len = curL[j - 1]; }
      }
      curD[j] = cost(i, j) + best; curL[j] = len + 1;
    }
    [prevD, curD] = [curD, prevD]; [prevL, curL] = [curL, prevL];
  }
  let result = Number.MAX_VALUE;
  for (let j = 0; j < m; j++) result = Math.min(result, prevD[j] / prevL[j]);
  return result;
}

const distance = (template, query) => subsequenceDtw(cepstra(template.mel, query.noise), cepstra(query.mel, template.noise));
const bestDistance = (templates, query) => Math.min(...templates.map(t => distance(t, query)));
const matches = (templates, query, threshold, sensitivity = 'normal') => templates.length > 0 && bestDistance(templates, query) <= threshold * (SENSITIVITY[sensitivity] ?? 1);

function calibrateWake(templates) {
  if (templates.length < 2) throw new Error('Need at least two recordings');
  const n = templates.length;
  const d = templates.map((a, i) => templates.map((b, j) => i === j ? 0 : distance(a, b)));
  const meanTo = d.map((row, i) => row.filter((_, j) => j !== i).reduce((x, y) => x + y, 0) / (n - 1));
  let worst = 0; meanTo.forEach((v, i) => { if (v > meanTo[worst]) worst = i; });
  const maxD = Math.max(...d.flat());
  return { threshold: Math.min(WM.MAX_THRESHOLD, Math.max(WM.MIN_THRESHOLD, 2 * maxD + 0.04)), maxDistance: maxD, outlierIndex: meanTo[worst] > WM.OUTLIER_DISTANCE ? worst : null };
}

/** Port of WakeMatcher.select: the most consistent `need` takes plus any take that agrees with them; relaxed on the final take. */
function selectWake(templates, need, finalTake) {
  const n = templates.length;
  if (n < need || need < 2) return null;
  const d = templates.map((a, i) => templates.map((b, j) => i === j ? 0 : distance(a, b)));
  let best = null, bestScore = Number.MAX_VALUE;
  const combos = [];
  const go = (start, acc) => { if (acc.length === need) { combos.push(acc); return; } for (let i = start; i < n; i++) go(i + 1, [...acc, i]); };
  go(0, []);
  for (const c of combos) {
    let score = 0;
    for (let a = 0; a < c.length; a++) for (let b = a + 1; b < c.length; b++) score = Math.max(score, d[c[a]][c[b]]);
    if (score < bestScore) { bestScore = score; best = c; }
  }
  if (!best) return null;
  if (bestScore <= WM.MAX_THRESHOLD) {
    const kept = [...best, ...[...Array(n).keys()].filter(k => !best.includes(k) && best.every(i => d[k][i] <= WM.MAX_THRESHOLD))].sort((x, y) => x - y);
    let maxD = 0; for (const a of kept) for (const b of kept) maxD = Math.max(maxD, d[a][b]);
    return { indices: kept, threshold: Math.min(WM.MAX_THRESHOLD, Math.max(WM.MIN_THRESHOLD, 2 * maxD + 0.04)), maxDistance: maxD, relaxed: false };
  }
  if (finalTake && bestScore <= WM.RELAXED_DISTANCE) {
    return { indices: best, threshold: Math.min(WM.RELAXED_MAX_THRESHOLD, Math.max(WM.MAX_THRESHOLD, bestScore + 0.02)), maxDistance: bestScore, relaxed: true };
  }
  return null;
}

// Same binary layout as WakeMatcher.encode (DataOutputStream: big-endian, modified-UTF8 length-prefixed language).
function encodeWake(p) {
  const lang = Buffer.from(p.language, 'utf8');
  const size = 1 + 2 + lang.length + 8 + 8 + 8 + 1 + p.templates.reduce((s, t) => s + WM.BANDS * 4 + 2 + t.mel.length * WM.BANDS * 4, 0);
  const b = Buffer.alloc(size); let o = 0;
  b.writeUInt8(1, o++); b.writeUInt16BE(lang.length, o); o += 2; lang.copy(b, o); o += lang.length;
  b.writeBigInt64BE(BigInt(p.createdAt), o); o += 8; b.writeDoubleBE(p.threshold, o); o += 8; b.writeDoubleBE(p.speakerThreshold, o); o += 8;
  b.writeUInt8(p.templates.length, o++);
  for (const t of p.templates) {
    for (const v of t.noise) { b.writeFloatBE(v, o); o += 4; }
    b.writeUInt16BE(t.mel.length, o); o += 2;
    for (const row of t.mel) for (const v of row) { b.writeFloatBE(v, o); o += 4; }
  }
  return b;
}
function decodeWake(b) {
  let o = 0;
  if (b.readUInt8(o++) !== 1) throw new Error('Unknown wake profile format');
  const ll = b.readUInt16BE(o); o += 2; const language = b.subarray(o, o + ll).toString('utf8'); o += ll;
  const createdAt = Number(b.readBigInt64BE(o)); o += 8; const threshold = b.readDoubleBE(o); o += 8; const speakerThreshold = b.readDoubleBE(o); o += 8;
  const n = b.readUInt8(o++); if (n < 1 || n > 8) throw new Error('Corrupt wake profile');
  const templates = [];
  for (let k = 0; k < n; k++) {
    const noise = new Float32Array(WM.BANDS); for (let i = 0; i < WM.BANDS; i++) { noise[i] = b.readFloatBE(o); o += 4; }
    const frames = b.readUInt16BE(o); o += 2; if (frames < WM.MIN_SPEECH_FRAMES || frames > 1000) throw new Error('Corrupt wake profile');
    const mel = []; for (let f = 0; f < frames; f++) { const row = new Float32Array(WM.BANDS); for (let i = 0; i < WM.BANDS; i++) { row[i] = b.readFloatBE(o); o += 4; } mel.push(row); }
    templates.push({ mel, noise });
  }
  return { templates, threshold, speakerThreshold, language, createdAt };
}

// ───────────────────────── Streaming segmenter (WakeSegmenter.kt) ─────────────────────────
class WakeSegmenter {
  constructor({ preRollMs = 300, maxSpeechMs = 2200, minSpeechMs = 300, endSilenceMs = 280, rescanMs = 700, minSpeechRms = 90 } = {}) {
    this.frameMs = FRAME_SAMPLES * 1000 / SAMPLE_RATE;
    Object.assign(this, { minSpeechMs, endSilenceMs, rescanMs, minSpeechRms });
    this.preFrames = Math.floor(preRollMs / this.frameMs); this.maxFrames = Math.floor(maxSpeechMs / this.frameMs);
    this.background = []; this.speech = []; this.preRoll = []; this.noiseFloor = 0; this.reset();
  }
  feed(frame) {
    if (frame.length !== FRAME_SAMPLES) throw new Error('frame must be 320 samples');
    const r = rms(frame), copy = Int16Array.from(frame);
    const loud = r > Math.max(this.noiseFloor * 2.8, this.minSpeechRms);
    if (!this.inSpeech) {
      this.noiseFloor = this.noiseFloor === 0 ? r : r < this.noiseFloor ? this.noiseFloor * 0.9 + r * 0.1 : loud ? this.noiseFloor * 0.998 + r * 0.002 : this.noiseFloor * 0.98 + r * 0.02;
      this.background.push(copy); while (this.background.length > this.preFrames + 3) this.background.shift();
      this.loudRun = loud ? this.loudRun + 1 : 0;
      if (this.loudRun >= 3 && this.background.length >= this.preFrames + 3) {
        this.inSpeech = true; this.speaking = true;
        const all = this.background;
        this.preRoll = all.slice(0, -3).slice(-this.preFrames); this.speech = all.slice(-3); this.background = [];
        this.silenceRun = 0; this.spokenFrames = 3; this.sinceScan = 0;
      }
      return null;
    }
    this.speech.push(copy); while (this.speech.length > this.maxFrames) this.speech.shift();
    this.spokenFrames++; this.sinceScan++;
    this.silenceRun = loud ? 0 : this.silenceRun + 1;
    if (this.silenceRun * this.frameMs >= this.endSilenceMs) {
      const spokenMs = (this.spokenFrames - this.silenceRun) * this.frameMs;
      const w = spokenMs >= this.minSpeechMs ? this.window() : null; this.reset(); return w;
    }
    if (this.spokenFrames * this.frameMs > 8000) { this.noiseFloor = Math.max(this.noiseFloor, r * 0.6); this.reset(); return null; }
    if (this.sinceScan * this.frameMs >= this.rescanMs && this.spokenFrames * this.frameMs >= 1000) { this.sinceScan = 0; return this.window(); }
    return null;
  }
  reset() { this.inSpeech = false; this.speaking = false; this.loudRun = 0; this.silenceRun = 0; this.spokenFrames = 0; this.sinceScan = 0; this.speech = []; this.preRoll = []; }
  window() { const parts = [...this.preRoll, ...this.speech]; const out = new Int16Array(parts.reduce((s, p) => s + p.length, 0)); let o = 0; for (const p of parts) { out.set(p, o); o += p.length; } return out; }
}

module.exports = {
  SAMPLE_RATE, FRAME_SAMPLES, rms,
  voiceprint: { ...VP, l2, cosine, centroid, weightedMean, calibrate: calibrateVoice, decide },
  SpeechEndpointer,
  wake: { ...WM, SENSITIVITY, melSpectrogram, prepare, distance, bestDistance, matches, calibrate: calibrateWake, select: selectWake, encode: encodeWake, decode: decodeWake },
  WakeSegmenter
};
