import { Capacitor, CapacitorHttp } from '@capacitor/core';

interface DesktopBridge { invoke(method: string, options?: object): Promise<any> }
const desktop = (): DesktopBridge | undefined => (globalThis as { svaraDesktop?: DesktopBridge }).svaraDesktop;
export interface Place { name: string; lat: number; lon: number }
const KEY = 'svara.places.v1';

/**
 * A home town that is not in Svara's built-in list (panchangam.ts): its map position is looked up once (free
 * Open-Meteo place search, India only, no key) and kept on this phone, so panchangam times are exact offline later.
 * Only the town name is sent.
 */
export async function placeOf(town: string): Promise<Place | null> {
  const name = town.trim().replace(/[^\p{L}\p{M} .-]/gu, '').slice(0, 60);
  if (name.length < 2) return null;
  const saved = read()[name.toLowerCase()];
  if (saved) return saved;
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return null;
  const url = `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(name)}&count=1&language=en&format=json&countryCode=IN`;
  let j: any = null;
  try {
    if (Capacitor.getPlatform() === 'android') {
      const r = await CapacitorHttp.get({ url, headers: { Accept: 'application/json' }, connectTimeout: 4000, readTimeout: 4000, responseType: 'json' });
      j = r.status === 200 ? (typeof r.data === 'string' ? JSON.parse(r.data) : r.data) : null;
    } else if (desktop()) j = await desktop()!.invoke('webGet', { url, headers: { Accept: 'application/json' }, timeoutMs: 4000 });
    else {
      const ctrl = new AbortController(); const timer = setTimeout(() => ctrl.abort(), 4000);
      try { const res = await fetch(url, { signal: ctrl.signal, credentials: 'omit', referrerPolicy: 'no-referrer' }); j = res.ok ? await res.json() : null; } finally { clearTimeout(timer); }
    }
  } catch { return null; }
  const r = j?.results?.[0];
  const lat = Number(r?.latitude), lon = Number(r?.longitude);
  if (!Number.isFinite(lat) || !Number.isFinite(lon) || lat < 5 || lat > 38 || lon < 67 || lon > 98) return null;
  const place = { name: String(r.name ?? name).slice(0, 60), lat, lon };
  const all = read(); all[name.toLowerCase()] = place;
  try { localStorage.setItem(KEY, JSON.stringify(Object.fromEntries(Object.entries(all).slice(-20)))); } catch { /* storage full / private */ }
  return place;
}
function read(): Record<string, Place> {
  try { const v = JSON.parse(localStorage.getItem(KEY) ?? '{}'); return v && typeof v === 'object' ? v : {}; } catch { return {}; }
}
