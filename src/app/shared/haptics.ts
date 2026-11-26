/** Light tactile feedback where the platform supports it; silently ignored elsewhere. */
export function tap(ms = 8): void {
  try { if (typeof navigator !== 'undefined' && 'vibrate' in navigator) navigator.vibrate(ms); } catch { /* unsupported */ }
}
