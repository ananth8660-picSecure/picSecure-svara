// Shared release helpers: one version everywhere, Android versionCode, native fingerprint, zip, signed manifests.
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { deflateRawSync } from 'node:zlib';

// ───────── version ─────────

export const readJson = p => JSON.parse(readFileSync(p, 'utf8'));
export const SEMVER = /^(\d+)\.(\d+)\.(\d+)$/;

export function parseVersion(v) {
  const m = SEMVER.exec(v);
  if (!m) throw new Error(`Version must look like 8.3.0 (got "${v}")`);
  const [maj, min, pat] = m.slice(1).map(Number);
  if (min > 99 || pat > 99) throw new Error('Minor and patch must be 0–99 (they form the Android versionCode)');
  return [maj, min, pat];
}

/** 8.3.1 → 80301. Always increases with the version, as Google Play requires. */
export const versionCode = v => { const [a, b, c] = parseVersion(v); return a * 10000 + b * 100 + c; };

export function compareVersions(a, b) {
  const x = parseVersion(a), y = parseVersion(b);
  for (let i = 0; i < 3; i++) if (x[i] !== y[i]) return x[i] < y[i] ? -1 : 1;
  return 0;
}

export function bump(v, part) {
  const [a, b, c] = parseVersion(v);
  if (part === 'major') return `${a + 1}.0.0`;
  if (part === 'minor') return `${a}.${b + 1}.0`;
  return `${a}.${b}.${c + 1}`;
}

/** Writes the version into package.json and the app's displayed version. */
export function setVersion(root, v) {
  parseVersion(v);
  const pkgPath = join(root, 'package.json');
  const pkg = readJson(pkgPath);
  pkg.version = v;
  writeFileSync(pkgPath, JSON.stringify(pkg, null, 2) + '\n');
  syncAppVersion(root);
}

export function syncAppVersion(root) {
  const v = readJson(join(root, 'package.json')).version;
  parseVersion(v);
  const file = join(root, 'src/app/core/version.ts');
  const next = `/** Single source of the displayed app version. Must equal package.json "version" (guarded by scripts/test-ui-v80.mjs). */\nexport const APP_VERSION = '${v}';\n`;
  if (!existsSync(file) || readFileSync(file, 'utf8') !== next) writeFileSync(file, next);
  return v;
}

/** Sets versionCode / versionName in the generated Android project. Returns false when there is no project yet. */
export function syncGradle(androidDir, v) {
  const gradle = join(androidDir, 'app', 'build.gradle');
  if (!existsSync(gradle)) return false;
  let s = readFileSync(gradle, 'utf8');
  const code = versionCode(v);
  if (!/versionCode\s+\d+/.test(s) || !/versionName\s+"[^"]*"/.test(s)) throw new Error('android/app/build.gradle has no versionCode/versionName to update');
  s = s.replace(/versionCode\s+\d+/, `versionCode ${code}`).replace(/versionName\s+"[^"]*"/, `versionName "${v}"`);
  writeFileSync(gradle, s);
  return true;
}

// ───────── native fingerprint ─────────

/** Everything that ends up in the APK/AAB outside the web bundle. A live update must not need any change here. */
export const NATIVE_INPUTS = [
  'packages/svara-voice/android', 'android-native', 'branding/android', 'offline-models', 'capacitor.config.ts',
  'scripts/install-android-bridge.mjs', 'scripts/apply-svara-branding.py', 'scripts/configure-play-asset-pack.mjs',
  'scripts/install-bundled-vosk-models.py'
];
const TEXT = /\.(kt|java|xml|gradle|ts|mjs|js|py|json|md|pro|txt|conf|properties)$|README|SHA256SUMS/;

function files(root, rel) {
  const p = join(root, rel);
  if (!existsSync(p)) return [];
  if (statSync(p).isFile()) return [rel];
  return readdirSync(p).filter(n => n !== 'build' && n !== '.gradle').flatMap(n => files(root, join(rel, n)));
}

export function nativeFingerprint(root) {
  const h = createHash('sha256');
  const list = NATIVE_INPUTS.flatMap(r => files(root, r)).map(f => f.split(sep).join('/')).sort();
  for (const f of list) {
    let data = readFileSync(join(root, f));
    // Same hash on Windows (CRLF) and Linux/macOS (LF).
    if (TEXT.test(f)) data = Buffer.from(data.toString('utf8').replace(/\r\n/g, '\n'));
    h.update(f + '\0' + data.length + '\0'); h.update(data);
  }
  // Native plugins (any dependency that ships Android code) and their versions.
  const pkg = readJson(join(root, 'package.json'));
  const plugins = Object.entries(pkg.dependencies ?? {})
    .filter(([name]) => { try { return !!readJson(join(root, 'node_modules', name, 'package.json')).capacitor || name.startsWith('@capacitor/'); } catch { return name.startsWith('@capacitor/') || name.includes('capacitor'); } })
    .sort(([a], [b]) => a.localeCompare(b));
  h.update(JSON.stringify(plugins));
  return h.digest('hex');
}

