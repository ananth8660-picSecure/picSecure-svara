// Sandboxed Windows desktop shell; serves only bundled local files.
// Voice: an offline engine (Vosk, same models and logic as Android) in a worker thread, a hidden capture window that
// owns the microphone, and a tray icon so "Hey Svara" keeps working when the window is closed.
const { app, BrowserWindow, shell, session, protocol, net, ipcMain, Tray, Menu, nativeImage, powerMonitor, safeStorage } = require('electron');
const { deviceControl } = require('./device-control.cjs');
const { Worker } = require('node:worker_threads');
const { pathToFileURL } = require('node:url');
const crypto = require('node:crypto');
const path = require('node:path');
const fs = require('node:fs');
const root = path.resolve(__dirname, '../www/browser');
const index = path.join(root, 'index.html');
const origin = 'svara://app';
const modelsDir = app.isPackaged ? path.join(process.resourcesPath, 'models') : path.resolve(__dirname, '../offline-models');
const nativeDir = app.isPackaged ? path.join(process.resourcesPath, 'vosk') : path.join(__dirname, 'native', `${process.platform}-${process.arch}`);
const safeResource = (url) => {
  const parsed = new URL(url);
  if (parsed.protocol !== 'svara:' || parsed.hostname !== 'app' || parsed.username || parsed.password || parsed.port) return null;
  const pathname = decodeURIComponent(parsed.pathname);
  if (pathname.includes('\\') || pathname.includes('\0')) return null;
  const resolved = path.resolve(root, '.' + pathname);
  return resolved === root || resolved.startsWith(root + path.sep) ? resolved : null;
};
protocol.registerSchemesAsPrivileged([{ scheme: 'svara', privileges: { standard: true, secure: true, supportFetchAPI: true, stream: true } }]);

if (!app.requestSingleInstanceLock()) app.quit();
let win = null, audioWin = null, bubbleWin = null, tray = null, worker = null, quitting = false, pendingLaunchWake = false;
let wakeState = { running: false, status: 'stopped', language: 'en' };
let captureWanted = false, audioReady = false;
const pending = new Map(); let nextId = 0;

const TRAY_TEXT = {
  en: { open: 'Open Svara', listening: 'Listening for “Hey Svara”', off: '“Hey Svara” is off', paused: '“Hey Svara” paused', quit: 'Quit Svara' },
  te: { open: 'స్వర తెరవండి', listening: '“హే స్వర” కోసం వింటోంది', off: '“హే స్వర” ఆఫ్‌లో ఉంది', paused: '“హే స్వర” ఆగింది', quit: 'స్వర మూసివేయండి' },
  hi: { open: 'स्वरा खोलें', listening: '“हे स्वरा” सुन रहा है', off: '“हे स्वरा” बंद है', paused: '“हे स्वरा” रुका है', quit: 'स्वरा बंद करें' }
};

/** 32-byte master key for voice data, protected by Windows DPAPI (safeStorage); never stored in plain text. */
function masterKey() {
  // Automated tests on Linux build machines have no keyring; only an unpackaged dev build accepts a test key.
  if (!app.isPackaged && /^[0-9a-f]{64}$/.test(process.env.SVARA_TEST_MASTER_KEY || '')) return process.env.SVARA_TEST_MASTER_KEY;
  if (!safeStorage.isEncryptionAvailable()) throw new Error('SECURE_STORAGE_UNAVAILABLE');
  const file = path.join(app.getPath('userData'), 'voice-master.key');
  if (fs.existsSync(file)) return safeStorage.decryptString(fs.readFileSync(file));
  const hex = crypto.randomBytes(32).toString('hex');
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, safeStorage.encryptString(hex), { mode: 0o600 });
  return hex;
}

