import { Injectable, inject } from '@angular/core';
import { Capacitor } from '@capacitor/core';
import { SvaraVoice } from '@picsecure/svara-voice';
import { AppPinService } from './app-pin.service';
import { UiLanguageService } from './ui-language.service';
import { fmt } from './ui-text';
import { SvaraCoreService } from './svara-core.service';

/**
 * "Is this really the owner?" when Voice ID can't decide (voice didn't match, too short, or locked after misses).
 * Android: fingerprint/face or the phone's screen lock. Elsewhere, or when the phone has no screen lock: the Svara PIN.
 */
@Injectable({ providedIn: 'root' })
export class DeviceAuthService {
  private pin = inject(AppPinService);
  private ui = inject(UiLanguageService);
  private inFlight: Promise<boolean> | null = null;

  constructor() { inject(SvaraCoreService).authHook = reason => this.authenticate(reason); }

  /** True when some way to confirm the owner exists on this device. */
  async available(): Promise<boolean> {
    if (Capacitor.getPlatform() === 'android') return true;
    await this.pin.init();
    return this.pin.isSet();
  }

  authenticate(reason?: string): Promise<boolean> {
    // One prompt at a time: a second spoken command while the sheet is open waits for the same answer.
    return this.inFlight ??= this.run(reason ?? this.ui.ui().authReason).finally(() => { this.inFlight = null; });
  }

  private async run(reason: string): Promise<boolean> {
    if (Capacitor.getPlatform() === 'android') {
      const r = await SvaraVoice.authenticate({ reason }).catch(() => ({ authenticated: false, reason: 'error' as const }));
      if (r.authenticated) return true;
      if (r.reason === 'cancelled') return false;
      // No screen lock on the phone (or the prompt failed): the Svara PIN, if one is set.
    }
    const t = this.ui.ui();
    return this.pin.authenticate(reason, {
      wrong: left => fmt(t.pinWrong, { n: left }),
      locked: minutes => fmt(t.pinLocked, { n: minutes })
    });
  }
}
