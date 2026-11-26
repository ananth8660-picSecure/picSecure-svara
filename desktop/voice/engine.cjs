'use strict';
// Desktop voice engine: the same behaviour and results as the Android plugin (SvaraVoicePlugin + SvaraWakeService),
// fed with 20 ms frames of 16 kHz PCM from the capture window. Runs in a worker thread so the UI stays smooth.
const fs = require('node:fs');
const path = require('node:path');
const C = require('./core.cjs');
const V = require('./vosk.cjs');
const { VoiceStore, USER_KEY } = require('./store.cjs');

const LANGS = new Set(['en', 'te', 'hi']);
const REQUIRED_SAMPLES = 5, MAX_SAMPLES = 8, MIN_VERIFY_FRAMES = 100, MIN_ENROLL_FRAMES = 150, WAKE_SAMPLES = 3, MAX_WAKE_TAKES = 6;
const MIN_SPEAKER_FRAMES = 60, WAKE_COOLDOWN_MS = 3000, RESUME_AFTER_WAKE_MS = 8000;
const round = v => Math.round(v * 1000) / 1000;
const err = code => Object.assign(new Error(code), { code });

class VoiceEngine {
  /**
   * @param {{modelsDir:string, nativeDir:string, dataDir:string, masterKey:Buffer, emit:(event:string,data:object)=>void,
   *          setCapture:(on:boolean)=>void, now?:()=>number}} o
   */
  constructor(o) {
    this.o = o; this.now = o.now ?? (() => Date.now());
    this.store = new VoiceStore(path.join(o.dataDir, 'voice'), o.masterKey);
    this.configFile = path.join(o.dataDir, 'wake-config.json');
    this.models = new Map(); this.leases = new Map(); this.lastUsed = null; this.spk = undefined;
    this.consumer = null; this.generation = 0; this.capturing = false;
    this.enrollment = null; this.wakeEnrollment = null;
    this.wake = null; // { config, profile, voiceprint, segmenter, lastWake, resumeAt }
    this.wakeStatus = 'stopped'; this.wakeError = ''; this.lockPaused = false;
  }

  // ───────── models (leased, shared by listening and wake) ─────────
  api() { return V.load(this.o.nativeDir); }
  hasLanguage(code) { return LANGS.has(code) && fs.existsSync(path.join(this.o.modelsDir, code, 'am', 'final.mdl')); }
  hasSpeakerModel() { return fs.existsSync(path.join(this.o.modelsDir, 'spk', 'final.ext.raw')); }
  acquire(code) {
    if (!this.hasLanguage(code)) throw err('LANGUAGE_MODEL_MISSING');
    let m = this.models.get(code);
    if (!m) { m = new V.Model(this.api(), path.join(this.o.modelsDir, code)); this.models.set(code, m); }
    this.leases.set(code, (this.leases.get(code) ?? 0) + 1); this.lastUsed = code; this.closeIdle();
    return m;
  }
  release(code) { this.leases.set(code, Math.max(0, (this.leases.get(code) ?? 1) - 1)); this.closeIdle(); }
  closeIdle() { for (const [code, m] of this.models) if (!(this.leases.get(code) > 0) && code !== this.lastUsed) { m.free(); this.models.delete(code); } }
  speakerModel() {
    if (this.spk === undefined) this.spk = this.hasSpeakerModel() ? new V.SpkModel(this.api(), path.join(this.o.modelsDir, 'spk')) : null;
    return this.spk;
  }

  // ───────── audio ─────────
  updateCapture() {
    const want = !!this.consumer || (!!this.wake && !this.lockPaused);
    if (want !== this.capturing) { this.capturing = want; this.o.setCapture(want); }
  }
  /** One 20 ms frame (Int16Array of 320 samples) from the microphone. */
  frame(f) {
    if (this.consumer) { this.consumer(f); return; }
    if (this.wake && !this.lockPaused) this.wakeFrame(f);
  }
  /** The capture window could not open the microphone. */
  captureFailed(code) {
    const c = this.consumer; this.consumer = null;
    if (c?.fail) c.fail(err(code || 'MIC_UNAVAILABLE'));
    if (this.wake) this.setWakeStatus('error', code || 'MIC_UNAVAILABLE');
    this.updateCapture();
  }
  emitLevel(level, speaking) { this.o.emit('level', { level: Math.min(1, Math.max(0, level)), speaking }); }

