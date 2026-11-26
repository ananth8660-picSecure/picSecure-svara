import type { Access, Lang, Reply, Skill, SvaraEvent, SvaraSecurityOptions, SvaraUser, Utterance, VoiceEngine } from './types.js';
import { SecureVault, type VaultBackend } from './vault.js';
export interface SvaraConfig {
    /** Stable id of the host app, e.g. 'picsecure' or 'pg-management'. Keeps each app's data separate on a shared device. */
    appId: string;
    /** Signed-in user, or null when signed out. Change it with setUser() on login/logout. */
    user: SvaraUser | null;
    skills: readonly Skill[];
    /** Voice input/output. Optional: without it Svara works with typed text only. */
    voice?: VoiceEngine;
    /** Default reply language. A command spoken in Telugu/Hindi is answered in that language. */
    lang?: Lang;
    security?: SvaraSecurityOptions;
    /** Typed commands in the signed-in, unlocked host app count as the user. Default true. Spoken ones always need Voice ID. */
    trustTypedInput?: boolean;
    /** Keep an encrypted, on-device activity log. Default false. */
    keepHistory?: boolean;
    /** Speak replies through the voice engine. Default true when a voice engine is present. */
    speakReplies?: boolean;
    vaultBackend?: VaultBackend;
}
export interface HistoryItem {
    at: number;
    intent: string;
    text?: string;
}
/**
 * Language of what was said: Telugu/Hindi script, or romanised Telugu/Hindi words ("time entha aindi", "kitne baje hain").
 * The answer follows the question, whatever the app's language setting is.
 */
export declare function detectLang(text: string, fallback: Lang): Lang;
export declare class SvaraAssistant {
    private readonly config;
    private readonly router;
    private readonly listeners;
    private readonly backend;
    private readonly sec;
    private user;
    private key;
    private vaultRef;
    private memory;
    private pending;
    private failures;
    private lockedUntil;
    private verifiedUntil;
    private generation;
    private queue;
    private ready;
    private listenAbort?;
    constructor(config: SvaraConfig);
    /** Subscribe to state, replies and denials. Returns an unsubscribe function. */
    on(listener: (e: SvaraEvent) => void): () => void;
    private emit;
    get currentUser(): SvaraUser | null;
    /** Opaque per-app, per-user key (SHA-256 based). Safe to pass to native code; the raw user id is never stored. */
    get userKey(): string | null;
    /** Encrypted storage for the signed-in user, for host features that want the same isolation. */
    get vault(): SecureVault | null;
    /**
     * Switch to another user (login) or to nobody (logout). Clears conversation memory, pending questions,
     * lockout and verification state so nothing carries over between accounts.
     */
    setUser(user: SvaraUser | null): Promise<void>;
    /** Resolves once the current user's keys are derived (after construction or the latest setUser()). */
    whenReady(): Promise<void>;
    private applyUser;
    /** Sign out and erase this user's Svara data on this device. With forgetVoice the Voice ID profile is deleted too. */
    signOut(options?: {
        forgetVoice?: boolean;
    }): Promise<void>;
    /** Handle a typed command. */
    ask(text: string): Promise<Reply>;
    /**
     * The owner's chosen language: answers use it unless the question itself is clearly in another one (its script, or
     * romanised Telugu/Hindi words).
     */
    setLanguage(lang: Lang): void;
    private lang?;
    /** Access level of the intent this text would run, 'public' for a bare wake phrase, or null when no skill understands it. */
    accessOf(text: string): Access | null;
    /** Handle an utterance (typed or already transcribed with a speaker check). Calls are processed one at a time. */
    handle(utterance: Utterance): Promise<Reply>;
    /**
     * Listen once through the voice engine, answer, and speak the reply. If the reply is a yes/no question,
     * listen once more for the answer (follow-up mode) without needing the wake word again.
     */
    listen(): Promise<Reply | null>;
    /** Stop listening or speaking. */
    stop(): Promise<void>;
    history(): Promise<HistoryItem[]>;
    clearHistory(): Promise<void>;
    private process;
    /** Returns a denial reason, or null when the utterance may run an intent with this access level. */
    private authorize;
    private sys;
    private deny;
    private finish;
    /** Encrypted, on-device, opt-in. Personal and sensitive commands are logged by intent name only, never their content. */
    private record;
}
/** Create an assistant. See INTEGRATION.md for the three-step setup in a host app. */
export declare function createSvara(config: SvaraConfig): SvaraAssistant;
