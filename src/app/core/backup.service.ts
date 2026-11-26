import { Injectable, inject } from '@angular/core';
import { Capacitor } from '@capacitor/core';
import { svaraAndroid } from './android-bridge';
import { PreferencesService, type HistoryEntry } from './preferences.service';
import { AlarmsService } from './alarms.service';

/**
 * Move Svara to another phone or computer: one file, encrypted with a passphrase the owner chooses
 * (PBKDF2-SHA256 600k → AES-256-GCM). Holds settings, alarms and assistant history. Voice ID, “Hey Svara” and the
 * Svara PIN are tied to the device and are set up again on the new one. Nothing is uploaded anywhere.
 */
interface BackupFile { app: 'svara-backup'; v: 1; salt: string; iv: string; iterations: number; data: string }
interface Payload { createdAt: number; prefs: Record<string, string>; alarms: string | null; history: HistoryEntry[] }

const ITERATIONS = 600_000;
const PREF_KEYS = ['theme', 'language', 'speakReplies', 'speechRate', 'saveHistory', 'onboarded', 'wake', 'announce-notifications'];
const b64 = (b: Uint8Array) => { let s = ''; for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode(...b.subarray(i, i + 0x8000)); return btoa(s); };
const unb64 = (s: string) => Uint8Array.from(atob(s), c => c.charCodeAt(0));
const Native = svaraAndroid<{ saveBackup(i: { name: string; base64: string }): Promise<{ saved: boolean }>; openBackup(): Promise<{ base64: string }> }>();

async function key(pass: string, salt: Uint8Array, iterations: number) {
  const base = await crypto.subtle.importKey('raw', new TextEncoder().encode(pass), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey({ name: 'PBKDF2', hash: 'SHA-256', salt: salt as BufferSource, iterations }, base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
}

@Injectable({ providedIn: 'root' })
export class BackupService {
  private prefs = inject(PreferencesService);
  private alarms = inject(AlarmsService);

  async create(pass: string): Promise<Uint8Array> {
    if (pass.length < 8) throw new Error('WEAK_PASSPHRASE');
    await this.prefs.whenHistoryLoaded();
    const prefs: Record<string, string> = {};
    for (const k of PREF_KEYS) { const v = localStorage.getItem('svara:' + k); if (v !== null) prefs[k] = v; }
    const payload: Payload = { createdAt: Date.now(), prefs, alarms: localStorage.getItem('svara-alarms'), history: this.prefs.history() };
    const salt = crypto.getRandomValues(new Uint8Array(16)), iv = crypto.getRandomValues(new Uint8Array(12));
    const ct = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv, additionalData: new TextEncoder().encode('svara-backup-v1') }, await key(pass, salt, ITERATIONS), new TextEncoder().encode(JSON.stringify(payload))));
    const file: BackupFile = { app: 'svara-backup', v: 1, salt: b64(salt), iv: b64(iv), iterations: ITERATIONS, data: b64(ct) };
    return new TextEncoder().encode(JSON.stringify(file));
  }

  /** Throws WRONG_PASSPHRASE or NOT_A_BACKUP; on success the app reloads with the restored data. */
  async restore(bytes: Uint8Array, pass: string): Promise<void> {
    let file: BackupFile;
    try { file = JSON.parse(new TextDecoder().decode(bytes)); } catch { throw new Error('NOT_A_BACKUP'); }
    if (file?.app !== 'svara-backup' || file.v !== 1 || !(file.iterations >= 100_000 && file.iterations <= 5_000_000)) throw new Error('NOT_A_BACKUP');
    let payload: Payload;
    try {
      const plain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: unb64(file.iv) as BufferSource, additionalData: new TextEncoder().encode('svara-backup-v1') }, await key(pass, unb64(file.salt), file.iterations), unb64(file.data) as BufferSource);
      payload = JSON.parse(new TextDecoder().decode(plain));
    } catch { throw new Error('WRONG_PASSPHRASE'); }
    for (const [k, v] of Object.entries(payload.prefs ?? {})) if (PREF_KEYS.includes(k) && typeof v === 'string') localStorage.setItem('svara:' + k, v);
    if (typeof payload.alarms === 'string') localStorage.setItem('svara-alarms', payload.alarms);
    if (Array.isArray(payload.history)) await this.prefs.replaceHistory(payload.history);
    this.alarms.reload();
  }

  fileName() { return `svara-backup-${new Date().toISOString().slice(0, 10)}.svarabackup`; }

  /** Android: the system "Save to…" picker (Drive, Downloads, USB). Browser/Windows: a normal download. */
  async save(bytes: Uint8Array): Promise<boolean> {
    if (Capacitor.getPlatform() === 'android') return (await Native.saveBackup({ name: this.fileName(), base64: b64(bytes) })).saved;
    const url = URL.createObjectURL(new Blob([bytes as BlobPart], { type: 'application/octet-stream' }));
    const a = Object.assign(document.createElement('a'), { href: url, download: this.fileName() });
    document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 10_000);
    return true;
  }

  /** Android: the system file picker. Browser/Windows: the caller passes the chosen File. */
  async pickAndroid(): Promise<Uint8Array> { return unb64((await Native.openBackup()).base64); }
}
