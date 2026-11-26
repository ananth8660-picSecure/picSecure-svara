import type { Localized, Skill } from '../types.js';
export interface ChatSkillOptions {
    random?: () => number;
    now?: () => Date;
    /** Who built Svara, for "who made you". Default "PicSecure". */
    maker?: string;
    /** Founder of the maker, for "who founded you". Omit to answer with the maker only. */
    founder?: string;
}
/** Everyday conversation: time-aware greetings, small talk, who made Svara, feelings, facts, help. Public, no stored data. */
export declare function chatSkill(options?: ChatSkillOptions): Skill;
/** What Svara can do offline; also used as the "didn't understand" follow-up. */
export declare const HELP: Localized;
