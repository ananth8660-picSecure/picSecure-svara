import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  createSvara, coreSkill, messagesSkill, pgRentSkill, MemoryVaultBackend, SecureVault, userKeyFor,
  IntentRouter, normalize, compilePattern, defineSkill
} from '../dist/index.js';

const owner = { checked: true, matched: true, score: 0.82 };
const stranger = { checked: true, matched: false, score: 0.12, reason: 'mismatch' };
const voice = (text, speaker) => ({ text, source: 'voice', speaker });
const fixedNow = () => new Date(2026, 10, 20, 9, 5); // local time, so the test passes in any time zone

function messagesPort() {
  const sent = [];
  return {
    sent,
    port: {
      unread: async n => [
        { id: 'm1', from: { id: 'c1', name: 'Ravi Kumar' }, text: 'Reaching by 6', at: 1 },
        { id: 'm2', from: { id: 'c2', name: 'Amma' }, text: 'Call me', at: 2 }
      ].slice(0, n),
      findContacts: async () => [{ id: 'c1', name: 'Ravi Kumar' }, { id: 'c3', name: 'Ravi Teja' }, { id: 'c2', name: 'Amma' }],
      send: async (id, text) => { sent.push({ id, text }); }
    }
  };
}

function rentPort(owned = [{ residentId: 'r1', name: 'Suresh', room: '101', amountDue: 6000 }, { residentId: 'r2', name: 'Anil', room: '204', amountDue: 4500 }, { residentId: 'r3', name: 'Paid Person', amountDue: 0 }]) {
  const reminded = [];
  return { reminded, port: { unpaid: async () => owned, remind: async id => { reminded.push(id); return { sent: true }; } } };
}

const make = (extra = {}) => createSvara({ appId: 'pg-management', user: { id: 'owner-1', displayName: 'Ananth' }, skills: [coreSkill({ now: fixedNow })], vaultBackend: new MemoryVaultBackend(), ...extra });

test('patterns: normalisation strips wake word, punctuation and filler', () => {
  assert.equal(normalize('Hey Svara, what’s the time please?'), 'whats the time');
  assert.equal(normalize('హే స్వరా, ఇప్పుడు సమయం ఎంత?'), 'ఇప్పుడు సమయం ఎంత');
  assert.equal(normalize('हे स्वरा अभी क्या समय हुआ है?'), 'अभी क्या समय हुआ है');
});

test('patterns: slots, alternatives, optional words; malformed patterns are rejected', () => {
  const p = compilePattern('(read|show) [my] messages', 'en');
  assert.ok(p.regex.test('read messages') && p.regex.test('show my messages') && !p.regex.test('read your messages'));
  const s = compilePattern('send {message} to {name}', 'en');
  assert.deepEqual({ ...s.regex.exec('send tomato soup ready to ravi').groups }, { message: 'tomato soup ready', name: 'ravi' });
  assert.throws(() => compilePattern('send {message', 'en'));
  assert.throws(() => compilePattern('{a} {a}', 'en'));
  assert.throws(() => new IntentRouter([{ id: 'x', intents: { y: { access: 'public', patterns: {}, run: () => ({ text: '' }) } } }]));
});

test('core skill answers in the language it was asked', async () => {
  const s = make();
  assert.match((await s.ask('What time is it?')).text, /^It’s 9:05/);
  assert.match((await s.ask('ఇప్పుడు సమయం ఎంత?')).text, /^ఇప్పుడు సమయం/);
  assert.match((await s.ask('आज कौन सी तारीख है?')).text, /^आज .*2026/);
  assert.match((await s.ask('xyz blah')).text, /didn’t understand/);
});

test('voice gate: a stranger cannot run personal intents; public ones still work', async () => {
  const { port } = rentPort();
  const s = make({ skills: [coreSkill({ now: fixedNow }), pgRentSkill(port)] });
  assert.match((await s.handle(voice('who hasnt paid rent', stranger))).text, /^Voice not recognised/);
  assert.match((await s.handle(voice('rent kattani vaallu evaru', stranger))).text, /^వాయిస్ గుర్తించలేదు/);
  assert.match((await s.handle(voice('what time is it', stranger))).text, /^It’s/);
  const ok = await s.handle(voice('who hasnt paid rent', owner));
  assert.match(ok.text, /^2 residents haven’t paid: Suresh \(room 101\) ₹6,000, Anil \(room 204\) ₹4,500\. Total pending ₹10,500\./);
});

test('voice gate: too-short speech asks to repeat instead of rejecting the owner', async () => {
  const { port } = rentPort();
  const s = make({ skills: [pgRentSkill(port)] });
  assert.match((await s.handle(voice('who owes rent', { checked: false, matched: false, reason: 'too_short' }))).text, /say that again/);
});

