import * as ed from '@noble/ed25519';

/** Pure live-update checks (no Angular), shared with scripts/test-v83-release.mjs. */
export type Notes = { en: string; te: string; hi: string };
/** A full APK (sideloaded installs) for phones whose installed native code can't run the newest bundle. */
export interface ApkUpdate { version: string; url: string; sha256: string; size: number }
export interface Manifest { app: string; version: string; native: string[]; url: string; sha256: string; size: number; notes: Notes; released: string; apk?: ApkUpdate; signature: string }

/** The APK entry is usable: https on the update host, real SHA-256, sane size, newer than what is installed. */
export function usableApk(m: Manifest, origin: string, installed: string): ApkUpdate | null {
  const a = m.apk;
  if (!a || typeof a.url !== 'string' || typeof a.version !== 'string') return null;
  try { if (new URL(a.url).origin !== origin || !a.url.startsWith('https://')) return null; } catch { return null; }
  if (!/^[0-9a-f]{64}$/.test(a.sha256) || !(a.size > 0 && a.size <= 600 * 1024 * 1024)) return null;
  return newer(a.version, installed) ? a : null;
}

/** Must produce exactly the bytes signed by scripts/lib/release-tools.mjs (canonical + SIGNING_CONTEXT). */
export function canonical(value: unknown): string {
  if (Array.isArray(value)) return '[' + value.map(canonical).join(',') + ']';
  if (value && typeof value === 'object') return '{' + Object.keys(value).sort().map(k => JSON.stringify(k) + ':' + canonical((value as Record<string, unknown>)[k])).join(',') + '}';
  return JSON.stringify(value);
}
const SIGNING_CONTEXT = 'svara-live-update-v1\n';
const b64url = (s: string) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - s.length % 4) % 4)), c => c.charCodeAt(0));

export async function verifyManifest(m: Manifest, publicKey: string): Promise<boolean> {
  if (typeof m?.signature !== 'string') return false;
  const { signature, ...body } = m;
  try { return await ed.verifyAsync(b64url(signature), new TextEncoder().encode(SIGNING_CONTEXT + canonical(body)), b64url(publicKey)); }
  catch { return false; }
}

export function newer(a: string, b: string): boolean {
  const p = (v: string) => v.split('.').map(Number);
  const [x, y] = [p(a), p(b)];
  for (let i = 0; i < 3; i++) if ((x[i] ?? 0) !== (y[i] ?? 0)) return (x[i] ?? 0) > (y[i] ?? 0);
  return false;
}
