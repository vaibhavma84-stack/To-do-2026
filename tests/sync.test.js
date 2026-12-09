import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Store } from '../js/store.js';

const memory = () => { const m = new Map(); return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, v) }; };
const make = () => new Store(memory(), () => new Date(2026, 11, 9, 12, 0));
const tick = () => new Promise((r) => setTimeout(r, 3));
const send = (s) => JSON.parse(JSON.stringify(s.syncData())); // as through a file

async function twoPhones() {
  const a = make();
  a.data.settings.portChecklists = true;
  const t1 = a.addTask({ title: 'Check hoses' });
  const t2 = a.addTask({ title: 'Paint mast' });
  a.savePermit({ type: 'hot', job: 'Welding', signedAt: '2026-12-08T09:00' });
  const b = make();
  b.replaceAll(JSON.parse(JSON.stringify(a.data))); // the ship's phone starts from a backup
  await tick();
  return { a, b, t1, t2 };
}

test('things added on each phone end up on both', async () => {
  const { a, b } = await twoPhones();
  a.addTask({ title: 'Order paint' });
  b.addTask({ title: 'Ballast tank rounds' });
  b.savePermit({ type: 'enclosed', job: 'Tank 2', signedAt: '2026-12-09T10:00' });
  const r = a.syncFrom(send(b));
  assert.equal(r.added, 2);
  b.syncFrom(send(a));
  const titles = (s) => s.data.tasks.map((t) => t.title).sort();
  assert.deepEqual(titles(a), ['Ballast tank rounds', 'Check hoses', 'Order paint', 'Paint mast']);
  assert.deepEqual(titles(b), titles(a));
  assert.equal(a.data.permits.length, 2);
  assert.equal(b.data.permits.length, 2);
});

test('the newer change wins, and deletions carry over', async () => {
  const { a, b, t1, t2 } = await twoPhones();
  a.updateTask(t1.id, { title: 'Check hoses (old)' });
  await tick();
  b.updateTask(t1.id, { title: 'Check hoses and gaskets' });
  b.data.tasks = b.data.tasks.filter((t) => t.id !== t2.id);
  b.save();
  const r = a.syncFrom(send(b));
  assert.deepEqual([r.changed, r.removed], [1, 1]);
  assert.equal(a.task(t1.id).title, 'Check hoses and gaskets');
  assert.equal(a.task(t2.id), undefined);
  // Sending back changes nothing more, and the deleted one does not come back.
  const back = b.syncFrom(send(a));
  assert.deepEqual([back.added, back.changed, back.removed], [0, 0, 0]);
  assert.equal(b.task(t2.id), undefined);
});

test('crew days, work periods and this phone\'s own settings', async () => {
  const { a, b } = await twoPhones();
  const slots = Array(48).fill(false); slots[10] = true;
  b.setCrewDay('bosun', '2026-12-08', slots);
  b.addGroupWork(['co', 'os1'], { title: 'Fire drill', drill: true, start: '2026-12-08T15:30', end: '2026-12-08T16:30' });
  b.setPermitStart('2026', 'hot', 40);
  b.data.settings.theme = 'night'; b.save();
  a.data.settings.theme = 'light'; a.save();
  a.syncFrom(send(b));
  assert.equal(a.data.crewDays.bosun['2026-12-08'][10], '1');
  assert.equal(a.data.work.filter((w) => w.title === 'Fire drill').length, 2);
  assert.equal(a.permitTitle(a.data.permits[0]), 'HW-40');
  assert.equal(a.data.settings.theme, 'light');
  assert.ok(a.data.settings.lastSync);
});

test('a plain backup file can be merged too (nothing on this phone is lost)', async () => {
  const { a, b } = await twoPhones();
  a.addTask({ title: 'Only on A' });
  const r = a.syncFrom(JSON.parse(JSON.stringify(b.data)));
  assert.equal(r.removed, 0);
  assert.ok(a.data.tasks.some((t) => t.title === 'Only on A'));
});

test('the built-in checklists of two new phones are not doubled', () => {
  const a = make();
  const b = make();
  const n = a.data.templates.length;
  assert.ok(n > 0);
  const r = a.syncFrom(send(b));
  assert.equal(a.data.templates.length, n);
  assert.equal(r.added, 0);
});
