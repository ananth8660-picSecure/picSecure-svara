import { InjectionToken, inject, makeEnvironmentProviders, signal } from '@angular/core';
import { createSvara } from '../assistant.js';
/** The raw assistant instance, for advanced use. */
export const SVARA_ASSISTANT = new InjectionToken('SVARA_ASSISTANT');
/** Signal-based facade for Angular components. Decorator-free, so it works from a plain npm build in any Angular 16+ app. */
export class SvaraStore {
    assistant;
    _state = signal('idle');
    _heard = signal(null);
    _reply = signal(null);
    _denied = signal(null);
    _error = signal(null);
    state = this._state.asReadonly();
    heard = this._heard.asReadonly();
    reply = this._reply.asReadonly();
    /** Last denial reason ('voice_not_recognised', 'locked', ...), cleared on the next reply. */
    denied = this._denied.asReadonly();
    error = this._error.asReadonly();
    constructor(assistant) {
        this.assistant = assistant;
        assistant.on((e) => {
            switch (e.type) {
                case 'state':
                    this._state.set(e.state);
                    break;
                case 'heard':
                    this._heard.set(e.utterance);
                    this._denied.set(null);
                    this._error.set(null);
                    break;
                case 'reply':
                    this._reply.set(e.reply);
                    break;
                case 'denied':
                    this._denied.set(e.reason);
                    break;
                case 'error':
                    this._error.set(e.error);
                    break;
            }
        });
    }
    listen() { return this.assistant.listen(); }
    ask(text) { return this.assistant.ask(text); }
    stop() { return this.assistant.stop(); }
    /** Call on login/logout so each account gets its own isolated assistant. */
    setUser(user) { this._reply.set(null); this._heard.set(null); return this.assistant.setUser(user); }
    signOut(options) { this._reply.set(null); this._heard.set(null); return this.assistant.signOut(options); }
}
/**
 * Register Svara in an Angular app:
 *   providers: [provideSvara(() => ({ appId: 'pg-management', user: null, skills: [coreSkill(), pgRentSkill(inject(PgRentAdapter))] }))]
 * The factory runs in an injection context, so it can inject() your app's services.
 */
export function provideSvara(factory) {
    return makeEnvironmentProviders([
        { provide: SVARA_ASSISTANT, useFactory: () => createSvara(factory()) },
        { provide: SvaraStore, useFactory: () => new SvaraStore(inject(SVARA_ASSISTANT)) }
    ]);
}
export function injectSvara() { return inject(SvaraStore); }
