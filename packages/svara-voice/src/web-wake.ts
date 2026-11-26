import { wakeCore as C } from './wake-core.generated.js';
import type { WakeStatus } from './definitions.js';

/**
 * "Hey Svara" in a browser tab: the same matcher as Android and Windows (generated from desktop/voice/core.cjs), fed by
 * the browser microphone. Works while the tab is open (the browser shows its recording indicator). Templates are kept in
 * IndexedDB sealed with a non-extractable AES-GCM key per user; audio is processed in memory and never stored.
 * There is no Voice ID in a browser, so the host app confirms the owner (Svara PIN) for personal commands.
 */

// 20 ms Int16 frames at 16 kHz from any device rate (Firefox can't open a 16 kHz context on a 48 kHz microphone).
const WORKLET = `class SvaraPcm extends AudioWorkletProcessor {
  constructor() { super(); this.ratio = sampleRate / 16000; this.pos = 0; this.prev = 0; this.buf = new Int16Array(320); this.n = 0; }
  push(v) { v = Math.max(-1, Math.min(1, v)); this.buf[this.n++] = v < 0 ? v * 32768 : v * 32767;
    if (this.n === 320) { this.port.postMessage(this.buf.buffer, [this.buf.buffer]); this.buf = new Int16Array(320); this.n = 0; } }
  process(inputs) {
    const ch = inputs[0] && inputs[0][0];
    if (!ch) return true;
    if (this.ratio === 1) { for (let i = 0; i < ch.length; i++) this.push(ch[i]); return true; }
    let i = this.pos;
    while (i < ch.length) { const k = Math.floor(i), f = i - k; const a = k === 0 ? this.prev : ch[k - 1], b = ch[k]; this.push(a + (b - a) * f); i += this.ratio; }
    this.pos = i - ch.length; this.prev = ch[ch.length - 1];
    return true;
  }
}
registerProcessor('svara-web-pcm', SvaraPcm);`;

class WebMic {
  private stream?: MediaStream;
  private ctx?: AudioContext;
  private token = 0;
  async start(onFrame: (f: Int16Array) => void, onEnded: () => void): Promise<void> {
    if (this.stream) return;
    const my = ++this.token;
    const s = await navigator.mediaDevices.getUserMedia({ audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true, autoGainControl: true } });
    if (my !== this.token) { s.getTracks().forEach(t => t.stop()); return; }
    this.stream = s;
    let ctx: AudioContext;
    try { ctx = new AudioContext({ sampleRate: 16000 }); ctx.createMediaStreamSource(s); }
    catch { ctx = new AudioContext(); }
    this.ctx = ctx;
    const url = URL.createObjectURL(new Blob([WORKLET], { type: 'application/javascript' }));
    try { await ctx.audioWorklet.addModule(url); } finally { URL.revokeObjectURL(url); }
    if (my !== this.token) return;
    const node = new AudioWorkletNode(ctx, 'svara-web-pcm');
    node.port.onmessage = (e: MessageEvent<ArrayBuffer>) => onFrame(new Int16Array(e.data));
    const mute = ctx.createGain(); mute.gain.value = 0;
    ctx.createMediaStreamSource(s).connect(node).connect(mute).connect(ctx.destination);
    s.getAudioTracks()[0]?.addEventListener('ended', () => { this.stop(); onEnded(); });
    if (ctx.state === 'suspended') await ctx.resume().catch(() => undefined);
    // After a page reload some browsers keep audio paused until the first tap or key press: resume on that.
    if (ctx.state !== 'running') {
      const wake = () => { void ctx.resume().catch(() => undefined); for (const e of ['pointerdown', 'keydown', 'touchstart']) removeEventListener(e, wake, true); };
      for (const e of ['pointerdown', 'keydown', 'touchstart']) addEventListener(e, wake, true);
    }
  }
  stop() {
    this.token++;
    this.stream?.getTracks().forEach(t => t.stop());
    void this.ctx?.close().catch(() => undefined);
    this.stream = undefined; this.ctx = undefined;
  }
  get active() { return !!this.stream; }
}

interface Template { mel: Float32Array[]; noise: Float32Array }
interface Profile { templates: Template[]; threshold: number; language: string; createdAt: number }