  /** Runs a session that consumes frames until it resolves; only one at a time (like the plugin's generation token). */
  session(start) {
    this.cancelSession();
    const token = ++this.generation;
    return new Promise((resolve, reject) => {
      const done = v => { if (this.consumer && this.consumer.token === token) { this.consumer = null; this.emitLevel(0, false); this.updateCapture(); } resolve(v); };
      const consumer = start(done, e => { this.consumer = null; this.updateCapture(); reject(e); });
      consumer.token = token;
      consumer.cancel = () => done(null);
      consumer.fail = e => { this.emitLevel(0, false); reject(e); };
      this.consumer = consumer;
      if (this.wake) this.setWakeStatus('paused_app');
      this.updateCapture();
    });
  }
  cancelSession() { const c = this.consumer; if (c) { this.consumer = null; c.cancel(); } this.updateCapture(); }

  /** Endpointed capture into Vosk (with the speaker model when asked): the plugin's captureInner. */
  capture(language, withSpeaker, maxMs, also = []) {
    const model = this.acquire(language);
    const spk = withSpeaker ? this.speakerModel() : null;
    const rec = new V.Recognizer(this.api(), model, spk);
    // Same audio in the other languages (no speaker model), so the owner can ask in any of them.
    const extra = [];
    for (const l of also) { try { extra.push({ l, r: new V.Recognizer(this.api(), this.acquire(l), null), t: [], c: { sum: 0, n: 0 } }); } catch { this.release(l); } }
    const conf = (o, acc) => { for (const w of Array.isArray(o.result) ? o.result : []) { acc.sum += Number(w.conf) || 0; acc.n++; } };
    const mean = acc => acc.n ? acc.sum / acc.n : 0;
    const mainConf = { sum: 0, n: 0 };
    const cleanup = () => { rec.free(); this.release(language); for (const x of extra) { x.r.free(); this.release(x.l); } };
    return this.session(done => {
      // A pause of up to 1.5 s between words is still the same sentence (slow or careful speakers).
      const ep = new C.SpeechEndpointer({ maxMs, endSilenceMs: 1500, minSpeechRms: 80 });
      const texts = [], vectors = [];
      const collect = o => { conf(o, mainConf); if (o.text?.trim()) texts.push(o.text.trim()); if (Array.isArray(o.spk) && o.spk.length && o.spk_frames > 0) vectors.push([Float32Array.from(o.spk), o.spk_frames]); };
      let lastLevel = 0, lastPartial = 0;
      return Object.assign(f => {
        const step = ep.process(f);
        for (const out of step.output) {
          if (rec.accept(out)) collect(rec.result());
          for (const x of extra) if (x.r.accept(out)) { const o = x.r.result(); conf(o, x.c); if (o.text?.trim()) x.t.push(o.text.trim()); }
        }
        const t = this.now();
        if (t - lastLevel >= 66) { lastLevel = t; this.emitLevel(step.rms / 4000, step.speaking); }
        if (ep.state === 'SPEECH' && t - lastPartial >= 300) { lastPartial = t; const p = rec.partial(); if (p.trim()) this.o.emit('partial', { text: [...texts, p].join(' ') }); }
        if (step.end !== 'NONE') {
          collect(rec.final());
          for (const x of extra) { const o = x.r.final(); conf(o, x.c); if (o.text?.trim()) x.t.push(o.text.trim()); }
          done({ alternatives: extra.map(x => ({ language: x.l, text: x.t.join(' ').trim(), confidence: mean(x.c) })).filter(a => a.text), text: texts.join(' ').trim(), confidence: mean(mainConf), vector: C.voiceprint.weightedMean(vectors), frames: vectors.reduce((s, [, n]) => s + n, 0), speechMs: ep.speechMs });
        }
      }, {});
    }).finally(cleanup);
  }

  // ───────── plugin API ─────────
  checkUser(userKey) { if (typeof userKey !== 'string' || !USER_KEY.test(userKey)) throw err('INVALID_USER_KEY'); return userKey; }
  checkLang(language) { if (!LANGS.has(language)) throw err('UNSUPPORTED_LANGUAGE'); return language; }

