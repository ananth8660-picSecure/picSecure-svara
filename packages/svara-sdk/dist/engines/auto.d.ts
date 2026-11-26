import type { VoiceEngine } from '../types.js';
import { type SvaraVoiceBridge } from './capacitor.js';
/**
 * Best engine for where the app runs: the native Svara voice plugin inside the Android app (on-device recognition +
 * Voice ID), otherwise the browser's Web Speech API (no Voice ID; spoken personal commands then need authenticate()).
 */
export declare function autoVoiceEngine(plugin?: SvaraVoiceBridge): VoiceEngine;
