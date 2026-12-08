// Import jobs from a CSV file, such as a ShipPalm job list export.
// The column layout isn't fixed: columns are recognised by their headings, and the
// person can correct the guesses before importing.
import { fmt, isDate } from './dates.js';

// ---- CSV ----

export function parseCSV(text) {
  text = text.replace(/^﻿/, '');
  const first = text.split(/\r?\n/).slice(0, 15).join('\n');
  const count = (ch) => (first.match(new RegExp(ch === '\t' ? '\\t' : `\\${ch}`, 'g')) || []).length;
  const delim = [',', ';', '\t'].sort((a, b) => count(b) - count(a))[0];
  const rows = [];
  let row = [];
  let cell = '';
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c === '"' && text[i + 1] === '"') { cell += '"'; i++; } else if (c === '"') quoted = false; else cell += c;
    } else if (c === '"' && cell === '') quoted = true;
    else if (c === delim) { row.push(cell); cell = ''; } else if (c === '\n' || c === '\r') {
      if (c === '\r' && text[i + 1] === '\n') i++;
      row.push(cell); rows.push(row); row = []; cell = '';
    } else cell += c;
  }
  if (cell !== '' || row.length) { row.push(cell); rows.push(row); }
  return rows.map((r) => r.map((x) => x.trim())).filter((r) => r.some((x) => x));
}

// ---- Columns ----

// Headings in ShipPalm's Work Order List export come first; other planned maintenance
// systems use similar words.
// What a job keeps: title, due date, interval, last done date and description.
// The hidden columns are only used to skip finished work orders and to recognise the
// same job when a newer export is imported; they aren't copied into the to-do.
// Headings in ShipPalm's Work Order List export come first.
export const FIELDS = [
  { key: 'title', label: 'Job title', words: ['title', 'job title', 'job name', 'task', 'activity', 'job'] },
  { key: 'due', label: 'Due date', words: ['due date', 'next due date', 'next due', 'due on', 'date due', 'due'] },
  { key: 'interval', label: 'Interval', words: ['interval', 'frequency', 'periodicity', 'period', 'cycle'] },
  { key: 'lastDone', label: 'Last done', words: ['last done date', 'last done', 'last completed', 'date done', 'done date', 'completed on'] },
  { key: 'description', label: 'Description', words: ['function description', 'job description', 'work description', 'description', 'equipment name', 'equipment', 'component name', 'component'] },
  { key: 'status', hidden: true, words: ['work order status', 'job status', 'status'] },
  { key: 'workOrder', hidden: true, words: ['no', 'work order no', 'wo no', 'job code', 'job no', 'job number', 'job id', 'code'] },
  { key: 'plan', hidden: true, words: ['work plan no', 'plan no', 'job plan no'] },
  { key: 'functionNo', hidden: true, words: ['function no', 'function code', 'component no', 'equipment code', 'equipment no'] },
];

const norm = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();

// The heading row may come after a few title lines: take the first row that names
// a due date or interval column, or else the first row.
export function findHeader(rows, fields = FIELDS) {
  for (let i = 0; i < Math.min(rows.length, 15); i++) {
    const cells = rows[i].map(norm);
    const hits = fields.filter((f) => cells.some((c) => f.words.some((w) => c === w || c.startsWith(w + ' ') || c.endsWith(' ' + w)))).length;
    if (hits >= 2) return i;
  }
  return 0;
}

// field key -> column index (or -1). Exact heading matches win over partial ones.
export function guessColumns(header, fields = FIELDS) {
  const cells = header.map(norm);
  const used = new Set();
  const map = {};
  for (const f of fields) {
    let best = -1;
    let bestScore = 0;
    cells.forEach((c, i) => {
      if (used.has(i) || !c) return;
      f.words.forEach((w, rank) => {
        let score = 0;
        if (c === w) score = 100 - rank;
        else if (c.startsWith(w + ' ') || c.endsWith(' ' + w) || c.includes(' ' + w + ' ')) score = 50 - rank;
        if (score > bestScore) { bestScore = score; best = i; }
      });
    });
    map[f.key] = best;
    if (best >= 0) used.add(best);
  }
  return map;
}

// ---- Values ----

const MONTHS = { jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, sept: 9, oct: 10, nov: 11, dec: 12 };

function ymd(y, m, d) {
  if (y < 100) y += 2000;
  const dt = new Date(y, m - 1, d);
  return dt.getFullYear() === y && dt.getMonth() === m - 1 && dt.getDate() === d ? fmt(dt) : null;
}

// "12-Dec-2026", "12 Dec 2026", "Dec 12, 2026", "2026-12-12", "12/12/2026", "12.12.26".
// For all-number dates, dayFirst says whether 03/04 is 3 April (true) or 4 March.
export function parseDate(s, dayFirst = true) {
  if (!s) return null;
  s = String(s).trim();
  // Excel stores dates as a day count from 30 Dec 1899.
  if (/^\d{5}(\.\d+)?$/.test(s)) {
    const dt = new Date(1899, 11, 30 + Math.floor(+s));
    return fmt(dt);
  }
  s = s.replace(/\s+\d{1,2}:\d{2}(:\d{2})?(\s*[ap]m)?$/i, '');
  let m = s.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})$/);
  if (m) return ymd(+m[1], +m[2], +m[3]);
  m = s.match(/^(\d{1,2})[-/. ]([a-z]{3,9})[-/. ,]+(\d{2,4})$/i);
  if (m && MONTHS[m[2].slice(0, 3).toLowerCase()]) return ymd(+m[3], MONTHS[m[2].slice(0, 3).toLowerCase()], +m[1]);
  m = s.match(/^([a-z]{3,9})[-/. ](\d{1,2})(?:st|nd|rd|th)?[-/. ,]+(\d{2,4})$/i);
  if (m && MONTHS[m[1].slice(0, 3).toLowerCase()]) return ymd(+m[3], MONTHS[m[1].slice(0, 3).toLowerCase()], +m[2]);
  m = s.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{2,4})$/);
  if (m) return dayFirst ? ymd(+m[3], +m[2], +m[1]) : ymd(+m[3], +m[1], +m[2]);
  return null;
}