function startWorker() {
  // Worker threads cannot run from inside app.asar: the voice folder is unpacked next to it (package.json asarUnpack).
  const script = path.join(__dirname, 'voice', 'worker.cjs').replace(`app.asar${path.sep}`, `app.asar.unpacked${path.sep}`);
  worker = new Worker(script, { workerData: { modelsDir, nativeDir, dataDir: app.getPath('userData'), masterKey: masterKey() } });
  worker.on('message', m => {
    if (m.id) { const p = pending.get(m.id); pending.delete(m.id); if (p) m.error ? p.reject(Object.assign(new Error(m.error.message), { code: m.error.code })) : p.resolve(m.result); return; }
    if ('capture' in m) { captureWanted = m.capture; sendCapture(); return; }
    if (m.event) onEngineEvent(m.event, m.data);
  });
  worker.on('error', e => console.error('Voice engine error:', e));
}
let engineError = '';
const call = (method, options = {}) => new Promise((resolve, reject) => { if (!worker) { reject(Object.assign(new Error('Voice engine unavailable'), { code: engineError || 'VOICE_ENGINE_UNAVAILABLE' })); return; } const id = ++nextId; pending.set(id, { resolve, reject }); worker.postMessage({ id, method, options }); });

function sendCapture() { if (audioWin && !audioWin.isDestroyed() && audioReady) audioWin.webContents.send('audio:cmd', captureWanted ? 'start' : 'stop'); }

function onEngineEvent(event, data) {
  if (event === 'wakeStatus') { wakeState.status = data.status; updateTray(); }
  if (event === 'wake') { showWindow(true); return; }
  if (win && !win.isDestroyed()) win.webContents.send('svara:event', event, data);
}

async function refreshWake() {
  const s = await call('getWakeStatus', {});
  wakeState = { ...wakeState, running: s.running, status: s.status, language: s.language || wakeState.language };
  updateTray();
  return s;
}

function updateTray() {
  if (!tray) return;
  const t = TRAY_TEXT[wakeState.language] ?? TRAY_TEXT.en;
  const label = !wakeState.running ? t.off : wakeState.status === 'listening' ? t.listening : t.paused;
  tray.setToolTip(`PicSecure Svara — ${label}`);
  tray.setContextMenu(Menu.buildFromTemplate([
    { label: t.open, click: () => showWindow(false) },
    { label, enabled: false },
    { type: 'separator' },
    { label: t.quit, click: () => { quitting = true; app.quit(); } }
  ]));
}

function createTray() {
  const icon = nativeImage.createFromPath(path.join(root, 'assets', 'brand', 'svara-icon-192.png')).resize({ width: 32, height: 32 });
  tray = new Tray(icon);
  tray.on('click', () => showWindow(false));
  updateTray();
}

function createAudioWindow() {
  audioReady = false;
  audioWin = new BrowserWindow({ show: false, webPreferences: { preload: path.join(__dirname, 'audio-preload.cjs'), contextIsolation: true, sandbox: true, nodeIntegration: false, backgroundThrottling: false } });
  audioWin.webContents.on('did-finish-load', () => { audioReady = true; sendCapture(); });
  audioWin.on('closed', () => { audioWin = null; if (!quitting) createAudioWindow(); });
  audioWin.loadFile(path.join(__dirname, 'audio.html'));
}

