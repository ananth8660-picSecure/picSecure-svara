import { Injectable, inject } from '@angular/core';
import { SvaraCoreService } from './svara-core.service';

export interface RecordingMeta { id: string; name: string; createdAt: number; durationMs?: number; mime: string }

const INDEX = 'recordings.index';
const audioName = (id: string) => `recordings.audio.${id}`;

/**
 * Voice notes encrypted at rest with the device owner's AES-256-GCM vault key (audio and names).
 * Recordings saved by older versions as plain IndexedDB blobs are migrated once, then the plain copies are deleted.
 */
@Injectable({ providedIn: 'root' })
export class SecureRecordingsService {
  private core = inject(SvaraCoreService);
  private migration?: Promise<void>;
  private lock: Promise<unknown> = Promise.resolve();

  /** Serialise index updates so concurrent saves/renames never overwrite each other. */
  private exclusive<T>(fn: () => Promise<T>): Promise<T> {
    const run = this.lock.then(fn);
    this.lock = run.catch(() => undefined);
    return run;
  }

  private async index(): Promise<RecordingMeta[]> { return (await (await this.core.vault()).get<RecordingMeta[]>(INDEX)) ?? []; }

  async list(): Promise<RecordingMeta[]> {
    await (this.migration ??= this.migrateLegacy());
    return [...await this.index()].sort((a, b) => b.createdAt - a.createdAt);
  }

  add(blob: Blob, meta: Omit<RecordingMeta, 'id' | 'mime'>): Promise<RecordingMeta> {
    return this.exclusive(async () => {
      const vault = await this.core.vault();
      const id = crypto.randomUUID();
      const record: RecordingMeta = { id, mime: blob.type || 'audio/webm', ...meta };
      await vault.setBytes(audioName(id), new Uint8Array(await blob.arrayBuffer()));
      await vault.set(INDEX, [...await this.index(), record]);
      return record;
    });
  }

  /** Returns null when the audio is missing or cannot be decrypted (never throws a decryption error at the UI). */
  async audio(id: string): Promise<{ blob: Blob; meta: RecordingMeta } | null> {
    const vault = await this.core.vault();
    const meta = (await this.index()).find(r => r.id === id);
    if (!meta) return null;
    const bytes = await vault.getBytes(audioName(id));
    return bytes ? { blob: new Blob([bytes], { type: meta.mime }), meta } : null;
  }

  rename(id: string, name: string): Promise<void> {
    return this.exclusive(async () => {
      const vault = await this.core.vault();
      await vault.set(INDEX, (await this.index()).map(r => r.id === id ? { ...r, name: name.slice(0, 60) } : r));
    });
  }

  remove(id: string): Promise<void> {
    return this.exclusive(async () => {
      const vault = await this.core.vault();
      await vault.delete(audioName(id));
      await vault.set(INDEX, (await this.index()).filter(r => r.id !== id));
    });
  }

  private migrateLegacy(): Promise<void> {
    return this.exclusive(async () => {
      if (typeof indexedDB === 'undefined') return;
      const exists = await new Promise<boolean>(resolve => {
        if (!('databases' in indexedDB)) { resolve(true); return; }
        indexedDB.databases().then(list => resolve(list.some(d => d.name === 'svara-recordings')), () => resolve(true));
      });
      if (!exists) return;
      const db = await new Promise<IDBDatabase | null>(resolve => {
        const req = indexedDB.open('svara-recordings', 1);
        req.onupgradeneeded = () => { if (!req.result.objectStoreNames.contains('audio')) req.result.createObjectStore('audio', { keyPath: 'id', autoIncrement: true }); };
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => resolve(null);
      });
      if (!db) return;
      try {
        const legacy = await new Promise<any[]>(resolve => {
          const req = db.transaction('audio', 'readonly').objectStore('audio').getAll();
          req.onsuccess = () => resolve(req.result ?? []); req.onerror = () => resolve([]);
        });
        if (!legacy.length) return;
        const vault = await this.core.vault();
        const index = await this.index();
        for (const old of legacy) {
          if (!(old?.blob instanceof Blob)) continue;
          const id = crypto.randomUUID();
          await vault.setBytes(audioName(id), new Uint8Array(await old.blob.arrayBuffer()));
          index.push({ id, name: String(old.name || 'Voice note').slice(0, 60), createdAt: Number(old.createdAt) || Date.parse(old.date) || Date.now(), durationMs: Number(old.durationMs) || undefined, mime: old.blob.type || 'audio/webm' });
          await vault.set(INDEX, index);
          // Delete the plain copy only after its encrypted copy and index entry are saved.
          await new Promise<void>(resolve => { const tx = db.transaction('audio', 'readwrite'); tx.objectStore('audio').delete(old.id); tx.oncomplete = () => resolve(); tx.onerror = () => resolve(); });
        }
      } finally { db.close(); }
    });
  }
}
