/** Languages Svara understands and answers in. */
export type Lang = 'en' | 'te' | 'hi';
export type Localized<T = string> = Record<Lang, T>;
/**
 * Who may trigger an intent.
 * - public: anyone near the device (time, date, help). No personal data.
 * - personal: reads the signed-in user's data (messages, unpaid rent). Spoken commands need a Voice ID match.
 * - sensitive: changes or sends something (reply, reminder to a resident). Needs identity AND an explicit "yes".
 */
export type Access = 'public' | 'personal' | 'sensitive';
/** Where a command came from. Typed text inside the signed-in, unlocked host app is the user; speech could be anyone. */
export type InputSource = 'voice' | 'typed';
export interface SpeakerCheck {
    /** False when the engine could not evaluate the speaker (no model, no enrollment, utterance too short). */
    checked: boolean;
    matched: boolean;
    /** Cosine similarity to the enrolled voiceprint, 0..1. */
    score?: number;
    reason?: 'not_enrolled' | 'no_speaker_model' | 'too_short' | 'too_quiet' | 'mismatch' | 'unsupported';
}
export interface Utterance {
    text: string;
    source: InputSource;
    speaker?: SpeakerCheck;
}
export interface SvaraUser {
    id: string;
    displayName?: string;
}
/** A reply Svara speaks/shows. `confirm` turns it into a yes/no question whose "yes" runs `onYes`. */
export interface Reply {
    text: string;
    data?: unknown;
    confirm?: {
        onYes: () => Promise<Reply> | Reply;
        onNo?: () => Promise<Reply> | Reply;
    };
}
export interface SkillContext {
    slots: Record<string, string>;
    lang: Lang;
    user: SvaraUser;
    utterance: Utterance;
    /** Pick the string for the current language. */
    t: (text: Localized) => string;
    /** Short-lived, in-memory, per-user conversation memory (e.g. "last sender read aloud"). Cleared on sign-out. */
    memory: Map<string, unknown>;
}
export interface Intent {
    access: Access;
    /** Pattern syntax: `{slot}` captures text, `(a|b)` alternatives, `[word]` optional word. Matched against the whole utterance. */
    patterns: Partial<Localized<string[]>>;
    /** Return null when the slots turn out not to fit this intent (e.g. "what is love times x" for a calculator); Svara then answers "not understood". */
    run: (ctx: SkillContext) => Promise<Reply | null> | Reply | null;
}
export interface Skill {
    id: string;
    intents: Record<string, Intent>;
}
/** Voice I/O provided by a platform adapter. Implementations never expose raw audio or voiceprints to callers. */
export interface VoiceEngine {
    readonly name: string;
    readonly speakerVerification: boolean;
    listen(options: {
        lang: Lang;
        userKey: string;
        verifySpeaker: boolean;
        signal?: AbortSignal;
    }): Promise<Utterance>;
    speak(text: string, lang: Lang): Promise<void>;
    stop(): Promise<void>;
    isEnrolled(userKey: string): Promise<boolean>;
    deleteVoiceProfile(userKey: string): Promise<void>;
}
/** Host-provided device authentication (fingerprint/face/PIN). Resolve true only on success. */
export type Authenticate = (reason: string) => Promise<boolean>;
export interface SvaraSecurityOptions {
    /** Device biometric/PIN prompt. Used when Voice ID cannot decide, after lockout, and where `deviceAuthFor` requires it. */
    authenticate?: Authenticate;
    /** Access levels that always also need `authenticate()` (e.g. ['sensitive'] for payments). Default: none. */
    deviceAuthFor?: Access[];
    /** Failed voice matches before personal/sensitive intents lock. Default 5. */
    maxVoiceFailures?: number;
    /** Lock duration after too many failures. Default 60 000 ms. */
    lockoutMs?: number;
    /** How long a successful device authentication counts as verified for spoken personal intents. Default 120 000 ms. */
    verifiedWindowMs?: number;
    /** How long a yes/no question stays open. Default 30 000 ms. */
    confirmTimeoutMs?: number;
}
export type SvaraEvent = {
    type: 'state';
    state: 'idle' | 'listening' | 'thinking' | 'speaking';
} | {
    type: 'heard';
    utterance: Utterance;
} | {
    type: 'reply';
    reply: Reply;
    intent?: string;
} | {
    type: 'denied';
    reason: 'voice_not_recognised' | 'locked' | 'auth_failed' | 'identity_required';
} | {
    type: 'error';
    error: string;
};
