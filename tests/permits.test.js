import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Store } from '../js/store.js';
import { slotRanges } from '../js/rest.js';
import * as V from '../js/views.js';

const memory = () => { const m = new Map(); return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, v) }; };
const make = () => new Store(memory(), () => new Date(2026, 11, 9, 12, 0));
const bits = (ranges) => { const s = Array(48).fill(false); for (const [a, b] of ranges) for (let i = a * 2; i < b * 2; i++) s[i] = true; return s; };

test('a permit signed in rest time is flagged and counted as half an hour of work', () => {
  const s = make();
  s.setRoutine('co', 'sea', bits([[4, 8], [16, 20]]));
  const p = s.savePermit({ type: 'hot', number: 'HW-12', job: 'welding rail', signedAt: '2026-12-08T10:10', closedAt: '2026-12-08T17:40' });
  assert.equal(s.workOrRestAt(p.signedAt), 'rest');
  assert.equal(s.workOrRestAt(p.closedAt), 'work');
  assert.deepEqual(slotRanges(s.crewDay('co', '2026-12-08').slots), [[240, 480], [600, 630], [960, 1200]]);
  // Others are not affected.
  assert.deepEqual(slotRanges(s.crewDay('bosun', '2026-12-08').slots), []);
  assert.equal(V.search(s.data, 'hw-12').permits.length, 1);
  assert.equal(V.search(s.data, 'hot work').permits.length, 1);
  s.deletePermit(p.id);
  assert.deepEqual(slotRanges(s.crewDay('co', '2026-12-08').slots), [[240, 480], [960, 1200]]);
});

test('a signing just before midnight counts up to midnight', () => {
  const s = make();
  s.savePermit({ type: 'enclosed', signedAt: '2026-12-08T23:45' });
  assert.deepEqual(slotRanges(s.crewDay('co', '2026-12-08').slots), [[1410, 1440]]);
});

test('a drill is added for everyone ticked', () => {
  const s = make();
  s.addGroupWork(['co', 'bosun', 'ab1'], { title: 'Fire drill', start: '2026-12-08T15:00', end: '2026-12-08T16:00' });
  for (const id of ['co', 'bosun', 'ab1']) assert.deepEqual(slotRanges(s.crewDay(id, '2026-12-08').slots), [[900, 960]], id);
  assert.deepEqual(slotRanges(s.crewDay('ab2', '2026-12-08').slots), []);
});

test('permits travel in a backup of their own', () => {
  const s = make();
  s.savePermit({ type: 'aloft', signedAt: '2026-12-08T09:00' });
  const out = JSON.parse(JSON.stringify(s.backupData(['permits'])));
  const t = make();
  t.restoreParts(out);
  assert.equal(t.data.permits.length, 1);
});

test('drill boxes show D and keep it after the day is changed by hand; permits show P', () => {
  const s = make();
  s.addGroupWork(['co', 'bosun'], { title: 'Fire drill', drill: true, start: '2026-12-08T15:30', end: '2026-12-08T17:00' });
  s.savePermit({ type: 'hot', number: 'HW-1', signedAt: '2026-12-08T09:10', closedAt: '2026-12-08T13:40' });
  let cd = s.crewDay('co', '2026-12-08');
  assert.deepEqual([31, 32, 33].map((i) => cd.marks[i]), ['D', 'D', 'D']);
  assert.equal(cd.marks[30], '');
  assert.equal(cd.marks[18], 'P');
  assert.equal(cd.marks[27], 'P');
  assert.equal(s.workOrRestAt('2026-12-08T09:10'), 'rest');
  assert.equal(s.workOrRestAt('2026-12-08T16:10'), 'work');
  const slots = s.crewDay('co', '2026-12-08', true).slots; slots[2] = true;
  s.setCrewDay('co', '2026-12-08', slots);
  cd = s.crewDay('co', '2026-12-08');
  assert.ok(cd.edited);
  assert.deepEqual([31, 32, 33].map((i) => cd.marks[i]), ['D', 'D', 'D']);
  assert.ok(cd.slots[31] && cd.slots[2]);
  assert.equal(cd.marks[18], 'P');
  assert.equal(s.workOrRestAt('2026-12-08T09:10'), 'rest');
  assert.equal(s.crewDay('bosun', '2026-12-08').marks[32], 'D');
});
