import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Store } from '../js/store.js';

const memory = () => { const m = new Map(); return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, v) }; };
const make = () => { const s = new Store(memory(), () => new Date(2026, 11, 9, 12, 0)); s.data.settings.portChecklists = true; return s; };

test('a backup of some parts carries only those, and restoring keeps the rest', () => {
  const mine = make();
  mine.addTask({ title: 'Call home', photos: ['p-task'] });
  const e = mine.addLog({ port: 'Immingham', arrival: '2026-12-20', departure: '2026-12-21', photos: ['p-call'] });
  mine.syncPortCall(e.id);
  mine.updateCrew('ab1', { name: 'Ravi' });
  assert.ok(Object.keys(mine.logEntry(e.id).todoIds).length, 'port call made checklist to-dos');
  const out = JSON.parse(JSON.stringify(mine.backupData(['portlog', 'crew'])));
  assert.deepEqual(out.parts, ['portlog', 'crew']);
  assert.equal(out.tasks, undefined);
  assert.equal(out.settings, undefined);
  assert.deepEqual(out.portLog[0].todoIds, {});
  assert.deepEqual(mine.photoIds(['portlog', 'crew']), ['p-call']);

  const ship = make();
  ship.addTask({ title: 'Ship job' });
  ship.restoreParts(out);
  assert.equal(ship.crew('ab1').name, 'Ravi');
  assert.equal(ship.data.portLog[0].port, 'Immingham');
  const titles = ship.data.tasks.map((t) => t.title);
  assert.ok(titles.includes('Ship job'));
  assert.ok(!titles.includes('Call home'));
  // The coming port call's checklists go on the ship phone's list.
  assert.ok(Object.keys(ship.data.portLog[0].todoIds).length);
});

test('choosing every part gives the whole backup', () => {
  const s = make();
  const out = s.backupData(['todos', 'checklists', 'portlog', 'crew', 'permits', 'workdone', 'certs']);
  assert.equal(out.parts, undefined);
  assert.ok(out.settings);
});