export const NATIVE_RECORD = 'native-build.json';

/** Called when an APK/AAB is built: remembers which app versions share this native code. */
export function recordNativeBuild(root, v) {
  const file = join(root, NATIVE_RECORD);
  const rec = existsSync(file) ? readJson(file) : { builds: [] };
  const hash = nativeFingerprint(root);
  rec.builds = (rec.builds ?? []).filter(b => b.version !== v);
  rec.builds.push({ version: v, native: hash, builtAt: new Date().toISOString() });
  rec.builds.sort((a, b) => compareVersions(a.version, b.version));
  writeFileSync(file, JSON.stringify(rec, null, 2) + '\n');
  return hash;
}

/** App versions whose installed native code can run a web bundle built from the current tree. */
export function compatibleNatives(root) {
  const file = join(root, NATIVE_RECORD);
  if (!existsSync(file)) return { hash: nativeFingerprint(root), versions: [] };
  const hash = nativeFingerprint(root);
  return { hash, versions: readJson(file).builds.filter(b => b.native === hash).map(b => b.version) };
}

// ───────── zip (store/deflate, no dependencies) ─────────

const CRC = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
export function crc32(buf) { let c = 0xffffffff; for (const b of buf) c = CRC[(c ^ b) & 0xff] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; }

/** Zips a folder (paths relative to it, "/" separators, fixed timestamps so the same input gives the same zip). */
export function zipFolder(dir) {
  const entries = files(dir, '').map(f => f.split(sep).join('/')).sort();
  const chunks = [], central = [];
  let offset = 0;
  const DOS_TIME = 0, DOS_DATE = (2020 - 1980) << 9 | 1 << 5 | 1;
  for (const name of entries) {
    const data = readFileSync(join(dir, name));
    const deflated = deflateRawSync(data, { level: 9 });
    const useDeflate = deflated.length < data.length;
    const body = useDeflate ? deflated : data;
    const nameBuf = Buffer.from(name, 'utf8');
    const crc = crc32(data);
    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0); local.writeUInt16LE(20, 4); local.writeUInt16LE(0x0800, 6); local.writeUInt16LE(useDeflate ? 8 : 0, 8);
    local.writeUInt16LE(DOS_TIME, 10); local.writeUInt16LE(DOS_DATE, 12); local.writeUInt32LE(crc, 14);
    local.writeUInt32LE(body.length, 18); local.writeUInt32LE(data.length, 22); local.writeUInt16LE(nameBuf.length, 26); local.writeUInt16LE(0, 28);
    chunks.push(local, nameBuf, body);
    const cd = Buffer.alloc(46);
    cd.writeUInt32LE(0x02014b50, 0); cd.writeUInt16LE(20, 4); cd.writeUInt16LE(20, 6); cd.writeUInt16LE(0x0800, 8); cd.writeUInt16LE(useDeflate ? 8 : 0, 10);
    cd.writeUInt16LE(DOS_TIME, 12); cd.writeUInt16LE(DOS_DATE, 14); cd.writeUInt32LE(crc, 16); cd.writeUInt32LE(body.length, 20); cd.writeUInt32LE(data.length, 24);
    cd.writeUInt16LE(nameBuf.length, 28); cd.writeUInt32LE(offset, 42);
    central.push(cd, nameBuf);
    offset += 30 + nameBuf.length + body.length;
  }
  const cdBuf = Buffer.concat(central);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(entries.length, 8); end.writeUInt16LE(entries.length, 10);
  end.writeUInt32LE(cdBuf.length, 12); end.writeUInt32LE(offset, 16);
  return Buffer.concat([...chunks, cdBuf, end]);
}

// ───────── signed manifest ─────────

/** Stable JSON (sorted keys) — the exact bytes that are signed. Must match canonical() in src/app/core/update.service.ts. */
export function canonical(value) {
  if (Array.isArray(value)) return '[' + value.map(canonical).join(',') + ']';
  if (value && typeof value === 'object') return '{' + Object.keys(value).sort().map(k => JSON.stringify(k) + ':' + canonical(value[k])).join(',') + '}';
  return JSON.stringify(value);
}
export const SIGNING_CONTEXT = 'svara-live-update-v1\n';
export const sha256 = buf => createHash('sha256').update(buf).digest('hex');
