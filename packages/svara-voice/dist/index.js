import { registerPlugin } from '@capacitor/core';
export const SvaraVoice = registerPlugin('SvaraVoice', {
    web: () => import('./web.js').then(m => new m.SvaraVoiceWeb())
});
export * from './definitions.js';
