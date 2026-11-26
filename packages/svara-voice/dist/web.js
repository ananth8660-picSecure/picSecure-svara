import { WebPlugin } from '@capacitor/core';
import { WebWake } from './web-wake.js';
const desktop = () => globalThis.svaraDesktop;
/**
 * Browser implementation. In the Windows desktop app every call goes to its offline engine (Vosk, Voice ID and
 * "Hey Svara", same as Android). In a plain browser, listen/enrollment report "unavailable" so the SDK falls back to
 * its web speech engine. Text-to-speech uses the system voice in both.
 */
/** Sentences (and ≤ 220-character pieces of very long ones), in order. */
export function splitForSpeech(text) {
    const out = [];
    for (const sentence of text.replace(/\s+/g, ' ').trim().split(/(?<=[.!?।…])\s+/u)) {
        let rest = sentence;
        while (rest.length > 220) {
            const cut = rest.lastIndexOf(' ', 220);
            out.push(rest.slice(0, cut > 80 ? cut : 220));
            rest = rest.slice(cut > 80 ? cut + 1 : 220);
        }
        if (rest)
            out.push(rest);
    }
    return out;
}
const INDIAN_NAMES = /india|indian|heera|ravi|kalpana|hemant|swara|neerja|prabhat|madhur|shruti|mohan|lekha|chitra|google/i;
/** The best installed voice for an Indian locale; English never falls back to a foreign accent if an en-IN voice exists. */
export async function pickIndianVoice(synth, locale) {
    let voices = synth.getVoices();
    if (!voices.length)
        voices = await new Promise(res => { const t = setTimeout(() => res(synth.getVoices()), 1200); synth.addEventListener?.('voiceschanged', () => { clearTimeout(t); res(synth.getVoices()); }, { once: true }); });
    const norm = (l) => l.replace('_', '-').toLowerCase();
    const want = locale.toLowerCase(), base = want.split('-')[0];
    const exact = voices.filter(v => norm(v.lang) === want);
    const score = (v) => (INDIAN_NAMES.test(v.name) ? 2 : 0) + (v.localService ? 1 : 0);
    if (exact.length)
        return exact.sort((a, b) => score(b) - score(a))[0];
    if (base !== 'en')
        return voices.find(v => norm(v.lang).startsWith(base)) ?? null;
    const indian = voices.find(v => norm(v.lang).startsWith('en') && INDIAN_NAMES.test(v.name) && !/\b(US|UK|United States|United Kingdom|Australia)\b/i.test(v.name));
    if (indian)
        return indian;
    // English with no Indian voice on this computer (Chrome on many PCs): a clear English voice is far better than
    // silence — British first (closest to Indian English), then any. Telugu / Hindi never fall back to another language.
    const en = voices.filter(v => norm(v.lang).startsWith('en'));
    return en.find(v => norm(v.lang) === 'en-gb' && /google/i.test(v.name)) ?? en.find(v => norm(v.lang) === 'en-gb') ?? en.find(v => v.localService) ?? en[0] ?? null;
}
/** Known Indian system voices (Windows / Edge / Chrome): which are women's and which are men's. */
const FEMALE = /heera|kalpana|neerja|swara|shruti|lekha|aarohi|ananya|kavya|pallavi|female/i;
const MALE = /ravi|hemant|prabhat|madhur|mohan|aarav|kunal|rehaan|male/i;
/** Every installed Indian voice for a locale (en-IN, te-IN, hi-IN), offline first. */
export async function indianVoices(synth, locale) {
    let voices = synth.getVoices();
    if (!voices.length)
        voices = await new Promise(res => { const t = setTimeout(() => res(synth.getVoices()), 1200); synth.addEventListener?.('voiceschanged', () => { clearTimeout(t); res(synth.getVoices()); }, { once: true }); });
    const want = locale.toLowerCase(), base = want.split('-')[0];
    return voices.filter(v => { const l = v.lang.replace('_', '-').toLowerCase(); return l === want || (base !== 'en' && l.startsWith(base)); })
        .sort((a, b) => Number(b.localService) - Number(a.localService));
}
const genderOf = (name) => FEMALE.test(name) ? 'female' : MALE.test(name) ? 'male' : '';
const VOICE_KEY = 'svara:tts-voice:';
export class SvaraVoiceWeb extends WebPlugin {
    /** Browser tab "Hey Svara" (same matcher as Android/Windows), created on first use. */
    webWakeRef;
    get webWake() { return this.webWakeRef ??= new WebWake((event, data) => this.notifyListeners(event, data)); }
    audio = { denoise: false, headsetMic: false, wakeHeadset: false, engine: 'vosk', tones: false, wakeDenoise: false, denoiseAvailable: false, onDeviceAvailable: false, headset: '', lastRoute: 'phone' };
    /** Browsers: their own noise handling; nothing to configure. */
    async getAudioOptions() { return { ...this.audio }; }
    /** Browsers keep no voiceprints. */
    async listPeople() { return { people: [], available: false }; }
    async deletePerson() { return { deleted: false }; }
    async setAudioOptions() { return { ...this.audio }; }
    async checkPermissions() {
        let microphone = 'prompt';
        try {
            microphone = (await navigator.permissions.query({ name: 'microphone' })).state;
        }
        catch { /* not supported */ }
        const n = typeof Notification === 'undefined' ? 'denied' : Notification.permission;
        return { microphone, notifications: n === 'default' ? 'prompt' : n };
    }
    async requestPermissions(options) {
        const want = options?.permissions ?? ['microphone'];
        let opened = false;
        if (want.includes('microphone')) {
            try {
                const s = await navigator.mediaDevices.getUserMedia({ audio: true });
                s.getTracks().forEach(t => t.stop());
                opened = true;
            }
            catch { /* reported below */ }
        }
        if (want.includes('notifications') && typeof Notification !== 'undefined' && Notification.permission === 'default')
            await Notification.requestPermission().catch(() => undefined);
        const now = await this.checkPermissions();
        // Browsers without the Permissions API: a stream we just opened means granted.
        return opened ? { ...now, microphone: 'granted' } : now;
    }
    wrap(p) {
        return p.catch(e => { throw Object.assign(new Error(e?.message ?? String(e)), { code: e?.code ?? 'ERROR' }); });
    }
    constructor() {
        super();
        const d = desktop();
        if (d)
            for (const event of ['level', 'partial', 'wake', 'wakeStatus'])
                d.on(event, data => this.notifyListeners(event, data));
    }
    /** Desktop call; errors carry the engine's code (e.g. MICROPHONE_DENIED) like native plugin errors. */
    async d(method, options = {}) {
        try {
            return await desktop().invoke(method, options);
        }
        catch (e) {
            const m = /([A-Z][A-Z_]{2,}): (.*)$/.exec(String(e?.message ?? e));
            throw Object.assign(new Error(m ? m[2] : String(e)), { code: m ? m[1] : 'ERROR' });
        }
    }
    async getStatus(o) {
        if (desktop())
            return this.d('getStatus', o);
        return { platform: 'web', languageModel: false, speakerModel: false, enrolled: false, noiseSuppressor: false, automaticGainControl: false, echoCanceler: false, microphone: 'prompt' };
    }
    async listen(o) { if (desktop())
        return this.d('listen', o); throw this.unavailable('On-device listening requires the Android or Windows app'); }
    async stop() { globalThis.speechSynthesis?.cancel(); if (desktop())
        await this.d('stop'); }
    /**
     * Indian voices: en-IN / te-IN / hi-IN, picking an installed Indian voice (Google, Microsoft Heera/Ravi/Kalpana/
     * Hemant…) rather than a foreign accent. Long answers are spoken sentence by sentence — browsers cut one long
     * utterance short — so the whole answer is read.
     */
    async speak({ text, language, rate, voice: voiceName }) {
        const synth = globalThis.speechSynthesis;
        if (!synth || !text?.trim())
            return;
        synth.cancel();
        const locale = { en: 'en-IN', te: 'te-IN', hi: 'hi-IN' }[language] ?? 'en-IN';
        // The owner's chosen voice for this language, else the best Indian one. No Indian voice → say so (never a
        // foreign accent, and never Telugu/Hindi read by an English voice).
        let chosen = null;
        try {
            chosen = (voiceName ?? localStorage.getItem(VOICE_KEY + language)) || null;
        }
        catch { /* storage blocked */ }
        const voice = (chosen ? (await indianVoices(synth, locale)).find(v => v.name === chosen) : null) ?? await pickIndianVoice(synth, locale);
        if (!voice)
            throw Object.assign(new Error(`No ${{ en: 'Indian English', te: 'Telugu', hi: 'Hindi' }[language]} voice is installed`), { code: 'VOICE_MISSING' });
        const r = Math.min(1.5, Math.max(0.5, rate ?? 0.9));
        const parts = splitForSpeech(text);
        await new Promise(resolve => {
            let i = 0, finished = false;
            const done = () => { if (finished)
                return; finished = true; clearTimeout(timer); resolve(); };
            // A system without a voice for the language may never fire "end": never leave the caller waiting.
            const timer = setTimeout(() => { synth.cancel(); done(); }, 3000 + text.length * 110 / Math.min(1, r));
            const next = () => {
                if (finished)
                    return;
                if (i >= parts.length) {
                    done();
                    return;
                }
                const u = new SpeechSynthesisUtterance(parts[i++]);
                u.lang = locale;
                if (voice)
                    u.voice = voice;
                u.rate = r;
                u.onend = next;
                u.onerror = done;
                synth.speak(u);
            };
            next();
        });
    }
    /** Indian voices this computer has for a language, with women's/men's where the voice name tells. */
    async listVoices({ language }) {
        const synth = globalThis.speechSynthesis;
        if (!synth)
            return { voices: [], selected: '' };
        const list = await indianVoices(synth, { en: 'en-IN', te: 'te-IN', hi: 'hi-IN' }[language]);
        let selected = '';
        try {
            selected = localStorage.getItem(VOICE_KEY + language) ?? '';
        }
        catch { /* storage blocked */ }
        return { voices: list.map(v => ({ name: v.name, offline: v.localService, quality: 0, gender: genderOf(v.name) })), selected };
    }
    async setVoice({ language, voice }) {
        try {
            if (voice)
                localStorage.setItem(VOICE_KEY + language, voice);
            else
                localStorage.removeItem(VOICE_KEY + language);
        }
        catch { /* storage blocked */ }
    }
    /** Whether an installed voice can read this language (te/hi need a voice of that language). */
    async voiceAvailable({ language }) {
        const synth = globalThis.speechSynthesis;
        if (!synth)
            return { available: false, installable: false };
        const voice = await pickIndianVoice(synth, { en: 'en-IN', te: 'te-IN', hi: 'hi-IN' }[language] ?? 'en-IN');
        return { available: !!voice, installable: false };
    }
    /** Windows app: all languages ship with it. Browser tab: no offline models (speech uses the browser). */
    async languagePack({ language }) {
        if (desktop()) {
            const s = await this.d('getStatus', { language }).catch(() => null);
            return { language, installed: !!s?.languageModel, bundled: !!s?.languageModel };
        }
        return { language, installed: false, bundled: false };
    }
    async downloadLanguagePack({ language }) { return { language, status: 'unavailable' }; }
    /** Browsers can't install voices; the app explains where to get one. */
    async installVoice() { return { opened: false }; }
    /** No OS biometric bridge in the browser or the Windows app: the host app asks for its Svara PIN instead. */
    async authenticate() { return { authenticated: false, reason: 'unavailable' }; }
    async startEnrollment(o) { if (desktop())
        return this.d('startEnrollment', o); throw this.unavailable('Voice ID requires the Android or Windows app'); }
    async recordEnrollmentSample() { if (desktop())
        return this.d('recordEnrollmentSample'); throw this.unavailable('Voice ID requires the Android or Windows app'); }
    async finishEnrollment() { if (desktop())
        return this.d('finishEnrollment'); throw this.unavailable('Voice ID requires the Android or Windows app'); }
    async cancelEnrollment() { if (desktop())
        await this.d('cancelEnrollment'); }
    async isEnrolled(o) { return desktop() ? this.d('isEnrolled', o) : { enrolled: false }; }
    async deleteVoiceProfile(o) { return desktop() ? this.d('deleteVoiceProfile', o) : { deleted: false }; }
    /** Why a browser can't listen: http://<IP> pages get no microphone (only https or localhost do). */
    wakeOff() {
        const insecure = typeof isSecureContext !== 'undefined' && !isSecureContext;
        return { supported: false, setUp: false, enabled: false, running: false, status: 'stopped', error: insecure ? 'INSECURE_CONTEXT' : '', openOverApps: false, batteryUnrestricted: false, notifications: false, platform: 'web' };
    }
    async startWakeEnrollment(o) { if (desktop())
        return this.d('startWakeEnrollment', o); return this.wrap(this.webWake.startEnrollment(o)); }
    async recordWakeSample() { if (desktop())
        return this.d('recordWakeSample'); return this.wrap(this.webWake.recordSample()); }
    async finishWakeEnrollment() { if (desktop())
        return this.d('finishWakeEnrollment'); return this.wrap(this.webWake.finishEnrollment()); }
    async cancelWakeEnrollment() { if (desktop())
        await this.d('cancelWakeEnrollment');
    else
        this.webWakeRef?.cancelEnrollment(); }
    async deleteWakeProfile(o) { return desktop() ? this.d('deleteWakeProfile', o) : this.wrap(this.webWake.delete(o)); }
    async startWake(o) { if (desktop())
        return this.d('startWake', o); if (!WebWake.supported())
        throw this.unavailable('This browser can’t listen for “Hey Svara”'); return this.wrap(this.webWake.start(o)); }
    async wakePopup(_o) { }
    async restoreVolume() { }
    async boostVolume(_o) { }
    async stopWake(o) { return desktop() ? this.d('stopWake', o) : WebWake.supported() ? this.webWake.stop(o) : this.wakeOff(); }
    async getWakeStatus(o) { return desktop() ? this.d('getWakeStatus', o) : WebWake.supported() ? this.webWake.status(o?.userKey) : this.wakeOff(); }
    async consumeWakeLaunch() { return desktop() ? this.d('consumeWakeLaunch') : { woke: false }; }
    async openWakeSettings(o) { return desktop() ? this.d('openWakeSettings', o) : { opened: false }; }
    async setStartWithSystem(o) { return desktop() ? this.d('setStartWithSystem', o) : this.wakeOff(); }
}
