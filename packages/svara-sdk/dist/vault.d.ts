/**
 * Per-user encrypted storage. Every user of the host app gets their own AES-256-GCM key; records are bound to
 * (userKey, name) through AES-GCM additional data, so one user's ciphertext can never be read as another user's,
 * nor moved to a different record name. Keys are non-extractable WebCrypto keys (or platform keystore keys via a
 * custom backend) and never leave the device.
 */
export interface VaultRecord {
    iv: Uint8Array<ArrayBuffer>;
    ct: Uint8Array<ArrayBuffer>;
    v: 1;
}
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
/** SHA-256 hex. Used to derive opaque per-user keys so raw user ids are never stored or passed to native code. */
export declare function sha256Hex(text: string): Promise<string>;
export declare function userKeyFor(appId: string, userId: string): Promise<string>;
export declare class SecureVault {
    private readonly backend;
    readonly userKey: string;
    private readonly onError;
    private keyPromise?;
    constructor(backend: VaultBackend, userKey: string, onError?: (e: string) => void);
    private key;
    private id;
    setBytes(name: string, bytes: Uint8Array): Promise<void>;
    /** Returns undefined when absent. A record that fails authentication is reported and left untouched (never silently deleted). */
    getBytes(name: string): Promise<Uint8Array<ArrayBuffer> | undefined>;
    set<T>(name: string, value: T): Promise<void>;
    get<T>(name: string): Promise<T | undefined>;
    delete(name: string): Promise<void>;
    names(prefix?: string): Promise<string[]>;
    /** Remove every record and the key itself. After this nothing previously stored for this user can be decrypted. */
    destroy(): Promise<void>;
}
/** In-memory backend (tests, SSR, or hosts that provide their own persistence). */
export declare class MemoryVaultBackend implements VaultBackend {
    private k;
    private d;
    getKey(u: string): Promise<CryptoKey | undefined>;
    putKey(u: string, key: CryptoKey): Promise<void>;
    deleteKey(u: string): Promise<void>;
    get(id: string): Promise<{
        iv: Uint8Array<ArrayBuffer>;
        ct: Uint8Array<ArrayBuffer>;
        v: 1;
    } | undefined>;
    put(id: string, r: VaultRecord): Promise<void>;
    delete(id: string): Promise<void>;
    keys(prefix: string): Promise<string[]>;
    /** Test helper: raw access to stored ciphertext. */
    raw(id: string): VaultRecord | undefined;
}
/** Browser / WebView backend: non-extractable CryptoKeys and ciphertext in IndexedDB. */
export declare class IndexedDbVaultBackend implements VaultBackend {
    private readonly dbName;
    private dbp?;
    constructor(dbName?: string);
    private db;
    private run;
    getKey(u: string): Promise<CryptoKey | undefined>;
    putKey(u: string, key: CryptoKey): Promise<void>;
    deleteKey(u: string): Promise<void>;
    get(id: string): Promise<VaultRecord | undefined>;
    put(id: string, r: VaultRecord): Promise<void>;
    delete(id: string): Promise<void>;
    keys(prefix: string): Promise<string[]>;
}
