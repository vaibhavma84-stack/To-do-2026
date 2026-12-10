import { test } from 'node:test';
import assert from 'node:assert/strict';
import { weekOf, daysOf, dayParts, autoLines, ordinal } from '../js/workdone.js';
import { buildReport, unzip } from '../js/docx.js';

test('weeks run Monday to Sunday with their ISO number', () => {
  assert.deepEqual(weekOf('2026-12-03'), { week: 49, year: 2026, start: '2026-11-30', end: '2026-12-06' });
  assert.equal(weekOf('2026-12-13').week, 50);
  assert.equal(weekOf('2027-01-01').week, 53);
  assert.equal(daysOf(weekOf('2026-12-10')).length, 7);
  assert.deepEqual(['1', '2', '3', '4', '11', '12', '13', '21', '22', '23'].map((n) => ordinal(Number(n))), ['st', 'nd', 'rd', 'th', 'th', 'th', 'th', 'st', 'nd', 'rd']);
  assert.deepEqual(dayParts('2026-12-01'), { num: '01', suf: 'st', month: 'December', year: 2026 });
});

test('the lines of a day come from the port log, the SOF and the drills', () => {
  const call = { port: 'Karsto, Norway', arrival: '2026-12-01', departure: '2026-12-02', sof: [
    { date: '2026-12-01', time: '06:42', text: 'Pilot on board' }, { date: '2026-12-01', time: '07:30', text: 'All fast' },
    { date: '2026-12-01', time: '08:00', text: 'Loading arm connected' }, { date: '2026-12-02', time: '12:00', text: 'Loading arm disconnected' },
    { date: '2026-12-02', time: '13:00', text: 'All lines let go' }, { date: '2026-12-03', time: '22:00', text: 'Anchor dropped at Brunsbuttel' }] };
  const sea = autoLines('2026-11-30', {}).map((l) => l.text);
  assert.deepEqual(sea, ['Routine Accommodation Cleaning And Housekeeping Carried Out.', 'Navigational Watch Maintained As Per BWL.']);
  const arr = autoLines('2026-12-01', { calls: [call], inPort: call });
  assert.ok(arr.some((l) => l.text === 'Mooring Operations Arrival Port (Karsto, Norway).' && l.bold));
  assert.ok(arr.some((l) => l.text === 'Rigging / Unrigging Of Pilot Ladder.'));
  assert.ok(arr.some((l) => l.text === 'Loading Arm Connection Carried Out.'));
  assert.ok(arr.some((l) => l.text.startsWith('Cargo Watches')));
  const dep = autoLines('2026-12-02', { calls: [call], inPort: call }).map((l) => l.text);
  assert.ok(dep.includes('Loading Arm Disconnection Carried Out.'));
  assert.ok(!dep.includes('Loading Arm Connection Carried Out.'));
  assert.ok(dep.includes('Unmooring Operations Departure Port (Karsto, Norway).'));
  const anc = autoLines('2026-12-03', { calls: [call] }).map((l) => l.text);
  assert.ok(anc.includes('Anchor Watch Maintained As Per BWL.'));
  assert.ok(anc.includes('Anchor Station Carried Out @ Karsto, Norway.'));
  const drill = autoLines('2026-12-04', { drills: [{ start: '2026-12-04T15:00', title: 'Fire drill' }, { start: '2026-12-04T15:00', title: 'Fire drill' }] }).map((l) => l.text);
  assert.deepEqual(drill.filter((t) => /drill/i.test(t)), ['Fire Drill Carried Out.']);
});

test('a Word report is made with the days, the photos and the week in the header', async () => {
  const jpeg = new Uint8Array([0xff, 0xd8, 0xff, 0xd9]);
  const w = weekOf('2026-12-10');
  const bytes = await buildReport({
    week: w.week, from: dayParts(w.start), to: dayParts(w.end), ship: 'LPG/c TEST',
    days: [{ parts: dayParts('2026-12-07'), lines: [{ text: 'Routine & cleaning' }, { text: 'Mooring Operations', bold: true }] }],
    jobs: [{ text: 'Greasing gangway wire', photos: [jpeg, jpeg, jpeg] }, { text: 'No photos', photos: [] }],
  });
  const files = await unzip(bytes);
  const doc = new TextDecoder().decode(files.get('word/document.xml'));
  assert.ok(doc.includes('Routine &amp; cleaning'));
  assert.ok(doc.includes('Greasing gangway wire'));
  assert.equal((doc.match(/<w:drawing>/g) || []).length, 3);
  assert.ok(files.has('word/media/wd3.jpeg'));
  const header = new TextDecoder().decode(files.get('word/header1.xml')).replace(/<[^>]+>/g, '');
  assert.ok(header.includes('Week 50  (07th DEC 2026 ~ 13TH DEC 2026)'));
  assert.ok(new TextDecoder().decode(files.get('[Content_Types].xml')).includes('Extension="jpeg"'));
});
