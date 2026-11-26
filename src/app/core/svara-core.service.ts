import { Injectable } from '@angular/core';
import { autoVoiceEngine, calcSkill, chatSkill, coreSkill, createSvara, type SecureVault } from '@picsecure/svara-sdk';
import { SvaraVoice } from '@picsecure/svara-voice';

const OWNER_KEY = 'svara:owner-id';

/** The standalone Svara app has no account: its user is this device's owner, identified by a random local id. */
function ownerId(): string {
  try {
    const existing = localStorage.getItem(OWNER_KEY);
    if (existing && /^[0-9a-f-]{36}$/.test(existing)) return existing;
    const id = crypto.randomUUID();
    localStorage.setItem(OWNER_KEY, id);
    return id;
  } catch { return '00000000-0000-4000-8000-000000000000'; }
}

/**
 * Svara SDK instance for the standalone app: per-user encrypted vault (history, recordings) and the Voice ID key.
 * Host apps (PicSecure, PG Management) create their own instance with their signed-in user instead.
 */
@Injectable({ providedIn: 'root' })
export class SvaraCoreService {
  readonly voicePlugin = SvaraVoice;
  /** Set by DeviceAuthService: fingerprint/screen lock on Android, Svara PIN elsewhere. */
  authHook?: (reason: string) => Promise<boolean>;
  readonly assistant = createSvara({
    appId: 'svara',
    user: { id: ownerId() },
    skills: [coreSkill(), chatSkill({ maker: 'PicSecure', founder: 'Ananth Reddy Chandragiri' }), calcSkill()],
    voice: autoVoiceEngine(SvaraVoice),
    speakReplies: false,
    security: { authenticate: reason => this.authHook ? this.authHook(reason) : Promise.resolve(false) }
  });

  async vault(): Promise<SecureVault> {
    await this.assistant.whenReady();
    const v = this.assistant.vault;
    if (!v) throw new Error('Svara vault unavailable');
    return v;
  }

  async userKey(): Promise<string> {
    await this.assistant.whenReady();
    return this.assistant.userKey!;
  }
}
