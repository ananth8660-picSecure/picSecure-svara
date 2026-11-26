import { Injectable, OnDestroy, signal } from '@angular/core';
export interface SvaraAlarm { id: string; label: string; at: string; enabled: boolean }
/** Browser alarms are best-effort only: closed or suspended pages cannot guarantee delivery. */
@Injectable({ providedIn: 'root' })
export class AlarmsService implements OnDestroy {
  readonly alarms = signal<SvaraAlarm[]>(this.load());
  readonly alert = signal('');
  private timer?: ReturnType<typeof setTimeout>;
  private readonly refresh = () => this.schedule();
  private processing = false;

  constructor() {
    if (typeof window !== 'undefined') {
      document.addEventListener('visibilitychange', this.refresh);
      window.addEventListener('pageshow', this.refresh);
      this.schedule();
    }
  }

  /** Re-read alarms after a backup restore. */
  reload() { this.alarms.set(this.load()); this.schedule(); }

  private load(): SvaraAlarm[] {
    if (typeof localStorage === 'undefined') return [];
    try {
      const parsed: unknown = JSON.parse(localStorage.getItem('svara-alarms') || '[]');
      return Array.isArray(parsed) ? parsed.filter((a): a is SvaraAlarm =>
        !!a && typeof a.id === 'string' && typeof a.label === 'string' &&
        typeof a.at === 'string' && typeof a.enabled === 'boolean' &&
        Number.isFinite(Date.parse(a.at))) : [];
    } catch { return []; }
  }

  private persist(items: SvaraAlarm[]): boolean {
    try { if(typeof localStorage==='undefined')throw Error('Storage unavailable');localStorage.setItem('svara-alarms', JSON.stringify(items)); }
    catch { this.alert.set('Alarm could not be saved: local storage unavailable.'); return false; }
    this.alarms.set(items);
    if (!this.processing) this.schedule();
    return true;
  }

  add(label: string, at: string): boolean {
    const when = new Date(at);
    if (!at || !Number.isFinite(when.getTime()) || when.getTime() <= Date.now()) {
      this.alert.set('Choose a future date and time.'); return false;
    }
    const saved=this.persist([...this.alarms(), { id: crypto.randomUUID(), label: label.trim() || 'Svara alarm', at: when.toISOString(), enabled: true }]);
    if(saved)this.alert.set('Alarm saved locally. Keep Svara open: a closed or suspended browser cannot guarantee an alert.');
    return saved;
  }

  remove(id: string): boolean { return this.persist(this.alarms().filter(a => a.id !== id)); }
  toggle(id: string) { this.persist(this.alarms().map(a => a.id === id ? { ...a, enabled: !a.enabled } : a)); }

  private schedule() {
    if (this.timer) clearTimeout(this.timer);
    if (typeof window === 'undefined') return;
    const now = Date.now();
    const due = this.alarms().filter(a => a.enabled && Date.parse(a.at) <= now);
    if (due.length && !this.processing) {
      this.processing = true;
      // Disable due alarms before dispatching notifications. Avoid recursive persist -> schedule.
      const updated = this.alarms().map(a => due.some(d => d.id === a.id) ? { ...a, enabled: false } : a);
      const saved = this.persist(updated);
      this.processing = false;
      if (saved) {
        this.alert.set('⏰ ' + due.map(a => a.label).join(', '));
        if (typeof Notification !== 'undefined' && Notification.permission === 'granted') {
          for (const a of due) {
            try { new Notification('PicSecure Svara Alarm', { body: a.label }); }
            catch { this.alert.set('⏰ ' + due.map(a => a.label).join(', ') + ' (system notification unavailable)'); }
          }
        }
      } else {
        this.alert.set('Alarm due, but local storage could not mark it complete.');
        this.timer = setTimeout(() => this.schedule(), 60_000);
      }
      return;
    }
    const next = this.alarms().filter(a => a.enabled).map(a => Date.parse(a.at)).sort((a, b) => a - b)[0];
    if (next !== undefined) this.timer = setTimeout(() => this.schedule(), Math.min(Math.max(next - now, 1), 2_147_483_647));
  }

  async enableNotifications() {
    if (typeof Notification === 'undefined') { this.alert.set('Notifications are not supported in this browser.'); return; }
    const result = await Notification.requestPermission();
    this.alert.set(result === 'granted' ? 'Notifications enabled.' : 'Notification permission not granted.');
  }

  ngOnDestroy() {
    if (this.timer) clearTimeout(this.timer);
    if (typeof document !== 'undefined') document.removeEventListener('visibilitychange', this.refresh);
    if (typeof window !== 'undefined') window.removeEventListener('pageshow', this.refresh);
  }
}
