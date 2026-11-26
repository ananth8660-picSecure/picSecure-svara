import { Injectable, computed, signal } from '@angular/core';
import { Capacitor } from '@capacitor/core';
import { svaraAndroid } from './android-bridge';
import { APP_VERSION } from './version';
import { LIVE_UPDATE } from './update-config';
import type { ApkUpdate, Manifest, Notes } from './update-verify';
import { newer } from './version-compare';

// Loaded on demand so the updater and signature code are not part of the app's first download.
const updater = () => import('@capgo/capacitor-updater').then(m => m.CapacitorUpdater);
const verifier = () => import('./update-verify').then(m => m.verifyManifest);
const apkCheck = () => import('./update-verify').then(m => m.usableApk);

/** Full-app updates for sideloaded installs (android-native/kotlin/SvaraAppUpdater.kt). */
interface AppUpdater {
  appUpdateStatus(): Promise<{ supported: boolean; allowed: boolean; fromPlay: boolean; versionCode: number }>;
  openInstallPermission(): Promise<void>;
  downloadAppUpdate(o: { url: string; sha256: string; size: number }): Promise<{ ready: boolean }>;
  installAppUpdate(): Promise<void>;
  clearAppUpdate(): Promise<void>;
  addListener(e: 'appUpdateProgress', f: (x: { percent: number }) => void): Promise<{ remove(): Promise<void> }>;
}
const AppUpdate = svaraAndroid<AppUpdater>();

export type UpdateState = 'off' | 'idle' | 'checking' | 'upToDate' | 'downloading' | 'ready' | 'needsStore' | 'error'
  /** Full APK: offered / waiting for "Install unknown apps" / downloading / installer opened / failed. */
  | 'apkAvailable' | 'apkPermission' | 'apkDownloading' | 'apkInstalling' | 'apkError';
const READY = 'svara:update-ready', LAST = 'svara:last-run-version', NOTES = 'svara:update-notes', CHECKED = 'svara:update-checked', SNOOZE = 'svara:update-snooze';
/** "Later" only hides the update for this long; it keeps coming back until the user updates. */
const SNOOZE_MS = 4 * 3600_000;
const store = { get: (k: string) => { try { return localStorage.getItem(k); } catch { return null; } }, set: (k: string, v: string) => { try { localStorage.setItem(k, v); } catch { /* ignore */ } }, del: (k: string) => { try { localStorage.removeItem(k); } catch { /* ignore */ } } };

/**
 * Live updates (Android): new versions of the app's screens and logic arrive without reinstalling.
 * Only manifests signed with the developer's key are accepted; the download's SHA-256 is checked by the native
 * updater; a version that does not start is rolled back automatically. Native changes still need a store update.
 */
@Injectable({ providedIn: 'root' })
export class UpdateService {
  readonly native = Capacitor.getPlatform() === 'android';
  readonly state = signal<UpdateState>(this.native && LIVE_UPDATE.enabled ? 'idle' : 'off');
  readonly progress = signal(0);
  readonly readyVersion = signal('');
  readonly notes = signal<Notes | null>(null);
  /** Set once after an update was applied: the version now running. */
  readonly justUpdated = signal('');
  readonly dismissed = signal(false);
  readonly showBanner = computed(() => this.state() === 'ready' && !this.dismissed());
  /** "New version — Update" banner for a full APK update. */
  readonly showApkBanner = computed(() => this.state().startsWith('apk') && !this.dismissed());
  /** An update is waiting (also after "Later"): About and Settings keep offering it. */
  readonly hasUpdate = computed(() => ['ready', 'apkAvailable', 'apkError', 'apkPermission'].includes(this.state()));
  /** Why the last APK update failed (error code from the native updater). */
  readonly apkError = signal('');
  private apk: ApkUpdate | null = null;
  private readyId = '';
  private started = false;

