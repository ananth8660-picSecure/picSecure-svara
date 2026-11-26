// Listening: spoken "Yes? I'm listening." instead of a beep, 10 s of silence announced; Android back: dialogs/listening
// first, other pages go back, on Home a styled "Press back again to close Svara" toast and exit only on a second press.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const read = p => readFileSync(new URL('../' + p, import.meta.url), 'utf8');
const app = read('src/app/app.component.ts');
assert.match(app, /import \{ App \} from '@capacitor\/app';/);
assert.match(read('package.json'), /"@capacitor\/app": "\^7/);
assert.match(app, /App\.addListener\('backButton',\(\)=>this\.onBack\(\)\)/);
assert.match(app, /if\(this\.pin\.prompt\(\)\)\{this\.pin\.answer\(null\);return;\}\n  if\(this\.confirm\.current\(\)\)/, 'dialogs close first');
assert.match(app, /s==='listening'\|\|s==='speaking'\)\{this\.voice\.stop\(\);return;\}/, 'back stops listening/speaking');
assert.match(app, /if\(!this\.onHome\(\)&&!this\.bare\(\)\)\{[^\n]*navigateByUrl\('\/home'\)/, 'other pages: back or Home, never exit');
assert.match(app, /if\(now-this\.lastBack<2000\)\{[\s\S]{0,200}App\.minimizeApp\(\)/, 'second press within 2 s leaves (app stays alive for Hey Svara)');
assert.match(app, /this\.exitToast\.set\(true\)[^\n]*setTimeout\(\(\)=>this\.exitToast\.set\(false\),2000\)/);
assert.match(app, /@if\(exitToast\(\)\)\{<div class="exit-toast" role="status" aria-live="polite">/);
const css = read('src/styles.scss');
assert.match(css, /\.exit-toast \{[\s\S]{0,900}backdrop-filter: blur/);
assert.match(css, /@media \(prefers-reduced-motion: reduce\) \{ \.exit-toast \{ animation: none; \} \}/);
const ui = read('src/app/core/ui-text.ts');
assert.equal((ui.match(/\bbackToExit:/g) || []).length, 3);
const voice = read('src/app/core/voice.service.ts');
assert.match(voice, /prompt:\{en:'Yes\? I’m listening\.',te:'[^']+',hi:'[^']+'\}/);
assert.match(voice, /if\(!result\.cancelled&&token===this\.speechRequestToken\)void this\.sayStopped\(afterAnswer\)/);
assert.match(read('packages/svara-voice/android/src/main/java/in/picsecure/svara/voice/MicStream.kt'), /p\.getBoolean\("tones", false\)/);
console.log('PASS back & listening: spoken prompt, silence announced, back/dialogs/listening, double back to exit with toast');
