'use strict';
// Windows device control for spoken commands: media keys (pause/play/next/previous), volume keys, and closing a named
// app gracefully (WM_CLOSE via taskkill without /F — the app can still ask to save). Nothing here runs without the
// owner's command, and closing an app is confirmed in Svara first.
const { execFile } = require('node:child_process');

const VK = { play_pause: 0xB3, next: 0xB0, previous: 0xB1, stop: 0xB2, mute: 0xAD, down: 0xAE, up: 0xAF };
const KEYEVENTF_KEYUP = 0x0002;
let user32 = null;
function keys() {
  if (process.platform !== 'win32') return null;
  if (!user32) {
    // koffi is optional (a PC that could not install it still installs and builds); without it the media keys are off.
    try {
      const koffi = require('koffi');
      const lib = koffi.load('user32.dll');
      user32 = { keybd_event: lib.func('void __stdcall keybd_event(uint8_t bVk, uint8_t bScan, uint32_t dwFlags, uintptr_t dwExtraInfo)') };
    } catch { return null; }
  }
  return user32;
}
function press(vk, times = 1) {
  const u = keys(); if (!u) return false;
  for (let i = 0; i < times; i++) { u.keybd_event(vk, 0, 0, 0); u.keybd_event(vk, 0, KEYEVENTF_KEYUP, 0); }
  return true;
}

const SETTINGS = { wifi: 'ms-settings:network-wifi', internet: 'ms-settings:network-status', bluetooth: 'ms-settings:bluetooth',
  airplane: 'ms-settings:network-airplanemode', dnd: 'ms-settings:quiethours', location: 'ms-settings:privacy-location',
  display: 'ms-settings:display', battery: 'ms-settings:batterysaver', hotspot: 'ms-settings:network-mobilehotspot', sound: 'ms-settings:sound' };

/** Only plain executable names (from the app's own list), so nothing typed can reach the command line. */
const EXE = /^[A-Za-z0-9 ._-]{1,40}\.(?:exe|EXE)$/;
function run(file, args) {
  return new Promise(resolve => execFile(file, args, { windowsHide: true, timeout: 8000 }, (err, stdout) => resolve({ ok: !err, out: String(stdout || '') })));
}

async function deviceControl(o) {
  const action = String(o?.action || '');
  if (process.platform !== 'win32') return { done: false, reason: 'unsupported' };
  switch (action) {
    // Windows has one play/pause key: "pause" and "play" both toggle whatever is playing.
    case 'pause': case 'play': return { done: press(VK.play_pause) };
    case 'next': return { done: press(VK.next) };
    case 'previous': return { done: press(VK.previous) };
    case 'stop': return { done: press(VK.stop) };
    case 'mute': case 'unmute': return { done: press(VK.mute), toggled: true };
    case 'up': return { done: press(VK.up, 5) };
    case 'down': return { done: press(VK.down, 5) };
    case 'close-app': {
      const exe = String(o?.exe || '');
      if (!EXE.test(exe)) return { done: false, reason: 'unknown_app' };
      const list = await run('tasklist', ['/FI', `IMAGENAME eq ${exe}`, '/NH', '/FO', 'CSV']);
      if (!list.ok || !list.out.toLowerCase().includes(`"${exe.toLowerCase()}"`)) return { done: false, reason: 'not_running' };
      const r = await run('taskkill', ['/IM', exe]);
      return { done: r.ok, reason: r.ok ? undefined : 'refused' };
    }
    // Windows only lets an app switch these from its own Settings pages: open the right one (one click for the owner).
    case 'settings': {
      const uri = SETTINGS[String(o?.panel || '')];
      return uri ? { done: false, settingsUri: uri } : { done: false, reason: 'invalid_panel' };
    }
    // Laptop screens (WMI). External monitors don't support this; Svara says so.
    case 'brightness': {
      const mode = String(o?.mode || '');
      const pct = Number.isInteger(o?.percent) ? Math.max(0, Math.min(100, o.percent)) : -1;
      const expr = mode === 'up' ? '[math]::Min(100,$c+20)' : mode === 'down' ? '[math]::Max(5,$c-20)' : mode === 'max' ? '100' : mode === 'min' ? '10' : mode === 'set' && pct >= 0 ? String(pct) : null;
      if (!expr) return { done: false, reason: 'invalid_action' };
      const ps = `$ErrorActionPreference='Stop';$c=(Get-CimInstance -Namespace root/WMI -ClassName WmiMonitorBrightness).CurrentBrightness;$t=${expr};Invoke-CimMethod -InputObject (Get-CimInstance -Namespace root/WMI -ClassName WmiMonitorBrightnessMethods) -MethodName WmiSetBrightness -Arguments @{Timeout=1;Brightness=[byte]$t}|Out-Null;$t`;
      const r = await run('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', ps]);
      const n = parseInt(r.out.trim(), 10);
      return r.ok && Number.isFinite(n) ? { done: true, percent: n } : { done: false, reason: 'no_laptop_screen' };
    }
    case 'battery': {
      const r = await run('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', '$b=Get-CimInstance Win32_Battery|Select-Object -First 1;if($b){"$($b.EstimatedChargeRemaining) $($b.BatteryStatus)"}']);
      const [pct, status] = r.out.trim().split(/\s+/).map(Number);
      return r.ok && Number.isFinite(pct) ? { done: true, battery: pct, charging: status === 2 || status >= 6 } : { done: false, reason: 'no_battery' };
    }
    default: return { done: false, reason: 'invalid_action' };
  }
}

module.exports = { deviceControl, EXE, SETTINGS };