/** Sealed per-user storage: IndexedDB holds a non-extractable AES-GCM key and the encrypted profile. */
class SealedStore {
  private db?: Promise<IDBDatabase>;
  private open(): Promise<IDBDatabase> {
    return this.db ??= new Promise((resolve, reject) => {
      const r = indexedDB.open('svara-voice-web', 1);
      r.onupgradeneeded = () => { r.result.createObjectStore('keys'); r.result.createObjectStore('data'); };
      r.onsuccess = () => resolve(r.result); r.onerror = () => reject(r.error);
    });
  }
  private async tx<T>(store: string, mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
    const db = await this.open();
    return new Promise((resolve, reject) => { const r = fn(db.transaction(store, mode).objectStore(store)); r.onsuccess = () => resolve(r.result); r.onerror = () => reject(r.error); });
  }
  private async key(userKey: string): Promise<CryptoKey> {
    const k = await this.tx<CryptoKey | undefined>('keys', 'readonly', s => s.get(userKey));
    if (k) return k;
    const fresh = await crypto.subtle.generateKey({ name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
    await this.tx('keys', 'readwrite', s => s.put(fresh, userKey));
    return fresh;
  }
  private aad(userKey: string) { return new TextEncoder().encode('svara.wake.v1:' + userKey); }
  async save(userKey: string, p: Profile) {
    const plain = new TextEncoder().encode(JSON.stringify({ ...p, templates: p.templates.map(t => ({ noise: [...t.noise], mel: t.mel.map(r => [...r]) })) }));
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const ct = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv, additionalData: this.aad(userKey) }, await this.key(userKey), plain));
    await this.tx('data', 'readwrite', s => s.put({ iv, ct }, 'wake:' + userKey));
  }
  async load(userKey: string): Promise<Profile | null> {
    const rec = await this.tx<{ iv: Uint8Array; ct: Uint8Array } | undefined>('data', 'readonly', s => s.get('wake:' + userKey)).catch(() => undefined);
    if (!rec) return null;
    try {
      const plain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: rec.iv as BufferSource, additionalData: this.aad(userKey) }, await this.key(userKey), rec.ct as BufferSource);
      const j = JSON.parse(new TextDecoder().decode(plain));
      return { ...j, templates: j.templates.map((t: { noise: number[]; mel: number[][] }) => ({ noise: Float32Array.from(t.noise), mel: t.mel.map(r => Float32Array.from(r)) })) };
    } catch { return null; }
  }
  async has(userKey: string) { return !!(await this.tx('data', 'readonly', s => s.count('wake:' + userKey)).catch(() => 0)); }
  async delete(userKey: string) { await this.tx('data', 'readwrite', s => s.delete('wake:' + userKey)).catch(() => undefined); }
}

const USER_KEY = /^[0-9a-f]{16,64}$/;
const WAKE_SAMPLES = 3, MAX_WAKE_TAKES = 6;
type Sensitivity = 'low' | 'normal' | 'high';
const err = (code: string, message: string) => Object.assign(new Error(message), { code });

export class WebWake {
  private mic = new WebMic();
  private store = new SealedStore();
  private enrollment: { userKey: string; language: string; templates: Template[] } | null = null;
  private capture: ((f: Int16Array) => void) | null = null;
  private live: { userKey: string; profile: Profile; sensitivity: Sensitivity; seg: InstanceType<typeof C.WakeSegmenter>; quietUntil: number } | null = null;
  private error = '';

  constructor(private readonly emit: (event: string, data: object) => void) {}

  static supported(): boolean {
    return typeof navigator !== 'undefined' && !!navigator.mediaDevices?.getUserMedia && typeof AudioWorkletNode !== 'undefined' && typeof indexedDB !== 'undefined' && !!globalThis.crypto?.subtle;
  }

  private check(userKey: unknown): string {
    if (typeof userKey !== 'string' || !USER_KEY.test(userKey)) throw err('INVALID_USER_KEY', 'Invalid user key');
    return userKey;
  }

  /** One microphone for both setup takes and live listening. */
  private async ensureMic() {
    try { await this.mic.start(f => this.onFrame(f), () => { this.error = 'MIC_DISCONNECTED'; this.live = null; this.emitStatus(); }); }
    catch (e) { throw err((e as Error)?.name === 'NotAllowedError' ? 'MICROPHONE_DENIED' : 'MIC_UNAVAILABLE', 'Microphone unavailable'); }
  }
  private releaseMic() { if (!this.live && !this.capture) this.mic.stop(); }

  private level = 0;
  private onFrame(f: Int16Array) {
    if (this.capture) {
      let s = 0; for (let i = 0; i < f.length; i++) s += f[i] * f[i];
      const lvl = Math.min(1, Math.sqrt(s / f.length) / 6000);
      if (Math.abs(lvl - this.level) > 0.04) { this.level = lvl; this.emit('level', { level: lvl }); }
      this.capture(f); return;
    }
    const l = this.live; if (!l) return;
    const w = l.seg.feed(f);
    if (!w || Date.now() < l.quietUntil) return;
    const q = C.prepare(w); if (!q) return;
    const hit = C.matches(l.profile.templates, q, l.profile.threshold, l.sensitivity);
    // Lets the page show "heard you, but that wasn't your Hey Svara" — proof the microphone works.
    this.emit('wakeHeard', { matched: hit });
    if (hit) {
      l.quietUntil = Date.now() + 4000; // the app's spoken "Yes?" must not wake it again
      l.seg.reset();
      this.emit('wake', { source: 'live' });
    }
  }