function createWindow() {
  win = new BrowserWindow({
    width: 1280, height: 850, minWidth: 390, minHeight: 600, autoHideMenuBar: true,
    webPreferences: { preload: path.join(__dirname, 'preload.cjs'), contextIsolation: true, sandbox: true, nodeIntegration: false, webSecurity: true }
  });
  win.webContents.setWindowOpenHandler(({url}) => {
    // Never open custom schemes or arbitrary file paths in the OS.
    if (/^https:\/\//i.test(url)) shell.openExternal(url).catch(() => {});
    return {action:'deny'};
  });
  win.webContents.on('will-navigate', (event, url) => {
    if (!url.startsWith(origin + '/')) event.preventDefault();
  });
  // With "Hey Svara" on, closing the window keeps Svara in the tray (near the clock) so it can still be called.
  win.on('close', e => { if (!quitting && keepInTray()) { e.preventDefault(); win.hide(); } });
  // The hidden capture window stays open, so quit here when the main window closes and nothing listens in the tray.
  win.on('closed', () => { win = null; if (!quitting && !keepInTray() && process.platform !== 'darwin') { quitting = true; app.quit(); } });
  win.loadURL(origin + '/');
}

// ───────── Floating bubble: always-on-top Svara button; click → Svara opens, says "Yes?" and listens ─────────
const bubbleFile = () => path.join(app.getPath('userData'), 'bubble.json');
const bubblePref = () => { try { return JSON.parse(require('node:fs').readFileSync(bubbleFile(), 'utf8')).enabled === true; } catch { return false; } };
function setBubble(enabled) {
  try { require('node:fs').writeFileSync(bubbleFile(), JSON.stringify({ enabled: !!enabled })); } catch { /* memory only */ }
  if (!enabled) { if (bubbleWin && !bubbleWin.isDestroyed()) bubbleWin.close(); bubbleWin = null; return { enabled: false, showing: false }; }
  if (!bubbleWin || bubbleWin.isDestroyed()) {
    const { workArea } = require('electron').screen.getPrimaryDisplay();
    bubbleWin = new BrowserWindow({ width: 64, height: 64, x: workArea.x + workArea.width - 88, y: workArea.y + Math.round(workArea.height * 0.6),
      frame: false, transparent: true, resizable: false, skipTaskbar: true, alwaysOnTop: true, focusable: true, hasShadow: false, show: false,
      webPreferences: { preload: path.join(__dirname, 'bubble-preload.cjs'), contextIsolation: true, sandbox: true, nodeIntegration: false } });
    bubbleWin.setAlwaysOnTop(true, 'floating');
    bubbleWin.once('ready-to-show', () => bubbleWin?.showInactive());
    bubbleWin.on('closed', () => { bubbleWin = null; });
    bubbleWin.loadFile(path.join(__dirname, 'bubble.html'));
  }
  return { enabled: true, showing: true };
}
const keepInTray = () => wakeState.running || bubblePref();

function showWindow(fromWake) {
  if (!win || win.isDestroyed()) { pendingLaunchWake = fromWake; createWindow(); return; }
  if (win.isMinimized()) win.restore();
  win.show(); win.focus();
  if (fromWake) win.webContents.send('svara:event', 'wake', { source: 'service' });
}

const ENGINE_METHODS = new Set(['getStatus', 'isEnrolled', 'deleteVoiceProfile', 'listen', 'stop', 'startEnrollment', 'recordEnrollmentSample',
  'finishEnrollment', 'cancelEnrollment', 'startWakeEnrollment', 'recordWakeSample', 'finishWakeEnrollment', 'cancelWakeEnrollment',
  'deleteWakeProfile', 'startWake', 'stopWake', 'getWakeStatus']);
const withStartup = s => ({ ...s, startWithSystem: app.getLoginItemSettings().openAtLogin });

/** Web answers (DuckDuckGo / the owner's Brave key): fixed HTTPS hosts only, no cookies, JSON ≤ 512 KB, time-limited. */
const WEB_HOSTS = new Set(['api.duckduckgo.com', 'api.search.brave.com', 'developer.mozilla.org', 'geocoding-api.open-meteo.com']);
// The PicSecure search server (npm run search:deploy): a Cloud Function in Mumbai.
const SEARCH_SERVER_HOST = /^asia-south1-[a-z0-9-]+\.cloudfunctions\.net$/;
// The free ask-anything server (npm run ai:deploy:free): the owner's Cloudflare Worker.
const ASK_SERVER_HOST = /^svara-ask\.[a-z0-9-]+\.workers\.dev$/;
const OPEN_URIS = new Set(['ms-settings:', 'calculator:', 'microsoft.windows.camera:', 'ms-windows-store:', 'whatsapp:', 'spotify:', 'msteams:', 'ms-clock:', 'outlookmail:', 'ms-photos:']);
async function webGet(options) {
  let u;
  try { u = new URL(String(options?.url || '')); } catch { return null; }
  if (u.protocol !== 'https:' || !(WEB_HOSTS.has(u.hostname) || SEARCH_SERVER_HOST.test(u.hostname) || ASK_SERVER_HOST.test(u.hostname))) throw Object.assign(new Error('Host not allowed'), { code: 'FORBIDDEN' });
  const headers = {};
  for (const [k, v] of Object.entries(options?.headers || {})) if (/^(accept|x-subscription-token)$/i.test(k) && typeof v === 'string' && v.length < 256) headers[k] = v;
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), Math.min(15000, Math.max(1000, Number(options?.timeoutMs) || 6000)));
  try {
    const res = await net.fetch(u.toString(), { headers, signal: ctrl.signal, credentials: 'omit', redirect: 'error' });
    if (!res.ok) return null;
    const body = await res.text();
    return body.length > 512 * 1024 ? null : JSON.parse(body);
  } catch { return null; } finally { clearTimeout(timer); }
}

