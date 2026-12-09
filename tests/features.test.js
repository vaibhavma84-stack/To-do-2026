import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Store } from '../js/store.js';
import * as V from '../js/views.js';
import { buildICS } from '../js/ics.js';
import { timeLabel, repeatLabel } from '../js/dates.js';

const memory = () => { const m = new Map(); return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, v) }; };
const make = () => { const s = new Store(memory(), () => new Date(2026, 11, 7, 10, 0)); s.data.settings.portChecklists = true; return s; };
const titles = (l) => l.map((t) => t.title);
const inbox = (s) => titles(V.inboxTasks(s.data, { today: s.today() }));

test('dragging reorders and can move between headings and days', () => {
  const s = make();
  const [a, b, c] = ['a', 'b', 'c'].map((title) => s.addTask({ title }));
  s.moveTask(c.id, null, a.id);
  assert.deepEqual(inbox(s), ['c', 'a', 'b']);
  s.moveTask(c.id, a.id, b.id);
  assert.deepEqual(inbox(s), ['a', 'c', 'b']);

  const p = s.addProject({ title: 'P' });
  const h = s.addHeading(p.id, 'H');
  const t = s.addTask({ title: 't', projectId: p.id });
  s.moveTask(t.id, null, null, { headingId: h.id });
  assert.equal(s.task(t.id).headingId, h.id);

  s.moveTask(a.id, null, null, { when: '2026-12-10', evening: false });
  assert.equal(s.task(a.id).when, '2026-12-10');
});

test('many drags into the same gap keep the order right', () => {
  const s = make();
  const a = s.addTask({ title: 'a' });
  const z = s.addTask({ title: 'z' });
  let next = z;
  for (let i = 0; i < 80; i++) {
    const t = s.addTask({ title: 'm' + i });
    s.moveTask(t.id, a.id, next.id); // always straight after "a"
    next = t;
  }
  const order = inbox(s);
  assert.equal(order[0], 'a');
  assert.equal(order[1], 'm79');
  assert.equal(order[80], 'm0');
  assert.equal(order[81], 'z');
});

test('projects can be dragged into another area', () => {
  const s = make();
  const area = s.addArea('Work');
  const p = s.addProject({ title: 'P' });
  s.moveProject(p.id, null, null, { areaId: area.id });
  assert.equal(s.project(p.id).areaId, area.id);
});

test('repeat after completion counts from today', () => {
  const s = make();
  const t = s.addTask({ title: 'Haircut', when: '2026-12-01', repeat: { every: 4, unit: 'week', after: true } });
  assert.equal(s.setStatus(t.id, 'done').when, '2027-01-04');
  assert.equal(repeatLabel({ every: 1, unit: 'week', after: true }), 'Weekly, after completion');
});

test('reminders need a date, and carry over to the next repeat', () => {
  const s = make();
  const t = s.addTask({ title: 'r', reminder: '09:30' });
  assert.equal(t.reminder, null, 'no date, no reminder');
  s.updateTask(t.id, { when: '2026-12-07', reminder: '09:30', repeat: { every: 1, unit: 'day' } });
  assert.equal(s.task(t.id).reminder, '09:30');
  assert.equal(s.setStatus(t.id, 'done').reminder, '09:30');
  assert.equal(timeLabel('18:05'), '6:05 pm');
  assert.equal(timeLabel('00:15'), '12:15 am');
});

test('batch saves once', () => {
  const s = make();
  let saves = 0;
  s.subscribe(() => saves++);
  s.batch(() => { s.addTask({ title: '1' }); s.addTask({ title: '2' }); });
  assert.equal(saves, 1);
});

test('calendar file has reminders, deadlines and repeats', () => {
  const task = {
    id: 'abc', title: 'Pay rent, flat 4; now', notes: 'Line one\nLine two', checklist: [{ title: 'Check', done: true }],
    when: '2026-12-10', reminder: '09:30', deadline: '2026-12-12', repeat: { every: 1, unit: 'month' },
  };
  const { ics, count } = buildICS([{ task, listName: 'Home' }]);
  assert.equal(count, 2);
  assert.match(ics, /DTSTART:20261210T093000/);
  assert.match(ics, /DTEND:20261210T094500/);
  assert.match(ics, /RRULE:FREQ=MONTHLY;INTERVAL=1/);
  assert.match(ics, /DTSTART;VALUE=DATE:20261212/);
  assert.match(ics, /SUMMARY:Pay rent\\, flat 4\\; now/);
  assert.match(ics, /TRIGGER:-PT15H/);
  assert.ok(ics.split('\r\n').every((l) => new TextEncoder().encode(l).length <= 75), 'lines are folded');
  assert.equal(buildICS([{ task: { ...task, reminder: null, deadline: null }, listName: '' }]), null);
});
