import { WebPlugin } from '@capacitor/core';
import type { AudioOptions, SvaraVoicePlugin, VoicePermissions, VoiceStatus, WakeStatus } from './definitions.js';
/**
 * Browser implementation. In the Windows desktop app every call goes to its offline engine (Vosk, Voice ID and
 * "Hey Svara", same as Android). In a plain browser, listen/enrollment report "unavailable" so the SDK falls back to
 * its web speech engine. Text-to-speech uses the system voice in both.
 */
/** Sentences (and ≤ 220-character pieces of very long ones), in order. */
export declare function splitForSpeech(text: string): string[];
/** The best installed voice for an Indian locale; English never falls back to a foreign accent if an en-IN voice exists. */
export declare function pickIndianVoice(synth: SpeechSynthesis, locale: string): Promise<SpeechSynthesisVoice | null>;
/** Every installed Indian voice for a locale (en-IN, te-IN, hi-IN), offline first. */
export declare function indianVoices(synth: SpeechSynthesis, locale: string): Promise<SpeechSynthesisVoice[]>;
export declare class SvaraVoiceWeb extends WebPlugin implements Omit<SvaraVoicePlugin, 'addListener' | 'removeAllListeners'> {
    /** Browser tab "Hey Svara" (same matcher as Android/Windows), created on first use. */
    private webWakeRef?;
    private get webWake();
    private audio;
    /** Browsers: their own noise handling; nothing to configure. */
    getAudioOptions(): Promise<AudioOptions>;
    /** Browsers keep no voiceprints. */
    listPeople(): Promise<{
        people: {
            id: string;
            name: string;
            createdAt: number;
        }[];
        available: boolean;
    }>;
    deletePerson(): Promise<{
        deleted: boolean;
    }>;
    setAudioOptions(): Promise<AudioOptions>;
    checkPermissions(): Promise<VoicePermissions>;
    requestPermissions(options?: {
        permissions?: ('microphone' | 'notifications')[];
    }): Promise<VoicePermissions>;
    private wrap;
    constructor();
    /** Desktop call; errors carry the engine's code (e.g. MICROPHONE_DENIED) like native plugin errors. */
    private d;
    getStatus(o?: object): Promise<VoiceStatus>;
    listen(o?: object): Promise<any>;
    stop(): Promise<void>;
    /**
     * Indian voices: en-IN / te-IN / hi-IN, picking an installed Indian voice (Google, Microsoft Heera/Ravi/Kalpana/
     * Hemant…) rather than a foreign accent. Long answers are spoken sentence by sentence — browsers cut one long
     * utterance short — so the whole answer is read.
     */
    speak({ text, language, rate, voice: voiceName }: {
        text: string;
        language: 'en' | 'te' | 'hi';
        rate?: number;
        voice?: string;
    }): Promise<void>;
    /** Indian voices this computer has for a language, with women's/men's where the voice name tells. */
    listVoices({ language }: {
        language: 'en' | 'te' | 'hi';
    }): Promise<{
        voices: {
            name: string;
            offline: boolean;
            quality: number;
            gender: 'female' | 'male' | '';
        }[];
        selected: string;
    }>;
    setVoice({ language, voice }: {
        language: 'en' | 'te' | 'hi';
        voice: string;
    }): Promise<void>;
    /** Whether an installed voice can read this language (te/hi need a voice of that language). */
    voiceAvailable({ language }: {
        language: 'en' | 'te' | 'hi';
    }): Promise<{
        available: boolean;
        installable: boolean;
    }>;
    /** Windows app: all languages ship with it. Browser tab: no offline models (speech uses the browser). */
    languagePack({ language }: {
        language: 'en' | 'te' | 'hi';
    }): Promise<{
        language: 'en' | 'te' | 'hi';
        installed: boolean;
        bundled: boolean;
    }>;
    downloadLanguagePack({ language }: {
        language: 'en' | 'te' | 'hi';
    }): Promise<{
        language: 'en' | 'te' | 'hi';
        status: 'unavailable';
    }>;
    /** Browsers can't install voices; the app explains where to get one. */
    installVoice(): Promise<{
        opened: boolean;
    }>;
    /** No OS biometric bridge in the browser or the Windows app: the host app asks for its Svara PIN instead. */
    authenticate(): Promise<{
        authenticated: boolean;
        reason: 'unavailable';
    }>;
    startEnrollment(o?: object): Promise<any>;
    recordEnrollmentSample(): Promise<any>;
    finishEnrollment(): Promise<any>;
    cancelEnrollment(): Promise<void>;
    isEnrolled(o?: object): Promise<{
        enrolled: boolean;
    }>;
    deleteVoiceProfile(o?: object): Promise<{
        deleted: boolean;
    }>;
    /** Why a browser can't listen: http://<IP> pages get no microphone (only https or localhost do). */
    private wakeOff;
    startWakeEnrollment(o?: object): Promise<any>;
    recordWakeSample(): Promise<any>;
    finishWakeEnrollment(): Promise<any>;
    cancelWakeEnrollment(): Promise<void>;
    deleteWakeProfile(o?: object): Promise<{
        deleted: boolean;
    }>;
    startWake(o?: object): Promise<WakeStatus>;
    wakePopup(_o?: object): Promise<void>;
    restoreVolume(): Promise<void>;
    boostVolume(_o?: object): Promise<void>;
    stopWake(o?: object): Promise<WakeStatus>;
    getWakeStatus(o?: object): Promise<WakeStatus>;
    consumeWakeLaunch(): Promise<{
        woke: boolean;
    }>;
    openWakeSettings(o?: object): Promise<{
        opened: boolean;
    }>;
    setStartWithSystem(o?: object): Promise<WakeStatus>;
}
