/** Remove Telugu/Hindi case suffixes the speaker attaches to a name ("రవికి" → "రవి"). */
export declare function cleanName(raw: string): string;
export declare function romanize(text: string): string;
/** Spelling-tolerant phonetic key per word: "Sreeja"/"శ్రీజ" → "srij", "Amma"/"అమ్మ" → "am". */
export declare function phoneticKey(name: string): string;
/** Rank candidates by how well `query` matches their name (exact, word, prefix, substring), across scripts. */
export declare function findByName<T>(items: readonly T[], query: string, name: (item: T) => string): T[];
export declare function listNames(names: string[], lang: 'en' | 'te' | 'hi', max?: number): string;