  /** One phrase: speech framed by background, or [] after 6 s of nothing. */
  private phrase(): Promise<Int16Array> {
    return new Promise(resolve => {
      const seg = new C.WakeSegmenter({ rescanMs: 1e9 });
      const timer = setTimeout(() => { this.capture = null; this.releaseMic(); resolve(new Int16Array(0)); }, 6000);
      this.capture = f => { const w = seg.feed(f); if (w) { clearTimeout(timer); this.capture = null; this.releaseMic(); resolve(w); } };
    });
  }

  async status(userKey?: string): Promise<WakeStatus> {
    const setUp = userKey && USER_KEY.test(userKey) ? await this.store.has(userKey) : false;
    const running = !!this.live && this.live.userKey === userKey;
    return { supported: WebWake.supported(), setUp, enabled: running, running, status: running ? 'listening' : this.error ? 'error' : 'stopped', error: this.error,
      openOverApps: false, batteryUnrestricted: true, notifications: false, platform: 'web' } as WakeStatus;
  }
  private emitStatus() { void this.status(this.live?.userKey).then(s => this.emit('wakeStatus', s)); }

  async startEnrollment(o: { userKey?: string; language?: string }) {
    const userKey = this.check(o?.userKey);
    this.enrollment = { userKey, language: String(o?.language ?? 'en'), templates: [] };
    return { required: WAKE_SAMPLES, collected: 0 };
  }
  async recordSample() {
    const s = this.enrollment; if (!s) throw err('NO_ENROLLMENT', 'Call startWakeEnrollment first');
    const reply = (reason?: string) => ({ accepted: !reason, collected: s.templates.length, required: WAKE_SAMPLES, ...(reason ? { reason } : {}) });
    await this.ensureMic();
    const w = await this.phrase();
    this.emit('level', { level: 0 });
    if (this.enrollment !== s) return reply('cancelled');
    const t = w.length ? C.prepare(w) as Template | null : null;
    if (!t) return reply('no_speech');
    if (t.mel.length < 35) return reply('too_short');
    if (t.mel.length > 220) return reply('too_long');
    if (s.templates.length < MAX_WAKE_TAKES) s.templates.push(t);
    return reply();
  }
  async finishEnrollment() {
    const s = this.enrollment; if (!s) throw err('NO_ENROLLMENT', 'Call startWakeEnrollment first');
    if (s.templates.length < WAKE_SAMPLES) return { enrolled: false, reason: 'more_samples', collected: s.templates.length, required: WAKE_SAMPLES };
    const pick = C.select(s.templates, WAKE_SAMPLES, s.templates.length >= MAX_WAKE_TAKES);
    if (!pick) {
      const restart = s.templates.length >= MAX_WAKE_TAKES;
      if (restart) s.templates = [];
      return { enrolled: false, reason: restart ? 'restart' : 'one_more', collected: s.templates.length, required: restart ? WAKE_SAMPLES : s.templates.length + 1 };
    }
    await this.store.save(s.userKey, { templates: pick.indices.map((i: number) => s.templates[i]), threshold: pick.threshold, language: s.language, createdAt: Date.now() });
    this.enrollment = null;
    if (this.live?.userKey === s.userKey) this.live.profile = (await this.store.load(s.userKey)) ?? this.live.profile;
    return { enrolled: true, quality: Math.round(Math.min(1, Math.max(0, 1 - pick.maxDistance / C.WM.RELAXED_DISTANCE)) * 1000) / 1000, relaxed: pick.relaxed };
  }
  cancelEnrollment() { this.enrollment = null; this.capture = null; this.releaseMic(); }

  async start(o: { userKey?: string; sensitivity?: Sensitivity }) {
    const userKey = this.check(o?.userKey);
    const profile = await this.store.load(userKey);
    if (!profile) throw err('NOT_SET_UP', 'Set up “Hey Svara” first');
    const sensitivity: Sensitivity = o?.sensitivity === 'low' || o?.sensitivity === 'high' ? o.sensitivity : 'normal';
    this.error = '';
    this.live = { userKey, profile, sensitivity, seg: new C.WakeSegmenter(), quietUntil: 0 };
    try { await this.ensureMic(); } catch (e) { this.live = null; this.error = (e as { code?: string }).code ?? 'MIC_UNAVAILABLE'; this.emitStatus(); throw e; }
    const s = await this.status(userKey); this.emit('wakeStatus', s); return s;
  }
  async stop(o: { userKey?: string }) {
    this.live = null; this.releaseMic();
    const s = await this.status(o?.userKey); this.emit('wakeStatus', s); return s;
  }
  async delete(o: { userKey?: string }) {
    const userKey = this.check(o?.userKey);
    if (this.live?.userKey === userKey) { this.live = null; this.releaseMic(); }
    const had = await this.store.has(userKey);
    await this.store.delete(userKey);
    return { deleted: had };
  }
}
