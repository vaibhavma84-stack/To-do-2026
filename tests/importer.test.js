import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { parseCSV, findHeader, guessColumns, parseDate, parseInterval, buildJobs } from '../js/importer.js';
import { readXlsx } from '../js/xlsx.js';
import { Store } from '../js/store.js';

const memory = () => { const m = new Map(); return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, v) }; };
const storeOn = (y, m, d) => new Store(memory(), () => new Date(y, m - 1, d, 10, 0));

// Same headings as ShipPalm's Work Order List export.
const CSV = `No.,Title,Work Plan No.,Work Order Status,Responsible Rank,Function No.,Function Description,Interval,Due Status,Due Date,Last Done Date
HOUM.25.1,BALLAST WATER TANK INSPECTION,1615,Finished,CHIEF OFFICER,BALA1(2S),Ballast Tank #2 (Stbd),12M, ,18-Nov-2026,18-Nov-2025
HOUM.26.2,BALLAST WATER TANK INSPECTION,1615,Execution,CHIEF OFFICER,BALA1(2S),Ballast Tank #2 (Stbd),12M,in Window,20-Nov-2027,20-Nov-2026
HOUM.26.3,"MOORING WINCH MONTHLY ROUTINES",900,Execution,CHIEF OFFICER,MW1,"Mooring Winch #1, Fwd",1M,in Window,12/12/2026,12/11/2026
HOUM.26.4,MOORING TAILS RENEWAL,1841,Execution,CHIEF OFFICER,MT15,Mooring Tail #15,"2,000 H",in Window,19/11/2026,12/12/2025
`;

test('reads CSV with quotes and finds the ShipPalm columns', () => {
  const rows = parseCSV('﻿' + CSV);
  assert.equal(rows.length, 5);
  assert.equal(rows[3][6], 'Mooring Winch #1, Fwd');
  const map = guessColumns(rows[findHeader(rows)]);
  assert.equal(map.title, 1);
  assert.equal(map.due, 9);
  assert.equal(map.interval, 7);
  assert.equal(map.lastDone, 10);
  assert.equal(map.description, 6);
  assert.equal(map.status, 3);
});

test('reads dates and intervals', () => {
  assert.equal(parseDate('12-Dec-2026'), '2026-12-12');
  assert.equal(parseDate('03/04/2026'), '2026-04-03');
  assert.equal(parseDate('03/04/2026', false), '2026-03-04');
  assert.equal(parseDate('2026-12-12 00:00:00'), '2026-12-12');
  assert.equal(parseDate('46368'), '2026-12-12'); // Excel day number
  assert.equal(parseDate('31/02/2026'), null);
  assert.deepEqual(parseInterval('Monthly'), { every: 1, unit: 'month' });
  assert.deepEqual(parseInterval('1M'), { every: 1, unit: 'month' });
  assert.deepEqual(parseInterval('3M'), { every: 3, unit: 'month' });
  assert.deepEqual(parseInterval('12M'), { every: 1, unit: 'year' });
  assert.deepEqual(parseInterval('60M'), { every: 5, unit: 'year' });
  assert.deepEqual(parseInterval('30M'), { every: 30, unit: 'month' });
  assert.deepEqual(parseInterval('1W'), { every: 1, unit: 'week' });
  assert.deepEqual(parseInterval('Quarterly'), { every: 3, unit: 'month' });
  assert.equal(parseInterval('2,000 H'), null);
  assert.equal(parseInterval('500 Running Hours'), null);
});

