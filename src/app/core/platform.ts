import { Capacitor } from '@capacitor/core';

/** Running inside the Svara Windows desktop app (its preload exposes the offline voice engine). */
export const DESKTOP = typeof window !== 'undefined' && !!(window as { svaraDesktop?: unknown }).svaraDesktop;
/** On-device voice (Vosk listening, Voice ID, "Hey Svara"): the Android app and the Windows desktop app. */
export const ON_DEVICE_VOICE = Capacitor.getPlatform() === 'android' || DESKTOP;
