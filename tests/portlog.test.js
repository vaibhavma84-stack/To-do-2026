import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Store } from '../js/store.js';
import { logCSV, isEmptyEntry, sortedLog, stayLabel, callState } from '../js/portlog.js';
import { normalize } from '../js/store.js';
import * as V from '../js/views.js';

const memory = () => { const m = new Map(); return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, v) }; };
const make = () => { const s = new Store(memory(), () => new Date(2026, 11, 8)); s.data.settings.portChecklists = true; return s; };

test('log entries are saved with all their details', () => {
  const s = make();
  const e = s.addLog({ port: 'Immingham', terminal: 'IGT', operation: 'discharge', side: 'stbd', manifolds: ['L1', 'L1A'],
    rate: '850', pumps: 'No.1 & 2', booster: true, heater: false, cargoTemp: 'cryogenic', densityExpected: '1.020', densityObserved: '1.015', notes: 'Shore asked for 30 min notice' });
  assert.equal(e.arrival, '2026-12-08');
  assert.equal(s.logEntry(e.id).manifolds.join(), 'L1,L1A');
  s.updateLog(e.id, { notes: 'changed' });
  assert.equal(s.logEntry(e.id).notes, 'changed');
});

test('a new visit can copy the last one for that port', () => {
  const s = make();
  s.addLog({ port: 'Immingham', arrival: '2026-03-01', manifoldConnection: '12" ANSI 300', side: 'port', manifolds: ['L2'], densityObserved: '1.012', notes: 'old' });
  s.addLog({ port: 'Immingham', arrival: '2026-09-01', manifoldConnection: '16" ANSI 150', side: 'stbd', manifolds: ['L1', 'V1'], densityObserved: '1.018', notes: 'newer' });
  const n = s.addLog({ port: ' immingham ' });
  assert.equal(s.lastVisit(n.port, n.id).arrival, '2026-09-01');
  s.copyLastVisit(n.id);
  const e = s.logEntry(n.id);
  assert.equal(e.manifoldConnection, '16" ANSI 150');
  assert.deepEqual(e.manifolds, ['L1', 'V1']);
  assert.equal(e.densityExpected, '1.018', 'last observed becomes pre-arrival');
  assert.equal(e.densityObserved, '');
  assert.equal(e.notes, '', 'notes are not copied');
  assert.equal(e.arrival, '2026-12-08');
});

test('export, search and empty entries', () => {
  const s = make();
  s.addLog({ port: 'Antwerp', notes: 'Line "A", then B', rate: '500', rateUnit: 't/h', booster: true });
  s.addLog({ port: 'Immingham', arrival: '2027-01-02', departure: '2027-01-04', manifolds: ['L1A'] });
  const csv = logCSV(sortedLog(s.data.portLog));
  const lines = csv.trim().split('\r\n');
  assert.equal(lines.length, 3);
  assert.ok(lines[1].startsWith('Immingham,2027-01-02,2027-01-04,'), lines[1]);
  assert.ok(csv.includes('"Line ""A"", then B"'));
  assert.ok(csv.includes('500 t/h'));
  assert.equal(V.search(s.data, 'l1a').log[0].port, 'Immingham');
  assert.equal(isEmptyEntry(s.addLog()), true);
});

test('arrival and departure: time alongside and where a call is listed', () => {
  assert.equal(stayLabel({ arrival: '2026-12-08', departure: '2026-12-10' }), '2 days');
  assert.equal(stayLabel({ arrival: '2026-12-08', arrivalTime: '06:00', departure: '2026-12-09', departureTime: '12:00' }), '1 day 6 h');
  assert.equal(stayLabel({ arrival: '2026-12-08', arrivalTime: '06:00', departure: '2026-12-08', departureTime: '18:00' }), '12 h');
  assert.equal(stayLabel({ arrival: '2026-12-08' }), '');
  const today = '2026-12-08';
  assert.equal(callState({ arrival: '2026-12-07' }, today), 'now');
  assert.equal(callState({ arrival: '2026-12-07', departure: '2026-12-09' }, today), 'now');
  assert.equal(callState({ arrival: '2026-12-12' }, today), 'next');
  assert.equal(callState({ arrival: '2026-11-01', departure: '2026-11-03' }, today), 'past');
  assert.equal(callState({}, today), 'undated');
});

