import type { PermissionState, PluginListenerHandle } from '@capacitor/core';
/** Android runtime permissions behind the plugin's aliases. */
export interface VoicePermissions {
    microphone: PermissionState;
    notifications: PermissionState;
}
export type SvaraVoiceLanguage = 'en' | 'te' | 'hi';
/** Final or in-progress state of a voice language pack download. */
export type LanguagePackStatus = 'pending' | 'downloading' | 'transferring' | 'completed' | 'failed' | 'canceled' | 'waiting_for_wifi' | 'requires_confirmation' | 'unavailable' | 'not_installed' | 'unknown';
export interface AudioOptions {
    /** RNNoise neural noise filter for commands and "Hey Svara" setup. */
    denoise: boolean;
    /** Use a connected Bluetooth/wired headset microphone for commands. */
    headsetMic: boolean;
    /** Also listen for "Hey Svara" through the headset (keeps it in call mode; music sounds flatter). */
    wakeHeadset: boolean;
    /** 'auto': Android's on-device recogniser when available, else Vosk. 'vosk': always Vosk. */
    engine: 'auto' | 'vosk';
    /** Start tone before listening. */
    tones: boolean;
    /** "Hey Svara" was set up with the noise filter (setup again after changing `denoise`). */
    wakeDenoise: boolean;
    denoiseAvailable: boolean;
    onDeviceAvailable: boolean;
    /** Name of a connected headset microphone, or ''. */
    headset: string;
    lastRoute: string;
}
export interface SpeakerResult {
    checked: boolean;
    matched: boolean;
    /** Cosine similarity to the enrolled voiceprint (0..1). */
    score?: number;
    reason?: 'not_enrolled' | 'no_speaker_model' | 'too_short' | 'too_quiet' | 'mismatch' | 'unsupported';
}
export interface VoiceStatus {
    platform: 'android' | 'web';
    languageModel: boolean;
    speakerModel: boolean;
    enrolled: boolean;
    noiseSuppressor: boolean;
    automaticGainControl: boolean;
    echoCanceler: boolean;
    microphone: 'granted' | 'denied' | 'prompt' | 'prompt-with-rationale';
}
/** "Hey Svara" background listening. */
export type WakeRunState = 'stopped' | 'listening' | 'paused_app' | 'paused_call' | 'paused_battery' | 'paused_saver' | 'paused_mic' | 'paused_locked' | 'error';
export type WakeSensitivity = 'low' | 'normal' | 'high';
export interface WakeStatus {
    supported: boolean;
    /** This user has recorded their "Hey Svara". */
    setUp: boolean;
    /**
     * Android: anyone's "Hey Svara" works without recordings (the phone's on-device recogniser checks the words).
     * false = this phone needs the owner's 3 recordings first (startWake rejects with SETUP_NEEDED).
     */
    anyone?: boolean;
    /** Listening was turned on (persists across restarts; the user is offered one tap to resume after a reboot). */
    enabled: boolean;
    running: boolean;
    status: WakeRunState;
    error: string;
    /** "Display over other apps" allowed: the app opens straight away; otherwise a notification opens it. */
    openOverApps: boolean;
    batteryUnrestricted: boolean;
    notifications: boolean;
    /** Which app is listening: the Android service or the Windows desktop app (tray). */
    platform?: 'android' | 'desktop' | 'web';
    /** Desktop: Svara starts hidden in the tray when the user signs in, so "Hey Svara" works after a restart. */
    startWithSystem?: boolean;
}
export interface SvaraVoicePlugin {
    /** Current state of the microphone (and notification) permission, without asking. */
    checkPermissions(): Promise<VoicePermissions>;
    /**
     * Shows Android's own permission dialog (Capacitor's runtime-permission flow). Use this rather than getUserMedia on
     * Android: the WebView prompt can stay silent or fail after the user taps Allow.
     */
    requestPermissions(options?: {
        permissions?: ('microphone' | 'notifications')[];
    }): Promise<VoicePermissions>;
    getStatus(options: {
        userKey?: string;
        language?: SvaraVoiceLanguage;
    }): Promise<VoiceStatus>;
    /** Listen once (noise-suppressed, soft voice boosted, ends on silence). With verifySpeaker, also checks Voice ID. */
    /**
     * `alsoLanguages`: also recognise the same audio in these installed languages (at most two; one on low-memory phones),
     * returned as `alternatives`, so the owner can ask in any language whatever the app's voice language is.
     */
    /** `waitSeconds`: how long to wait for the first word (3–15, default 7; longer right after "Hey Svara"). */
    listen(options: {
        language: SvaraVoiceLanguage;
        userKey?: string;
        verifySpeaker?: boolean;
        maxSeconds?: number;
        waitSeconds?: number;
        alsoLanguages?: SvaraVoiceLanguage[]; /** Android: the phone's recogniser (on-device, else its speech service) — used after "Hey Svara". */
        phoneEngine?: boolean;
    }): Promise<{
        text: string; /** Mean word confidence 0–1. */
        confidence?: number;
        speechMs?: number;
        cancelled?: boolean;
        speaker?: SpeakerResult;
        alternatives?: {
            language: SvaraVoiceLanguage;
            text: string;
            confidence?: number;
        }[];
        /** Which recogniser heard it: Android's on-device one, or Vosk (+ noise filter). */ engine?: 'ondevice' | 'vosk'; /** A person who introduced themselves, recognised by voice; else ''. */
        person?: string; /** Microphone used. */
        route?: 'phone' | 'wired' | 'bluetooth'; /** Why on-device fell back to Vosk. */
        fallback?: string;
    }>;
    /** Listening settings (shared with "Hey Svara") and what this device supports. Android; defaults elsewhere. */
    getAudioOptions(): Promise<AudioOptions>;
    setAudioOptions(options: Partial<Pick<AudioOptions, 'denoise' | 'headsetMic' | 'wakeHeadset' | 'engine' | 'tones'>>): Promise<AudioOptions>;
    stop(): Promise<void>;
    /** `rate`: 0.5 (slow) … 1.5 (fast); default 0.9, a little slower than the system voice. */
    /** Rejects with code VOICE_MISSING when no Indian voice for `language` is installed — never a foreign accent or a wrong-language voice. */
    speak(options: {
        text: string;
        language: SvaraVoiceLanguage;
        rate?: number; /** A name from listVoices(); default: the saved choice, else the best Indian voice. */
        voice?: string;
    }): Promise<void>;
    /** Installed Indian voices for a language (gender only when the system names it) and the saved choice. */
    listVoices(options: {
        language: SvaraVoiceLanguage;
    }): Promise<{
        voices: {
            name: string;
            offline: boolean;
            quality: number;
            gender: 'female' | 'male' | '';
        }[];
        selected: string;
    }>;
    /** Saves the voice to use for a language (empty = automatic). */
    setVoice(options: {
        language: SvaraVoiceLanguage;
        voice: string;
    }): Promise<void>;
    /** Whether this device can speak `language`; `installable` = the system voice installer can be opened (Android). */
    voiceAvailable(options: {
        language: SvaraVoiceLanguage;
    }): Promise<{
        available: boolean;
        installable: boolean;
    }>;
    /** Open the system's voice-data installer (Android Google TTS); `opened: false` elsewhere. */
    installVoice(options?: {
        language?: SvaraVoiceLanguage;
    }): Promise<{
        opened: boolean;
    }>;
    /** Offline voice model for a language: on the device, or (Google Play install) downloadable as a language pack. */
    languagePack(options: {
        language: SvaraVoiceLanguage;
    }): Promise<{
        language: SvaraVoiceLanguage;
        installed: boolean;
        bundled: boolean;
    }>;
    /** Downloads that language pack from Google Play ("languagePack" events give progress). */
    downloadLanguagePack(options: {
        language: SvaraVoiceLanguage;
    }): Promise<{
        language: SvaraVoiceLanguage;
        status: LanguagePackStatus;
    }>;
    /** Voice ID setup: start, record `required` samples (one phrase each), then finish. */
    /** With `personName` ("this is Ananth"): a named voice for the people list (3 sentences) instead of the owner's Voice ID. */
    startEnrollment(options: {
        userKey: string;
        language: SvaraVoiceLanguage;
        personName?: string;
    }): Promise<{
        required: number;
        collected: number;
        person?: string;
    }>;
    /** People Svara knows by voice (names only). `available`: the speaker model is on this phone. */
    listPeople(options: {
        userKey: string;
    }): Promise<{
        people: {
            id: string;
            name: string;
            createdAt: number;
        }[];
        available: boolean;
    }>;
    deletePerson(options: {
        userKey: string;
        id: string;
    }): Promise<{
        deleted: boolean;
    }>;
    recordEnrollmentSample(): Promise<{
        accepted: boolean;
        reason?: 'no_speech' | 'too_short' | 'cancelled';
        collected: number;
        required: number;
        text?: string;
    }>;
    finishEnrollment(): Promise<{
        enrolled: boolean;
        quality?: number;
        reason?: 'more_samples' | 'inconsistent';
        collected?: number;
        required?: number;
    }>;
    cancelEnrollment(): Promise<void>;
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
    /** "Hey Svara" setup: the owner says the phrase `required` (3) times. */
    startWakeEnrollment(options: {
        userKey: string;
        language: SvaraVoiceLanguage;
    }): Promise<{
        required: number;
        collected: number;
    }>;
    recordWakeSample(): Promise<{
        accepted: boolean;
        reason?: 'no_speech' | 'too_short' | 'too_long' | 'cancelled';
        collected: number;
        required: number;
    }>;
    /**
     * Saves the profile from the takes that agree. `one_more`: no three takes agree yet, record once more (up to six takes).
     * `restart`: six takes and none alike, start again. `relaxed`: saved from the closest takes with a wider threshold.
     */
    finishWakeEnrollment(): Promise<{
        enrolled: boolean;
        quality?: number;
        relaxed?: boolean;
        reason?: 'more_samples' | 'one_more' | 'restart';
        collected?: number;
        required?: number;
    }>;
    cancelWakeEnrollment(): Promise<void>;
    deleteWakeProfile(options: {
        userKey: string;
    }): Promise<{
        deleted: boolean;
    }>;
    /** Start background listening. Call while the app is on screen (Android rule). */
    startWake(options: {
        userKey: string;
        language: SvaraVoiceLanguage;
        sensitivity?: WakeSensitivity;
        requireVoiceId?: boolean; /** Android: close the microphone while the screen is off (default true; battery). */
        pauseScreenOff?: boolean; /** Android: Svara's answer server (https), so "Hey Svara" answers questions with the app closed. */
        askUrl?: string;
    }): Promise<WakeStatus>;
    /** Android: the small "Hey Svara" card over other apps (needs "Display over other apps"); show/update or hide. */
    wakePopup(options: {
        show: boolean;
        state?: 'listening' | 'thinking' | 'speaking' | 'idle';
        title?: string;
        text?: string;
        heard?: string;
    }): Promise<void>;
    /** Android: media volume back to where it was before "Hey Svara" raised it. */
    restoreVolume(): Promise<void>;
    /** Android: raise media volume so an answer is heard (50 %, 70 % on the speaker in noise; never lowers). */
    boostVolume(options: {
        noisy?: boolean;
    }): Promise<void>;
    stopWake(options?: {
        userKey?: string;
    }): Promise<WakeStatus>;
    getWakeStatus(options?: {
        userKey?: string;
    }): Promise<WakeStatus>;
    /** True once if the app was just opened by "Hey Svara". */
    consumeWakeLaunch(): Promise<{
        woke: boolean; /** Recognised speaker of "Hey Svara", or ''. */
        person?: string; /** A request heard with the app closed that the app must do ("call Amma"), or ''. */
        command?: string;
    }>;
    openWakeSettings(options: {
        panel: 'overlay' | 'battery' | 'notifications' | 'microphone' | 'listeningNotice';
    }): Promise<{
        opened: boolean;
    }>;
    /** Desktop only: start with Windows (hidden in the tray). */
    setStartWithSystem(options: {
        enabled: boolean;
    }): Promise<WakeStatus>;
    /**
     * Android: fingerprint/face or the phone's own screen lock, for when Voice ID can't decide. Svara only learns success.
     * `not_secure`: the phone has no screen lock. Browser/Windows: `unavailable` (the app uses its Svara PIN there).
     */
    authenticate(options: {
        reason: string;
    }): Promise<{
        authenticated: boolean;
        reason?: 'not_secure' | 'cancelled' | 'unavailable' | 'error';
    }>;
    addListener(event: 'wake', fn: (e: {
        source: 'service' | 'launch' | 'background'; /** Who said it, when recognised; else ''. */
        person?: string; /** A request heard with the app closed that the app must do now ("call Amma"). */
        command?: string;
    }) => void): Promise<PluginListenerHandle>;
    /** The card over other apps was closed (×) or tapped (opens the app). */
    addListener(event: 'wakePopup', fn: (e: {
        action: 'closed' | 'opened' | 'speak';
    }) => void): Promise<PluginListenerHandle>;
    /** Browser only: a sentence was checked against “Hey Svara” (matched or not). */
    addListener(event: 'wakeHeard', fn: (e: {
        matched: boolean; /** Android: phrase distance, limit, background noise RMS, whether the recogniser heard the words. */
        distance?: number;
        limit?: number;
        noise?: number;
        words?: boolean;
        reason?: string;
    }) => void): Promise<PluginListenerHandle>;
    addListener(event: 'wakeStatus', fn: (e: {
        status: WakeRunState;
        error: string;
    }) => void): Promise<PluginListenerHandle>;
    addListener(event: 'languagePack', fn: (e: {
        language: SvaraVoiceLanguage;
        status: LanguagePackStatus;
        percent: number;
        total: number;
    }) => void): Promise<PluginListenerHandle>;
    addListener(event: 'level', fn: (e: {
        level: number;
        speaking: boolean;
    }) => void): Promise<PluginListenerHandle>;
    addListener(event: 'partial', fn: (e: {
        text: string;
    }) => void): Promise<PluginListenerHandle>;
    removeAllListeners(): Promise<void>;
}