/** Ask-anything with the conversation (POST JSON) — only to the owner's ask server; body ≤ 16 KB, time-limited. */
async function webPost(options) {
  let u;
  try { u = new URL(String(options?.url || '')); } catch { return null; }
  if (u.protocol !== 'https:' || !ASK_SERVER_HOST.test(u.hostname)) throw Object.assign(new Error('Host not allowed'), { code: 'FORBIDDEN' });
  const body = String(options?.body ?? '');
  if (body.length > 16 * 1024) return null;
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), Math.min(30000, Math.max(1000, Number(options?.timeoutMs) || 6000)));
  try {
    const res = await net.fetch(u.toString(), { method: 'POST', headers: { Accept: 'application/json', 'Content-Type': 'application/json' }, body, signal: ctrl.signal, credentials: 'omit', redirect: 'error' });
    if (!res.ok) return null;
    const text = await res.text();
    return text.length > 512 * 1024 ? null : JSON.parse(text);
  } catch { return null; } finally { clearTimeout(timer); }
}

async function invoke(method, options) {
  if (method === 'consumeWakeLaunch') { const woke = pendingLaunchWake; pendingLaunchWake = false; return { woke }; }
  if (method === 'setStartWithSystem') {
    // Starts hidden in the tray at sign-in so "Hey Svara" works after a restart.
    app.setLoginItemSettings({ openAtLogin: !!options?.enabled, args: ['--hidden'] });
    return withStartup(await call('getWakeStatus', options));
  }
  if (method === 'openWakeSettings') {
    if (process.platform !== 'win32') return { opened: false };
    await shell.openExternal('ms-settings:privacy-microphone');
    return { opened: true };
  }
  if (method === 'webGet') return webGet(options);
  if (method === 'webPost') return webPost(options);
  if (method === 'openUri') {
    // "Open Calculator / Settings / WhatsApp": only these fixed Windows app links, never an arbitrary command.
    const uri = String(options?.uri || '');
    if (!OPEN_URIS.has(uri)) throw Object.assign(new Error('App link not allowed'), { code: 'FORBIDDEN' });
    try { await shell.openExternal(uri); return { opened: true }; } catch { return { opened: false }; }
  }
  if (method === 'setBubble') return setBubble(!!options?.enabled);
  if (method === 'getBubble') return { enabled: bubblePref(), showing: !!bubbleWin && !bubbleWin.isDestroyed(), permission: true };
  if (method === 'deviceControl') {
    const r = await deviceControl(options);
    // Only the fixed ms-settings: pages from device-control.cjs are ever opened.
    if (r.settingsUri && /^ms-settings:[a-z-]+$/.test(r.settingsUri)) { await shell.openExternal(r.settingsUri); return { done: false, panelOpened: true }; }
    return r;
  }
  if (!ENGINE_METHODS.has(method)) throw Object.assign(new Error('Not available on desktop'), { code: 'UNIMPLEMENTED' });
  if (method === 'startWake' && options?.language) wakeState.language = options.language;
  const result = await call(method, options);
  if (['startWake', 'stopWake', 'getWakeStatus', 'deleteWakeProfile', 'deleteVoiceProfile'].includes(method)) await refreshWake();
  return ['startWake', 'stopWake', 'getWakeStatus'].includes(method) ? withStartup(result) : result;
}

