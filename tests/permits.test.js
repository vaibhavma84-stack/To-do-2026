import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Store } from '../js/store.js';
import { slotRanges } from '../js/rest.js';
import { parsePermit } from '../js/sof.js';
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
  assert.equal(V.search(s.data, 'hw-1').permits.length, 1);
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

test('permits are numbered by type in the order signed; one put in later moves the rest up', () => {
  const s = make();
  const a = s.savePermit({ type: 'hot', signedAt: '2026-12-01T09:00' });
  const b = s.savePermit({ type: 'hot', signedAt: '2026-12-05T09:00' });
  const c = s.savePermit({ type: 'enclosed', signedAt: '2026-12-02T09:00' });
  assert.deepEqual([a, b, c].map((p) => s.permitTitle(p)), ['HW-1', 'HW-2', 'ESE-1']);
  assert.equal(s.permitNumberIf('hot', '2026-12-03T10:00'), 2);
  const missed = s.savePermit({ type: 'hot', signedAt: '2026-12-03T10:00' });
  assert.deepEqual([a, missed, b].map((p) => s.permitTitle(p)), ['HW-1', 'HW-2', 'HW-3']);
  s.setPermitStart('2026', 'hot', 40);
  assert.deepEqual([a, missed, b].map((p) => s.permitTitle(p)), ['HW-40', 'HW-41', 'HW-42']);
  const next = s.savePermit({ type: 'hot', signedAt: '2027-01-02T10:00' });
  assert.equal(s.permitTitle(next), 'HW-1');
  s.deletePermit(missed.id);
  assert.equal(s.permitTitle(b), 'HW-41');
  assert.equal(s.permitTitle(s.savePermit({ type: 'overside', signedAt: '2026-12-02T09:00' })), 'Work Overside No. 1');
});

test('a permit is read from what was said', () => {
  const now = '2026-12-09T14:10';
  assert.deepEqual(parsePermit('Hot work welding rail bracket on the main deck starboard signed now', now),
    { type: 'hot', signedAt: now, job: 'welding rail bracket on the main deck starboard' });
  assert.deepEqual(parsePermit('ESE ballast tank 3 port, signed at 0930 yesterday and closed at 1500 yesterday', now),
    { type: 'enclosed', signedAt: '2026-12-08T09:30', closedAt: '2026-12-08T15:00', job: 'ballast tank 3 port' });
  assert.deepEqual(parsePermit('Enclosed space entry number 2 cargo tank signed at 9:30', now),
    { type: 'enclosed', signedAt: '2026-12-09T09:30', job: 'No. 2 cargo tank' });
  assert.deepEqual(parsePermit('working at height painting the mast, signed at 2 pm', now),
    { type: 'aloft', signedAt: '2026-12-09T14:00', job: 'painting the mast' });
});

test('a permit is read from the text of a photo of the form', () => {
  const form = 'M.T. GAS EXAMPLE\nHOT WORK PERMIT\nPermit No: 013\nDate: 08/12/2026\nLocation of work: Main deck stbd side\nDescription of work: Welding of rail bracket\nTime of issue: 0930 hrs\nValid until: 1700 hrs\nCold work checklist\nPermit closed at: 1640 hrs';
  assert.deepEqual(parsePermit(form, '2026-12-09T14:10'),
    { type: 'hot', job: 'Welding of rail bracket, Main deck stbd side', signedAt: '2026-12-08T09:30', closedAt: '2026-12-08T16:40' });
});
