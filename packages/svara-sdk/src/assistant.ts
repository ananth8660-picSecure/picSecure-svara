import type { Access, Lang, Reply, Skill, SkillContext, SvaraEvent, SvaraSecurityOptions, SvaraUser, Utterance, VoiceEngine } from './types.js';
import { IntentRouter } from './router.js';
import { isWakeOnly, normalize } from './patterns.js';
import { SYSTEM, pick, yesNo } from './messages.js';
import { IndexedDbVaultBackend, MemoryVaultBackend, SecureVault, userKeyFor, type VaultBackend } from './vault.js';

export interface SvaraConfig {
  /** Stable id of the host app, e.g. 'picsecure' or 'pg-management'. Keeps each app's data separate on a shared device. */
  appId: string;
  /** Signed-in user, or null when signed out. Change it with setUser() on login/logout. */
  user: SvaraUser | null;
  skills: readonly Skill[];
  /** Voice input/output. Optional: without it Svara works with typed text only. */
  voice?: VoiceEngine;
  /** Default reply language. A command spoken in Telugu/Hindi is answered in that language. */
  lang?: Lang;
  security?: SvaraSecurityOptions;
  /** Typed commands in the signed-in, unlocked host app count as the user. Default true. Spoken ones always need Voice ID. */
  trustTypedInput?: boolean;
  /** Keep an encrypted, on-device activity log. Default false. */
  keepHistory?: boolean;
  /** Speak replies through the voice engine. Default true when a voice engine is present. */
  speakReplies?: boolean;
  vaultBackend?: VaultBackend;
}

export interface HistoryItem { at: number; intent: string; text?: string }

type Denial = 'voice_not_recognised' | 'locked' | 'auth_failed' | 'identity_required' | 'say_again' | 'signed_out';

interface Pending { access: Access; expires: number; lang: Lang; onYes: () => Promise<Reply> | Reply; onNo?: () => Promise<Reply> | Reply }

const DENIAL_TEXT: Record<Denial, keyof typeof SYSTEM> = {
  voice_not_recognised: 'notRecognised', locked: 'locked', auth_failed: 'authFailed',
  identity_required: 'identityRequired', say_again: 'sayAgainLonger', signed_out: 'signedOut'
};

const TE_ROMAN = new Set(['entha', 'enta', 'aindi', 'ayindi', 'enti', 'emiti', 'cheppu', 'chepu', 'cheppandi', 'chesaru', 'chesav', 'chesavu', 'ninnu', 'nuvvu', 'neeku', 'naaku', 'nenu', 'ela', 'unnav', 'unnavu', 'unnava', 'unnaru', 'emi', 'ippudu', 'eppudu', 'ekkada', 'evaru', 'andi', 'cheyi', 'cheyyi', 'kavali', 'ledu', 'undi', 'bagunnava', 'baagunnava', 'chestunnav', 'chestunnavu', 'vachha', 'vacha', 'roju', 'ivala', 'ivvala', 'tedi', 'tedhi', 'gantalu', 'samayam', 'tayaru', 'peru', 'nee', 'naa', 'avunu', 'kaadu', 'vaddu', 'sare', 'inka', 'enduku', 'ante']);
const HI_ROMAN = new Set(['kya', 'hai', 'hain', 'kitne', 'kitna', 'baje', 'kaise', 'kaisa', 'kaisi', 'batao', 'bataiye', 'bataao', 'kaun', 'kisne', 'banaya', 'tum', 'tumhe', 'tumko', 'tumhara', 'aap', 'aapko', 'aapka', 'mujhe', 'mera', 'meri', 'kab', 'kahan', 'kyun', 'kyon', 'nahi', 'nahin', 'haan', 'karo', 'raha', 'rahi', 'rahe', 'abhi', 'aaj', 'tareekh', 'tarikh', 'samay', 'waqt', 'vakt', 'ho', 'hoon', 'acha', 'accha', 'theek', 'thik', 'bhai', 'yaar', 'suno', 'sunao']);

/**
 * Language of what was said: Telugu/Hindi script, or romanised Telugu/Hindi words ("time entha aindi", "kitne baje hain").
 * The answer follows the question, whatever the app's language setting is.
 */
export function detectLang(text: string, fallback: Lang): Lang {
  if (/[ఀ-౿]/.test(text)) return 'te';
  if (/[ऀ-ॿ]/.test(text)) return 'hi';
  const words = text.toLowerCase().split(/[^a-z]+/).filter(Boolean);
  let te = 0, hi = 0;
  for (const w of words) { if (TE_ROMAN.has(w)) te++; if (HI_ROMAN.has(w)) hi++; }
  if (te > hi) return 'te';
  if (hi > te) return 'hi';
  return fallback;
}

