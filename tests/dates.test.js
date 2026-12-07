import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as D from '../js/dates.js';

const today = '2026-12-07'; // a Monday

test('adding days and months', () => {
  assert.equal(D.addDays('2026-12-31', 1), '2027-01-01');
  assert.equal(D.addMonths('2026-01-31', 1), '2026-02-28');
  assert.equal(D.diffDays('2026-03-28', '2026-03-30'), 2);
  assert.equal(D.nextMonday(today), '2026-12-14');
  assert.equal(D.shiftMonth('2026-12', 1), '2027-01');
});

test('labels', () => {
  assert.equal(D.whenLabel(today, today), 'Today');
  assert.equal(D.whenLabel('2026-12-08', today), 'Tomorrow');
  assert.equal(D.whenLabel('2026-12-10', today), 'Thursday');
  assert.equal(D.whenLabel('2027-01-20', today), 'Wed 20 Jan 2027');
  assert.equal(D.deadlineLabel('2026-12-05', today), '2 days overdue');
  assert.equal(D.deadlineLabel('2026-12-10', today), '3 days left');
  assert.equal(D.repeatLabel({ every: 2, unit: 'week' }), 'Every 2 weeks');
});

test('quick entry finds dates, deadlines and tags', () => {
  let p = D.parseQuick('Call the agent tomorrow #work', today);
  assert.equal(p.title, 'Call the agent');
  assert.equal(p.when, '2026-12-08');
  assert.deepEqual(p.tags, ['work']);

  p = D.parseQuick('Renew passport friday by 20 jan', today);
  assert.equal(p.title, 'Renew passport');
  assert.equal(p.when, '2026-12-11');
  assert.equal(p.deadline, '2027-01-20');

  p = D.parseQuick('Pack bag tonight', today);
  assert.equal(p.when, today);
  assert.equal(p.evening, true);

  p = D.parseQuick('Learn guitar someday', today);
  assert.equal(p.when, 'someday');

  p = D.parseQuick('Gym monday', today);
  assert.equal(p.when, '2026-12-14', 'same weekday means next week');

  p = D.parseQuick('Dentist in 3 weeks', today);
  assert.equal(p.when, '2026-12-28');
});

test('quick entry leaves ordinary words alone', () => {
  for (const s of ['Buy sat phone credit', 'Finish today\'s report', 'Wed anniversary gift', 'I may go']) {
    const p = D.parseQuick(s, today);
    assert.equal(p.title, s);
    assert.equal(p.when, null);
  }
});
