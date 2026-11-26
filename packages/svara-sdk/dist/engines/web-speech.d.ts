import type { VoiceEngine } from '../types.js';
/**
 * Browser fallback using the Web Speech API. It cannot identify speakers, so spoken personal/sensitive commands
 * fall back to the host's authenticate() (or are refused). Recognition in Chrome may use Google's servers.
 */
export declare function webSpeechEngine(): VoiceEngine;
