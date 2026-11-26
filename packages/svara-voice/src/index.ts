import { registerPlugin } from '@capacitor/core';
import type { SvaraVoicePlugin } from './definitions.js';

export const SvaraVoice = registerPlugin<SvaraVoicePlugin>('SvaraVoice', {
  web: () => import('./web.js').then(m => new m.SvaraVoiceWeb())
});

export * from './definitions.js';
