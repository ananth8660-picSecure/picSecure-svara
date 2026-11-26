import type { Lang, SpeakerCheck, Utterance, VoiceEngine } from '../types.js';

/** Shape of the @picsecure/svara-voice Capacitor plugin used by this engine (kept here so the SDK has no hard dependency). */
export interface SvaraVoiceBridge {
  listen(options: { language: Lang; userKey: string; verifySpeaker: boolean; maxSeconds?: number }): Promise<{ text: string; speaker?: SpeakerCheck }>;
  stop(): Promise<void>;
  speak(options: { text: string; language: Lang }): Promise<void>;
  isEnrolled(options: { userKey: string }): Promise<{ enrolled: boolean }>;
  deleteVoiceProfile(options: { userKey: string }): Promise<{ deleted: boolean }>;
}

/** Native Android voice: noise-suppressed capture, on-device recognition, Voice ID and system text-to-speech. */
export function capacitorVoiceEngine(plugin: SvaraVoiceBridge, options: { maxSeconds?: number } = {}): VoiceEngine {
  return {
    name: 'svara-voice',
    speakerVerification: true,
    async listen({ lang, userKey, verifySpeaker, signal }) {
      if (signal?.aborted) throw new DOMException('Aborted', 'AbortError');
      const onAbort = () => { void plugin.stop().catch(() => undefined); };
      signal?.addEventListener('abort', onAbort, { once: true });
      try {
        const result = await plugin.listen({ language: lang, userKey, verifySpeaker, maxSeconds: options.maxSeconds ?? 10 });
        const utterance: Utterance = { text: result.text ?? '', source: 'voice', speaker: result.speaker ?? { checked: false, matched: false, reason: 'unsupported' } };
        return utterance;
      } finally { signal?.removeEventListener('abort', onAbort); }
    },
    speak: (text, lang) => plugin.speak({ text, language: lang }),
    stop: () => plugin.stop(),
    isEnrolled: async userKey => (await plugin.isEnrolled({ userKey })).enrolled,
    deleteVoiceProfile: async userKey => { await plugin.deleteVoiceProfile({ userKey }); }
  };
}
