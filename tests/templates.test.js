import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Store } from '../js/store.js';
import { matchTemplate, BUILT_IN_TEMPLATES } from '../js/templates.js';

const memory = () => { const m = new Map(); return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, v) }; };
const make = () => { const s = new Store(memory(), () => new Date(2026, 11, 8)); s.data.settings.portChecklists = true; return s; };

test('built-in checklists are there from the start', () => {
  const s = make();
  assert.equal(s.data.templates.length, BUILT_IN_TEMPLATES.length);
  assert.ok(s.data.templates.some((t) => t.title === 'Arrival Immingham'));
});

test('a title picks the most specific checklist', () => {
  const tpls = make().data.templates;
  assert.equal(matchTemplate('arrival immingham', tpls).title, 'Arrival Immingham');
  assert.equal(matchTemplate('Immingham arrival tomorrow', tpls).title, 'Arrival Immingham');
  assert.equal(matchTemplate('Arrival Rotterdam', tpls).title, 'Arrival');
  assert.equal(matchTemplate('Call the agent', tpls), null);
});

test('checklists can be made, edited, applied and deleted', () => {
  const s = make();
  const tpl = s.saveTemplate({ title: 'arrival hull', items: ['Update dlb', '', ' Check grb '] });
  assert.equal(tpl.title, 'arrival hull');
  assert.deepEqual(tpl.items, ['Update DLB', 'Check GRB']);
  const t = s.addTask({ title: 'x', checklist: [{ id: 'a', title: 'Update DLB', done: true }] });
  assert.equal(s.applyTemplate(t.id, tpl.id), 1, 'items already there are skipped');
  assert.deepEqual(s.task(t.id).checklist.map((c) => c.title), ['Update DLB', 'Check GRB']);
  s.saveTemplate({ id: tpl.id, title: 'Arrival Hull', items: ['One'] });
  assert.equal(s.template(tpl.id).title, 'Arrival Hull');
  s.deleteTemplate(tpl.id);
  assert.equal(s.template(tpl.id), undefined);
});

test('deleted built-in checklists stay deleted', () => {
  const storage = memory();
  const s = new Store(storage);
  s.deleteTemplate(s.data.templates[0].id);
  assert.equal(new Store(storage).data.templates.length, BUILT_IN_TEMPLATES.length - 1);
});
