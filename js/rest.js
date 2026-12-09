// Work and rest hours. Work periods are { start: 'YYYY-MM-DDTHH:MM', end }.
// Checked against the MLC / STCW minimums, day by day:
//  - at least 10 hours of rest in each day (24 hours)
//  - at least 77 hours of rest in any 7 days (here: each day and the 6 before it)
//  - rest in no more than 2 periods, one of them at least 6 hours long
// (These are checked for calendar days, as on the usual rest hours record form.)
import { addDays } from './dates.js';

const minutes = (s) => { const [d, t] = s.split('T'); const [y, m, dd] = d.split('-').map(Number); const [h, mi] = t.split(':').map(Number); return Date.UTC(y, m - 1, dd, h, mi) / 60000; };
const dayStart = (day) => minutes(`${day}T00:00`);

// Work in one day: merged [from, to] minute ranges within that day (0..1440).
export function workInDay(periods, day) {
  const a = dayStart(day);
  const b = a + 1440;
  const parts = periods
    .filter((p) => p.start && p.end)
    .map((p) => [Math.max(minutes(p.start), a), Math.min(minutes(p.end), b)])
    .filter(([x, y]) => y > x)
    .sort((x, y) => x[0] - y[0]);
  const merged = [];
  for (const [x, y] of parts) {
    const last = merged[merged.length - 1];
    if (last && x <= last[1]) last[1] = Math.max(last[1], y); else merged.push([x, y]);
  }
  return merged.map(([x, y]) => [x - a, y - a]);
}

export function dayReport(periods, day) {
  return reportFor((d) => workInDay(periods, d), day);
}

// 48 half-hour slots (true: work) to [from, to] minute ranges.
export function slotRanges(slots) {
  const out = [];
  for (let i = 0; i < 48; i++) {
    if (!slots[i]) continue;
    const last = out[out.length - 1];
    if (last && last[1] === i * 30) last[1] += 30; else out.push([i * 30, i * 30 + 30]);
  }
  return out;
}

// The day's report, given a function that returns any day's work ranges.
export function reportFor(workFor, day) {
  const work = workFor(day);
  const worked = work.reduce((n, [x, y]) => n + y - x, 0);
  // Rest periods: the gaps between work, within the day.
  const rests = [];
  let at = 0;
  for (const [x, y] of work) { if (x > at) rests.push(x - at); at = y; }
  if (at < 1440) rests.push(1440 - at);
  const rest = 1440 - worked;
  let week = 0;
  for (let i = 0; i < 7; i++) {
    const w = workFor(addDays(day, -i)).reduce((n, [x, y]) => n + y - x, 0);
    week += 1440 - w;
  }
  const problems = [];
  if (rest < 600) problems.push(`Only ${hm(rest)} rest (minimum 10 h)`);
  if (week < 77 * 60) problems.push(`${hm(week)} rest in 7 days (minimum 77 h)`);
  if (rests.length > 2) problems.push(`Rest split into ${rests.length} periods (maximum 2)`);
  if (rests.length && Math.max(...rests) < 360) problems.push('No rest period of 6 hours or more');
  return { day, work, worked, rest, week, rests, problems };
}

export function hm(mins) {
  const h = Math.floor(mins / 60);
  const m = Math.round(mins % 60);
  return m ? `${h} h ${m} min` : `${h} h`;
}
