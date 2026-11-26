// Regressions from phone screenshots: "No" answered with the .no domain, "no thanks" → "you're welcome", wishes not
// understood, "iPhone 70" treated as a call, "Moto mobiles kavali" unanswered, "clear notifications" not done, a
// product request taken as the name to call, emoji read aloud from notifications.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { runProbe } from './lib/ts-probe.mjs';
const root = fileURLToPath(new URL('..', import.meta.url));
const read = p => readFileSync(new URL('../' + p, import.meta.url), 'utf8');
const sdk = await import(new URL('../packages/svara-sdk/dist/index.js', import.meta.url));
const a = sdk.createSvara({ appId: 'svara', user: { id: 'u1' }, skills: [sdk.coreSkill(), sdk.chatSkill({ random: () => 0 }), sdk.calcSkill()], vaultBackend: new sdk.MemoryVaultBackend() });
const ask = async q => (await a.ask(q)).text;

for (const q of ['No', 'no', 'no thanks', 'nothing', 'nope']) assert.equal(await ask(q), 'Okay.', q);
for (const q of ['ledu', 'vaddu', 'inka emi ledu', 'లేదు']) assert.equal(await ask(q), 'సరే.', q);
for (const q of ['nahi', 'कुछ नहीं']) assert.equal(await ask(q), 'ठीक है.', q);
assert.match(await ask('happy diwali'), /Happy Diwali to you and your family/);
assert.match(await ask('happy new year'), /Happy New Year/);
assert.match(await ask('happy birthday'), /birthday/i);
assert.doesNotMatch(await ask('happy birthday'), /made by/);
assert.match(await ask('दिवाली की शुभकामनाएं'), /दिवाली की शुभकामनाएँ/);
assert.match(await ask('congratulations'), /congratulations/i);
assert.match(await ask('thanks'), /welcome/);
assert.match(await ask('Ela adagali vere vidham ga ante'), /ప్రశ్నలకు/);
for (const q of ['I phone 70', 'Moto mobiles kavali', 'clear notifications', 'is there any notifications']) assert.match(await ask(q), /understand|అర్థం కాలేదు/, `${q} left to the app (not a chat reply)`);

const r = runProbe(`import {parseDeviceCommand as p,cleanNotice} from './src/app/core/device-control.ts';import {parseOfflineIntent as o} from './src/app/core/offline-intents.ts';import {productOf} from './src/app/core/products.ts';
console.log(JSON.stringify({
 clear:['Notification clear chai Mobile lo','clear notifications','whatsapp notifications clear cheyyi','నోటిఫికేషన్లు క్లియర్ చేయి','नोटिफिकेशन हटाओ'].map(q=>p(q)),
 calls:['I phone 70','samsung phone kavali','my phone is slow','call amma','phone cheyyi'].map(q=>o(q).type),
 products:['I phone 70','iPhone 70 mobie kavali','Moto mobiles kavali','samsung phone kavali','naaku shoes kavali','मुझे मोबाइल चाहिए','what is iphone','help kavali','water kavali','gold kavali'].map(productOf),
 clean:cleanNotice('🧑‍🔧 Orient geyser: ❌ ₹6,640 ✅ ₹3,599: ^ 🛁 Make hot showers now!')}));`, root);
assert.equal(r.status, 0, r.stderr);
const g = JSON.parse(r.stdout);
assert.deepEqual(g.clear, [{ type: 'notifications-clear' }, { type: 'notifications-clear' }, { type: 'notifications-clear', app: 'whatsapp' }, { type: 'notifications-clear' }, { type: 'notifications-clear' }]);
assert.deepEqual(g.calls, ['unknown', 'unknown', 'unknown', 'call-clarify', 'call-clarify']);
assert.deepEqual(g.products, ['iPhone 70', 'iPhone 70 mobile', 'Moto mobiles', 'samsung phone', 'shoes', 'मोबाइल', null, null, null, null]);
assert.equal(g.clean, 'Orient geyser: ₹6,640 ₹3,599: Make hot showers now!');

const voice = read('src/app/core/voice.service.ts');
assert.match(voice, /else if\(looksLikeName\(command\)\)command='call '\+command;\}/, 'a product request is not taken as the name to call');
assert.match(voice, /case 'notifications-clear':\{[\s\S]{0,400}NativeActions\.clearNotifications\(\{app:d\.app\}\)/);
assert.match(voice, /\.map\(cleanNotice\)/);
assert.match(voice, /DONE=\/\^\(\?:[^/]*\|no\|nope\|no thanks\|/, '"no" ends the conversation');
const listener = read('android-native/kotlin/SvaraNotificationListener.kt');
assert.match(listener, /fun clear\(app: String\?\): Int[\s\S]{0,400}n\.isClearable && n\.packageName != packageName[\s\S]{0,300}cancelNotifications\(/, 'only clearable, never Svara\'s own');
assert.match(read('android-native/kotlin/SvaraAndroidPlugin.kt'), /@PluginMethod fun clearNotifications\(call: PluginCall\)/);
assert.match(read('packages/svara-sdk/src/router.ts'), /if \(said\.keys\.length <= 2 && gap > 0\) continue;/, 'short inputs never sound-match a longer intent');
console.log('PASS accuracy: no/no thanks, wishes, shopping by name, clear notifications, calls only when asked, clean reading');