export class SvaraAssistant {
  private readonly router: IntentRouter;
  private readonly listeners = new Set<(e: SvaraEvent) => void>();
  private readonly backend: VaultBackend;
  private readonly sec: Required<Omit<SvaraSecurityOptions, 'authenticate'>> & Pick<SvaraSecurityOptions, 'authenticate'>;
  private user: SvaraUser | null = null;
  private key: string | null = null;
  private vaultRef: SecureVault | null = null;
  private memory = new Map<string, unknown>();
  private pending: Pending | null = null;
  private failures = 0;
  private lockedUntil = 0;
  private verifiedUntil = 0;
  private generation = 0;
  private queue: Promise<unknown> = Promise.resolve();
  private ready: Promise<void>;
  private listenAbort?: AbortController;

  constructor(private readonly config: SvaraConfig) {
    if (!config.appId || !/^[a-z0-9][\w.-]{0,63}$/i.test(config.appId)) throw new Error('SvaraConfig.appId must be a short identifier');
    this.router = new IntentRouter(config.skills);
    this.backend = config.vaultBackend ?? (typeof indexedDB !== 'undefined' ? new IndexedDbVaultBackend() : new MemoryVaultBackend());
    const s = config.security ?? {};
    this.sec = {
      authenticate: s.authenticate, deviceAuthFor: s.deviceAuthFor ?? [], maxVoiceFailures: s.maxVoiceFailures ?? 5,
      lockoutMs: s.lockoutMs ?? 60_000, verifiedWindowMs: s.verifiedWindowMs ?? 120_000, confirmTimeoutMs: s.confirmTimeoutMs ?? 30_000
    };
    this.ready = this.applyUser(config.user);
  }

  /** Subscribe to state, replies and denials. Returns an unsubscribe function. */
  on(listener: (e: SvaraEvent) => void): () => void { this.listeners.add(listener); return () => this.listeners.delete(listener); }
  private emit(e: SvaraEvent) { for (const l of this.listeners) { try { l(e); } catch { /* listener errors never break the assistant */ } } }

  get currentUser(): SvaraUser | null { return this.user; }
  /** Opaque per-app, per-user key (SHA-256 based). Safe to pass to native code; the raw user id is never stored. */
  get userKey(): string | null { return this.key; }
  /** Encrypted storage for the signed-in user, for host features that want the same isolation. */
  get vault(): SecureVault | null { return this.vaultRef; }

  /**
   * Switch to another user (login) or to nobody (logout). Clears conversation memory, pending questions,
   * lockout and verification state so nothing carries over between accounts.
   */
  setUser(user: SvaraUser | null): Promise<void> {
    this.ready = this.applyUser(user);
    return this.ready;
  }

  /** Resolves once the current user's keys are derived (after construction or the latest setUser()). */
  whenReady(): Promise<void> { return this.ready; }

  private async applyUser(user: SvaraUser | null): Promise<void> {
    const gen = ++this.generation;
    this.memory = new Map();
    this.pending = null;
    this.failures = 0; this.lockedUntil = 0; this.verifiedUntil = 0;
    this.listenAbort?.abort();
    void this.config.voice?.stop().catch(() => undefined);
    if (!user) { this.user = null; this.key = null; this.vaultRef = null; return; }
    if (!user.id) throw new Error('user.id is required');
    const key = await userKeyFor(this.config.appId, user.id);
    if (gen !== this.generation) return; // a newer setUser() won
    this.user = { ...user };
    this.key = key;
    this.vaultRef = new SecureVault(this.backend, key, err => this.emit({ type: 'error', error: err }));
  }

  /** Sign out and erase this user's Svara data on this device. With forgetVoice the Voice ID profile is deleted too. */
  async signOut(options: { forgetVoice?: boolean } = {}): Promise<void> {
    await this.ready;
    const vault = this.vaultRef, key = this.key;
    await this.setUser(null);
    // Erase after the switch so nothing can write to the old vault again.
    if (vault) await vault.destroy();
    if (options.forgetVoice && key && this.config.voice) await this.config.voice.deleteVoiceProfile(key);
  }

  /** Handle a typed command. */
  ask(text: string): Promise<Reply> { return this.handle({ text, source: 'typed' }); }

  /**
   * The owner's chosen language: answers use it unless the question itself is clearly in another one (its script, or
   * romanised Telugu/Hindi words).
   */
  setLanguage(lang: Lang): void { this.lang = lang; }
  private lang?: Lang;

