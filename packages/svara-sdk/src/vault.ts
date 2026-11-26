/**
 * Per-user encrypted storage. Every user of the host app gets their own AES-256-GCM key; records are bound to
 * (userKey, name) through AES-GCM additional data, so one user's ciphertext can never be read as another user's,
 * nor moved to a different record name. Keys are non-extractable WebCrypto keys (or platform keystore keys via a
 * custom backend) and never leave the device.
 */
export interface VaultRecord { iv: Uint8Array<ArrayBuffer>; ct: Uint8Array<ArrayBuffer>; v: 1 }

export interface VaultBackend {
  getKey(userKey: string): Promise<CryptoKey | undefined>;
  putKey(userKey: string, key: CryptoKey): Promise<void>;
  deleteKey(userKey: string): Promise<void>;
  get(id: string): Promise<VaultRecord | undefined>;
  put(id: string, record: VaultRecord): Promise<void>;
  delete(id: string): Promise<void>;
  /** Record ids starting with prefix. */
  keys(prefix: string): Promise<string[]>;
}

const enc = new TextEncoder();
const dec = new TextDecoder();

/** SHA-256 hex. Used to derive opaque per-user keys so raw user ids are never stored or passed to native code. */
export async function sha256Hex(text: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', enc.encode(text));
  return [...new Uint8Array(digest)].map(b => b.toString(16).padStart(2, '0')).join('');
}

export async function userKeyFor(appId: string, userId: string): Promise<string> {
  if (!appId || !userId) throw new Error('appId and user.id are required');
  return (await sha256Hex(`svara:v1:${appId}:${userId}`)).slice(0, 40);
}

export class SecureVault {
  private keyPromise?: Promise<CryptoKey>;
  constructor(private readonly backend: VaultBackend, readonly userKey: string, private readonly onError: (e: string) => void = () => undefined) {
    if (!/^[0-9a-f]{16,64}$/.test(userKey)) throw new Error('Invalid vault user key');
  }

  private key(): Promise<CryptoKey> {
    this.keyPromise ??= (async () => {
      const existing = await this.backend.getKey(this.userKey);
      if (existing) return existing;
      const key = await crypto.subtle.generateKey({ name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
      await this.backend.putKey(this.userKey, key);
      return key;
    })();
    this.keyPromise.catch(() => { this.keyPromise = undefined; });
    return this.keyPromise;
  }

  private id(name: string) {
    if (!/^[\w.:-]{1,120}$/.test(name)) throw new Error(`Invalid vault record name "${name}"`);
    return `${this.userKey}/${name}`;
  }

  async setBytes(name: string, bytes: Uint8Array): Promise<void> {
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const ct = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv, additionalData: enc.encode(this.id(name)) }, await this.key(), new Uint8Array(bytes)));
    await this.backend.put(this.id(name), { iv, ct, v: 1 });
  }

  /** Returns undefined when absent. A record that fails authentication is reported and left untouched (never silently deleted). */
  async getBytes(name: string): Promise<Uint8Array<ArrayBuffer> | undefined> {
    const record = await this.backend.get(this.id(name));
    if (!record) return undefined;
    try {
      return new Uint8Array(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: record.iv, additionalData: enc.encode(this.id(name)) }, await this.key(), record.ct));
    } catch {
      this.onError(`vault record "${name}" could not be authenticated`);
      return undefined;
    }
  }

  async set<T>(name: string, value: T): Promise<void> { await this.setBytes(name, enc.encode(JSON.stringify(value))); }

  async get<T>(name: string): Promise<T | undefined> {
    const bytes = await this.getBytes(name);
    if (!bytes) return undefined;
    try { return JSON.parse(dec.decode(bytes)) as T; } catch { this.onError(`vault record "${name}" is not valid JSON`); return undefined; }
  }

  async delete(name: string): Promise<void> { await this.backend.delete(this.id(name)); }

  async names(prefix = ''): Promise<string[]> {
    const base = `${this.userKey}/`;
    return (await this.backend.keys(base + prefix)).map(k => k.slice(base.length));
  }

  /** Remove every record and the key itself. After this nothing previously stored for this user can be decrypted. */
  async destroy(): Promise<void> {
    for (const id of await this.backend.keys(`${this.userKey}/`)) await this.backend.delete(id);
    await this.backend.deleteKey(this.userKey);
    this.keyPromise = undefined;
  }
}

/** In-memory backend (tests, SSR, or hosts that provide their own persistence). */
export class MemoryVaultBackend implements VaultBackend {
  private k = new Map<string, CryptoKey>();
  private d = new Map<string, VaultRecord>();
  async getKey(u: string) { return this.k.get(u); }
  async putKey(u: string, key: CryptoKey) { this.k.set(u, key); }
  async deleteKey(u: string) { this.k.delete(u); }
  async get(id: string) { const r = this.d.get(id); return r && { iv: r.iv.slice(), ct: r.ct.slice(), v: 1 as const }; }
  async put(id: string, r: VaultRecord) { this.d.set(id, { iv: r.iv.slice(), ct: r.ct.slice(), v: 1 }); }
  async delete(id: string) { this.d.delete(id); }
  async keys(prefix: string) { return [...this.d.keys()].filter(k => k.startsWith(prefix)); }
  /** Test helper: raw access to stored ciphertext. */
  raw(id: string) { return this.d.get(id); }
}

/** Browser / WebView backend: non-extractable CryptoKeys and ciphertext in IndexedDB. */
export class IndexedDbVaultBackend implements VaultBackend {
  private dbp?: Promise<IDBDatabase>;
  constructor(private readonly dbName = 'svara-vault') {}
  private db(): Promise<IDBDatabase> {
    this.dbp ??= new Promise((resolve, reject) => {
      const req = indexedDB.open(this.dbName, 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains('keys')) db.createObjectStore('keys');
        if (!db.objectStoreNames.contains('data')) db.createObjectStore('data');
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => { this.dbp = undefined; reject(req.error); };
    });
    return this.dbp;
  }
  private async run<T>(store: 'keys' | 'data', mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
    const db = await this.db();
    return new Promise<T>((resolve, reject) => {
      const tx = db.transaction(store, mode);
      const req = fn(tx.objectStore(store));
      tx.oncomplete = () => resolve(req.result);
      tx.onerror = () => reject(tx.error);
      tx.onabort = () => reject(tx.error);
    });
  }
  getKey(u: string) { return this.run<CryptoKey | undefined>('keys', 'readonly', s => s.get(u)); }
  async putKey(u: string, key: CryptoKey) { await this.run('keys', 'readwrite', s => s.put(key, u)); }
  async deleteKey(u: string) { await this.run('keys', 'readwrite', s => s.delete(u)); }
  get(id: string) { return this.run<VaultRecord | undefined>('data', 'readonly', s => s.get(id)); }
  async put(id: string, r: VaultRecord) { await this.run('data', 'readwrite', s => s.put(r, id)); }
  async delete(id: string) { await this.run('data', 'readwrite', s => s.delete(id)); }
  async keys(prefix: string) {
    const range = IDBKeyRange.bound(prefix, prefix + '￿');
    return (await this.run<IDBValidKey[]>('data', 'readonly', s => s.getAllKeys(range))).map(String);
  }
}
