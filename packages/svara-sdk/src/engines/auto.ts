import type { VoiceEngine } from '../types.js';
import { capacitorVoiceEngine, type SvaraVoiceBridge } from './capacitor.js';
import { webSpeechEngine } from './web-speech.js';

/**
 * Best engine for where the app runs: the native Svara voice plugin inside the Android app (on-device recognition +
 * Voice ID), otherwise the browser's Web Speech API (no Voice ID; spoken personal commands then need authenticate()).
 */
export function autoVoiceEngine(plugin?: SvaraVoiceBridge): VoiceEngine {
  const platform = (globalThis as { Capacitor?: { getPlatform?: () => string } }).Capacitor?.getPlatform?.();
  if (plugin && platform === 'android') return capacitorVoiceEngine(plugin);
  return webSpeechEngine();
}
