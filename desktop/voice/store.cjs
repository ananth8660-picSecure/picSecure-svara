'use strict';
// Encrypted per-user voice data (Voice ID profile, "Hey Svara" templates), same rules as Android's VoiceprintStore:
// AES-256-GCM, a key per user (HKDF from a master key that Windows DPAPI protects via Electron safeStorage), and the
// user key + record type bound as additional data, so one user's file can never be read as another's.
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');

const USER_KEY = /^[0-9a-f]{16,64}$/;
const NAME = /^[a-z]{2,16}$/;

class VoiceStore {
  constructor(dir, masterKey) {
    if (!Buffer.isBuffer(masterKey) || masterKey.length !== 32) throw new Error('Invalid master key');
    this.dir = dir; this.master = masterKey;
    fs.mkdirSync(dir, { recursive: true });
  }
  file(userKey, name) {
    if (!USER_KEY.test(userKey)) throw new Error('INVALID_USER_KEY');
    if (!NAME.test(name)) throw new Error('Invalid record name');
    return path.join(this.dir, `${userKey}.${name}`);
  }
  key(userKey) { return Buffer.from(crypto.hkdfSync('sha256', this.master, Buffer.from('svara-desktop-voice'), Buffer.from(userKey), 32)); }
  aad(userKey, name) { return Buffer.from(`svara.${name}.v1:${userKey}`); }

  has(userKey, name) { return fs.existsSync(this.file(userKey, name)); }

  save(userKey, name, plain) {
    const iv = crypto.randomBytes(12);
    const c = crypto.createCipheriv('aes-256-gcm', this.key(userKey), iv);
    c.setAAD(this.aad(userKey, name));
    const ct = Buffer.concat([c.update(plain), c.final()]);
    const target = this.file(userKey, name), tmp = target + '.tmp';
    fs.writeFileSync(tmp, Buffer.concat([Buffer.from([1, 12]), iv, c.getAuthTag(), ct]), { mode: 0o600 });
    fs.renameSync(tmp, target);
  }

  /** Null when missing or unreadable (an unreadable record is removed so setup is simply offered again). */
  load(userKey, name) {
    const f = this.file(userKey, name);
    if (!fs.existsSync(f)) return null;
    try {
      const b = fs.readFileSync(f);
      if (b[0] !== 1 || b[1] !== 12) throw new Error('format');
      const d = crypto.createDecipheriv('aes-256-gcm', this.key(userKey), b.subarray(2, 14));
      d.setAAD(this.aad(userKey, name)); d.setAuthTag(b.subarray(14, 30));
      return Buffer.concat([d.update(b.subarray(30)), d.final()]);
    } catch { try { fs.unlinkSync(f); } catch { /* gone */ } return null; }
  }

  delete(userKey, name) { try { fs.unlinkSync(this.file(userKey, name)); return true; } catch { return false; } }
  deleteUser(userKey) {
    if (!USER_KEY.test(userKey)) throw new Error('INVALID_USER_KEY');
    let any = false;
    for (const f of fs.readdirSync(this.dir)) if (f.startsWith(userKey + '.')) { fs.unlinkSync(path.join(this.dir, f)); any = true; }
    return any;
  }

  saveVoice(userKey, p) {
    this.save(userKey, 'vp', Buffer.from(JSON.stringify({ v: 1, threshold: p.threshold, quality: p.quality, samples: p.samples, createdAt: p.createdAt, centroid: Array.from(p.centroid) })));
  }
  loadVoice(userKey) {
    const b = this.load(userKey, 'vp');
    if (!b) return null;
    try { const j = JSON.parse(b.toString('utf8')); return { ...j, centroid: Float32Array.from(j.centroid) }; } catch { this.delete(userKey, 'vp'); return null; }
  }
}

module.exports = { VoiceStore, USER_KEY };
