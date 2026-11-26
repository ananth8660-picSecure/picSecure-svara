import type { Intent, Lang, Skill } from './types.js';
export interface RouteMatch {
    skill: Skill;
    intentId: string;
    intent: Intent;
    slots: Record<string, string>;
    lang: Lang; /** True when matched by sound, not spelling. */
    fuzzy?: boolean;
}
/** Compiles every skill pattern once; matching is a linear scan over pre-built regexes (no per-call compilation). */
export declare class IntentRouter {
    private entries;
    private sounds;
    /** Minimum sound-alike score (0..1) for a match when no pattern matches exactly. */
    static readonly SOUND_THRESHOLD = 0.8;
    constructor(skills: readonly Skill[]);
    /**
     * Best match wins: most literal (non-slot) text, then shortest captured slots. The match's pattern language is reported
     * so a Telugu sentence gets a Telugu answer even when the app language is English.
     */
    match(text: string): RouteMatch | null;
    /** Same words spelled differently (another script, accent, dropped letters): best sound-alike slot-free pattern. */
    private soundMatch;
}
