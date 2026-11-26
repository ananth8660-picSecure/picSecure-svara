import { Injectable, signal } from '@angular/core';
import { Capacitor } from '@capacitor/core';
import { svaraAndroid } from './android-bridge';
import { DESKTOP } from './platform';

type BubbleState = { enabled: boolean; showing: boolean; reason?: string; panelOpened?: boolean };
const Native = svaraAndroid<{ setBubble(i: { enabled: boolean }): Promise<BubbleState>; getBubble(): Promise<BubbleState & { permission: boolean }> }>();
const desktop = () => (globalThis as { svaraDesktop?: { invoke(m: string, o?: object): Promise<BubbleState> } }).svaraDesktop;
const KEY = 'svara:bubble';

/** Floating bubble: Android (over other apps), Windows (always-on-top button), browser (mic button on every page). */
@Injectable({ providedIn: 'root' })
export class BubbleService {
  readonly enabled = signal(this.load());
  readonly kind: 'android' | 'desktop' | 'web' = Capacitor.getPlatform() === 'android' ? 'android' : DESKTOP ? 'desktop' : 'web';

  private load() { try { return localStorage.getItem(KEY) === 'true'; } catch { return false; } }

  /** App start: native bubble state is the truth (it can be hidden from the bubble itself). */
  async init() {
    try {
      if (this.kind === 'android') { const s = await Native.getBubble(); this.save(s.enabled); if (s.enabled && !s.showing && s.permission) await Native.setBubble({ enabled: true }); }
      else if (this.kind === 'desktop') { const s = await desktop()!.invoke('getBubble'); this.save(s.enabled); }
    } catch { /* keep the stored choice */ }
  }

  /** Returns 'needs_permission' when Android must first allow "Display over other apps". */
  async set(on: boolean): Promise<'ok' | 'needs_permission' | 'failed'> {
    try {
      if (this.kind === 'android') {
        const s = await Native.setBubble({ enabled: on });
        this.save(on);
        return s.reason === 'needs_permission' ? 'needs_permission' : on && !s.showing ? 'failed' : 'ok';
      }
      if (this.kind === 'desktop') await desktop()!.invoke('setBubble', { enabled: on });
      this.save(on);
      return 'ok';
    } catch { return 'failed'; }
  }
  private save(on: boolean) { this.enabled.set(on); try { localStorage.setItem(KEY, String(on)); } catch { /* memory only */ } }
}
