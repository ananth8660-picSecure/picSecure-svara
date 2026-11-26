import { InjectionToken, type EnvironmentProviders, type Signal } from '@angular/core';
import { type SvaraAssistant, type SvaraConfig } from '../assistant.js';
import type { Reply, SvaraUser, Utterance } from '../types.js';
/** The raw assistant instance, for advanced use. */
export declare const SVARA_ASSISTANT: InjectionToken<SvaraAssistant>;
/** Signal-based facade for Angular components. Decorator-free, so it works from a plain npm build in any Angular 16+ app. */
export declare class SvaraStore {
    readonly assistant: SvaraAssistant;
    private readonly _state;
    private readonly _heard;
    private readonly _reply;
    private readonly _denied;
    private readonly _error;
    readonly state: Signal<'idle' | 'listening' | 'thinking' | 'speaking'>;
    readonly heard: Signal<Utterance | null>;
    readonly reply: Signal<Reply | null>;
    /** Last denial reason ('voice_not_recognised', 'locked', ...), cleared on the next reply. */
    readonly denied: Signal<string | null>;
    readonly error: Signal<string | null>;
    constructor(assistant: SvaraAssistant);
    listen(): Promise<Reply | null>;
    ask(text: string): Promise<Reply>;
    stop(): Promise<void>;
    /** Call on login/logout so each account gets its own isolated assistant. */
    setUser(user: SvaraUser | null): Promise<void>;
    signOut(options?: {
        forgetVoice?: boolean;
    }): Promise<void>;
}
/**
 * Register Svara in an Angular app:
 *   providers: [provideSvara(() => ({ appId: 'pg-management', user: null, skills: [coreSkill(), pgRentSkill(inject(PgRentAdapter))] }))]
 * The factory runs in an injection context, so it can inject() your app's services.
 */
export declare function provideSvara(factory: () => SvaraConfig): EnvironmentProviders;
export declare function injectSvara(): SvaraStore;
