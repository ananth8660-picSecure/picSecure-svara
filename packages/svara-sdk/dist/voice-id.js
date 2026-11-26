/** Phrases the user reads during setup: natural commands of 2–3 seconds, different sounds in each. */
export const VOICE_ID_PHRASES = {
    en: ['Hey Svara, this is my voice', 'Hey Svara, read my new messages', 'Hey Svara, who hasn’t paid rent this month', 'Hey Svara, remind me tomorrow at nine', 'Hey Svara, only I can give you commands'],
    te: ['హే స్వరా, ఇది నా గొంతు', 'హే స్వరా, నా కొత్త మెసేజ్‌లు చదువు', 'హే స్వరా, ఈ నెల అద్దె ఎవరు కట్టలేదు', 'హే స్వరా, రేపు ఉదయం తొమ్మిదికి గుర్తు చేయి', 'హే స్వరా, నా ఆదేశాలు మాత్రమే విను'],
    hi: ['हे स्वरा, यह मेरी आवाज़ है', 'हे स्वरा, मेरे नए मैसेज पढ़ो', 'हे स्वरा, इस महीने किराया किसने नहीं दिया', 'हे स्वरा, कल सुबह नौ बजे याद दिलाना', 'हे स्वरा, सिर्फ़ मेरी बात सुनो']
};
/**
 * Guided Voice ID setup for the signed-in user:
 *   const setup = new VoiceIdSetup(SvaraVoice, assistant, 'te');
 *   let step = await setup.start();            // show step.phrase
 *   while (step.kind !== 'done') step = await setup.next();   // user reads the phrase each time
 */
export class VoiceIdSetup {
    bridge;
    assistant;
    lang;
    index = 0;
    required = 5;
    constructor(bridge, assistant, lang) {
        this.bridge = bridge;
        this.assistant = assistant;
        this.lang = lang;
    }
    key() {
        const k = this.assistant.userKey;
        if (!k)
            throw new Error('Sign in before setting up Voice ID');
        return k;
    }
    phrase() { const p = VOICE_ID_PHRASES[this.lang]; return p[this.index % p.length]; }
    async start() {
        await this.assistant.whenReady();
        const r = await this.bridge.startEnrollment({ userKey: this.key(), language: this.lang });
        this.required = r.required;
        this.index = 0;
        return { kind: 'say', phrase: this.phrase(), collected: 0, required: this.required };
    }
    /** Record the current phrase. Returns the next phrase, a retry, or done (after saving the encrypted voiceprint). */
    async next() {
        const r = await this.bridge.recordEnrollmentSample();
        if (!r.accepted)
            return { kind: 'retry', phrase: this.phrase(), reason: r.reason ?? 'too_short', collected: r.collected, required: r.required };
        this.index++;
        if (r.collected < r.required)
            return { kind: 'say', phrase: this.phrase(), collected: r.collected, required: r.required };
        const f = await this.bridge.finishEnrollment();
        if (f.enrolled)
            return { kind: 'done', quality: f.quality ?? 0 };
        return { kind: 'retry', phrase: this.phrase(), reason: f.reason ?? 'inconsistent', collected: f.collected ?? r.collected - 1, required: f.required ?? r.required };
    }
    cancel() { return this.bridge.cancelEnrollment(); }
    async isEnrolled() { return (await this.bridge.isEnrolled({ userKey: this.key() })).enrolled; }
    async remove() { return (await this.bridge.deleteVoiceProfile({ userKey: this.key() })).deleted; }
}