test('voice gate: lockout after repeated mismatches, unlocked only by device authentication', async () => {
  let authOk = false; let authCalls = 0;
  const { port } = rentPort();
  const s = make({ skills: [pgRentSkill(port)], security: { maxVoiceFailures: 3, lockoutMs: 60_000, authenticate: async () => { authCalls++; return authOk; } } });
  for (let i = 0; i < 2; i++) assert.match((await s.handle(voice('who owes rent', stranger))).text, /^Voice not recognised/);
  assert.match((await s.handle(voice('who owes rent', stranger))).text, /locked/);
  assert.match((await s.handle(voice('who owes rent', owner))).text, /locked/, 'even the owner must re-authenticate on the device');
  authOk = true;
  assert.match((await s.handle(voice('who owes rent', owner))).text, /^2 residents/);
  assert.ok(authCalls >= 2);
});

test('voice gate: no Voice ID enrolled → device authentication or refusal', async () => {
  const { port } = rentPort();
  const noAuth = make({ skills: [pgRentSkill(port)] });
  assert.match((await noAuth.handle(voice('who owes rent', { checked: false, matched: false, reason: 'not_enrolled' }))).text, /Set up Voice ID/);
  const withAuth = make({ skills: [pgRentSkill(port)], security: { authenticate: async () => true } });
  assert.match((await withAuth.handle(voice('who owes rent', { checked: false, matched: false, reason: 'not_enrolled' }))).text, /^2 residents/);
});

test('typed input in the signed-in app is the user; can be turned off', async () => {
  const { port } = rentPort();
  assert.match((await make({ skills: [pgRentSkill(port)] }).ask('who owes rent')).text, /^2 residents/);
  const strict = make({ skills: [pgRentSkill(port)], trustTypedInput: false });
  assert.match((await strict.ask('who owes rent')).text, /Set up Voice ID/);
});

test('sensitive: needs explicit yes; the yes must come from the owner; nothing is sent otherwise', async () => {
  const { port, sent } = messagesPort();
  const s = make({ appId: 'picsecure', skills: [messagesSkill(port)] });
  const q = await s.handle(voice('send I will be late to Amma', owner));
  assert.equal(q.text, 'Send “i will be late” to Amma?');
  assert.match((await s.handle(voice('yes', stranger))).text, /^Voice not recognised/);
  assert.equal(sent.length, 0);
  const q2 = await s.handle(voice('send I will be late to Amma', owner));
  assert.ok(q2.confirm);
  assert.equal((await s.handle(voice('yes', owner))).text, 'Sent to Amma.');
  assert.deepEqual(sent, [{ id: 'c2', text: 'i will be late' }]);
  await s.handle(voice('send hello to Amma', owner));
  assert.equal((await s.handle(voice('no', owner))).text, 'Okay, cancelled.');
  assert.equal(sent.length, 1);
});

test('sensitive: ambiguous contact asks for the full name; Telugu and Hindi sends work', async () => {
  const { port, sent } = messagesPort();
  const s = make({ appId: 'picsecure', skills: [messagesSkill(port)] });
  assert.match((await s.handle(voice('send hi to ravi', owner))).text, /Ravi Kumar and Ravi Teja/);
  const te = await s.handle(voice('అమ్మకి ఆరు గంటలకు వస్తాను అని పంపు', owner));
  assert.equal(te.text, 'Ammaకి “ఆరు గంటలకు వస్తాను” పంపాలా?');
  assert.equal((await s.handle(voice('అవును', owner))).text, 'Ammaకి పంపాను.');
  const hi = await s.handle(voice('Amma को मैं आ रहा हूँ भेजो', owner));
  assert.match(hi.text, /^Amma को “मैं आ रहा हूँ” भेजूँ\?/);
  await s.handle(voice('हाँ', owner));
  assert.equal(sent.length, 2);
});

test('sensitive: confirmation expires', async () => {
  const { port, sent } = messagesPort();
  const s = make({ appId: 'picsecure', skills: [messagesSkill(port)], security: { confirmTimeoutMs: 1 } });
  await s.handle(voice('send hi to amma', owner));
  await new Promise(r => setTimeout(r, 10));
  assert.match((await s.handle(voice('yes', owner))).text, /timed out/);
  assert.equal(sent.length, 0);
});

