import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Store } from '../js/store.js';
import * as V from '../js/views.js';

const memory = () => { const m = new Map(); return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, v) }; };

test('the morning briefing sorts what needs saying', () => {
  const s = new Store(memory(), () => new Date(2026, 11, 8, 7, 0));
  s.data.settings.portChecklists = true;
  const late = s.addTask({ title: 'GRB report', deadline: '2026-12-05' });
  const due = s.addTask({ title: 'Cargo plan', when: '2026-12-08', deadline: '2026-12-08' });
  const rem = s.addTask({ title: 'Call agent', when: '2026-12-08', reminder: '09:30' });
  const week = s.addTask({ title: 'Order paint', deadline: '2026-12-11' });
  s.addTask({ title: 'Later', deadline: '2027-01-30' });
  const job = s.addTask({ title: 'WINCH TEST', deadline: '2026-12-01', extId: 'shippalm:1|a' });
  const e = s.addLog({ port: 'Immingham', arrival: '2026-12-10' });
  s.syncPortCall(e.id);
  const b = V.briefing(s.data, { today: s.today(), keep: null });
  assert.equal(b.next.id, e.id);
  assert.equal(b.inPort, null);
  assert.ok(b.portChecklists.length >= 2);
  assert.deepEqual(b.overdue.map((t) => t.id), [late.id], 'jobs and port checklists are not listed twice');
  assert.deepEqual(b.dueToday.map((t) => t.id), [due.id]);
  assert.deepEqual(b.reminders.map((t) => t.id), [rem.id]);
  assert.deepEqual(b.week.map((t) => t.id), [week.id]);
  assert.deepEqual(b.jobsOverdue.map((t) => t.id), [job.id]);
  // Alongside now.
  s.updateLog(e.id, { arrival: '2026-12-07', departure: '2026-12-09' });
  assert.equal(V.briefing(s.data, { today: s.today(), keep: null }).inPort.id, e.id);
});