  getStatus({ language = 'en', userKey } = {}) {
    return { platform: 'desktop', languageModel: this.hasLanguage(language), speakerModel: this.hasSpeakerModel(),
      enrolled: !!(userKey && USER_KEY.test(userKey) && this.store.has(userKey, 'vp')), noiseSuppressor: true, automaticGainControl: true, echoCanceler: true, microphone: 'granted' };
  }
  isEnrolled({ userKey }) { return { enrolled: !!this.store.loadVoice(this.checkUser(userKey)) }; }
  deleteVoiceProfile({ userKey }) {
    this.checkUser(userKey);
    if (this.enrollment?.userKey === userKey) this.enrollment = null;
    if (this.wakeEnrollment?.userKey === userKey) this.wakeEnrollment = null;
    if (this.readConfig()?.userKey === userKey) this.stopWake();
    return { deleted: this.store.deleteUser(userKey) };
  }

  async listen({ language, userKey, verifySpeaker = false, maxSeconds = 10, alsoLanguages = [] } = {}) {
    this.checkLang(language);
    if (verifySpeaker) this.checkUser(userKey);
    const maxMs = Math.min(30, Math.max(2, maxSeconds | 0 || 10)) * 1000;
    const profile = verifySpeaker ? this.store.loadVoice(userKey) : null;
    const spkAvailable = this.hasSpeakerModel();
    const also = (Array.isArray(alsoLanguages) ? alsoLanguages : []).filter(l => LANGS.has(l) && l !== language && this.hasLanguage(l)).filter((l, i, a) => a.indexOf(l) === i).slice(0, 2);
    const outcome = await this.capture(language, !!profile && spkAvailable, maxMs, also);
    if (!outcome) return { text: '', cancelled: true };
    let speaker;
    if (!verifySpeaker) speaker = { checked: false, matched: false, reason: 'unsupported' };
    else if (!profile) speaker = { checked: false, matched: false, reason: 'not_enrolled' };
    else if (!spkAvailable) speaker = { checked: false, matched: false, reason: 'no_speaker_model' };
    else if (!outcome.vector) speaker = { checked: false, matched: false, reason: outcome.speechMs === 0 ? 'too_quiet' : 'too_short' };
    else {
      const d = C.voiceprint.decide(profile.centroid, outcome.vector, outcome.frames, profile.threshold, MIN_VERIFY_FRAMES);
      speaker = d.reason === 'TOO_SHORT' ? { checked: false, matched: false, reason: 'too_short' }
        : d.reason === 'MATCH' ? { checked: true, matched: true, score: round(d.score) }
        : { checked: true, matched: false, score: round(d.score), reason: 'mismatch' };
    }
    return { text: outcome.text, confidence: outcome.confidence ?? 0, speechMs: outcome.speechMs, speaker, alternatives: outcome.alternatives ?? [] };
  }
  stop() { this.cancelSession(); return {}; }

  startEnrollment({ userKey, language }) {
    this.checkUser(userKey); this.checkLang(language);
    if (!this.hasSpeakerModel()) throw err('SPEAKER_MODEL_MISSING');
    this.enrollment = { userKey, language, samples: [] };
    return { required: REQUIRED_SAMPLES, collected: 0 };
  }
  async recordEnrollmentSample() {
    const s = this.enrollment; if (!s) throw err('NO_ENROLLMENT');
    const o = await this.capture(s.language, true, 8000);
    if (!o || this.enrollment !== s) return { accepted: false, reason: 'cancelled', collected: s.samples.length, required: REQUIRED_SAMPLES };
    const reason = o.speechMs === 0 ? 'no_speech' : (!o.vector || o.frames < MIN_ENROLL_FRAMES) ? 'too_short' : null;
    if (!reason && s.samples.length < MAX_SAMPLES) s.samples.push(o.vector);
    return { accepted: !reason, collected: s.samples.length, required: REQUIRED_SAMPLES, text: o.text, ...(reason ? { reason } : {}) };
  }
  finishEnrollment() {
    const s = this.enrollment; if (!s) throw err('NO_ENROLLMENT');
    if (s.samples.length < REQUIRED_SAMPLES) return { enrolled: false, reason: 'more_samples', collected: s.samples.length, required: REQUIRED_SAMPLES };
    const cal = C.voiceprint.calibrate(s.samples);
    if (cal.outlierIndex !== null) { s.samples.splice(cal.outlierIndex, 1); return { enrolled: false, reason: 'inconsistent', collected: s.samples.length, required: REQUIRED_SAMPLES }; }
    this.store.saveVoice(s.userKey, { centroid: C.voiceprint.centroid(s.samples), threshold: cal.threshold, quality: cal.quality, samples: s.samples.length, createdAt: this.now() });
    this.enrollment = null;
    return { enrolled: true, quality: round(cal.quality) };
  }
  cancelEnrollment() { this.enrollment = null; this.cancelSession(); return {}; }

