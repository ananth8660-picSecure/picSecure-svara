import { Injectable, inject, signal } from '@angular/core';
import { SvaraCoreService } from './svara-core.service';

/** Stored (inside the encrypted per-user vault): only a salted PBKDF2 hash, never the PIN. */
interface PinRecord { v: 1; salt: string; hash: string; iterations: number; failures: number; lockedUntil: number }

/** verify/new/confirm: numeric Svara PIN. pass*: free-text backup passphrase (same sheet). */
export type PinMode = 'verify' | 'new' | 'confirm' | 'passNew' | 'passConfirm' | 'passEnter';
export interface PinPrompt { mode: PinMode; reason: string; error: string; resolve: (pin: string | null) => void }
export type PinResult = { ok: true } | { ok: false; lockedMs: number; left: number };

const KEY = 'app-pin';
const ITERATIONS = 310_000;
const MAX_FAILURES = 5;
const LOCK_MS = 5 * 60_000;

const b64 = (b: Uint8Array) => btoa(String.fromCharCode(...b));
const unb64 = (s: string) => Uint8Array.from(atob(s), c => c.charCodeAt(0));

async function derive(pin: string, salt: Uint8Array, iterations: number): Promise<Uint8Array> {
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(pin), 'PBKDF2', false, ['deriveBits']);
  return new Uint8Array(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: salt as BufferSource, iterations }, key, 256));
}

function sameBytes(a: Uint8Array, b: Uint8Array): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a[i] ^ b[i];
  return diff === 0;
}

/** 4–8 digits, not all the same digit and not a straight run (1234, 9876). */
export function pinProblem(pin: string): 'format' | 'weak' | null {
  if (!/^\d{4,8}$/.test(pin)) return 'format';
  if (/^(\d)\1+$/.test(pin)) return 'weak';
  const d = [...pin].map(Number);
  const step = d[1] - d[0];
  if (Math.abs(step) === 1 && d.every((x, i) => i === 0 || x - d[i - 1] === step)) return 'weak';
  return null;
}

/**
 * Svara PIN: the fallback when Voice ID can't decide, on devices without a usable screen lock prompt (browser, Windows).
 * Five wrong tries lock it for five minutes (the count survives restarts because it lives in the vault).
 */
@Injectable({ providedIn: 'root' })
export class AppPinService {
  private core = inject(SvaraCoreService);
  readonly isSet = signal(false);
  readonly prompt = signal<PinPrompt | null>(null);
  private ready?: Promise<void>;

  init(): Promise<void> {
    return this.ready ??= this.load().then(r => this.isSet.set(!!r)).catch(() => this.isSet.set(false));
  }

  private async load(): Promise<PinRecord | undefined> {
    const r = await (await this.core.vault()).get<PinRecord>(KEY);
    return r && r.v === 1 && typeof r.hash === 'string' ? r : undefined;
  }
  private async save(r: PinRecord) { await (await this.core.vault()).set(KEY, r); }

  async set(pin: string): Promise<void> {
    if (pinProblem(pin)) throw new Error('Invalid PIN');
    const salt = crypto.getRandomValues(new Uint8Array(16));
    await this.save({ v: 1, salt: b64(salt), hash: b64(await derive(pin, salt, ITERATIONS)), iterations: ITERATIONS, failures: 0, lockedUntil: 0 });
    this.isSet.set(true);
  }

  async remove(): Promise<void> { await (await this.core.vault()).delete(KEY); this.isSet.set(false); }

  async lockedMs(): Promise<number> { const r = await this.load(); return r ? Math.max(0, r.lockedUntil - Date.now()) : 0; }

  async verify(pin: string): Promise<PinResult> {
    const r = await this.load();
    if (!r) return { ok: false, lockedMs: 0, left: 0 };
    const now = Date.now();
    if (r.lockedUntil > now) return { ok: false, lockedMs: r.lockedUntil - now, left: 0 };
    const ok = sameBytes(await derive(pin, unb64(r.salt), r.iterations), unb64(r.hash));
    if (ok) { if (r.failures || r.lockedUntil) await this.save({ ...r, failures: 0, lockedUntil: 0 }); return { ok: true }; }
    const failures = r.failures + 1;
    const locked = failures >= MAX_FAILURES;
    await this.save({ ...r, failures: locked ? 0 : failures, lockedUntil: locked ? now + LOCK_MS : 0 });
    return { ok: false, lockedMs: locked ? LOCK_MS : 0, left: locked ? 0 : MAX_FAILURES - failures };
  }

  /** Opens the PIN sheet; resolves the typed PIN, or null when cancelled. */
  ask(mode: PinMode, reason: string, error = ''): Promise<string | null> {
    this.prompt()?.resolve(null);
    return new Promise(resolve => this.prompt.set({ mode, reason, error, resolve }));
  }
  answer(pin: string | null) {
    const p = this.prompt();
    if (!p) return;
    this.prompt.set(null);
    p.resolve(pin);
  }

  /** Asks for the PIN until it is right, cancelled, or locked. False when no PIN is set. */
  async authenticate(reason: string, text: { wrong: (left: number) => string; locked: (minutes: number) => string }): Promise<boolean> {
    await this.init();
    if (!this.isSet()) return false;
    let error = '';
    const lockedAtStart = await this.lockedMs();
    if (lockedAtStart) error = text.locked(Math.ceil(lockedAtStart / 60_000));
    for (;;) {
      const pin = await this.ask('verify', reason, error);
      if (pin === null) return false;
      const r = await this.verify(pin);
      if (r.ok) return true;
      error = r.lockedMs ? text.locked(Math.ceil(r.lockedMs / 60_000)) : text.wrong(r.left);
    }
  }
}
