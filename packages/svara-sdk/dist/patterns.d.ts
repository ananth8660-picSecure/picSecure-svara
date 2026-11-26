import type { Lang } from './types.js';
/** Lower-case, Unicode-normalise, drop punctuation (keeping Indic vowel signs), remove the wake phrase and politeness filler. */
export declare function normalize(input: string): string;
/** True when the text is only the wake phrase ("Hey Svara"). */
export declare function isWakeOnly(input: string): boolean;
export interface CompiledPattern {
    lang: Lang;
    source: string;
    regex: RegExp;
    specificity: number;
    slots: string[];
}
/** Compile `send {message} to {name}`, `(read|show) [my] messages` into an anchored regex. Throws on malformed patterns. */
export declare function compilePattern(source: string, lang: Lang): CompiledPattern;
export interface PatternMatch {
    slots: Record<string, string>;
    specificity: number;
    slotChars: number;
}
export declare function matchPattern(p: CompiledPattern, normalized: string): PatternMatch | null;
