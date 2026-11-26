export * from './types.js';
export { createSvara, SvaraAssistant, detectLang, type SvaraConfig, type HistoryItem } from './assistant.js';
export { IntentRouter, type RouteMatch } from './router.js';
export { normalize, compilePattern, isWakeOnly } from './patterns.js';
export { SecureVault, MemoryVaultBackend, IndexedDbVaultBackend, userKeyFor, sha256Hex, type VaultBackend, type VaultRecord } from './vault.js';
export { SYSTEM, yesNo } from './messages.js';
export { coreSkill } from './skills/core.js';
export { chatSkill, HELP, type ChatSkillOptions } from './skills/chat.js';
export { calcSkill, parseNumber, formatNumber } from './skills/calc.js';
export { messagesSkill, type MessagesPort, type MessagesSkillOptions } from './skills/messages.js';
export { pgRentSkill, type RentPort, type RentSkillOptions, type RentDue, type RentPaid } from './skills/pg-rent.js';
export { capacitorVoiceEngine, type SvaraVoiceBridge } from './engines/capacitor.js';
export { webSpeechEngine } from './engines/web-speech.js';
export { autoVoiceEngine } from './engines/auto.js';
export { VoiceIdSetup, VOICE_ID_PHRASES, type VoiceIdBridge, type VoiceIdStep } from './voice-id.js';

/** Define a skill with full type checking. */
export function defineSkill<S extends import('./types.js').Skill>(skill: S): S { return skill; }
