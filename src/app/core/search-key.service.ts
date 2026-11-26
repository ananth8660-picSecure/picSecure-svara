import { Injectable, inject, signal } from '@angular/core';
import { SvaraCoreService } from './svara-core.service';

const KEY = 'web-search.brave-key';

/**
 * The owner's own Brave Search API key (optional), kept only inside the encrypted per-user vault — never in plain
 * storage, logs or backups outside the vault. Without it Svara still answers from Wikipedia and DuckDuckGo.
 */
@Injectable({ providedIn: 'root' })
export class SearchKeyService {
  private core = inject(SvaraCoreService);
  readonly hasKey = signal(false);
  private cached: string | null = null;

  async get(): Promise<string> {
    if (this.cached !== null) return this.cached;
    const v = await (await this.core.vault()).get<string>(KEY).catch(() => null);
    this.cached = typeof v === 'string' ? v : '';
    this.hasKey.set(!!this.cached);
    return this.cached;
  }
  async set(key: string): Promise<void> {
    const k = key.trim();
    if (!/^[A-Za-z0-9_-]{16,128}$/.test(k)) throw new Error('INVALID_KEY');
    await (await this.core.vault()).set(KEY, k);
    this.cached = k; this.hasKey.set(true);
  }
  async clear(): Promise<void> {
    await (await this.core.vault()).delete(KEY);
    this.cached = ''; this.hasKey.set(false);
  }
}
