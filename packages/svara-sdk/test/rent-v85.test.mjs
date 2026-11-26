import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createSvara, coreSkill, pgRentSkill, MemoryVaultBackend } from '../dist/index.js';

const fixedNow = () => new Date(2026, 10, 20, 9, 5);
const make = port => createSvara({ appId: 'pg-management', user: { id: 'owner-1' }, skills: [coreSkill({ now: fixedNow }), pgRentSkill(port)], vaultBackend: new MemoryVaultBackend() });

function fullPort() {
  const log = { shown: [], opened: [], reminded: [], writes: 0 };
  return {
    log,
    port: {
      unpaid: async () => [
        { residentId: 'r1', name: 'Suresh', room: '101', amountDue: 6000 },
        { residentId: 'r2', name: 'Anil', room: '204', amountDue: 4500 },
        { residentId: 'r3', name: 'Zero', amountDue: 0 }
      ],
      paid: async () => [{ residentId: 'r4', name: 'Kiran', amountPaid: 5000 }, { residentId: 'r5', name: 'Mahesh', amountPaid: 5000 }],
      remind: async id => { log.reminded.push(id); return { sent: true }; },
      showList: async l => { log.shown.push(l); return { shown: true }; },
      openPayment: async id => { log.opened.push(id ?? null); return { opened: true }; }
    }
  };
}

test('rent status: "rent pay chesara" lists who paid and who has not, in Telugu', async () => {
  const { port } = fullPort();
  const r = await make(port).ask('andaru rent pay chesara');
  assert.match(r.text, /2 మంది కట్టారు: Kiran మరియు Mahesh/);
  assert.match(r.text, /2 మంది కట్టలేదు: Suresh .*Anil/);
  assert.equal(r.data.unpaid.length, 2);
  assert.equal(r.data.paid.length, 2);
  const en = await make(port).ask('has everyone paid rent');
  assert.match(en.text, /^2 paid: Kiran and Mahesh\. 2 not paid: Suresh \(room 101\)/);
});

test('rent status works without paid(): answers from unpaid only', async () => {
  const s = make({ unpaid: async () => [], remind: async () => ({ sent: true }) });
  assert.equal((await s.ask('did everyone pay the rent')).text, 'Everyone has paid. Nothing is pending.');
});

test('prepare list shows a read-only list in the host app and changes nothing', async () => {
  const { port, log } = fullPort();
  const r = await make(port).ask('prepare a list of unpaid residents');
  assert.equal(log.shown.length, 1);
  assert.equal(log.shown[0].kind, 'unpaid');
  assert.match(r.text, /Nothing is changed/);
  assert.deepEqual(log.reminded, []);
  assert.deepEqual(log.opened, []);
  const te = await make(port).ask('rent list prepare chey');
  assert.match(te.text, /లిస్ట్ స్క్రీన్‌పై రెడీ/);
});

test('"rent pay cheyinchuko" opens payment screen and tells user to attach manually; never saves', async () => {
  const { port, log } = fullPort();
  const r = await make(port).ask('suresh rent pay cheyinchuko');
  assert.deepEqual(log.opened, ['r1']);
  assert.match(r.text, /Suresh/);
  assert.match(r.text, /మాన్యువల్‌గా అటాచ్/);
  assert.equal(r.data.manualAttachment, true);
  assert.equal(r.confirm, undefined);
  const blank = await make(port).ask('rent pay cheyinchuko');
  assert.deepEqual(log.opened, ['r1', null]);
  assert.match(blank.text, /పేమెంట్ స్క్రీన్ ఓపెన్ చేశాను/);
  const en = await make(port).ask('record rent payment from anil');
  assert.match(en.text, /Opened the payment screen for Anil \(room 204\).*add the payment receipt.*yourself/);
});

test('payment intent without openPayment says it is not connected', async () => {
  const s = make({ unpaid: async () => [], remind: async () => ({ sent: true }) });
  assert.match((await s.ask('collect the rent')).text, /not connected its payment screen/);
});