test('messages: read aloud, then reply goes to the last sender; read receipts are not sent by default', async () => {
  const { port, sent } = messagesPort();
  let marked = false; port.markRead = async () => { marked = true; };
  const s = make({ appId: 'picsecure', skills: [messagesSkill(port)] });
  const r = await s.handle(voice('read my messages', owner));
  assert.equal(r.text, '2 unread. From Ravi Kumar: Reaching by 6. From Amma: Call me.');
  assert.equal(marked, false);
  assert.equal((await s.handle(voice('reply saying on my way', owner))).text, 'Reply “on my way” to Ravi Kumar?');
  await s.handle(voice('yes', owner));
  assert.deepEqual(sent, [{ id: 'c1', text: 'on my way' }]);
});

test('pg rent: remind one (Telugu suffix), remind all with partial failures, nothing paid case', async () => {
  const { port, reminded } = rentPort();
  const s = make({ skills: [pgRentSkill(port)] });
  assert.match((await s.handle(voice('సురేష్‌కి రెంట్ రిమైండర్ పంపు', owner))).text, /Suresh|సురేష్/);
  const one = await s.handle(voice('remind suresh to pay rent', owner));
  assert.equal(one.text, 'Send a rent reminder to Suresh for ₹6,000?');
  assert.equal((await s.handle(voice('yes', owner))).text, 'Reminder sent to Suresh.');
  port.remind = async id => { reminded.push(id); if (id === 'r2') throw new Error('push failed'); return { sent: true }; };
  assert.equal((await s.handle(voice('remind everyone', owner))).text, 'Send rent reminders to 2 residents?');
  assert.equal((await s.handle(voice('yes', owner))).text, 'Sent 1 reminders; 1 could not be sent.');
  const paid = make({ skills: [pgRentSkill({ unpaid: async () => [], remind: async () => ({ sent: true }) })] });
  assert.equal((await paid.ask('who owes rent')).text, 'Everyone has paid rent. Nothing is pending.');
});

test('isolation: each user has their own key; one user cannot read another user’s records', async () => {
  const backend = new MemoryVaultBackend();
  const a = new SecureVault(backend, await userKeyFor('picsecure', 'alice'));
  const b = new SecureVault(backend, await userKeyFor('picsecure', 'bob'));
  await a.set('history', [{ secret: 'alice-only' }]);
  assert.equal(await b.get('history'), undefined);
  // Copy Alice's ciphertext into Bob's slot: AES-GCM additional data binds it to Alice, so it fails closed.
  const errors = [];
  const b2 = new SecureVault(backend, b.userKey, e => errors.push(e));
  await backend.put(`${b.userKey}/history`, await backend.get(`${a.userKey}/history`));
  assert.equal(await b2.get('history'), undefined);
  assert.equal(errors.length, 1);
  // Ciphertext never contains the plaintext.
  assert.ok(!Buffer.from(backend.raw(`${a.userKey}/history`).ct).toString().includes('alice-only'));
  // Same user id in another app is a different key.
  assert.notEqual(await userKeyFor('picsecure', 'alice'), await userKeyFor('pg-management', 'alice'));
});

test('isolation: switching account clears memory, pending questions and lockout; sign-out destroys data', async () => {
  const backend = new MemoryVaultBackend();
  const { port, sent } = messagesPort();
  const deleted = [];
  const engine = { name: 'fake', speakerVerification: true, listen: async () => ({ text: '', source: 'voice' }), speak: async () => {}, stop: async () => {}, isEnrolled: async () => true, deleteVoiceProfile: async k => { deleted.push(k); } };
  const s = createSvara({ appId: 'picsecure', user: { id: 'alice' }, skills: [messagesSkill(port)], vaultBackend: backend, keepHistory: true, voice: engine, speakReplies: false });
  await s.handle(voice('read my messages', owner));
  await s.handle(voice('send hi to amma', owner));
  const aliceKey = s.userKey;
  assert.ok((await backend.keys(`${aliceKey}/`)).length > 0);
  await s.setUser({ id: 'bob' });
  assert.match((await s.handle(voice('yes', owner))).text, /didn’t understand/, 'Alice’s pending send must not survive');
  assert.match((await s.handle(voice('reply ok', owner))).text, /Whom should I reply to/, 'Alice’s last sender must not leak to Bob');
  assert.equal(sent.length, 0);
  assert.deepEqual((await s.history()).map(h => h.intent), ['messages.reply'], 'Bob sees only his own activity');
  await s.setUser({ id: 'alice' });
  const h = await s.history();
  assert.equal(h[0].intent, 'messages.send');
  assert.equal(h[0].text, undefined, 'personal/sensitive content is never written to history');
  await s.signOut({ forgetVoice: true });
  assert.deepEqual(await backend.keys(`${aliceKey}/`), []);
  assert.equal(await backend.getKey(aliceKey), undefined);
  assert.deepEqual(deleted, [aliceKey]);
  assert.match((await s.handle(voice('read my messages', owner))).text, /sign in/);
});