test('older entries keep their date as the arrival', () => {
  const d = normalize({ portLog: [{ id: 'a', port: 'Immingham', date: '2026-05-01' }] });
  assert.equal(d.portLog[0].arrival, '2026-05-01');
  assert.equal(d.portLog[0].date, undefined);
});

test('a port call puts its Arrival and Departure checklists on the to-do list', () => {
  const s = make();
  const e = s.addLog({ port: 'Immingham', arrival: '2026-12-10', departure: '2026-12-12' });
  s.syncPortCall(e.id);
  const arr = s.task(s.logEntry(e.id).todoIds.arrival);
  const dep = s.task(s.logEntry(e.id).todoIds.departure);
  assert.equal(arr.title, 'Arrival Immingham');
  assert.equal(arr.when, '2026-12-10');
  const tpl = s.data.templates.find((t) => t.title === 'Arrival Immingham');
  assert.equal(arr.checklist.length, tpl.items.length, 'uses the Arrival Immingham checklist');
  assert.equal(dep.title, 'Departure Immingham');
  assert.equal(dep.when, '2026-12-12');
  // A port with no checklist of its own gets the general one.
  const r = s.addLog({ port: 'Rotterdam', arrival: '2026-12-20' });
  s.syncPortCall(r.id);
  const ra = s.task(s.logEntry(r.id).todoIds.arrival);
  assert.equal(ra.checklist.length, s.data.templates.find((t) => t.title === 'Arrival').items.length);
  assert.equal(s.logEntry(r.id).todoIds.departure, undefined, 'no departure date yet');
  // Changing a date moves the to-do; syncing again doesn't add another.
  s.updateLog(e.id, { departure: '2026-12-13' });
  s.syncPortCall(e.id);
  assert.equal(s.task(dep.id).when, '2026-12-13');
  assert.equal(s.data.tasks.filter((t) => t.title === 'Departure Immingham').length, 1);
  // Clearing a date removes an untouched to-do; a started one stays.
  s.updateTask(arr.id, { checklist: arr.checklist.map((c, i) => ({ ...c, done: i === 0 })) });
  s.updateLog(e.id, { arrival: null, departure: null });
  s.syncPortCall(e.id);
  assert.equal(s.task(dep.id).trashed, true);
  assert.equal(s.task(arr.id).trashed, false);
  // A to-do you trash yourself isn't made again.
  s.trashTask(ra.id);
  s.syncPortCall(r.id);
  assert.equal(s.data.tasks.filter((t) => t.title === 'Arrival Rotterdam').length, 1);
  // Deleting the port call removes its untouched to-dos.
  const x = s.addLog({ port: 'Antwerp', arrival: '2026-12-25' });
  s.syncPortCall(x.id);
  const xa = s.logEntry(x.id).todoIds.arrival;
  s.deleteLog(x.id);
  assert.equal(s.task(xa).trashed, true);
});

test('Cargo Readiness checklists go on the day before arrival and on arrival day', () => {
  const s = make();
  const before = s.data.templates.find((t) => t.title === 'Cargo Readiness – Before Arrival');
  const on = s.data.templates.find((t) => t.title === 'Cargo Readiness – On Arrival');
  assert.equal(before.items.length, 25);
  assert.equal(on.items.length, 25);
  const e = s.addLog({ port: 'Immingham', arrival: '2026-12-10', departure: '2026-12-12' });
  s.syncPortCall(e.id);
  const todo = (tpl) => s.task(s.logEntry(e.id).todoIds[`tpl:${tpl.id}`]);
  assert.equal(todo(before).title, 'Cargo Readiness – Before Arrival (Immingham)');
  assert.equal(todo(before).when, '2026-12-09');
  assert.equal(todo(on).when, '2026-12-10');
  assert.equal(todo(on).checklist.length, 25);
  // Arrival moves: so do they.
  s.updateLog(e.id, { arrival: '2026-12-11' });
  s.syncPortCall(e.id);
  assert.equal(todo(before).when, '2026-12-10');
  // Turned off: an untouched to-do goes from port calls still to come.
  const id = todo(on).id;
  s.saveTemplate({ ...on, portCall: null });
  s.syncComingPortCalls();
  assert.equal(s.task(id).trashed, true);
});

