import type { Skill } from '../types.js';
/** "25", "2 point 5", "twenty five", "one lakh twenty thousand", "రెండు వందలు" → number; null if it isn't a number. */
export declare function parseNumber(text: string): number | null;
export declare function formatNumber(n: number): string;
/** Offline arithmetic in words or digits: “what is 25 times 4”, “12 percent of 4500”, “25 ఇంటూ 4 ఎంత”, “square root of 144”. */
export declare function calcSkill(): Skill;