  // ───────── "Hey Svara" setup ─────────
  startWakeEnrollment({ userKey, language }) {
    this.checkUser(userKey); this.checkLang(language);
    this.wakeEnrollment = { userKey, language, templates: [], speaker: [] };
    return { required: WAKE_SAMPLES, collected: 0 };
  }
  /** One utterance through the same segmenter the background listener uses. */
  captureWakePhrase() {
    return this.session(done => {
      const seg = new C.WakeSegmenter({ maxSpeechMs: 2600, rescanMs: Number.MAX_SAFE_INTEGER });
      const started = this.now(); let lastLevel = 0;
      return f => {
        const w = seg.feed(f);
        if (w) { done(w); return; }
        const t = this.now();
        if (t - lastLevel >= 66) { lastLevel = t; this.emitLevel(C.rms(f) / 4000, seg.speaking); }
        if ((!seg.speaking && t - started > 6000) || t - started > 10000) done(new Int16Array(0));
      };
    });
  }
  speakerVector(language, pcm) {
    const spk = this.speakerModel(); if (!spk) return null;
    const model = this.acquire(language);
    const rec = new V.Recognizer(this.api(), model, spk);
    try {
      const vectors = [];
      const collect = o => { if (Array.isArray(o.spk) && o.spk.length && o.spk_frames > 0) vectors.push([Float32Array.from(o.spk), o.spk_frames]); };
      for (let i = 0; i < pcm.length; i += 320) if (rec.accept(pcm.subarray(i, Math.min(i + 320, pcm.length)))) collect(rec.result());
      collect(rec.final());
      const v = C.voiceprint.weightedMean(vectors);
      return v ? { vector: v, frames: vectors.reduce((s, [, n]) => s + n, 0) } : null;
    } finally { rec.free(); this.release(language); }
  }
  async recordWakeSample() {
    const s = this.wakeEnrollment; if (!s) throw err('NO_ENROLLMENT');
    const w = await this.captureWakePhrase();
    const reply = reason => ({ accepted: !reason, collected: s.templates.length, required: WAKE_SAMPLES, ...(reason ? { reason } : {}) });
    if (!w || this.wakeEnrollment !== s) return reply('cancelled');
    const t = w.length ? C.wake.prepare(w) : null;
    if (!t) return reply('no_speech');
    if (t.mel.length < 35) return reply('too_short');
    if (t.mel.length > 220) return reply('too_long');
    const spk = this.store.has(s.userKey, 'vp') ? this.speakerVector(s.language, w) : null;
    if (s.templates.length < MAX_WAKE_TAKES) { s.templates.push(t); s.speaker.push(spk && spk.frames >= MIN_SPEAKER_FRAMES ? spk.vector : null); }
    return reply(null);
  }
  finishWakeEnrollment() {
    const s = this.wakeEnrollment; if (!s) throw err('NO_ENROLLMENT');
    if (s.templates.length < WAKE_SAMPLES) return { enrolled: false, reason: 'more_samples', collected: s.templates.length, required: WAKE_SAMPLES };
    // Keep the takes that agree; an odd take just means "say it once more", never a failed setup.
    const pick = C.wake.select(s.templates, WAKE_SAMPLES, s.templates.length >= MAX_WAKE_TAKES);
    if (!pick) {
      const restart = s.templates.length >= MAX_WAKE_TAKES;
      if (restart) { s.templates = []; s.speaker = []; }
      return { enrolled: false, reason: restart ? 'restart' : 'one_more', collected: s.templates.length, required: restart ? WAKE_SAMPLES : s.templates.length + 1 };
    }
    const vp = this.store.loadVoice(s.userKey);
    const sims = vp ? pick.indices.map(i => s.speaker[i]).filter(Boolean).map(v => C.voiceprint.cosine(vp.centroid, v)) : [];
    const spkThreshold = vp && sims.length ? Math.min(vp.threshold, Math.max(0.25, Math.min(...sims) - 0.05)) : (vp?.threshold ?? 0);
    this.store.save(s.userKey, 'wake', C.wake.encode({ templates: pick.indices.map(i => s.templates[i]), threshold: pick.threshold, speakerThreshold: spkThreshold, language: s.language, createdAt: this.now() }));
    this.wakeEnrollment = null;
    return { enrolled: true, quality: round(Math.min(1, Math.max(0, 1 - pick.maxDistance / C.wake.RELAXED_DISTANCE))), relaxed: pick.relaxed };
  }
  cancelWakeEnrollment() { this.wakeEnrollment = null; this.cancelSession(); return {}; }
  deleteWakeProfile({ userKey }) {
    this.checkUser(userKey);
    if (this.readConfig()?.userKey === userKey) this.stopWake();
    return { deleted: this.store.delete(userKey, 'wake') };
  }