app.on('second-instance', () => showWindow(false));
app.whenReady().then(async () => {
  if (!fs.existsSync(index)) { console.error('Missing Angular build. Run npm run build first.'); app.quit(); return; }
  protocol.handle('svara', request => {
    let target;
    try { target = safeResource(request.url); } catch { return new Response('Bad request', {status: 400}); }
    if (!target) return new Response('Forbidden', {status: 403});
    const file = fs.existsSync(target) && fs.statSync(target).isFile() ? target : index;
    return net.fetch(pathToFileURL(file).toString());
  });
  const isAudio = contents => !!audioWin && contents === audioWin.webContents;
  session.defaultSession.setPermissionRequestHandler((contents, permission, callback, details) => {
    // No location, notifications, clipboard, camera, or other privileged permissions.
    // Microphone only for the bundled app and its own hidden capture window.
    const sameOrigin = contents.getURL().startsWith(origin + '/') || isAudio(contents);
    const microphone = permission === 'media' && details?.mediaTypes?.includes('audio') && !details.mediaTypes.includes('video');
    callback(Boolean(sameOrigin && microphone));
  });
  session.defaultSession.setPermissionCheckHandler((contents, permission, requestingOrigin) =>
    permission === 'media' && (requestingOrigin.startsWith(origin + '/') || isAudio(contents)));

  ipcMain.handle('svara:invoke', async (e, method, options) => {
    if (!win || e.sender !== win.webContents) throw new Error('Forbidden');
    try { return await invoke(String(method), options && typeof options === 'object' ? options : {}); }
    catch (err) { throw new Error(`${err.code || 'ERROR'}: ${err.message}`); }
  });
  ipcMain.on('audio:frame', (e, buffer) => {
    if (!isAudio(e.sender) || !worker) return;
    const ab = buffer instanceof ArrayBuffer ? buffer : buffer?.buffer;
    if (!(ab instanceof ArrayBuffer) || ab.byteLength !== 640) return;
    worker.postMessage({ frame: ab }, [ab]);
  });
  ipcMain.on('bubble:open', e => { if (bubbleWin && e.sender === bubbleWin.webContents) showWindow(true); });
  ipcMain.on('bubble:hide', e => { if (bubbleWin && e.sender === bubbleWin.webContents) setBubble(false); });
  ipcMain.on('audio:error', (e, code) => { if (isAudio(e.sender)) worker?.postMessage({ captureFailed: String(code).slice(0, 40) }); });

  // Without secure storage the voice features stay off (nothing is ever stored unencrypted); the app still opens.
  try { startWorker(); } catch (e) { engineError = e.message; console.error('Voice engine not started:', e.message); }
  createAudioWindow();
  if (bubblePref()) setBubble(true);
  createTray();
  // Locked screen or sleep: "Hey Svara" pauses until the user is back.
  for (const ev of ['lock-screen', 'suspend']) powerMonitor.on(ev, () => call('setLocked', true).catch(() => {}));
  for (const ev of ['unlock-screen', 'resume']) powerMonitor.on(ev, () => call('setLocked', false).catch(() => {}));
  const resumed = await call('resumeWake').catch(() => false);
  await refreshWake().catch(() => {});
  if (!(resumed && process.argv.includes('--hidden'))) createWindow();
});
app.on('window-all-closed', () => { if (process.platform !== 'darwin' && !wakeState.running) { quitting = true; app.quit(); } });
app.on('before-quit', () => { quitting = true; worker?.terminate(); });
