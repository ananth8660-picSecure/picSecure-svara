const enc = new TextEncoder();
const dec = new TextDecoder();
/** SHA-256 hex. Used to derive opaque per-user keys so raw user ids are never stored or passed to native code. */
export async function sha256Hex(text) {
    const digest = await crypto.subtle.digest('SHA-256', enc.encode(text));
    return [...new Uint8Array(digest)].map(b => b.toString(16).padStart(2, '0')).join('');
}
export async function userKeyFor(appId, userId) {
    if (!appId || !userId)
        throw new Error('appId and user.id are required');
    return (await sha256Hex(`svara:v1:${appId}:${userId}`)).slice(0, 40);
}
export class SecureVault {
    backend;
    userKey;
    onError;
    keyPromise;
    constructor(backend, userKey, onError = () => undefined) {
        this.backend = backend;
        this.userKey = userKey;
        this.onError = onError;
        if (!/^[0-9a-f]{16,64}$/.test(userKey))
            throw new Error('Invalid vault user key');
    }
    key() {
        this.keyPromise ??= (async () => {
            const existing = await this.backend.getKey(this.userKey);
            if (existing)
                return existing;
            const key = await crypto.subtle.generateKey({ name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
            await this.backend.putKey(this.userKey, key);
            return key;
        })();
        this.keyPromise.catch(() => { this.keyPromise = undefined; });
        return this.keyPromise;
    }
    id(name) {
        if (!/^[\w.:-]{1,120}$/.test(name))
            throw new Error(`Invalid vault record name "${name}"`);
        return `${this.userKey}/${name}`;
    }
    async setBytes(name, bytes) {
        const iv = crypto.getRandomValues(new Uint8Array(12));
        const ct = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv, additionalData: enc.encode(this.id(name)) }, await this.key(), new Uint8Array(bytes)));
        await this.backend.put(this.id(name), { iv, ct, v: 1 });
    }
    /** Returns undefined when absent. A record that fails authentication is reported and left untouched (never silently deleted). */
    async getBytes(name) {
        const record = await this.backend.get(this.id(name));
        if (!record)
            return undefined;
        try {
            return new Uint8Array(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: record.iv, additionalData: enc.encode(this.id(name)) }, await this.key(), record.ct));
        }
        catch {
            this.onError(`vault record "${name}" could not be authenticated`);
            return undefined;
        }
    }
    async set(name, value) { await this.setBytes(name, enc.encode(JSON.stringify(value))); }
    async get(name) {
        const bytes = await this.getBytes(name);
        if (!bytes)
            return undefined;
        try {
            return JSON.parse(dec.decode(bytes));
        }
        catch {
            this.onError(`vault record "${name}" is not valid JSON`);
            return undefined;
        }
    }
    async delete(name) { await this.backend.delete(this.id(name)); }
    async names(prefix = '') {
        const base = `${this.userKey}/`;
        return (await this.backend.keys(base + prefix)).map(k => k.slice(base.length));
    }
    /** Remove every record and the key itself. After this nothing previously stored for this user can be decrypted. */
    async destroy() {
        for (const id of await this.backend.keys(`${this.userKey}/`))
            await this.backend.delete(id);
        await this.backend.deleteKey(this.userKey);
        this.keyPromise = undefined;
    }
}
/** In-memory backend (tests, SSR, or hosts that provide their own persistence). */
export class MemoryVaultBackend {
    k = new Map();
    d = new Map();
    async getKey(u) { return this.k.get(u); }
    async putKey(u, key) { this.k.set(u, key); }
    async deleteKey(u) { this.k.delete(u); }
    async get(id) { const r = this.d.get(id); return r && { iv: r.iv.slice(), ct: r.ct.slice(), v: 1 }; }
    async put(id, r) { this.d.set(id, { iv: r.iv.slice(), ct: r.ct.slice(), v: 1 }); }
    async delete(id) { this.d.delete(id); }
    async keys(prefix) { return [...this.d.keys()].filter(k => k.startsWith(prefix)); }
    /** Test helper: raw access to stored ciphertext. */
    raw(id) { return this.d.get(id); }
}
/** Browser / WebView backend: non-extractable CryptoKeys and ciphertext in IndexedDB. */
export class IndexedDbVaultBackend {
    dbName;
    dbp;
    constructor(dbName = 'svara-vault') {
        this.dbName = dbName;
    }
    db() {
        this.dbp ??= new Promise((resolve, reject) => {
            const req = indexedDB.open(this.dbName, 1);
            req.onupgradeneeded = () => {
                const db = req.result;
                if (!db.objectStoreNames.contains('keys'))
                    db.createObjectStore('keys');
                if (!db.objectStoreNames.contains('data'))
                    db.createObjectStore('data');
            };
            req.onsuccess = () => resolve(req.result);
            req.onerror = () => { this.dbp = undefined; reject(req.error); };
        });
        return this.dbp;
    }
    async run(store, mode, fn) {
        const db = await this.db();
        return new Promise((resolve, reject) => {
            const tx = db.transaction(store, mode);
            const req = fn(tx.objectStore(store));
            tx.oncomplete = () => resolve(req.result);
            tx.onerror = () => reject(tx.error);
            tx.onabort = () => reject(tx.error);
        });
    }
    getKey(u) { return this.run('keys', 'readonly', s => s.get(u)); }
    async putKey(u, key) { await this.run('keys', 'readwrite', s => s.put(key, u)); }
    async deleteKey(u) { await this.run('keys', 'readwrite', s => s.delete(u)); }
    get(id) { return this.run('data', 'readonly', s => s.get(id)); }
    async put(id, r) { await this.run('data', 'readwrite', s => s.put(r, id)); }
    async delete(id) { await this.run('data', 'readwrite', s => s.delete(id)); }
    async keys(prefix) {
        const range = IDBKeyRange.bound(prefix, prefix + '￿');
        return (await this.run('data', 'readonly', s => s.getAllKeys(range))).map(String);
    }
}