test('device auth can be required for sensitive actions (e.g. payments)', async () => {
  const { port, sent } = messagesPort();
  let calls = 0;
  const s = make({ appId: 'picsecure', skills: [messagesSkill(port)], security: { deviceAuthFor: ['sensitive'], authenticate: async () => { calls++; return calls === 1 ? false : true; } } });
  assert.equal((await s.handle(voice('send hi to amma', owner))).text, 'Verification failed. Nothing was changed.');
  assert.ok((await s.handle(voice('send hi to amma', owner))).confirm);
  await s.handle(voice('yes', owner));
  assert.equal(sent.length, 1);
});

test('skill errors never leak internals and the assistant keeps working', async () => {
  const s = make({ skills: [defineSkill({ id: 'boom', intents: { x: { access: 'public', patterns: { en: ['explode'] }, run: () => { throw new Error('db password=123'); } } } }), coreSkill({ now: fixedNow })] });
  const errors = []; s.on(e => { if (e.type === 'error') errors.push(e.error); });
  assert.equal((await s.ask('explode')).text, 'Something went wrong, so I didn’t complete that.');
  assert.match((await s.ask('what time is it')).text, /^It’s/);
  assert.equal(errors.length, 1);
});

test('router scales: 2,000 intents compile once and match quickly', () => {
  const intents = {};
  for (let i = 0; i < 2000; i++) intents['i' + i] = { access: 'public', patterns: { en: [`do task number ${i} for {who}`] }, run: () => ({ text: '' }) };
  const r = new IntentRouter([{ id: 'big', intents }]);
  const t0 = performance.now();
  for (let i = 0; i < 50; i++) assert.equal(r.match('do task number 1999 for ravi').intentId, 'i1999');
  assert.ok((performance.now() - t0) / 50 < 20, 'match should stay well under 20 ms');
});

test('names heard in Telugu or Hindi match contacts saved in English, without false matches', async () => {
  const { phoneticKey } = await import('../dist/skills/text-utils.js');
  for (const [a, b] of [['అమ్మ', 'Amma'], ['సురేష్', 'Suresh'], ['శ్రీజ', 'Sreeja'], ['गोपाल', 'Gopal'], ['अमित', 'Amit'], ['సీత', 'Sita']]) assert.equal(phoneticKey(a), phoneticKey(b), `${a} ~ ${b}`);
  for (const [a, b] of [['Ravi', 'Rani'], ['Anil', 'Amit'], ['Sita', 'Suresh']]) assert.notEqual(phoneticKey(a), phoneticKey(b), `${a} ≠ ${b}`);
  const { port } = rentPort();
  const s = make({ skills: [pgRentSkill(port)] });
  assert.equal((await s.handle(voice('అనిల్‌కి రెంట్ రిమైండర్ పంపు', owner))).text, 'Anilకి ₹4,500 అద్దె రిమైండర్ పంపాలా?');
});

test('Voice ID setup walks through phrases, retries bad samples and handles an inconsistent set', async () => {
  const { VoiceIdSetup, VOICE_ID_PHRASES } = await import('../dist/index.js');
  const s = make();
  await new Promise(r => setTimeout(r, 0));
  let collected = 0; const script = [true, false, true, true, true, true]; let finishCalls = 0;
  const bridge = {
    startEnrollment: async ({ userKey }) => { assert.equal(userKey, s.userKey); collected = 0; return { required: 5, collected: 0 }; },
    recordEnrollmentSample: async () => { const ok = script.shift() ?? true; if (ok) collected++; return { accepted: ok, reason: ok ? undefined : 'too_short', collected, required: 5 }; },
    finishEnrollment: async () => { finishCalls++; if (finishCalls === 1) { collected--; return { enrolled: false, reason: 'inconsistent', collected, required: 5 }; } return { enrolled: true, quality: 0.84 }; },
    cancelEnrollment: async () => {}, isEnrolled: async () => ({ enrolled: true }), deleteVoiceProfile: async () => ({ deleted: true })
  };
  const setup = new VoiceIdSetup(bridge, s, 'te');
  let step = await setup.start();
  assert.equal(step.phrase, VOICE_ID_PHRASES.te[0]);
  const kinds = [];
  while (step.kind !== 'done') { step = await setup.next(); kinds.push(step.kind === 'retry' ? `retry:${step.reason}` : step.kind); }
  assert.deepEqual(kinds, ['say', 'retry:too_short', 'say', 'say', 'say', 'retry:inconsistent', 'done']);
  assert.equal(step.quality, 0.84);
  await s.setUser(null);
  await assert.rejects(() => new VoiceIdSetup(bridge, s, 'en').start(), /Sign in/);
});
