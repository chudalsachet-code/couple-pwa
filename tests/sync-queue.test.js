const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const vm = require('node:vm');

function load(...files) {
  const window = {};
  const context = vm.createContext({ window, Intl, Date, TextEncoder, crypto: globalThis.crypto, navigator: { onLine: true }, indexedDB: undefined, console });
  window.Region = { holidayName: () => '', timeZone: () => 'Australia/Melbourne' };
  for (const file of files) vm.runInContext(fs.readFileSync(file, 'utf8'), context);
  return window;
}
const memory = () => {
  const map = new Map();
  return { map, all: async () => [...map.values()].map(v => ({ ...v })), put: async e => { map.set(e.key, { ...e }); }, remove: async k => { map.delete(k); } };
};
const queueFor = () => load('js/offline-queue.js').OfflineQueue.create(memory());
const add = id => ({ kind: 'shopping', op: 'add', id, owner: 'me', data: { id, name: id } });
const plain = v => JSON.parse(JSON.stringify(v));

test('queued writes are sent in the order they were made', async () => {
  const queue = queueFor();
  await queue.add(add('a'));
  await queue.add(add('b'));
  await queue.add({ kind: 'shopping', op: 'toggle', id: 'a', owner: 'me', data: { checked: true } });
  const sent = [];
  await queue.flush('me', async e => sent.push(`${e.op}:${e.id}`));
  assert.deepStrictEqual(sent, ['add:a', 'add:b', 'toggle:a']);
  assert.strictEqual((await queue.list('me')).length, 0);
});

test('duplicates are suppressed and add-then-delete sends nothing', async () => {
  const queue = queueFor();
  await queue.add(add('a'));
  await queue.add(add('a'));
  assert.strictEqual((await queue.list('me')).length, 1);
  await queue.add({ kind: 'shopping', op: 'delete', id: 'a', owner: 'me' });
  assert.strictEqual((await queue.list('me')).length, 0);
});

test('a lost connection keeps the rest, a refusal sets only that write aside', async () => {
  const queue = queueFor();
  for (const id of ['a', 'b', 'c']) await queue.add(add(id));
  const first = await queue.flush('me', async e => {
    if (e.id === 'a') throw new Error('not allowed');
    if (e.id === 'b') throw new Error('TypeError: Failed to fetch');
  });
  assert.strictEqual(first.failed.length, 1);
  assert.deepStrictEqual(plain((await queue.list('me')).map(e => e.id)), ['b', 'c']);
  assert.deepStrictEqual(plain((await queue.failures('me')).map(e => e.id)), ['a']);
});

test('expired sign-ins and server faults are kept, not thrown away', async () => {
  for (const extra of [{ status: 401 }, { code: 'PGRST301' }, { status: 503 }, { status: 429 }]) {
    const queue = queueFor();
    await queue.add(add('a'));
    const result = await queue.flush('me', async () => { throw Object.assign(new Error('try later'), extra); });
    assert.strictEqual(result.failed.length, 0);
    assert.strictEqual((await queue.list('me')).length, 1);
  }
});

test('a server fault that never clears is eventually set aside instead of blocking the queue', async () => {
  const queue = queueFor();
  await queue.add(add('a'));
  for (let i = 0; i < 8; i++) await queue.flush('me', async () => { throw Object.assign(new Error('boom'), { status: 500 }); });
  assert.strictEqual((await queue.list('me')).length, 0);
  assert.strictEqual((await queue.failures('me')).length, 1);
});

test('a refused write can be retried or discarded', async () => {
  const queue = queueFor();
  await queue.add(add('a'));
  const refuse = async () => { throw Object.assign(new Error('rls'), { status: 403 }); };
  await queue.flush('me', refuse);
  await queue.retry('me');
  assert.strictEqual((await queue.list('me')).length, 1);
  await queue.flush('me', refuse);
  await queue.discard('me');
  assert.strictEqual((await queue.failures('me')).length, 0);
});

test('two flushes at once send each write once, and other accounts are left alone', async () => {
  const queue = queueFor();
  await queue.add(add('a'));
  await queue.add({ ...add('z'), owner: 'someone-else' });
  const sent = [];
  const send = async e => { sent.push(e.id); };
  await Promise.all([queue.flush('me', send), queue.flush('me', send)]);
  assert.deepStrictEqual(sent, ['a']);
  assert.strictEqual((await queue.list('someone-else')).length, 1);
});

