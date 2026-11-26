import { InjectionToken, inject, makeEnvironmentProviders, signal, type EnvironmentProviders, type Signal } from '@angular/core';
import { createSvara, type SvaraAssistant, type SvaraConfig } from '../assistant.js';
import type { Reply, SvaraEvent, SvaraUser, Utterance } from '../types.js';

/** The raw assistant instance, for advanced use. */
export const SVARA_ASSISTANT = new InjectionToken<SvaraAssistant>('SVARA_ASSISTANT');

/** Signal-based facade for Angular components. Decorator-free, so it works from a plain npm build in any Angular 16+ app. */
export class SvaraStore {
  private readonly _state = signal<'idle' | 'listening' | 'thinking' | 'speaking'>('idle');
  private readonly _heard = signal<Utterance | null>(null);
  private readonly _reply = signal<Reply | null>(null);
  private readonly _denied = signal<string | null>(null);
  private readonly _error = signal<string | null>(null);
  readonly state: Signal<'idle' | 'listening' | 'thinking' | 'speaking'> = this._state.asReadonly();
  readonly heard: Signal<Utterance | null> = this._heard.asReadonly();
  readonly reply: Signal<Reply | null> = this._reply.asReadonly();
  /** Last denial reason ('voice_not_recognised', 'locked', ...), cleared on the next reply. */
  readonly denied: Signal<string | null> = this._denied.asReadonly();
  readonly error: Signal<string | null> = this._error.asReadonly();

  constructor(readonly assistant: SvaraAssistant) {
    assistant.on((e: SvaraEvent) => {
      switch (e.type) {
        case 'state': this._state.set(e.state); break;
        case 'heard': this._heard.set(e.utterance); this._denied.set(null); this._error.set(null); break;
        case 'reply': this._reply.set(e.reply); break;
        case 'denied': this._denied.set(e.reason); break;
        case 'error': this._error.set(e.error); break;
      }
    });
  }

  listen(): Promise<Reply | null> { return this.assistant.listen(); }
  ask(text: string): Promise<Reply> { return this.assistant.ask(text); }
  stop(): Promise<void> { return this.assistant.stop(); }
  /** Call on login/logout so each account gets its own isolated assistant. */
  setUser(user: SvaraUser | null): Promise<void> { this._reply.set(null); this._heard.set(null); return this.assistant.setUser(user); }
  signOut(options?: { forgetVoice?: boolean }): Promise<void> { this._reply.set(null); this._heard.set(null); return this.assistant.signOut(options); }
}

/**
 * Register Svara in an Angular app:
 *   providers: [provideSvara(() => ({ appId: 'pg-management', user: null, skills: [coreSkill(), pgRentSkill(inject(PgRentAdapter))] }))]
 * The factory runs in an injection context, so it can inject() your app's services.
 */
export function provideSvara(factory: () => SvaraConfig): EnvironmentProviders {
  return makeEnvironmentProviders([
    { provide: SVARA_ASSISTANT, useFactory: () => createSvara(factory()) },
    { provide: SvaraStore, useFactory: () => new SvaraStore(inject(SVARA_ASSISTANT)) }
  ]);
}

export function injectSvara(): SvaraStore { return inject(SvaraStore); }
