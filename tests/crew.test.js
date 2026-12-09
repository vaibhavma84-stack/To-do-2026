import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Store } from '../js/store.js';
import { stationOps, parseSOF } from '../js/sof.js';
import { reportFor, slotRanges } from '../js/rest.js';

const memory = () => { const m = new Map(); return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, v) }; };
const make = () => new Store(memory(), () => new Date(2026, 11, 9, 12, 0));
const bits = (ranges) => { const s = Array(48).fill(false); for (const [a, b] of ranges) for (let i = a * 2; i < b * 2; i++) s[i] = true; return s; };

test('crew has the fixed places, with the station crew named', () => {
  const s = make();
  assert.deepEqual(s.data.crew.map((c) => c.role), ['Chief Officer', 'Cadet', 'Bosun', 'AB', 'AB', 'AB', 'OS', 'OS']);
  assert.equal(s.crew('bosun').name, 'Amit');
  assert.equal(s.crew('os1').name, 'Sonu');
  assert.equal(s.crew('os2').name, 'Vivek');
  assert.deepEqual(s.data.crew.filter((c) => c.stations).map((c) => c.id), ['bosun', 'os1', 'os2']);
});

test('pilot on board to pilot away and anchoring, rounded to half hours', () => {
  const sof = parseSOF('07/12/2026\n0548 Let go stbd anchor\n0612 Brought up\n0642 Pilot on board\n0730 All fast\n0745 Pilot away\n08/12/2026\n2300 Pilot on board\n2345 Pilot away', null);
  const ops = stationOps(sof, null, 'Immingham');
  assert.deepEqual(ops.map((o) => [o.start, o.end]), [
    ['2026-12-07T05:30', '2026-12-07T08:00'],
    ['2026-12-08T23:00', '2026-12-09T00:00'],
  ]);
  assert.equal(ops[0].title, 'Anchor stations, pilot on board – pilot away (Immingham)');
});

test('days fill in from usual sea or port hours plus stations, and can be changed', () => {
  const s = make();
  s.setRoutine('bosun', 'sea', bits([[8, 12], [13, 17]]));
  s.setRoutine('bosun', 'port', bits([[6, 12], [18, 24]]));
  s.setRoutine('ab1', 'port', bits([[0, 6]]));
  const e = s.addLog({ port: 'Immingham', arrival: '2026-12-07', departure: '2026-12-08' });
  s.addSOF(e.id, parseSOF('0642 Pilot on board\n0745 Pilot away', '2026-12-07'));
  // Sea day: usual sea hours.
  assert.deepEqual(slotRanges(s.crewDay('bosun', '2026-12-05').slots), [[480, 720], [780, 1020]]);
  // Port day with stations: port hours plus 06:30–08:00 (already inside 06–12).
  const d = s.crewDay('bosun', '2026-12-07');
  assert.equal(d.port, true);
  assert.deepEqual(slotRanges(d.slots), [[360, 720], [1080, 1440]]);
  // Not a station hand: no stations added.
  assert.deepEqual(slotRanges(s.crewDay('ab1', '2026-12-07').slots), [[0, 360]]);
  // Change by hand, then reset.
  const slots = d.slots; slots[47] = false;
  s.setCrewDay('bosun', '2026-12-07', slots);
  assert.equal(s.crewDay('bosun', '2026-12-07').edited, true);
  assert.deepEqual(slotRanges(s.crewDay('bosun', '2026-12-07').slots), [[360, 720], [1080, 1410]]);
  s.resetCrewDay('bosun', '2026-12-07');
  assert.equal(s.crewDay('bosun', '2026-12-07').edited, false);
  const r = reportFor((day) => slotRanges(s.crewDay('bosun', day).slots), '2026-12-07');
  assert.equal(r.rest, 12 * 60);
});

test('Chief Officer work periods add to the day and fold in when the day is changed', () => {
  const s = make();
  s.addWork({ start: '2026-12-08T22:00', end: '2026-12-09T02:00' });
  assert.deepEqual(slotRanges(s.crewDay('co', '2026-12-09').slots), [[0, 120]]);
  const slots = s.crewDay('co', '2026-12-09').slots; slots[10] = true;
  s.setCrewDay('co', '2026-12-09', slots);
  assert.deepEqual(slotRanges(s.crewDay('co', '2026-12-09').slots), [[0, 120], [300, 330]]);
  assert.deepEqual(slotRanges(s.crewDay('co', '2026-12-08').slots), [[1320, 1440]]);
});

test('all deck crew work from tug made fast to all fast', () => {
  const s = make();
  const e = s.addLog({ port: 'Immingham', arrival: '2026-12-07', departure: '2026-12-08' });
  s.addSOF(e.id, parseSOF('0642 Pilot on board\n0705 Tug made fast fwd\n0710 Aft tug made fast\n0748 All fast\n0800 Pilot away\n08/12/2026\n2210 Tug made fast\n2225 All lines let go', '2026-12-07'));
  const r = (id, day) => slotRanges(s.crewDay(id, day).slots);
  for (const id of ['cadet', 'ab1', 'ab2', 'ab3']) assert.deepEqual(r(id, '2026-12-07'), [[420, 480]], id);
  assert.deepEqual(r('ab1', '2026-12-08'), [[1320, 1350]]);
  assert.deepEqual(r('bosun', '2026-12-07'), [[390, 480]]); // pilot 06:30–08:00 covers it
  assert.deepEqual(r('co', '2026-12-07'), []);
  s.updateCrew('cadet', { mooring: false });
  assert.deepEqual(r('cadet', '2026-12-07'), []);
});
