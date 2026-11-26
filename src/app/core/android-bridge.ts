import { registerPlugin } from '@capacitor/core';
/** The native "SvaraAndroid" Capacitor plugin, registered exactly once. Each caller views it through its own typed slice. */
const SVARA_ANDROID = registerPlugin<object>('SvaraAndroid');
export function svaraAndroid<T extends object>(): T { return SVARA_ANDROID as T; }
