import { ChangeDetectionStrategy, Component, OnDestroy, computed, effect, input, signal } from '@angular/core';
import { injectSvara } from '@picsecure/svara-sdk/angular';

/**
 * Drop-in floating Svara button for any Angular app (copy into your project).
 *   <svara-mic-button />                      bottom-right, default theme
 *   <svara-mic-button position="bottom-left" />
 * Tap to talk; tap again to stop. The reply appears in a bubble and is spoken. Theme with CSS variables:
 *   --svara-accent, --svara-accent-2, --svara-surface, --svara-text, --svara-bottom-offset
 */
@Component({
  selector: 'svara-mic-button',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { '[class]': '"svara-fab " + position()' },
  template: `
    @if (bubble(); as text) {
      <div class="svara-bubble" role="status" aria-live="polite" [class.warn]="!!svara.denied()">{{ text }}</div>
    }
    <button type="button" class="svara-btn" [class.active]="active()" (click)="toggle()"
            [attr.aria-label]="active() ? 'Stop Svara' : 'Talk to Svara'" [attr.aria-pressed]="active()">
      <svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
        @if (active()) { <rect x="7" y="7" width="10" height="10" rx="2"/> }
        @else { <path d="M12 2a3 3 0 0 0-3 3v7a3 3 0 0 0 6 0V5a3 3 0 0 0-3-3z"/><path d="M19 10v2a7 7 0 0 1-14 0v-2"/><path d="M12 19v3"/> }
      </svg>
    </button>`,
  styles: [`
    :host { position: fixed; z-index: 1000; bottom: calc(var(--svara-bottom-offset, 24px) + env(safe-area-inset-bottom, 0px)); display: flex; flex-direction: column; gap: 10px; }
    :host(.bottom-right) { right: 20px; align-items: flex-end; } :host(.bottom-left) { left: 20px; align-items: flex-start; }
    .svara-btn { width: 60px; height: 60px; border-radius: 50%; border: 0; display: grid; place-items: center; color: #fff; cursor: pointer;
      background: linear-gradient(135deg, var(--svara-accent, #22d3ee), var(--svara-accent-2, #8b5cf6)); box-shadow: 0 10px 28px rgba(99,102,241,.45); transition: transform .15s; }
    .svara-btn:active { transform: scale(.95); }
    .svara-btn.active { background: #f43f5e; box-shadow: 0 0 0 8px rgba(244,63,94,.18), 0 10px 28px rgba(244,63,94,.45); animation: svara-pulse 1.4s ease-in-out infinite; }
    .svara-btn:focus-visible { outline: 3px solid var(--svara-accent, #22d3ee); outline-offset: 3px; }
    .svara-bubble { max-width: min(320px, 80vw); padding: 12px 14px; border-radius: 16px; font: 500 14px/1.45 system-ui, sans-serif;
      background: var(--svara-surface, #0c1628); color: var(--svara-text, #eef3ff); box-shadow: 0 12px 32px rgba(0,0,0,.35); }
    .svara-bubble.warn { border: 1px solid #fbbf24; }
    @keyframes svara-pulse { 50% { box-shadow: 0 0 0 14px rgba(244,63,94,.08), 0 10px 28px rgba(244,63,94,.45); } }
    @media (prefers-reduced-motion: reduce) { .svara-btn.active { animation: none; } }
  `]
})
export class SvaraMicButtonComponent implements OnDestroy {
  readonly position = input<'bottom-right' | 'bottom-left'>('bottom-right');
  readonly svara = injectSvara();
  readonly active = computed(() => this.svara.state() === 'listening' || this.svara.state() === 'speaking');
  readonly bubble = signal<string | null>(null);
  private timer?: ReturnType<typeof setTimeout>;

  constructor() {
    effect(() => {
      const reply = this.svara.reply();
      const heard = this.svara.state() === 'listening' ? this.svara.heard()?.text : null;
      const text = reply?.text ?? heard ?? null;
      this.bubble.set(text);
      clearTimeout(this.timer);
      if (text && !reply?.confirm) this.timer = setTimeout(() => this.bubble.set(null), 7000);
    });
  }

  async toggle(): Promise<void> {
    if (this.active()) { await this.svara.stop(); return; }
    try { await this.svara.listen(); } catch { this.bubble.set('Voice is unavailable right now.'); }
  }

  ngOnDestroy(): void { clearTimeout(this.timer); void this.svara.stop(); }
}