  /** Access level of the intent this text would run, 'public' for a bare wake phrase, or null when no skill understands it. */
  accessOf(text: string): Access | null {
    if (isWakeOnly(text)) return 'public';
    return this.router.match(text)?.intent.access ?? null;
  }

  /** Handle an utterance (typed or already transcribed with a speaker check). Calls are processed one at a time. */
  handle(utterance: Utterance): Promise<Reply> {
    const run = this.queue.then(() => this.process(utterance));
    this.queue = run.catch(() => undefined);
    return run;
  }

  /**
   * Listen once through the voice engine, answer, and speak the reply. If the reply is a yes/no question,
   * listen once more for the answer (follow-up mode) without needing the wake word again.
   */
  async listen(): Promise<Reply | null> {
    await this.ready;
    const voice = this.config.voice;
    if (!voice) throw new Error('No voice engine configured');
    let followUps = 0;
    let reply: Reply | null = null;
    do {
      this.listenAbort = new AbortController();
      const lang = this.lang ?? this.config.lang ?? 'en';
      const verify = !!this.key && voice.speakerVerification && await voice.isEnrolled(this.key).catch(() => false);
      this.emit({ type: 'state', state: 'listening' });
      let utterance: Utterance;
      try {
        utterance = await voice.listen({ lang, userKey: this.key ?? 'anonymous0000000', verifySpeaker: verify, signal: this.listenAbort.signal });
      } catch (e) {
        this.emit({ type: 'state', state: 'idle' });
        if (this.listenAbort.signal.aborted) return null;
        this.emit({ type: 'error', error: e instanceof Error ? e.message : String(e) });
        throw e;
      }
      if (!utterance.text.trim()) { this.emit({ type: 'state', state: 'idle' }); return reply; }
      reply = await this.handle({ ...utterance, source: 'voice' });
    } while (this.pending && ++followUps <= 1);
    return reply;
  }

  /** Stop listening or speaking. */
  async stop(): Promise<void> { this.listenAbort?.abort(); await this.config.voice?.stop(); this.emit({ type: 'state', state: 'idle' }); }

  async history(): Promise<HistoryItem[]> { await this.ready; return (await this.vaultRef?.get<HistoryItem[]>('history')) ?? []; }
  async clearHistory(): Promise<void> { await this.ready; await this.vaultRef?.delete('history'); }

  private async process(utterance: Utterance): Promise<Reply> {
    await this.ready;
    const gen = this.generation;
    this.emit({ type: 'heard', utterance });
    this.emit({ type: 'state', state: 'thinking' });
    const baseLang = detectLang(utterance.text, this.lang ?? this.config.lang ?? 'en');
    try {
      const normalized = normalize(utterance.text);

      if (this.pending) {
        const pending = this.pending;
        if (Date.now() > pending.expires) {
          this.pending = null;
          if (yesNo(normalized)) return await this.finish(this.sys('confirmExpired', pending.lang), gen);
        } else {
          const answer = yesNo(normalized);
          if (answer) {
            // The "yes" must come from someone allowed to run the original request.
            const denial = await this.authorize(pending.access, utterance);
            if (denial) { this.pending = null; return await this.finish(this.deny(denial, pending.lang), gen); }
            this.pending = null;
            const out = answer === 'yes' ? await pending.onYes() : pending.onNo ? await pending.onNo() : this.sys('cancelled', pending.lang);
            return await this.finish(out, gen, 'confirm');
          }
        }
      }

      if (isWakeOnly(utterance.text)) return await this.finish(this.sys('listening', baseLang), gen);
      const match = this.router.match(utterance.text);
      if (!match) {
        if (this.pending) return await this.finish(this.sys('yesOrNo', this.pending.lang), gen);
        return await this.finish(this.sys('notUnderstood', baseLang), gen);
      }
      this.pending = null; // a new request replaces an unanswered question
      // Telugu/Hindi patterns (native or romanised) answer in that language; English patterns answer in the app language.
      // Telugu/Hindi pattern → that language. English pattern, or a sound-alike match → the language the user spoke.
      const lang = match.lang !== 'en' && !match.fuzzy ? match.lang : baseLang;
      if (match.intent.access !== 'public' && !this.user) return await this.finish(this.deny('signed_out', lang), gen);
      const denial = await this.authorize(match.intent.access, utterance);
      if (denial) return await this.finish(this.deny(denial, lang), gen);

      const ctx: SkillContext = {
        slots: match.slots, lang, user: this.user ?? { id: '' }, utterance, t: pick(lang), memory: this.memory
      };
      const reply = await match.intent.run(ctx);
      if (gen !== this.generation) return this.sys('cancelled', lang); // user changed while the skill ran: drop the result
      if (!reply) return await this.finish(this.sys('notUnderstood', baseLang), gen);
      if (reply.confirm) {
        const access: Access = match.intent.access === 'public' ? 'personal' : match.intent.access;
        this.pending = { access, lang, expires: Date.now() + this.sec.confirmTimeoutMs, onYes: reply.confirm.onYes, onNo: reply.confirm.onNo };
      }
      await this.record(`${match.skill.id}.${match.intentId}`, match.intent.access, utterance.text);
      return await this.finish(reply, gen, `${match.skill.id}.${match.intentId}`);
    } catch (e) {
      this.emit({ type: 'error', error: e instanceof Error ? e.message : String(e) });
      return await this.finish(this.sys('failed', baseLang), gen);
    }
  }

