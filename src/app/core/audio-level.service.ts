import { Injectable, NgZone, OnDestroy, inject, signal } from '@angular/core';
import { DESKTOP } from './platform';
import { Capacitor, type PluginListenerHandle } from '@capacitor/core';
import { SvaraVoice } from '@picsecure/svara-voice';

/**
 * Live microphone loudness (0..1) for the voice orb while the user is speaking.
 * Android: levels come from the native capture itself (svara-voice 'level' events), so no second microphone is opened.
 * Desktop browsers: a WebAudio analyser on a separate capture. Mobile browsers: state animation only.
 * No audio is stored or sent anywhere; the stream is closed as soon as listening ends.
 */
@Injectable({ providedIn: 'root' })
export class AudioLevelService implements OnDestroy {
  private zone = inject(NgZone);
  readonly level = signal(0);
  readonly live = signal(false);
  private stream?: MediaStream;
  private ctx?: AudioContext;
  private frame = 0;
  private token = 0;
  private nativeHandle?: PluginListenerHandle;

  get supported(): boolean {
    if (typeof window === 'undefined') return false;
    if (Capacitor.getPlatform() === 'android' || DESKTOP) return true;
    // Browser tab: the browser's own speech recognition owns the microphone. Opening a second capture for the glow
    // makes Chrome abort the recognition ("aborted": the mic button jumps straight back), so the orb breathes instead.
    return false;
  }

  async start(): Promise<void> {
    if (!this.supported || this.live()) return;
    const token = ++this.token;
    // Android and the desktop app: the voice engine owns the microphone and reports its level.
    if (Capacitor.getPlatform() === 'android' || DESKTOP) {
      this.live.set(true);
      const handle = await SvaraVoice.addListener('level', e => this.zone.run(() => this.level.set(this.level() * 0.5 + e.level * 0.5))).catch(() => undefined);
      if (token !== this.token) { await handle?.remove(); return; }
      this.nativeHandle = handle;
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } });
      if (token !== this.token) { stream.getTracks().forEach(t => t.stop()); return; }
      this.stream = stream;
      this.ctx = new AudioContext();
      const analyser = this.ctx.createAnalyser();
      analyser.fftSize = 512;
      this.ctx.createMediaStreamSource(stream).connect(analyser);
      const data = new Uint8Array(analyser.fftSize);
      this.live.set(true);
      let last = 0;
      const tick = (now: number) => {
        if (token !== this.token) return;
        if (now - last > 33) { // ~30 fps is plenty for a glow; keeps CPU and battery low
          last = now;
          analyser.getByteTimeDomainData(data);
          let sum = 0;
          for (let i = 0; i < data.length; i++) { const v = (data[i] - 128) / 128; sum += v * v; }
          const rms = Math.sqrt(sum / data.length);
          const next = Math.min(1, rms * 4.5);
          this.zone.run(() => this.level.set(this.level() * 0.6 + next * 0.4));
        }
        this.frame = requestAnimationFrame(tick);
      };
      this.zone.runOutsideAngular(() => { this.frame = requestAnimationFrame(tick); });
    } catch {
      this.stop();
    }
  }

  stop(): void {
    this.token++;
    void this.nativeHandle?.remove().catch(() => undefined);
    this.nativeHandle = undefined;
    cancelAnimationFrame(this.frame);
    this.stream?.getTracks().forEach(t => t.stop());
    this.stream = undefined;
    void this.ctx?.close().catch(() => undefined);
    this.ctx = undefined;
    this.live.set(false);
    this.level.set(0);
  }

  ngOnDestroy(): void { this.stop(); }
}