  // ───────── "Hey Svara" listening ─────────
  readConfig() { try { const c = JSON.parse(fs.readFileSync(this.configFile, 'utf8')); return c && c.enabled && USER_KEY.test(c.userKey) ? c : null; } catch { return null; } }
  writeConfig(c) { fs.writeFileSync(this.configFile, JSON.stringify(c ? { enabled: true, ...c } : { enabled: false })); }
  setWakeStatus(status, error = '') {
    if (status === this.wakeStatus && error === this.wakeError) return;
    this.wakeStatus = status; this.wakeError = error; this.o.emit('wakeStatus', { status, error });
  }

  startWake({ userKey, language, sensitivity = 'normal', requireVoiceId = true }) {
    this.checkUser(userKey); this.checkLang(language);
    const b = this.store.load(userKey, 'wake');
    if (!b) throw err('WAKE_NOT_SET_UP');
    const profile = C.wake.decode(b);
    const config = { userKey, language, sensitivity: ['low', 'normal', 'high'].includes(sensitivity) ? sensitivity : 'normal', requireVoiceId: requireVoiceId !== false };
    this.writeConfig(config);
    this.wake = { config, profile, voiceprint: config.requireVoiceId ? this.store.loadVoice(userKey) : null, segmenter: new C.WakeSegmenter(), lastWake: 0, resumeAt: 0 };
    this.setWakeStatus(this.consumer ? 'paused_app' : this.lockPaused ? 'paused_locked' : 'listening');
    this.updateCapture();
    return this.getWakeStatus({ userKey });
  }
  /** Turns listening back on at startup if the user left it on (desktop has no background-start restriction). */
  resumeWake() { const c = this.readConfig(); if (c && this.store.has(c.userKey, 'wake')) { try { this.startWake(c); return true; } catch { return false; } } return false; }
  stopWake() {
    this.writeConfig(null); this.wake = null; this.setWakeStatus('stopped'); this.updateCapture();
    return this.getWakeStatus({});
  }
  /** Locked screen or sleep: stop listening until the user is back. */
  setLocked(locked) {
    this.lockPaused = !!locked;
    if (this.wake) { this.wake.segmenter.reset(); this.setWakeStatus(locked ? 'paused_locked' : this.consumer ? 'paused_app' : 'listening'); }
    this.updateCapture();
  }
  getWakeStatus({ userKey } = {}) {
    const cfg = this.readConfig();
    return { supported: true, platform: 'desktop', setUp: !!(userKey && USER_KEY.test(userKey) && this.store.has(userKey, 'wake')),
      enabled: !!cfg && (!userKey || cfg.userKey === userKey), running: !!this.wake, status: this.wakeStatus, error: this.wakeError,
      openOverApps: true, batteryUnrestricted: true, notifications: true, language: cfg?.language ?? 'en' };
  }
  wakeFrame(f) {
    const w = this.wake;
    const t = this.now();
    if (t < w.resumeAt) { w.segmenter.reset(); return; }
    if (this.wakeStatus !== 'listening') this.setWakeStatus('listening');
    const win = w.segmenter.feed(f);
    if (!win || t - w.lastWake < WAKE_COOLDOWN_MS) return;
    const q = C.wake.prepare(win);
    if (!q || !C.wake.matches(w.profile.templates, q, w.profile.threshold, w.config.sensitivity)) return;
    if (w.voiceprint) {
      let v = null; try { v = this.speakerVector(w.config.language, win); } catch { v = null; }
      // Too short for the speaker model: the phrase templates are personal and the next command is Voice ID-checked.
      if (v && v.frames >= MIN_SPEAKER_FRAMES && C.voiceprint.cosine(w.voiceprint.centroid, v.vector) < w.profile.speakerThreshold) return;
    }
    w.lastWake = t; w.resumeAt = t + RESUME_AFTER_WAKE_MS; w.segmenter.reset();
    this.setWakeStatus('paused_app');
    this.o.emit('wake', { source: 'service' });
  }

  dispose() { this.cancelSession(); this.wake = null; for (const m of this.models.values()) m.free(); this.models.clear(); this.spk?.free(); this.spk = undefined; }
}

module.exports = { VoiceEngine };
