// v8.4 guard: every question gets a real answer. No catch-all greeting, SDK skills answer what the device chain doesn't own.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { execFileSync } from 'node:child_process';
const root = fileURLToPath(new URL('../', import.meta.url));
const read = p => readFileSync(join(root, p), 'utf8');
const voice = read('src/app/core/voice.service.ts'), core = read('src/app/core/svara-core.service.ts');

// 1. The old unanchored greeting ("hi" inside "this") and the "needs an AI provider" catch-all are gone.
assert.ok(!/\(hello\|hi\|hey/.test(voice), 'no unanchored greeting regex');
assert.ok(!voice.includes('Hello! I am Svara. Your voice, your control.'), 'no canned greeting for every question');
assert.ok(!voice.includes("This command needs a connected AI provider"), 'no generic AI-provider catch-all');
assert.match(voice, /answerWithSkills\(command/, 'unhandled commands go to the SDK skills');
assert.match(voice, /HELP\[lang\]/, 'unknown questions explain what Svara can do');
assert.match(voice, /accessOf\(text\)==='public'/, 'public SDK skills are allowed for spoken commands');
assert.match(core, /skills: \[coreSkill\(\), chatSkill\(\{ maker: 'PicSecure', founder: 'Ananth Reddy Chandragiri' \}\), calcSkill\(\)\]/, 'chat (with who made Svara) and calculator registered');

// 2. Behaviour, with the built SDK.
execFileSync(process.execPath, [join(root, 'node_modules/typescript/bin/tsc'), '-p', join(root, 'packages/svara-sdk/tsconfig.json')], { stdio: 'inherit' });
const sdk = await import(pathToFileURL(join(root, 'packages/svara-sdk/dist/index.js')).href);
const a = sdk.createSvara({ appId: 'svara', user: { id: 'u' }, skills: [sdk.coreSkill(), sdk.chatSkill({ random: () => 0 }), sdk.calcSkill()], vaultBackend: new sdk.MemoryVaultBackend() });
const ask = async q => (await a.ask(q)).text;
assert.equal(await ask('you know that how to make this time'), sdk.SYSTEM.notUnderstood.en);
assert.match(await ask('hey what are you doing'), /waiting to help/);
assert.equal(await ask('what is 25 times 4'), 'That’s 100.');
assert.match(await ask('how are you'), /doing well/);
assert.equal(await ask('hey Swara'), 'Yes?');
assert.equal(a.accessOf('tell me a joke'), 'public');
assert.equal(a.accessOf('blah blah'), null);

// 3. The device-chain parser recognises "Swara" spellings as the wake phrase.
assert.match(read('src/app/core/offline-intents.ts'), /\(\?:svara\|swara\|svaraa\)\$/);

// 4. The full SDK suite.
execFileSync(process.execPath, ['--test', ...['sdk', 'chat-calc'].map(f => join(root, `packages/svara-sdk/test/${f}.test.mjs`))], { stdio: 'inherit' });
console.log('answers v8.4: ok');
