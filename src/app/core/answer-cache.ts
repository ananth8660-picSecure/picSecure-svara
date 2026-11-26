import { Injectable, inject } from '@angular/core';
import { SvaraCoreService } from './svara-core.service';

const KEY = 'answers.cache.v1';
const MAX = 300;
const DAY = 86_400_000;
interface Entry { v: string; at: number; ttl: number }

/**
 * Answers already looked up, kept on this device so the same question costs nothing and works offline:
 * general answers for 7 days, "now" answers (prices, news, scores, today) for 30 minutes, pictures for 3 days.
 * Stored inside the encrypted per-user vault (never in plain storage); at most 300 answers, oldest dropped first.
 */
@Injectable({ providedIn: 'root' })
export class AnswerCache {
  private core = inject(SvaraCoreService);
  private map: Map<string, Entry> | null = null;
  private loading: Promise<Map<string, Entry>> | null = null;
  private saveTimer: ReturnType<typeof setTimeout> | null = null;

  static key(kind: string, lang: string, question: string): string {
    return kind + '|' + lang + '|' + question.toLowerCase().normalize('NFC').replace(/[?？!।.,]/g, ' ').replace(/\s+/g, ' ').trim();
  }
  static ttl(kind: 'answer' | 'current' | 'images'): number { return kind === 'current' ? 30 * 60_000 : kind === 'images' ? 3 * DAY : 7 * DAY; }

  private load(): Promise<Map<string, Entry>> {
    if (this.map) return Promise.resolve(this.map);
    return this.loading ??= (async () => {
      const raw = await (await this.core.vault()).get<[string, Entry][]>(KEY).catch(() => null);
      this.map = new Map(Array.isArray(raw) ? raw.filter(e => Array.isArray(e) && typeof e[1]?.v === 'string') : []);
      return this.map;
    })().finally(() => { this.loading = null; });
  }

  async get(key: string, now = Date.now()): Promise<string | null> {
    const m = await this.load().catch(() => null);
    const e = m?.get(key);
    if (!e) return null;
    if (now - e.at > e.ttl) { m!.delete(key); this.persist(); return null; }
    m!.delete(key); m!.set(key, e); // most recently used last
    return e.v;
  }

  async set(key: string, value: string, ttl: number, now = Date.now()): Promise<void> {
    const m = await this.load().catch(() => null);
    if (!m || !value) return;
    m.delete(key); m.set(key, { v: value.slice(0, 4000), at: now, ttl });
    while (m.size > MAX) m.delete(m.keys().next().value!);
    this.persist();
  }

  /** Clears everything (Settings → clear data / sign-out). */
  async clear(): Promise<void> { this.map = new Map(); await (await this.core.vault()).delete(KEY).catch(() => undefined); }

  /** One encrypted write for a burst of changes. */
  private persist() {
    if (this.saveTimer) clearTimeout(this.saveTimer);
    this.saveTimer = setTimeout(() => { this.saveTimer = null; const m = this.map; if (m) void this.core.vault().then(v => v.set(KEY, [...m.entries()])).catch(() => undefined); }, 800);
  }
}
