import type { Lang } from './types.js';
import type { SvaraAssistant } from './assistant.js';

/** Enrollment calls of @picsecure/svara-voice (structural type, so the SDK does not depend on the plugin package). */
export interface VoiceIdBridge {
  startEnrollment(o: { userKey: string; language: Lang }): Promise<{ required: number; collected: number }>;
  recordEnrollmentSample(): Promise<{ accepted: boolean; reason?: string; collected: number; required: number }>;
  finishEnrollment(): Promise<{ enrolled: boolean; quality?: number; reason?: string; collected?: number; required?: number }>;
  cancelEnrollment(): Promise<void>;
  isEnrolled(o: { userKey: string }): Promise<{ enrolled: boolean }>;
  deleteVoiceProfile(o: { userKey: string }): Promise<{ deleted: boolean }>;
}

/** Phrases the user reads during setup: natural commands of 2–3 seconds, different sounds in each. */
export const VOICE_ID_PHRASES: Record<Lang, string[]> = {
  en: ['Hey Svara, this is my voice', 'Hey Svara, read my new messages', 'Hey Svara, who hasn’t paid rent this month', 'Hey Svara, remind me tomorrow at nine', 'Hey Svara, only I can give you commands'],
  te: ['హే స్వరా, ఇది నా గొంతు', 'హే స్వరా, నా కొత్త మెసేజ్‌లు చదువు', 'హే స్వరా, ఈ నెల అద్దె ఎవరు కట్టలేదు', 'హే స్వరా, రేపు ఉదయం తొమ్మిదికి గుర్తు చేయి', 'హే స్వరా, నా ఆదేశాలు మాత్రమే విను'],
  hi: ['हे स्वरा, यह मेरी आवाज़ है', 'हे स्वरा, मेरे नए मैसेज पढ़ो', 'हे स्वरा, इस महीने किराया किसने नहीं दिया', 'हे स्वरा, कल सुबह नौ बजे याद दिलाना', 'हे स्वरा, सिर्फ़ मेरी बात सुनो']
};

export type VoiceIdStep =
  | { kind: 'say'; phrase: string; collected: number; required: number }
  | { kind: 'retry'; phrase: string; reason: 'no_speech' | 'too_short' | 'inconsistent' | string; collected: number; required: number }
  | { kind: 'done'; quality: number };

/**
 * Guided Voice ID setup for the signed-in user:
 *   const setup = new VoiceIdSetup(SvaraVoice, assistant, 'te');
 *   let step = await setup.start();            // show step.phrase
 *   while (step.kind !== 'done') step = await setup.next();   // user reads the phrase each time
 */
export class VoiceIdSetup {
  private index = 0;
  private required = 5;
  constructor(private readonly bridge: VoiceIdBridge, private readonly assistant: SvaraAssistant, private readonly lang: Lang) {}

  private key(): string {
    const k = this.assistant.userKey;
    if (!k) throw new Error('Sign in before setting up Voice ID');
    return k;
  }
  private phrase() { const p = VOICE_ID_PHRASES[this.lang]; return p[this.index % p.length]; }

  async start(): Promise<VoiceIdStep> {
    await this.assistant.whenReady();
    const r = await this.bridge.startEnrollment({ userKey: this.key(), language: this.lang });
    this.required = r.required; this.index = 0;
    return { kind: 'say', phrase: this.phrase(), collected: 0, required: this.required };
  }

  /** Record the current phrase. Returns the next phrase, a retry, or done (after saving the encrypted voiceprint). */
  async next(): Promise<VoiceIdStep> {
    const r = await this.bridge.recordEnrollmentSample();
    if (!r.accepted) return { kind: 'retry', phrase: this.phrase(), reason: r.reason ?? 'too_short', collected: r.collected, required: r.required };
    this.index++;
    if (r.collected < r.required) return { kind: 'say', phrase: this.phrase(), collected: r.collected, required: r.required };
    const f = await this.bridge.finishEnrollment();
    if (f.enrolled) return { kind: 'done', quality: f.quality ?? 0 };
    return { kind: 'retry', phrase: this.phrase(), reason: f.reason ?? 'inconsistent', collected: f.collected ?? r.collected - 1, required: f.required ?? r.required };
  }

  cancel(): Promise<void> { return this.bridge.cancelEnrollment(); }
  async isEnrolled(): Promise<boolean> { return (await this.bridge.isEnrolled({ userKey: this.key() })).enrolled; }
  async remove(): Promise<boolean> { return (await this.bridge.deleteVoiceProfile({ userKey: this.key() })).deleted; }
}
