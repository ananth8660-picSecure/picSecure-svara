// v8.7.6: the Svara brain — several free AI writers (Gemini, Groq, Requesty, Cloudflare incl. DeepSeek R1 thinking),
// thinking for hard questions, and conversation memory (last 4 turns) on the phone, the app-closed card and the server.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const read = p => readFileSync(new URL('../' + p, import.meta.url), 'utf8');
const core = read('cloud/svara-ask/src/core.js');
assert.match(core, /\? \[named\('gemini', gemini\), named\('groq', groq\), named\('gemma', gemma\), named\('cf-think', \(\) => cf\(\[CF_THINK\]\)\)/);  // hard: thinking writers first
assert.match(core, /'https:\/\/api\.groq\.com\/openai\/v1\/chat\/completions'/); assert.match(core, /'https:\/\/router\.requesty\.ai\/v1\/chat\/completions'/);
assert.match(core, /REQUESTY_MODELS = 'google\/gemma-4-31b-it,nvidia\/nemotron-3\.5-lightning-30b-a3b,inclusionai\/ling-3\.1-flash'/, 'only free Requesty model IDs');
assert.match(core, /thinkingBudget: hard \? 1024 : 0/); assert.match(core, /reasoning_effort: hard \? 'medium' : 'low'/);
assert.match(core, /const until = Date\.now\(\) \+ \(hard \? 21000 : 15000\);/);
assert.match(core, /if \(used && !follow\) storeKey = pairKey;/, 'answers that used the conversation are not stored for the words alone');
assert.match(core, /for \(const k of \['GEMINI_KEY', 'TAVILY_KEY', 'FIRECRAWL_KEY', 'GROQ_KEY', 'REQUESTY_KEY', 'MISTRAL_KEY', 'SAMBANOVA_KEY', 'OPENROUTER_KEY', 'ZAI_KEY', 'EXA_KEY'\]\)/, 'no key ever in a reply');
const ai = read('src/app/core/ai.ts');
assert.match(ai, /CapacitorHttp\.post\(\{ url: AI_SERVER/); assert.match(ai, /history: history\.slice\(-4\)/);
const voice = read('src/app/core/voice.service.ts');
assert.match(voice, /this\.chat=\[\.\.\.this\.chat,\{q:askQ,a:\(ai\.spoken\|\|ai\.detail\)\.slice\(0,500\)\}\]\.slice\(-4\);/);
assert.match(voice, /if\(Date\.now\(\)-this\.talkAt>600000\)this\.chat=\[\];/, 'forgotten after 10 minutes');
assert.match(read('src/app/features/assistant.component.ts'), /\(click\)="turns\.set\(\[\]\);voice\.forgetConversation\(\)"/);
assert.match(read('packages/svara-voice/android/src/main/java/in/picsecure/svara/voice/BackgroundAssistant.kt'), /put\("history", hist\)/);
assert.match(read('desktop/main.cjs'), /if \(method === 'webPost'\) return webPost\(options\);/);
assert.match(read('scripts/ai-cloudflare.mjs'), /\['GROQ_KEY', /); assert.match(read('scripts/ai-cloudflare.mjs'), /\['REQUESTY_KEY', /);
assert.match(read('docs/FREE-SETUP.md'), /## 1b\. Groq key/); assert.match(read('docs/FREE-SETUP.md'), /## 1c\. Requesty key/);
assert.match(read('src/app/core/legal-content.ts'), /Your last 4 questions in the conversation/);
console.log('PASS v8.7.6: Svara brain — free writers in turn, thinking for hard questions, conversation memory everywhere');
