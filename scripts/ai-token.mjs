// npm run ai:token — copies the owner token of /health?deep=1 to the clipboard, for the PicSecure Renewal app
// (Svara services → Token). It is never printed: paste it straight into the app, never into a chat or a file.
import { readFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';

let token = '';
try { token = readFileSync(new URL('../cloud/svara-ask/.health-token', import.meta.url), 'utf8').trim(); } catch {}
if (!token) { console.error('✖ No health token yet: run  npm run ai:deploy:free -- --skip-deploy --skip-keys  once.'); process.exit(1); }
const tools = process.platform === 'win32' ? [['clip']] : process.platform === 'darwin' ? [['pbcopy']]
  : [['wl-copy'], ['xclip', '-selection', 'clipboard'], ['xsel', '--clipboard', '--input']];
for (const [cmd, ...args] of tools) {
  const r = spawnSync(cmd, args, { input: token, stdio: ['pipe', 'ignore', 'ignore'], shell: process.platform === 'win32' });
  if (r.status === 0) {
    console.log('✔ Health token copied to the clipboard. Paste it in PicSecure Renewal → Svara services → Token.');
    console.log('  Then clear the clipboard (copy anything else). Never paste it into a chat.');
    process.exit(0);
  }
}
console.error('✖ Could not reach the clipboard here. Open cloud/svara-ask/.health-token in a text editor and copy it from there.');
process.exit(1);
