import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fixCaps, DEFAULT_CAPS } from '../js/text.js';
import { Store, STORAGE_KEY } from '../js/store.js';

const W = DEFAULT_CAPS;
const memory = (init) => { const m = new Map(init); return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, v) }; };

test('BWRB, GRB and DLB are fixed in any case, as whole words only', () => {
  assert.equal(fixCaps('Update bwrb and grb, check Dlb.', W), 'Update BWRB and GRB, check DLB.');
  assert.equal(fixCaps('bwrb', W), 'BWRB');
  assert.equal(fixCaps('(grb)\ndlb', W), '(GRB)\nDLB');
  assert.equal(fixCaps('grbx dlbs bwrbook', W), 'grbx dlbs bwrbook');
  assert.equal(fixCaps('dlb-entry', W), 'DLB-entry');
});

test('while typing, the last word waits until something follows it', () => {
  assert.equal(fixCaps('sign dlb', W, { live: true }), 'sign dlb');
  assert.equal(fixCaps('sign dlb ', W, { live: true }), 'sign DLB ');
  assert.equal(fixCaps('bwrb bwrb ', W, { live: true }), 'BWRB BWRB ');
});

test('new to-dos, projects, areas and tags are fixed when saved', () => {
  const s = new Store(memory(), () => new Date(2026, 11, 8));
  const t = s.addTask({ title: 'fill grb', notes: 'see dlb', checklist: [{ id: 'a', title: 'bwrb page', done: false }], tags: ['grb'] });
  assert.equal(t.title, 'fill GRB');
  assert.equal(t.notes, 'see DLB');
  assert.equal(t.checklist[0].title, 'BWRB page');
  assert.deepEqual(t.tags, ['GRB']);
  assert.deepEqual(s.data.tags, ['GRB']);
  assert.equal(s.addProject({ title: 'bwrb audit' }).title, 'BWRB audit');
  assert.equal(s.addArea('dlb').title, 'DLB');
});

test('adding a word fixes text already saved', () => {
  const s = new Store(memory(), () => new Date(2026, 11, 8));
  const t = s.addTask({ title: 'renew coc' });
  s.setCapsWords([...s.data.settings.capsWords, 'CoC', 'coc']);
  assert.deepEqual(s.data.settings.capsWords, ['BWRB', 'GRB', 'DLB', 'CoC']);
  assert.equal(s.task(t.id).title, 'renew CoC');
});

test('to-dos saved before this feature are fixed once on opening', () => {
  const old = { version: 1, tasks: [{ id: 'x', title: 'write up the bwrb' }], projects: [], areas: [], tags: [], settings: { theme: 'system' } };
  const storage = memory([[STORAGE_KEY, JSON.stringify(old)]]);
  const s = new Store(storage);
  assert.equal(s.task('x').title, 'write up the BWRB');
  assert.ok(storage.getItem(STORAGE_KEY).includes('BWRB'));
  assert.equal(s.data.settings.capsApplied, true);
});

import { splitJobs, expandQuery, DEFAULT_MEANINGS } from '../js/text.js';
import { parseQuick } from '../js/dates.js';
import * as V from '../js/views.js';

test('one sentence with two jobs becomes two to-dos', () => {
  const p = parseQuick('tommorow need to complete cargo plan and bwrb', '2026-12-08');
  assert.equal(p.when, '2026-12-09');
  assert.deepEqual(splitJobs(p.title), ['Complete cargo plan', 'Complete bwrb']);
  assert.deepEqual(splitJobs('call agent, email chief mate and sign grb'), ['Call agent', 'Email chief mate', 'Sign grb']);
  assert.deepEqual(splitJobs('need to complete cargo plan'), ['Complete cargo plan']);
  assert.deepEqual(splitJobs('update dlb then check bwrb'), ['Update dlb', 'Check bwrb']);
  for (const w of ['tomo', 'tmrw', 'tomorow', 'tommorrow']) assert.equal(parseQuick(`x ${w}`, '2026-12-08').when, '2026-12-09', w);
});

test('Quick Find matches short forms and meanings both ways', () => {
  assert.ok(expandQuery('garbage', DEFAULT_MEANINGS).includes('grb'));
  assert.ok(expandQuery('dlb entry', DEFAULT_MEANINGS).includes('deck log book entry'));
  const s = new Store(memory(), () => new Date(2026, 11, 8));
  s.addTask({ title: 'Sign GRB' });
  s.addTask({ title: 'Fill the deck log book' });
  assert.equal(V.search(s.data, 'garbage').tasks[0].title, 'Sign GRB');
  assert.equal(V.search(s.data, 'dlb').tasks[0].title, 'Fill the deck log book');
});