test('phones that already had checklists get the new built-in ones once', () => {
  const storage = memory();
  storage.setItem('todo2026.v1', JSON.stringify({ tasks: [], templates: [{ id: 'x', title: 'Arrival', items: ['a'] }], settings: { templatesSeeded: true, capsApplied: true } }));
  const s = new Store(storage, () => new Date(2026, 11, 8));
  assert.equal(s.data.templates.filter((t) => t.title.startsWith('Cargo Readiness')).length, 2);
  const again = new Store(storage, () => new Date(2026, 11, 8));
  assert.equal(again.data.templates.filter((t) => t.title.startsWith('Cargo Readiness')).length, 2);
  s.deleteTemplate(s.data.templates.find((t) => t.title.startsWith('Cargo Readiness')).id);
  assert.equal(new Store(storage, () => new Date(2026, 11, 8)).data.templates.filter((t) => t.title.startsWith('Cargo Readiness')).length, 1);
});

test('new items reach built-in checklists already on the phone, once', () => {
  const storage = memory();
  const old = { tasks: [], templates: [
    { id: 'a', title: 'Cargo Readiness – Before Arrival', items: ['BWRB', 'My own item'] },
    { id: 'b', title: 'Cargo Readiness – On Arrival', items: ['SSSCL', 'Green light for discharging'] },
  ], settings: { templatesSeeded: true, capsApplied: true, seededKeys: ['cargo-before', 'cargo-on'] } };
  storage.setItem('todo2026.v1', JSON.stringify(old));
  const s = new Store(storage, () => new Date(2026, 11, 8));
  const before = s.template('a');
  assert.deepEqual(before.items.slice(0, 2), ['BWRB', 'My own item']);
  assert.ok(before.items.includes('TSR'));
  assert.equal(before.items.length, 7);
  assert.equal(s.template('b').items.filter((x) => x === 'Green light for discharging').length, 1);
  assert.equal(s.template('b').items.length, 4);
  // Deleting one afterwards: it doesn't come back.
  s.saveTemplate({ ...before, items: before.items.filter((x) => x !== 'TSR') });
  assert.ok(!new Store(storage, () => new Date(2026, 11, 8)).template('a').items.includes('TSR'));
});

test('a back-dated port call adds no checklists for days already past', () => {
  const s = make(); // today 8 Dec
  const old = s.addLog({ port: 'Antwerp', arrival: '2026-11-20', departure: '2026-11-22' });
  s.syncPortCall(old.id);
  assert.deepEqual(s.logEntry(old.id).todoIds, {});
  // Arrived yesterday, sailing in 2 days: only the departure one.
  const now = s.addLog({ port: 'Immingham', arrival: '2026-12-07', departure: '2026-12-10' });
  s.syncPortCall(now.id);
  assert.deepEqual(Object.keys(s.logEntry(now.id).todoIds), ['departure']);
});

test('checklist to-dos made earlier for back-dated port calls are cleared once', () => {
  const storage = memory();
  const at = new Date(2026, 11, 8, 10).getTime();
  storage.setItem('todo2026.v1', JSON.stringify({
    tasks: [
      { id: 't1', title: 'Arrival Antwerp', when: '2026-11-20', checklist: [{ id: 'c', title: 'x', done: false }], createdAt: at },
      { id: 't2', title: 'Arrival Rotterdam', when: '2026-11-20', checklist: [{ id: 'c', title: 'x', done: true }], createdAt: at },
      { id: 't3', title: 'Arrival Le Havre', when: '2026-12-09', checklist: [], createdAt: at },
    ],
    portLog: [{ id: 'p1', port: 'Antwerp', arrival: '2026-11-20', todoIds: { arrival: 't1' } }, { id: 'p2', port: 'Rotterdam', arrival: '2026-11-20', todoIds: { arrival: 't2' } }, { id: 'p3', port: 'Le Havre', arrival: '2026-12-09', todoIds: { arrival: 't3' } }],
    settings: { templatesSeeded: true, capsApplied: true, portChecklists: true },
  }));
  const s = new Store(storage, () => new Date(2026, 11, 8, 12));
  assert.equal(s.task('t1').trashed, true);
  assert.equal(s.task('t2').trashed, false, 'started ones stay');
  assert.equal(s.task('t3').trashed, false, 'future ones stay');
});

