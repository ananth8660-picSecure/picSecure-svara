import type { Intent, Lang, Skill } from './types.js';
import { compilePattern, matchPattern, normalize, type CompiledPattern } from './patterns.js';
import { expandPattern, soundForm, soundScore, type SoundForm } from './fuzzy.js';

export interface RouteMatch { skill: Skill; intentId: string; intent: Intent; slots: Record<string, string>; lang: Lang; /** True when matched by sound, not spelling. */ fuzzy?: boolean }

interface Entry { skill: Skill; intentId: string; intent: Intent; pattern: CompiledPattern }

const LANGS: Lang[] = ['en', 'te', 'hi'];

/** Compiles every skill pattern once; matching is a linear scan over pre-built regexes (no per-call compilation). */
export class IntentRouter {
  private entries: Entry[] = [];
  private sounds: { e: Entry; form: SoundForm }[] = [];
  /** Minimum sound-alike score (0..1) for a match when no pattern matches exactly. */
  static readonly SOUND_THRESHOLD = 0.8;

  constructor(skills: readonly Skill[]) {
    const ids = new Set<string>();
    for (const skill of skills) {
      if (!/^[a-z][\w.-]*$/i.test(skill.id)) throw new Error(`Invalid skill id "${skill.id}"`);
      if (ids.has(skill.id)) throw new Error(`Duplicate skill id "${skill.id}"`);
      ids.add(skill.id);
      for (const [intentId, intent] of Object.entries(skill.intents)) {
        let count = 0;
        for (const lang of LANGS) for (const source of intent.patterns[lang] ?? []) {
          const entry = { skill, intentId, intent, pattern: compilePattern(source, lang) };
          this.entries.push(entry);
          for (const sentence of expandPattern(source) ?? []) { this.sounds.push({ e: entry, form: soundForm(sentence) }); }
          count++;
        }
        if (!count) throw new Error(`Intent ${skill.id}.${intentId} has no patterns`);
      }
    }
  }

  /**
   * Best match wins: most literal (non-slot) text, then shortest captured slots. The match's pattern language is reported
   * so a Telugu sentence gets a Telugu answer even when the app language is English.
   */
  match(text: string): RouteMatch | null {
    const normalized = normalize(text);
    if (!normalized) return null;
    let best: { e: Entry; slots: Record<string, string>; spec: number; slotChars: number } | null = null;
    for (const e of this.entries) {
      const m = matchPattern(e.pattern, normalized);
      if (!m) continue;
      if (!best || m.specificity > best.spec || (m.specificity === best.spec && m.slotChars < best.slotChars)) {
        best = { e, slots: m.slots, spec: m.specificity, slotChars: m.slotChars };
      }
    }
    if (best) return { skill: best.e.skill, intentId: best.e.intentId, intent: best.e.intent, slots: best.slots, lang: best.e.pattern.lang };
    return this.soundMatch(text);
  }

  /** Same words spelled differently (another script, accent, dropped letters): best sound-alike slot-free pattern. */
  private soundMatch(text: string): RouteMatch | null {
    const said = soundForm(text);
    if (!said.keys.length) return null;
    let top: { e: Entry; score: number; gap: number; total: number } | null = null;
    for (const { e, form } of this.sounds) {
      const score = soundScore(said, form);
      if (score < IntentRouter.SOUND_THRESHOLD) continue;
      // Ties: the pattern with the same number of words, then the one with more evidence.
      const gap = Math.abs(form.keys.length - said.keys.length);
      // One or two words ('ledu', 'nothing') only match a pattern of the same length: "ledu" must not become "how old
      // are you", nor "nothing" a compliment. Longer sentences keep the one-word slack for dropped/extra words.
      if (said.keys.length <= 2 && gap > 0) continue;
      if (!top || score > top.score || (score === top.score && (gap < top.gap || (gap === top.gap && form.total > top.total)))) top = { e, score, gap, total: form.total };
    }
    return top ? { skill: top.e.skill, intentId: top.e.intentId, intent: top.e.intent, slots: {}, lang: top.e.pattern.lang, fuzzy: true } : null;
  }
}
