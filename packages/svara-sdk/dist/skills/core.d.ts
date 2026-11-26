import type { Skill } from '../types.js';
/** Built-in skill every host gets: time, date, and "who am I". No network, no stored data. */
export declare function coreSkill(options?: {
    now?: () => Date;
}): Skill;