  async init() {
    if (!this.native || this.started) return;
    this.started = true;
    // Tell the updater this version started fine; without it the previous version is restored on the next launch.
    const CapacitorUpdater = await updater();
    await CapacitorUpdater.notifyAppReady().catch(() => undefined);
    const last = store.get(LAST);
    if (last && newer(APP_VERSION, last)) {
      this.justUpdated.set(APP_VERSION);
      try { this.notes.set(JSON.parse(store.get(NOTES) ?? 'null')); } catch { /* none */ }
      store.del(READY);
      void AppUpdate.clearAppUpdate().catch(() => undefined); // the installed APK file is no longer needed
      setTimeout(() => this.closeUpdated(), 10_000);
    }
    store.set(LAST, APP_VERSION);
    if (!LIVE_UPDATE.enabled) return;
    const pending = this.pending();
    if (pending && newer(pending.version, APP_VERSION)) { this.readyId = pending.id; this.readyVersion.set(pending.version); this.dismissed.set(this.snoozed(pending.version)); this.state.set('ready'); try { this.notes.set(JSON.parse(store.get(NOTES) ?? 'null')); } catch { /* none */ } }
    setTimeout(() => void this.check(), 4000);
    // A new release reaches the phone within minutes: on every return to the app (at most once a minute) and every
    // 5 minutes while it stays open. The manifest is revalidated with its ETag, so an unchanged check is a tiny 304.
    const due = (gap: number) => Date.now() - Number(store.get(CHECKED) ?? 0) > gap;
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState !== 'visible') return;
      if (this.dismissed() && this.hasUpdate() && !this.snoozed(this.readyVersion())) this.dismissed.set(false);
      if (due(60_000)) void this.check();
    });
    setInterval(() => {
      if (this.dismissed() && this.hasUpdate() && !this.snoozed(this.readyVersion())) this.dismissed.set(false); // reminder returns
      if (document.visibilityState === 'visible' && due(5 * 60_000)) void this.check();
    }, 60_000);
  }

  private pending(): { id: string; version: string } | null {
    try { const p = JSON.parse(store.get(READY) ?? 'null'); return p && typeof p.id === 'string' && typeof p.version === 'string' ? p : null; } catch { return null; }
  }

  /** Looks for a newer signed version and downloads it in the background. Safe to call any time. */
  async check(manual = false) {
    // Never interrupt a download, the permission screen or the installer. A ready update is replaced if a newer one ships.
    if (['off', 'checking', 'downloading', 'apkPermission', 'apkDownloading', 'apkInstalling'].includes(this.state())) return;
    const before = this.state();
    if (!navigator.onLine) { if (manual) this.state.set('error'); return; }
    this.state.set('checking');
    try {
      const ctl = new AbortController(); const timer = setTimeout(() => ctl.abort(), 12_000);
      const res = await fetch(LIVE_UPDATE.manifestUrl, { cache: 'no-cache', signal: ctl.signal }).finally(() => clearTimeout(timer));
      // Nothing published yet (first install before the first release:live): up to date, not an error.
      if (res.status === 404) { store.set(CHECKED, String(Date.now())); this.state.set(before === 'ready' ? 'ready' : 'upToDate'); return; }
      if (!res.ok) throw new Error('manifest ' + res.status);
      const m = await res.json() as Manifest;
      store.set(CHECKED, String(Date.now()));
      // Nothing is trusted before the signature checks out.
      const verifyManifest = await verifier();
      if (!await verifyManifest(m, LIVE_UPDATE.publicKey)) throw new Error('bad signature');
      const CapacitorUpdater = await updater();
      const origin = new URL(LIVE_UPDATE.manifestUrl).origin;
      if (m.app !== 'in.picsecure.svara' || new URL(m.url).origin !== origin || !/^[0-9a-f]{64}$/.test(m.sha256)) throw new Error('bad manifest');
      if (!newer(m.version, APP_VERSION)) { this.state.set('upToDate'); return; }
      if (before === 'ready' && !newer(m.version, this.readyVersion())) { this.state.set('ready'); return; }
      const builtin = (await CapacitorUpdater.getBuiltinVersion()).version;
      if (!m.native.includes(builtin)) {
        // This install can't run the new screens: offer the full APK (sideloaded installs), else the store.
        const apk = (await apkCheck())(m, origin, builtin);
        const st = apk ? await AppUpdate.appUpdateStatus().catch(() => null) : null;
        if (apk && st?.supported) { this.dismissed.set(this.snoozed(apk.version)); this.apk = apk; this.readyVersion.set(apk.version); this.notes.set(m.notes); this.state.set('apkAvailable'); return; }
        this.state.set('needsStore'); return;
      }
      const pending = this.pending();
      if (pending?.version === m.version) { this.readyId = pending.id; this.readyVersion.set(m.version); this.state.set('ready'); return; }
      this.state.set('downloading'); this.progress.set(0);
      const listener = await CapacitorUpdater.addListener('download', e => this.progress.set(Math.round(e.percent)));
      try {
        const bundle = await CapacitorUpdater.download({ url: m.url, version: m.version, checksum: m.sha256 });
        // Used automatically on the next start even if the user never taps Restart.
        await CapacitorUpdater.next({ id: bundle.id });
        this.readyId = bundle.id; this.readyVersion.set(m.version); this.notes.set(m.notes);
        store.set(READY, JSON.stringify({ id: bundle.id, version: m.version })); store.set(NOTES, JSON.stringify(m.notes));
        this.dismissed.set(this.snoozed(m.version)); this.state.set('ready');
      } finally { await listener.remove().catch(() => undefined); }
    } catch {
      this.state.set(manual ? 'error' : before === 'ready' ? 'ready' : 'idle');
    }
  }

  /**
   * "Update" on the banner: (once) Android's "Install unknown apps" permission for Svara, then the download (SHA-256,
   * same signing key and newer version checked natively), then Android's installer: "Update" → "Open / Done".
   * App data stays (same app, same key).
   */
  async updateApp() {
    if (!this.apk || this.state() === 'apkDownloading' || this.state() === 'apkInstalling') return;
    this.apkError.set('');
    const st = await AppUpdate.appUpdateStatus().catch(() => null);
    if (!st?.supported) { this.state.set('needsStore'); return; }
    if (!st.allowed) {
      this.state.set('apkPermission');
      await AppUpdate.openInstallPermission().catch(() => undefined);
      // Back from settings with the permission on: carry on by itself.
      const resume = async () => {
        if (document.visibilityState !== 'visible') return;
        document.removeEventListener('visibilitychange', resume);
        if ((await AppUpdate.appUpdateStatus().catch(() => null))?.allowed) void this.updateApp(); else this.state.set('apkAvailable');
      };
      document.addEventListener('visibilitychange', resume);
      return;
    }
    this.state.set('apkDownloading'); this.progress.set(0);
    const sub = await AppUpdate.addListener('appUpdateProgress', e => this.progress.set(e.percent)).catch(() => null);
    try {
      await AppUpdate.downloadAppUpdate({ url: this.apk.url, sha256: this.apk.sha256, size: this.apk.size });
      store.set(NOTES, JSON.stringify(this.notes()));
      this.state.set('apkInstalling');
      await AppUpdate.installAppUpdate();
    } catch (e) {
      this.apkError.set((e as { code?: string })?.code ?? 'FAILED');
      this.state.set('apkError');
    } finally { await sub?.remove().catch(() => undefined); }
  }

  /** Switches to the downloaded version now (the app reloads). */
  async restart() { if (this.readyId) await (await updater()).set({ id: this.readyId }); }
  /** Hides the banner for 4 hours for this version; it comes back after that (and About/Settings still offer it). */
  later() { this.dismissed.set(true); store.set(SNOOZE, JSON.stringify({ v: this.readyVersion(), until: Date.now() + SNOOZE_MS })); }
  /** About/Settings "Update": restart into a downloaded version, or install the new APK. */
  updateNow() { this.dismissed.set(false); if (this.state() === 'ready') void this.restart(); else void this.updateApp(); }
  private snoozed(version: string) {
    try { const s = JSON.parse(store.get(SNOOZE) ?? 'null'); return !!s && s.v === version && Date.now() < Number(s.until); } catch { return false; }
  }
  closeUpdated() { this.justUpdated.set(''); }
}