  /** Returns a denial reason, or null when the utterance may run an intent with this access level. */
  private async authorize(access: Access, utterance: Utterance): Promise<Denial | null> {
    if (access === 'public') return null;
    const now = Date.now();
    const auth = this.sec.authenticate;
    let deviceVerified = false;
    const deviceAuth = async (): Promise<boolean> => {
      if (!auth) return false;
      const ok = await auth(SYSTEM.authReason[this.lang ?? this.config.lang ?? 'en']).catch(() => false);
      if (ok) { deviceVerified = true; this.verifiedUntil = Date.now() + this.sec.verifiedWindowMs; this.failures = 0; this.lockedUntil = 0; }
      return ok;
    };

    if (this.lockedUntil > now) {
      if (!(await deviceAuth())) { this.emit({ type: 'denied', reason: 'locked' }); return 'locked'; }
    }

    if (!deviceVerified && !(utterance.source === 'typed' && (this.config.trustTypedInput ?? true))) {
      const sp = utterance.speaker;
      if (sp?.checked && sp.matched) {
        this.failures = 0;
      } else if (sp?.checked && !sp.matched) {
        this.failures++;
        if (this.failures >= this.sec.maxVoiceFailures) { this.lockedUntil = now + this.sec.lockoutMs; this.failures = 0; this.emit({ type: 'denied', reason: 'locked' }); return 'locked'; }
        this.emit({ type: 'denied', reason: 'voice_not_recognised' });
        return 'voice_not_recognised';
      } else if (sp && (sp.reason === 'too_short' || sp.reason === 'too_quiet')) {
        return 'say_again';
      } else if (this.verifiedUntil <= now) {
        if (!auth) { this.emit({ type: 'denied', reason: 'identity_required' }); return 'identity_required'; }
        if (!(await deviceAuth())) { this.emit({ type: 'denied', reason: 'auth_failed' }); return 'auth_failed'; }
      }
    }

    if (this.sec.deviceAuthFor.includes(access) && !deviceVerified) {
      if (!auth) { this.emit({ type: 'denied', reason: 'identity_required' }); return 'identity_required'; }
      if (!(await deviceAuth())) { this.emit({ type: 'denied', reason: 'auth_failed' }); return 'auth_failed'; }
    }
    return null;
  }

  private sys(key: keyof typeof SYSTEM, lang: Lang): Reply { return { text: pick(lang)(SYSTEM[key]) }; }
  private deny(d: Denial, lang: Lang): Reply { return this.sys(DENIAL_TEXT[d], lang); }

  private async finish(reply: Reply, gen: number, intent?: string): Promise<Reply> {
    if (gen !== this.generation) return reply;
    this.emit({ type: 'reply', reply, intent });
    const voice = this.config.voice;
    if (voice && (this.config.speakReplies ?? true) && reply.text) {
      this.emit({ type: 'state', state: 'speaking' });
      try { await voice.speak(reply.text, detectLang(reply.text, this.lang ?? this.config.lang ?? 'en')); } catch { /* speech output is best-effort */ }
    }
    this.emit({ type: 'state', state: 'idle' });
    return reply;
  }

  /** Encrypted, on-device, opt-in. Personal and sensitive commands are logged by intent name only, never their content. */
  private async record(intent: string, access: Access, text: string) {
    if (!this.config.keepHistory || !this.vaultRef) return;
    const items = (await this.vaultRef.get<HistoryItem[]>('history')) ?? [];
    items.unshift({ at: Date.now(), intent, ...(access === 'public' ? { text: text.slice(0, 200) } : {}) });
    await this.vaultRef.set('history', items.slice(0, 100));
  }
}

/** Create an assistant. See INTEGRATION.md for the three-step setup in a host app. */
export function createSvara(config: SvaraConfig): SvaraAssistant { return new SvaraAssistant(config); }