test('builds jobs with only title, description, interval, last done and due date', () => {
  const rows = parseCSV(CSV);
  const jobs = buildJobs(rows.slice(1), guessColumns(rows[0]));
  assert.equal(jobs.length, 3, 'finished work order left out');
  const [tank, winch, tail] = jobs;
  assert.equal(tank.title, 'BALLAST WATER TANK INSPECTION');
  assert.equal(tank.deadline, '2027-11-20');
  assert.deepEqual(tank.repeat, { every: 1, unit: 'year', after: true });
  assert.equal(tank.notes, 'Ballast Tank #2 (Stbd)\nInterval: 12M\nLast done: 20 Nov 2026');
  assert.ok(!tank.notes.includes('CHIEF') && !tank.notes.includes('HOUM'));
  assert.equal(winch.deadline, '2026-12-12');
  assert.deepEqual(winch.repeat, { every: 1, unit: 'month', after: true });
  assert.equal(tail.repeat, null);
  assert.match(tail.notes, /running hours/);
});

test('monthly job due 12 Dec closed on 10 Dec is next due 10 Jan', () => {
  const s = storeOn(2026, 12, 10);
  const rows = parseCSV(CSV);
  s.importJobs(buildJobs(rows.slice(1), guessColumns(rows[0])));
  const winch = s.data.tasks.find((t) => t.title.startsWith('MOORING WINCH'));
  assert.equal(winch.when, null);
  assert.equal(winch.deadline, '2026-12-12');
  const next = s.setStatus(winch.id, 'done');
  assert.equal(next.deadline, '2027-01-10');
  assert.equal(next.when, null);
  assert.equal(next.extId, winch.extId);
});

test('closed late, the next one counts from the day it was closed', () => {
  const s = storeOn(2026, 12, 15);
  const t = s.addTask({ title: 'Job', deadline: '2026-12-12', repeat: { every: 1, unit: 'month', after: true } });
  assert.equal(s.setStatus(t.id, 'done').deadline, '2027-01-15');
});

test('a deadline-only repeat that keeps to the schedule stays on the same day', () => {
  const s = storeOn(2026, 12, 10);
  const t = s.addTask({ title: 'Job', deadline: '2026-12-12', repeat: { every: 1, unit: 'month' } });
  assert.equal(s.setStatus(t.id, 'done').deadline, '2027-01-12');
});

test('importing again updates jobs instead of adding them twice', () => {
  const s = storeOn(2026, 12, 8);
  const rows = parseCSV(CSV);
  const map = guessColumns(rows[0]);
  assert.deepEqual(s.importJobs(buildJobs(rows.slice(1), map)), { added: 3, updated: 0, unchanged: 0, done: 0 });
  assert.deepEqual(s.importJobs(buildJobs(rows.slice(1), map)), { added: 0, updated: 0, unchanged: 3, done: 0 });
  // Closed here, but the export still shows the old due date: leave it alone.
  const winch = s.data.tasks.find((t) => t.title.startsWith('MOORING WINCH'));
  s.setStatus(winch.id, 'done');
  const r = s.importJobs(buildJobs(rows.slice(1), map));
  assert.equal(r.done, 1);
  assert.equal(s.data.tasks.filter((t) => t.status === 'open' && t.extId === winch.extId)[0].deadline, '2027-01-08');
  // A newer export with a new due date updates the open one.
  const newer = parseCSV(CSV.replace('12/12/2026,12/11/2026', '09/01/2027,09/12/2026'));
  assert.equal(s.importJobs(buildJobs(newer.slice(1), map)).updated, 1);
  assert.equal(s.data.tasks.filter((t) => t.status === 'open' && t.extId === winch.extId)[0].deadline, '2027-01-09');
  assert.equal(s.data.tasks.filter((t) => t.status === 'open').length, 3);
});

test('reads an .xlsx file', async () => {
  const rows = await readXlsx(readFileSync(new URL('./fixtures/jobs.xlsx', import.meta.url)));
  const map = guessColumns(rows[findHeader(rows)]);
  const jobs = buildJobs(rows.slice(1), map);
  assert.equal(jobs.length, 2);
  assert.equal(jobs[0].title, 'CARGO TANK ALARM TEST');
  assert.equal(jobs[0].deadline, '2026-12-12');
  assert.deepEqual(jobs[0].repeat, { every: 3, unit: 'month', after: true });
  assert.equal(jobs[1].notes, 'Mooring Winch & Brake\nInterval: 1M');
});
