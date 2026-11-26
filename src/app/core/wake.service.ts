import { AI_SERVER } from './ai-config';
import { Injectable, inject, signal } from '@angular/core';
import type { SvaraVoiceLanguage, WakeSensitivity, WakeStatus } from '@picsecure/svara-voice';
import { SvaraCoreService } from './svara-core.service';
import { PreferencesService } from './preferences.service';
import { DESKTOP, ON_DEVICE_VOICE } from './platform';

const VOICE_CODE: Record<string, SvaraVoiceLanguage> = { English: 'en', Telugu: 'te', Hindi: 'hi' };
const PREF = 'svara:wake';
/** screenOff: 'listen' (default since v8.7.4, like Google Assistant / Alexa: "Hey Svara" works with the screen off and
 *  locked) keeps the microphone open; 'pause' closes it while the screen is off (saves battery; the owner's choice). */
interface WakePref { on: boolean; sensitivity: WakeSensitivity; screenOff?: 'pause' | 'listen' }

/**
 * "Hey Svara" with the app closed (Android). The native service listens; this keeps the user's choice, turns
 * listening back on whenever the app comes to the front (Android only allows a visible app to start it, e.g. after a
 * reboot), and starts a normal Voice ID-checked listen when the phrase is heard.
 */
@Injectable({ providedIn: 'root' })
export class WakeService {
  private core = inject(SvaraCoreService);
  private prefs = inject(PreferencesService);
  /** "Hey Svara" exists everywhere: Android/Windows in the background, a browser while its tab is open. */
  readonly native = true;
  readonly desktop = DESKTOP;
  readonly web = !ON_DEVICE_VOICE;
  readonly status = signal<WakeStatus | null>(null);
  readonly pref = signal<WakePref>(this.load());
  private onWake?: (person?: string, background?: boolean, command?: string) => void;
  private onPopup?: (action: 'closed' | 'opened' | 'speak' | 'hidden') => void;
  private started = false;

  /** Called once by the app shell with the action to run when "Hey Svara" is heard. */
  /** onWake: background = the app is not on screen (it answers in the small card over other apps). */
  async init(onWake: (person?: string, background?: boolean, command?: string) => void, onPopup?: (action: 'closed' | 'opened' | 'speak' | 'hidden') => void) {
    this.onWake = onWake; this.onPopup = onPopup;
    if (!this.native || this.started) return;
    this.started = true;
    const plugin = this.core.voicePlugin;
    await plugin.addListener('wake', e => this.onWake?.(e.person || undefined, e.source === 'background', e.command || undefined)).catch(() => undefined);
    await plugin.addListener('wakePopup', e => this.onPopup?.(e.action)).catch(() => undefined);
    await plugin.addListener('wakeStatus', () => void this.refresh()).catch(() => undefined);
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') void this.resume(); });
    await this.resume();
  }

  private applied = false;
  /** App in front: hand over a pending "Hey Svara", and make sure listening is on if the user wants it. */
  private async resume() {
    const plugin = this.core.voicePlugin;
    const launched: { woke: boolean; person?: string; command?: string } = await plugin.consumeWakeLaunch().catch(() => ({ woke: false }));
    const s = await this.refresh();
    // Android listens for anyone's "Hey Svara" without setup; browsers/Windows still need the owner's recordings.
    // Already running from an older app version: apply this version's settings once (answer server for app-closed
    // questions, screen-off listening default) — same settings do nothing on the phone.
    if (this.pref().on && (s?.setUp || this.anyoneMode) && (!s?.running || !this.applied)) { this.applied = true; await this.start().catch(() => undefined); }
    if (launched.woke) this.onWake?.(launched.person || undefined, false, launched.command || undefined);
  }

  async refresh(): Promise<WakeStatus | null> {
    if (!this.native) return null;
    try {
      const s = await this.core.voicePlugin.getWakeStatus({ userKey: await this.core.userKey() });
      this.status.set(s);
      return s;
    } catch { return null; }
  }

  private language(): SvaraVoiceLanguage { return VOICE_CODE[String(this.prefs.language())] ?? 'en'; }

  /**
   * Android: no recording needed — the phone's on-device recogniser checks the words "Hey Svara". Phones without one
   * (older Android, no Speech Services) report anyone=false and need the owner's 3 recordings first.
   */
  get anyoneMode() { return this.native && !this.web && !this.desktop && this.status()?.anyone !== false; }

  /** This phone needs the 3-take personal setup before "Hey Svara" can listen. */
  get needsSetup() { const s = this.status(); return !!s && !s.setUp && (this.web || this.desktop || s.anyone === false || s.error === 'SETUP_NEEDED'); }

  private async start() {
    // Browsers have no Voice ID: the wake phrase only opens listening; personal commands are confirmed with the Svara PIN.
    const s = await this.core.voicePlugin.startWake({ userKey: await this.core.userKey(), language: this.language(), sensitivity: this.pref().sensitivity, requireVoiceId: !this.web && this.prefs.ownerVoiceOnly(), pauseScreenOff: this.pref().screenOff === 'pause', askUrl: AI_SERVER || undefined });
    this.status.set(s);
  }

  async setOn(on: boolean) {
    this.save({ ...this.pref(), on });
    if (on) await this.start();
    else this.status.set(await this.core.voicePlugin.stopWake({ userKey: await this.core.userKey() }));
  }

  /** "Only my voice" changed: a running listener picks up the new Voice ID rule at once. */
  async applyOwnerRule() { if (this.status()?.running) await this.start().catch(() => undefined); }

  async setSensitivity(sensitivity: WakeSensitivity) {
    this.save({ ...this.pref(), sensitivity });
    if (this.status()?.running) await this.start();
  }

  /** Battery: rest while the screen is off ('pause'), or listen with it off too ('listen', the default). */
  async setScreenOff(mode: 'pause' | 'listen') {
    this.save({ ...this.pref(), screenOff: mode });
    if (this.status()?.running) await this.start();
  }

  private pausedForListen = false;
  /** Browser only: give the microphone to speech recognition (some browsers allow one capture at a time). */
  async pauseWeb() {
    if (!this.web || !this.status()?.running) return;
    this.pausedForListen = true;
    this.status.set(await this.core.voicePlugin.stopWake({ userKey: await this.core.userKey() }));
  }
  resumeWeb() {
    if (!this.pausedForListen) return;
    this.pausedForListen = false;
    if (this.pref().on) void this.start().catch(() => undefined);
  }

  /** Voice language changed: restart so Voice ID uses the matching model. */
  async languageChanged() { if (this.status()?.running) await this.start().catch(() => undefined); }

  /** Desktop: start hidden in the tray when signing in to Windows, so "Hey Svara" works after a restart. */
  async setStartWithSystem(enabled: boolean) { this.status.set(await this.core.voicePlugin.setStartWithSystem({ enabled })); }

  async remove() {
    this.save({ ...this.pref(), on: false });
    await this.core.voicePlugin.deleteWakeProfile({ userKey: await this.core.userKey() });
    await this.refresh();
  }

  private load(): WakePref {
    try { const v = JSON.parse(localStorage.getItem(PREF) ?? 'null'); if (v && typeof v.on === 'boolean' && ['low', 'normal', 'high'].includes(v.sensitivity)) return v; } catch { /* default */ }
    return { on: false, sensitivity: 'normal' };
  }
  private save(p: WakePref) { this.pref.set(p); try { localStorage.setItem(PREF, JSON.stringify(p)); } catch { /* memory only */ } }
}
