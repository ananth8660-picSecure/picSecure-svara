import type { Lang, SpeakerCheck, VoiceEngine } from '../types.js';
/** Shape of the @picsecure/svara-voice Capacitor plugin used by this engine (kept here so the SDK has no hard dependency). */
export interface SvaraVoiceBridge {
    listen(options: {
        language: Lang;
        userKey: string;
        verifySpeaker: boolean;
        maxSeconds?: number;
    }): Promise<{
        text: string;
        speaker?: SpeakerCheck;
    }>;
    stop(): Promise<void>;
    speak(options: {
        text: string;
        language: Lang;
    }): Promise<void>;
    isEnrolled(options: {
        userKey: string;
    }): Promise<{
        enrolled: boolean;
    }>;
    deleteVoiceProfile(options: {
        userKey: string;
    }): Promise<{
        deleted: boolean;
    }>;
}
/** Native Android voice: noise-suppressed capture, on-device recognition, Voice ID and system text-to-speech. */
export declare function capacitorVoiceEngine(plugin: SvaraVoiceBridge, options?: {
    maxSeconds?: number;
}): VoiceEngine;
