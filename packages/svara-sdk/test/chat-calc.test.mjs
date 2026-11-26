import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createSvara, coreSkill, chatSkill, calcSkill, parseNumber, compilePattern, MemoryVaultBackend } from '../dist/index.js';

const make = () => createSvara({ appId: 'svara', user: { id: 'u1' }, skills: [coreSkill(), chatSkill({ random: () => 0 }), calcSkill()], vaultBackend: new MemoryVaultBackend() });
const NOT = 'Sorry, I didn’t understand that.';

test('greeting only answers a bare greeting, never a question that merely contains "hi"/"hey"', async () => {
  const a = make();
  assert.match((await a.ask('hi')).text, /^(Good (morning|afternoon|evening)|Hello)! How can I help you\?$/);
  assert.match((await a.ask('Hey Svara, hello')).text, /How can I help you\?$/);
  for (const q of ['you know that how to make this time', 'this is a test', 'something random here']) {
    const r = (await a.ask(q)).text;
    assert.equal(r, NOT, q);
  }
  assert.match((await a.ask('hey what are you doing')).text, /waiting to help/);
  assert.equal((await a.ask('hey Swara')).text, 'Yes?');
});

test('small talk in English, Telugu, Hindi and romanised forms', async () => {
  const a = make();
  assert.match((await a.ask('how are you')).text, /doing well/);
  assert.match((await a.ask('ela unnav')).text, /బాగున్నాను/);
  assert.match((await a.ask('कैसे हो')).text, /ठीक हूँ/);
  assert.match((await a.ask('who are you')).text, /I’m Svara/);
  assert.match((await a.ask('thanks')).text, /welcome/);
  assert.match((await a.ask('tell me a joke')).text, /contacts/);
  assert.match((await a.ask('what can you do')).text, /how far a place is.*where to buy.*learn software/);
});

test('calculator: digits, symbols, words, Indian scales and Telugu/Hindi operators', async () => {
  const a = make();
  const cases = [
    ['what is 25 times 4', 'That’s 100.'], ['what is twenty five times four', 'That’s 100.'], ['2.5 + 4', 'That’s 6.5.'],
    ['12% of 4500', 'That’s 540.'], ['6 - 2', 'That’s 4.'], ['what is 2 power 10', 'That’s 1,024.'], ['square root of 144', 'That’s 12.'],
    ['what is 5 squared', 'That’s 25.'], ['what is one lakh plus 50 thousand', 'That’s 1,50,000.'], ['100 divided by 8', 'That’s 12.5.'],
    ['1,000 / 4', 'That’s 250.'], ['25 into 4 entha', 'సమాధానం 100.'], ['25 ఇంటూ 4 ఎంత', 'సమాధానం 100.'], ['10 गुणा 5 कितना', 'जवाब है 50.']
  ];
  for (const [q, want] of cases) assert.equal((await a.ask(q)).text, want, q);
  assert.match((await a.ask('10/0')).text, /can’t be calculated/);
  assert.equal((await a.ask('what is love times you')).text, NOT);
});

test('parseNumber and leading optional words compile correctly', () => {
  assert.equal(parseNumber('two hundred and five'), 205);
  assert.equal(parseNumber('1 point 25'), 1.25);
  assert.equal(parseNumber('రెండు వందలు'), 200);
  assert.equal(parseNumber('banana'), null);
  const p = compilePattern('[what is] [the] square root of {a}', 'en');
  assert.ok(p.regex.test('square root of 9') && p.regex.test('what is the square root of 9') && p.regex.test('the square root of 9'));
});

test('who made Svara, time-aware greetings and everyday questions', async () => {
  const at = h => createSvara({ appId: 'svara', user: { id: 'u1' }, skills: [coreSkill(), chatSkill({ random: () => 0, now: () => new Date(2026, 10, 20, h, 0), founder: 'Ananth Reddy Chandragiri' }), calcSkill()], vaultBackend: new MemoryVaultBackend() });
  const m = at(9), e = at(20);
  for (const q of ['who founded you', 'who made you', 'who is your creator', 'which company made you'])
    assert.equal((await m.ask(q)).text, 'I’m Svara, made by PicSecure. PicSecure was founded by Ananth Reddy Chandragiri.', q);
  assert.match((await m.ask('నిన్ను ఎవరు తయారు చేశారు')).text, /స్థాపించారు/);
  assert.match((await m.ask('तुम्हें किसने बनाया')).text, /स्थापना/);
  const plain = createSvara({ appId: 'x', user: { id: 'u' }, skills: [chatSkill()], vaultBackend: new MemoryVaultBackend() });
  assert.equal((await plain.ask('who made you')).text, 'I’m Svara, made by PicSecure.', 'no founder configured → maker only');
  assert.equal((await m.ask('good morning')).text, 'Good morning! How can I help you?');
  assert.equal((await e.ask('good morning')).text, 'Good morning! Though it’s evening here. How can I help you?');
  assert.equal((await e.ask('hi')).text, 'Good evening! How can I help you?');
  assert.match((await e.ask('good night')).text, /Sleep well/);
  assert.match((await m.ask('good job')).text, /Thank you/);
  assert.match((await m.ask('nice to meet you')).text, /Nice to meet you too/);
  const cases = [['are you a robot', /not a person/], ['how old are you', /age/], ['what does svara mean', /Sanskrit/], ['are you there', /I’m here/],
    ['i am tired', /sorry you’re feeling/], ['i am bored', /joke/], ['tell me a fact', /Honey/], ['motivate me', /Small steps/], ['do you record me', /encrypted/],
    ['i want to die', /14416/], ['sorry', /No problem/], ['which languages do you speak', /Telugu/], ['i am fine', /Glad/]];
  for (const [q, re] of cases) assert.match((await m.ask(q)).text, re, q);
});

test('loose speech: misheard words, other scripts and casual endings still answer, in the asker’s language', async () => {
  const a = createSvara({ appId: 'svara', user: { id: 'u1' }, skills: [coreSkill(), chatSkill({ random: () => 0, founder: 'F' }), calcSkill()], vaultBackend: new MemoryVaultBackend() });
  const t = async q => (await a.ask(q)).text;
  for (const q of ['who funded you', 'hu founded u', 'who found you']) assert.match(await t(q), /^I’m Svara, made by PicSecure/, q);
  assert.match(await t('హూ ఫౌండెడ్ యు'), /తయారు చేసింది/);
  for (const q of ['time entha aindi', 'టైం ఎంత అయింది', 'ippudu time enti']) assert.match(await t(q), /^ఇప్పుడు సమయం/, q);
  for (const q of ['kitne baje hain', 'time kya hua']) assert.match(await t(q), /बजे हैं/, q);
  assert.match(await t('ivala date enti'), /^ఈ రోజు/); assert.match(await t('aaj date kya hai'), /^आज/);
  assert.match(await t('ela unnav ra'), /బాగున్నాను/); assert.match(await t('kaise ho bhai'), /ठीक हूँ/);
  assert.match(await t('who are u'), /I’m Svara/); assert.match(await t('good mrng'), /Good morning/);
  assert.match(await t('hello svara how are you'), /doing well/);
  assert.equal(await t('asdf qwer'), 'Sorry, I didn’t understand that.', 'noise is not guessed');
});
