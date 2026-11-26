/** Telugu / Devanagari → rough Latin; Latin passes through. */
export declare function toLatin(text: string): string;
/** Short words keep their vowel shape: "how"/"హౌ" → "a", "are"/"ఆర్" → "ar", "hello"/"హలో" → "al". For phrases with too few consonants. */
export declare function shortKey(word: string): string;
/** Consonant skeleton of one word: "founded" / "ఫౌండెడ్" → "fnd", "time" / "టైం" → "tn", "entha" / "ఎంత" → "nt". */
export declare function soundKey(word: string): string;
export interface SoundForm {
    keys: string[];
    short: string;
    total: number;
}
export declare function soundForm(text: string): SoundForm;
/**
 * Weighted F1 over words that sound alike, 0..1. Short skeletons ("hi", "who") never decide a match on their own:
 * a form needs at least 3 consonants of evidence.
 */
export declare function soundScore(said: SoundForm, pattern: SoundForm): number;
/** Every literal sentence a slot-free pattern can produce: "[the] time [now]" → "time", "the time", "time now", … (capped). */
export declare function expandPattern(source: string, cap?: number): string[] | null;
