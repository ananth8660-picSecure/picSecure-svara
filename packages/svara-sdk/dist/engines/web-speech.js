const LOCALES = { en: 'en-IN', te: 'te-IN', hi: 'hi-IN' };
/**
 * Browser fallback using the Web Speech API. It cannot identify speakers, so spoken personal/sensitive commands
 * fall back to the host's authenticate() (or are refused). Recognition in Chrome may use Google's servers.
 */
export function webSpeechEngine() {
    let active = null;
    return {
        name: 'web-speech',
        speakerVerification: false,
        listen({ lang, signal }) {
            return new Promise((resolve, reject) => {
                const w = globalThis;
                const Ctor = w.SpeechRecognition || w.webkitSpeechRecognition;
                if (!Ctor) {
                    reject(new Error('Speech recognition is not available in this browser'));
                    return;
                }
                const r = new Ctor();
                r.lang = LOCALES[lang];
                r.interimResults = false;
                r.continuous = false;
                r.maxAlternatives = 1;
                let text = '';
                r.onresult = (e) => { text = Array.from(e.results).map((x) => x[0].transcript).join(' '); };
                r.onerror = (e) => { active = null; if (e.error === 'no-speech' || e.error === 'aborted')
                    resolve({ text: '', source: 'voice' });
                else
                    reject(new Error(String(e.error))); };
                r.onend = () => { active = null; resolve({ text, source: 'voice', speaker: { checked: false, matched: false, reason: 'unsupported' } }); };
                signal?.addEventListener('abort', () => r.abort(), { once: true });
                active = r;
                r.start();
            });
        },
        speak(text, lang) {
            return new Promise(resolve => {
                const synth = globalThis.speechSynthesis;
                if (!synth) {
                    resolve();
                    return;
                }
                synth.cancel();
                const u = new SpeechSynthesisUtterance(text);
                u.lang = LOCALES[lang];
                u.onend = () => resolve();
                u.onerror = () => resolve();
                synth.speak(u);
            });
        },
        async stop() { active?.abort(); active = null; globalThis.speechSynthesis?.cancel(); },
        async isEnrolled() { return false; },
        async deleteVoiceProfile() { }
    };
}
