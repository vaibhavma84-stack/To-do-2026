import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Store, STORAGE_KEY } from '../js/store.js';
import * as V from '../js/views.js';

const memory = () => { const m = new Map(); return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, v) }; };
const clock = () => new Date(2026, 11, 7, 10, 0); // 7 Dec 2026
const make = () => { const s = new Store(memory(), clock); s.data.settings.portChecklists = true; return s; };
const ctx = (s) => ({ today: s.today(), keep: new Set() });

test('saves to storage and loads back', () => {
  const storage = memory();
  const a = new Store(storage, clock);
  a.addTask({ title: 'Hello' });
  assert.ok(storage.getItem(STORAGE_KEY).includes('Hello'));
  const b = new Store(storage, clock);
  assert.equal(b.data.tasks[0].title, 'Hello');
});

test('each to-do shows in the right list', () => {
  const s = make();
  const inbox = s.addTask({ title: 'inbox' });
  const today = s.addTask({ title: 'today', when: '2026-12-07' });
  const overdue = s.addTask({ title: 'scheduled earlier', when: '2026-12-01' });
  const evening = s.addTask({ title: 'evening', when: '2026-12-07', evening: true });
  const later = s.addTask({ title: 'later', when: '2026-12-09' });
  const due = s.addTask({ title: 'due today', deadline: '2026-12-07', areaId: null });
  const someday = s.addTask({ title: 'someday', when: 'someday' });
  const area = s.addArea('Home');
  const anytime = s.addTask({ title: 'anytime', areaId: area.id });

  const c = ctx(s);
  assert.deepEqual(V.inboxTasks(s.data, c).map((t) => t.id), [inbox.id, due.id]);
  const t = V.todayTasks(s.data, c);
  assert.deepEqual(t.day.map((x) => x.id), [today.id, overdue.id, due.id]);
  assert.deepEqual(t.evening.map((x) => x.id), [evening.id]);
  const up = V.upcoming(s.data, c);
  assert.equal(up[1].date, '2026-12-09');
  assert.equal(up[1].items[0].task.id, later.id);
  assert.deepEqual(V.someday(s.data, c).loose.map((x) => x.id), [someday.id]);
  const any = V.anytime(s.data, c);
  assert.deepEqual(any.areas[0].tasks.map((x) => x.id), [anytime.id]);
  assert.ok(any.loose.some((x) => x.id === today.id), 'Anytime includes today\'s to-dos');
  assert.ok(!any.loose.some((x) => x.id === later.id), 'Anytime leaves out future to-dos');
  assert.deepEqual(V.counts(s.data, s.today()), { inbox: 2, today: 4, due: 1 });
});

test('a checked-off to-do stays in place until you leave, then goes to the Logbook', () => {
  const s = make();
  const t = s.addTask({ title: 'x', when: '2026-12-07' });
  s.setStatus(t.id, 'done');
  const keep = new Set([t.id]);
  assert.equal(V.todayTasks(s.data, { today: s.today(), keep }).day.length, 1);
  assert.equal(V.todayTasks(s.data, ctx(s)).day.length, 0);
  assert.equal(V.logbook(s.data)[0].items[0].task.id, t.id);
});

test('completing a repeating to-do schedules the next one once', () => {
  const s = make();
  const t = s.addTask({ title: 'Weekly report', when: '2026-12-07', deadline: '2026-12-08', repeat: { every: 1, unit: 'week' } });
  const next = s.setStatus(t.id, 'done');
  assert.equal(next.when, '2026-12-14');
  assert.equal(next.deadline, '2026-12-15');
  s.setStatus(t.id, 'open');
  assert.equal(s.setStatus(t.id, 'done'), null);
  assert.equal(s.data.tasks.length, 2);
});

test('an overdue repeating to-do skips ahead past today', () => {
  const s = make();
  const t = s.addTask({ title: 'Water plants', when: '2026-11-20', repeat: { every: 1, unit: 'week' } });
  assert.equal(s.setStatus(t.id, 'done').when, '2026-12-11');
});

test('projects, headings, completion and trash', () => {
  const s = make();
  const area = s.addArea('Work');
  const p = s.addProject({ title: 'Renew CoC', areaId: area.id });
  const h = s.addHeading(p.id, 'Paperwork');
  const a = s.addTask({ title: 'Form', projectId: p.id, headingId: h.id });
  s.addTask({ title: 'Photo', projectId: p.id });
  let pc = V.projectContents(s.data, p, ctx(s));
  assert.equal(pc.loose.length, 1);
  assert.equal(pc.headings[0].tasks[0].id, a.id);

  s.setStatus(a.id, 'done');
  assert.equal(V.projectProgress(s.data, p).ratio, 0.5);

  s.setProjectStatus(p.id, 'done');
  assert.equal(s.data.tasks.filter((t) => t.status === 'open').length, 0);

  s.trashProject(p.id);
  assert.equal(V.trash(s.data).projects.length, 1);
  assert.equal(V.trash(s.data).tasks.length, 0, 'its to-dos go with it');
  s.restoreProject(p.id);
  assert.ok(s.data.tasks.every((t) => !t.trashed));

  s.deleteArea(area.id);
  assert.equal(s.project(p.id).trashed, true);
  s.emptyTrash();
  assert.equal(s.data.projects.length, 0);
  assert.equal(s.data.tasks.length, 0);
});

test('a project scheduled for later hides its to-dos from Anytime', () => {
  const s = make();
  const p = s.addProject({ title: 'Later', when: '2026-12-20' });
  s.addTask({ title: 'step', projectId: p.id });
  assert.equal(V.anytime(s.data, ctx(s)).projects.length, 0);
  assert.equal(V.upcoming(s.data, ctx(s)).at(-1).items[0].project.id, p.id);
});

test('moving a to-do into a project clears its area and bad headings', () => {
  const s = make();
  const area = s.addArea('Home');
  const p = s.addProject({ title: 'P' });
  const t = s.addTask({ title: 't', areaId: area.id, headingId: 'nope' });
  s.updateTask(t.id, { projectId: p.id });
  assert.equal(t.areaId, null);
  assert.equal(t.headingId, null);
});

test('tags rename and delete everywhere', () => {
  const s = make();
  const t = s.addTask({ title: 't', tags: ['errand'] });
  s.renameTag('errand', 'errands');
  assert.deepEqual(t.tags, ['errands']);
  s.deleteTag('errands');
  assert.deepEqual(t.tags, []);
  assert.deepEqual(s.data.tags, []);
});

test('search finds notes and checklist items', () => {
  const s = make();
  s.addTask({ title: 'Trip', checklist: [{ id: 'a', title: 'Passport', done: false }] });
  assert.equal(V.search(s.data, 'passport').tasks.length, 1);
});
