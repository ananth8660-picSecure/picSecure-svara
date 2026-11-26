/** Native Android voice: noise-suppressed capture, on-device recognition, Voice ID and system text-to-speech. */
export function capacitorVoiceEngine(plugin, options = {}) {
    return {
        name: 'svara-voice',
        speakerVerification: true,
        async listen({ lang, userKey, verifySpeaker, signal }) {
            if (signal?.aborted)
                throw new DOMException('Aborted', 'AbortError');
            const onAbort = () => { void plugin.stop().catch(() => undefined); };
            signal?.addEventListener('abort', onAbort, { once: true });
            try {
                const result = await plugin.listen({ language: lang, userKey, verifySpeaker, maxSeconds: options.maxSeconds ?? 10 });
                const utterance = { text: result.text ?? '', source: 'voice', speaker: result.speaker ?? { checked: false, matched: false, reason: 'unsupported' } };
                return utterance;
            }
            finally {
                signal?.removeEventListener('abort', onAbort);
            }
        },
        speak: (text, lang) => plugin.speak({ text, language: lang }),
        stop: () => plugin.stop(),
        isEnrolled: async (userKey) => (await plugin.isEnrolled({ userKey })).enrolled,
        deleteVoiceProfile: async (userKey) => { await plugin.deleteVoiceProfile({ userKey }); }
    };
}