// "Monthly", "1M", "12M", "3 Months", "1W", "1Y", "Every 2 weeks", "Quarterly", "6 Monthly",
// "Half yearly", "Annually", "Fortnightly", "Daily". Whole years of months become years
// (60M -> every 5 years). Running hours ("2,000 H") can't be scheduled by date: null.
export function parseInterval(s) {
  const rep = intervalOf(s);
  if (rep && rep.unit === 'month' && rep.every >= 12 && rep.every % 12 === 0) return { every: rep.every / 12, unit: 'year' };
  return rep;
}

function intervalOf(s) {
  if (!s) return null;
  const t = String(s).toLowerCase().replace(/(\d),(\d)/g, '$1$2').replace(/[^a-z0-9 ]+/g, ' ').replace(/\s+/g, ' ').trim();
  if (!t || /\d ?(h|hr|hrs|hour|hours|rh)\b|\b(running|hours?|hrs)\b/.test(t)) return null;
  const words = { daily: ['day', 1], weekly: ['week', 1], fortnightly: ['week', 2], biweekly: ['week', 2], 'bi weekly': ['week', 2],
    monthly: ['month', 1], 'bi monthly': ['month', 2], bimonthly: ['month', 2], quarterly: ['month', 3],
    'half yearly': ['month', 6], 'half year': ['month', 6], 'six monthly': ['month', 6], biannually: ['month', 6], 'bi annually': ['month', 6], 'semi annually': ['month', 6],
    yearly: ['year', 1], annually: ['year', 1], annual: ['year', 1], biennially: ['year', 2] };
  if (words[t]) return { every: words[t][1], unit: words[t][0] };
  let m = t.match(/^(?:every )?(\d+) ?(d|day|days|w|wk|wks|week|weeks|weekly|m|mo|mth|mths|month|months|monthly|y|yr|yrs|year|years|yearly)$/);
  if (m) {
    const u = m[2][0] === 'd' ? 'day' : m[2][0] === 'w' ? 'week' : m[2][0] === 'y' ? 'year' : 'month';
    return +m[1] > 0 ? { every: +m[1], unit: u } : null;
  }
  m = t.match(/^every (day|week|month|year)$/);
  if (m) return { every: 1, unit: m[1] };
  return null;
}

// ---- Jobs ----

const CLOSED = /^(finished|completed?|closed|done|cancell?ed|postponed and closed)$/i;
export const isClosed = (status) => CLOSED.test(String(status || '').trim());

// rows: data rows (header removed); map: field -> column. Returns jobs for store.importJobs.
// Finished work orders are left out. Every job repeats counted from the day it's closed
// (ShipPalm sets the next due date from the finished date), so its repeat has after: true.
export function buildJobs(rows, map, { dayFirst = true, source = 'ShipPalm' } = {}) {
  const get = (r, k) => (map[k] >= 0 && r[map[k]] != null ? String(r[map[k]]).trim() : '');
  const jobs = [];
  const seen = new Set();
  for (const r of rows) {
    if (CLOSED.test(get(r, 'status'))) continue;
    const title = get(r, 'title') || get(r, 'description');
    if (!title) continue;
    const description = get(r, 'description');
    const intervalText = get(r, 'interval');
    let repeat = parseInterval(intervalText);
    if (repeat) repeat = { ...repeat, after: true };
    let due = parseDate(get(r, 'due'), dayFirst);
    const lastDone = parseDate(get(r, 'lastDone'), dayFirst);
    if (!due && lastDone && repeat) due = nextFrom(lastDone, repeat);
    // The same job each time it comes round: work plan + equipment, else the work order number.
    const plan = get(r, 'plan');
    const fn = get(r, 'functionNo') || description;
    const key = plan && fn ? `${plan}|${fn}` : get(r, 'workOrder') || `${title}|${description}`;
    const extId = `${source.toLowerCase()}:${key.toLowerCase()}`;
    if (seen.has(extId)) continue;
    seen.add(extId);
    const notes = [
      description && description !== title && description,
      intervalText && `Interval: ${intervalText}${repeat ? '' : ' (running hours – not repeated by date)'}`,
      lastDone && `Last done: ${shortDate(lastDone)}`,
    ].filter(Boolean).join('\n');
    jobs.push({ title, notes, deadline: isDate(due) ? due : null, repeat, extId, badDate: !!get(r, 'due') && !due });
  }
  return jobs;
}

const shortDate = (s) => {
  const [y, m, d] = s.split('-').map(Number);
  return `${d} ${['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][m - 1]} ${y}`;
};

function nextFrom(date, rep) {
  const [y, m, d] = date.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  const n = rep.every || 1;
  if (rep.unit === 'day') dt.setDate(dt.getDate() + n);
  else if (rep.unit === 'week') dt.setDate(dt.getDate() + 7 * n);
  else {
    const months = rep.unit === 'year' ? 12 * n : n;
    const day = dt.getDate();
    dt.setDate(1);
    dt.setMonth(dt.getMonth() + months);
    dt.setDate(Math.min(day, new Date(dt.getFullYear(), dt.getMonth() + 1, 0).getDate()));
  }
  return fmt(dt);
}
