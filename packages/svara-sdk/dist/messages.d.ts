import type { Lang, Localized } from './types.js';
/** System replies, in every supported language. */
export declare const SYSTEM: {
    notRecognised: {
        en: string;
        te: string;
        hi: string;
    };
    sayAgainLonger: {
        en: string;
        te: string;
        hi: string;
    };
    locked: {
        en: string;
        te: string;
        hi: string;
    };
    identityRequired: {
        en: string;
        te: string;
        hi: string;
    };
    authFailed: {
        en: string;
        te: string;
        hi: string;
    };
    authReason: {
        en: string;
        te: string;
        hi: string;
    };
    notUnderstood: {
        en: string;
        te: string;
        hi: string;
    };
    /** Spoken when “Hey Svara” is heard, right before listening. */
    wakeAck: {
        en: string;
        te: string;
        hi: string;
    };
    cancelled: {
        en: string;
        te: string;
        hi: string;
    };
    confirmExpired: {
        en: string;
        te: string;
        hi: string;
    };
    yesOrNo: {
        en: string;
        te: string;
        hi: string;
    };
    listening: {
        en: string;
        te: string;
        hi: string;
    };
    failed: {
        en: string;
        te: string;
        hi: string;
    };
    signedOut: {
        en: string;
        te: string;
        hi: string;
    };
};
export declare function yesNo(normalized: string): 'yes' | 'no' | null;
export declare const pick: (lang: Lang) => (text: Localized) => string;
