import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Store } from '../js/store.js';
import { logCSV, isEmptyEntry, sortedLog } from '../js/portlog.js';
import * as V from '../js/views.js';

const memory = () => { const m = new Map(); return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, v) }; };
const make = () => new Store(memory(), () => new Date(2026, 11, 8));

test('log entries are saved with all their details', () => {
  const s = make();
  const e = s.addLog({ port: 'Immingham', terminal: 'IGT', operation: 'discharge', side: 'stbd', manifolds: ['L1', 'L1A'],
    rate: '850', pumps: 'No.1 & 2', booster: true, heater: false, cargoTemp: 'cryogenic', densityExpected: '1.020', densityObserved: '1.015', notes: 'Shore asked for 30 min notice' });
  assert.equal(e.date, '2026-12-08');
  assert.equal(s.logEntry(e.id).manifolds.join(), 'L1,L1A');
  s.updateLog(e.id, { notes: 'changed' });
  assert.equal(s.logEntry(e.id).notes, 'changed');
});

test('a new visit can copy the last one for that port', () => {
  const s = make();
  s.addLog({ port: 'Immingham', date: '2026-03-01', manifoldConnection: '12" ANSI 300', side: 'port', manifolds: ['L2'], densityObserved: '1.012', notes: 'old' });
  s.addLog({ port: 'Immingham', date: '2026-09-01', manifoldConnection: '16" ANSI 150', side: 'stbd', manifolds: ['L1', 'V1'], densityObserved: '1.018', notes: 'newer' });
  const n = s.addLog({ port: ' immingham ' });
  assert.equal(s.lastVisit(n.port, n.id).date, '2026-09-01');
  s.copyLastVisit(n.id);
  const e = s.logEntry(n.id);
  assert.equal(e.manifoldConnection, '16" ANSI 150');
  assert.deepEqual(e.manifolds, ['L1', 'V1']);
  assert.equal(e.densityExpected, '1.018', 'last observed becomes pre-arrival');
  assert.equal(e.densityObserved, '');
  assert.equal(e.notes, '', 'notes are not copied');
  assert.equal(e.date, '2026-12-08');
});

test('export, search and empty entries', () => {
  const s = make();
  s.addLog({ port: 'Antwerp', notes: 'Line "A", then B', rate: '500', rateUnit: 't/h', booster: true });
  s.addLog({ port: 'Immingham', date: '2027-01-02', manifolds: ['L1A'] });
  const csv = logCSV(sortedLog(s.data.portLog));
  const lines = csv.trim().split('\r\n');
  assert.equal(lines.length, 3);
  assert.ok(lines[1].startsWith('2027-01-02,Immingham'));
  assert.ok(csv.includes('"Line ""A"", then B"'));
  assert.ok(csv.includes('500 t/h'));
  assert.equal(V.search(s.data, 'l1a').log[0].port, 'Immingham');
  assert.equal(isEmptyEntry(s.addLog()), true);
});