test('parallel flushes for different owners do not block each other', async () => {
  const queue = queueFor();
  await queue.add(add('a'));
  await queue.add({ ...add('b'), owner: 'someone-else' });
  const sent = [];
  const send = async e => {
    if (e.id === 'a') await new Promise(resolve => setTimeout(resolve, 25));
    sent.push(e.id);
  };
  await Promise.all([
    queue.flush('me', send),
    queue.flush('someone-else', send)
  ]);
  assert.deepStrictEqual(sent.sort(), ['a', 'b']);
  assert.strictEqual((await queue.list('me')).length, 0);
  assert.strictEqual((await queue.list('someone-else')).length, 0);
});

test('queued writes show in the list before they are sent', async () => {
  const queue = queueFor();
  await queue.add(add('new'));
  await queue.add({ kind: 'shopping', op: 'delete', id: 'old', owner: 'me' });
  const rows = await queue.overlay('me', 'shopping', [{ id: 'old' }, { id: 'kept' }]);
  assert.deepStrictEqual(plain(rows.map(r => r.id)), ['kept', 'new']);
});

const { ICS } = load('js/pay-utils.js', 'js/ics.js');
const zone = { timeZone: 'Australia/Melbourne' };
const shift = { id: '11111111-2222-3333-4444-555555555555', shift_date: '2026-12-31', start_time: '10:00 PM', end_time: '06:00 AM', company: 'Cafe, "Main"; St', label: 'Line 1\nLine 2', person: 'Alex', entry_type: 'Shift' };

test('export has UID, DTSTAMP, a time zone and next-day end for overnight shifts', () => {
  const text = ICS.build([shift], { ...zone, now: Date.UTC(2026, 11, 1) });
  assert.match(text, /UID:11111111-2222-3333-4444-555555555555@our-roster\r\n/);
  assert.match(text, /DTSTAMP:20261201T000000Z/);
  assert.match(text, /BEGIN:VTIMEZONE\r\nTZID:Australia\/Melbourne/);
  assert.match(text, /DTSTART;TZID=Australia\/Melbourne:20261231T220000/);
  assert.match(text, /DTEND;TZID=Australia\/Melbourne:20270101T060000/);
  assert.match(text, /BEGIN:DAYLIGHT[\s\S]*TZOFFSETFROM:\+1000\r\nTZOFFSETTO:\+1100/);
  assert.ok(text.split('\r\n').every(line => Buffer.byteLength(line) <= 75));
});

test('an exported file reads back with the same values', () => {
  const [entry] = ICS.parse(ICS.build([shift], zone), zone).entries;
  assert.deepStrictEqual(plain({ d: entry.shift_date, s: entry.start_time, e: entry.end_time, c: entry.company, l: entry.label }),
    { d: '2026-12-31', s: '22:00', e: '06:00', c: shift.company, l: shift.label });
});

test('import converts UTC, expands all-day events and drops repeated UIDs', () => {
  const event = body => `BEGIN:VEVENT\r\n${body}\r\nEND:VEVENT\r\n`;
  const text = 'BEGIN:VCALENDAR\r\n'
    + event('UID:u1\r\nSUMMARY:Call\r\nDTSTART:20261225T230000Z\r\nDTEND:20261226T000000Z')
    + event('UID:u1\r\nSUMMARY:Again\r\nDTSTART:20261225T230000Z')
    + event('UID:u2\r\nSUMMARY:Trip\r\nDTSTART;VALUE=DATE:20261227\r\nDTEND;VALUE=DATE:20261229\r\nBEGIN:VALARM\r\nDESCRIPTION:alarm\r\nEND:VALARM')
    + 'END:VCALENDAR';
  const { entries } = ICS.parse(text, zone);
  assert.deepStrictEqual(plain(entries.map(e => [e.shift_date, e.start_time, e.end_time, e.entry_type, e.label])), [
    ['2026-12-26', '10:00', '11:00', 'Shift', ''],
    ['2026-12-27', '', '', 'Event', ''],
    ['2026-12-28', '', '', 'Event', '']
  ]);
});

test('re-importing gives the same row id, and our own export keeps the original id', async () => {
  assert.strictEqual(await ICS.rowId('abc', 'h1'), await ICS.rowId('abc', 'h1'));
  assert.notStrictEqual(await ICS.rowId('abc', 'h1'), await ICS.rowId('abc', 'h2'));
  assert.strictEqual(await ICS.rowId(`${shift.id}@our-roster`, 'h1'), shift.id);
});

test('live changes are limited to the household and announced as one event', () => {
  const db = fs.readFileSync('js/db.js', 'utf8');
  assert.match(db, /filter: `household_id=eq\.\$\{household\}`/);
  assert.match(db, /new CustomEvent\('household:changed'/);
  assert.doesNotMatch(fs.readFileSync('js/app.js', 'utf8'), /setInterval/);
});