test('with port call checklists off (the default), none are added and untouched ones go', () => {
  const storage = memory();
  storage.setItem('todo2026.v1', JSON.stringify({
    tasks: [
      { id: 't1', title: 'Arrival Antwerp', when: '2026-12-20', checklist: [{ id: 'c', title: 'x', done: false }] },
      { id: 't2', title: 'Departure Antwerp', when: '2026-12-21', checklist: [{ id: 'c', title: 'x', done: true }] },
    ],
    portLog: [{ id: 'p1', port: 'Antwerp', arrival: '2026-12-20', departure: '2026-12-21', todoIds: { arrival: 't1', departure: 't2' } }],
    settings: { templatesSeeded: true, capsApplied: true },
  }));
  const s = new Store(storage, () => new Date(2026, 11, 8, 12));
  assert.equal(s.task('t1').trashed, true);
  assert.equal(s.task('t2').trashed, false, 'started ones stay');
  const e = s.addLog({ port: 'Ghent', arrival: '2026-12-28', departure: '2026-12-29' });
  s.syncPortCall(e.id);
  assert.deepEqual(s.logEntry(e.id).todoIds, {});
  assert.equal(s.data.tasks.filter((t) => !t.trashed && /Ghent/.test(t.title)).length, 0);
});

test('search finds Statement of Facts entries and documents, by phrase or every word', () => {
  const s = make();
  const a = s.addLog({ port: 'Immingham', arrival: '2026-12-07' });
  const b = s.addLog({ port: 'Antwerp', arrival: '2026-11-20' });
  s.addSOF(a.id, [{ time: '06:42', text: 'Pilot boarding delayed due weather' }, { time: '07:30', text: 'All fast' }]);
  s.addSOF(b.id, [{ date: '2026-11-20', time: '10:00', text: 'Pilot on board' }]);
  s.saveDoc(a.id, { type: 'lop', subject: 'Slow discharge rate' });
  let r = V.search(s.data, 'pilot delay');
  assert.deepEqual(r.sof.map((x) => [x.port, x.time]), [['Immingham', '06:42']]);
  r = V.search(s.data, 'pilot');
  assert.deepEqual(r.sof.map((x) => x.port), ['Immingham', 'Antwerp'], 'newest first');
  assert.equal(V.search(s.data, 'lop').docs.length, 1);
  assert.equal(V.search(s.data, 'protest discharge').docs[0].subject, 'Slow discharge rate');
});

test('a new port call can copy the cargo from the last port call, at any port', () => {
  const s = make();
  s.addLog({ port: 'Antwerp', arrival: '2026-11-01', operation: 'load', cargo: 'Propane', manifolds: ['L1'], pumps: 'No.1', terminal: 'X', side: 'port', densityObserved: '1.02' });
  s.addLog({ port: 'Ras Tanura', arrival: '2026-11-20', operation: 'discharge', cargo: 'Butane', manifolds: ['L2', 'V2'], pumps: 'No.2 & 3', booster: true, terminal: 'RT', side: 'stbd', densityObserved: '1.01' });
  const n = s.addLog({ port: 'Immingham', arrival: '2026-12-10' });
  assert.equal(s.lastCall(n.id).port, 'Ras Tanura');
  s.copyLastCall(n.id);
  const e = s.logEntry(n.id);
  assert.equal(e.port, 'Immingham');
  assert.equal(e.cargo, 'Butane');
  assert.deepEqual(e.manifolds, ['L2', 'V2']);
  assert.equal(e.booster, true);
  assert.equal(e.terminal, '');
  assert.equal(e.side, '');
  assert.equal(e.densityExpected, '');
});
