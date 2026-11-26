import type { Lang } from './types.js';
import type { SvaraAssistant } from './assistant.js';
/** Enrollment calls of @picsecure/svara-voice (structural type, so the SDK does not depend on the plugin package). */
export interface VoiceIdBridge {
    startEnrollment(o: {
        userKey: string;
        language: Lang;
    }): Promise<{
        required: number;
        collected: number;
    }>;
    recordEnrollmentSample(): Promise<{
        accepted: boolean;
        reason?: string;
        collected: number;
        required: number;
    }>;
    finishEnrollment(): Promise<{
        enrolled: boolean;
        quality?: number;
        reason?: string;
        collected?: number;
        required?: number;
    }>;
    cancelEnrollment(): Promise<void>;
    isEnrolled(o: {
        userKey: string;
    }): Promise<{
        enrolled: boolean;
    }>;
    deleteVoiceProfile(o: {
        userKey: string;
    }): Promise<{
        deleted: boolean;
    }>;
}
/** Phrases the user reads during setup: natural commands of 2–3 seconds, different sounds in each. */
export declare const VOICE_ID_PHRASES: Record<Lang, string[]>;
export type VoiceIdStep = {
    kind: 'say';
    phrase: string;
    collected: number;
    required: number;
} | {
    kind: 'retry';
    phrase: string;
    reason: 'no_speech' | 'too_short' | 'inconsistent' | string;
    collected: number;
    required: number;
} | {
    kind: 'done';
    quality: number;
};
/**
 * Guided Voice ID setup for the signed-in user:
 *   const setup = new VoiceIdSetup(SvaraVoice, assistant, 'te');
 *   let step = await setup.start();            // show step.phrase
 *   while (step.kind !== 'done') step = await setup.next();   // user reads the phrase each time
 */
export declare class VoiceIdSetup {
    private readonly bridge;
    private readonly assistant;
    private readonly lang;
    private index;
    private required;
    constructor(bridge: VoiceIdBridge, assistant: SvaraAssistant, lang: Lang);
    private key;
    private phrase;
    start(): Promise<VoiceIdStep>;
    /** Record the current phrase. Returns the next phrase, a retry, or done (after saving the encrypted voiceprint). */
    next(): Promise<VoiceIdStep>;
    cancel(): Promise<void>;
    isEnrolled(): Promise<boolean>;
    remove(): Promise<boolean>;
}
