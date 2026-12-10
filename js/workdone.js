// The weekly work done report: the weeks (Monday to Sunday), and the lines the app
// writes by itself for each day, from the port log, the Statement of Facts and the
// drills. Jobs the Chief Officer adds (with photos) and to-dos ticked done are added to
// these in app.js.

import { addDays, parse } from './dates.js';

// The ISO week of a day: { week, year, start (Monday), end (Sunday) }.
export function weekOf(day) {
  const d = parse(day);
  const dow = (d.getDay() + 6) % 7; // Monday 0
  const start = addDays(day, -dow);
  const thursday = parse(addDays(start, 3));
  const jan4 = new Date(thursday.getFullYear(), 0, 4);
  const week1 = addDays(`${jan4.getFullYear()}-01-04`, -((jan4.getDay() + 6) % 7));
  const week = Math.round((parse(start) - parse(week1)) / (7 * 86400000)) + 1;
  return { week, year: thursday.getFullYear(), start, end: addDays(start, 6) };
}

export const daysOf = (w) => Array.from({ length: 7 }, (_, i) => addDays(w.start, i));

// 1st, 2nd, 3rd, 4th...
export function ordinal(n) {
  const v = n % 100;
  return (v >= 11 && v <= 13) ? 'th' : ({ 1: 'st', 2: 'nd', 3: 'rd' }[n % 10] || 'th');
}

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
// { num: '30', suf: 'th', month: 'November', year: 2026 }
export function dayParts(day) {
  const d = parse(day);
  return { num: String(d.getDate()).padStart(2, '0'), suf: ordinal(d.getDate()), month: MONTHS[d.getMonth()], year: d.getFullYear() };
}

// The lines written every day, changed in the Work Done screen.
export const DAILY_DEFAULT = {
  all: ['Routine Accommodation Cleaning And Housekeeping Carried Out.'],
  sea: ['Navigational Watch Maintained As Per BWL.'],
  port: ['Deck & Gangway Watches Were Maintained As Per Schedule.', 'Cargo Watches Were Maintained As Per Schedule.'],
  anchor: ['Anchor Watch Maintained As Per BWL.'],
};

// What the Statement of Facts says happened, by its words.
const SOF_JOBS = [
  ['pilot', /\bpilot\b.*\b(?:on\s*board|boarded|embark|away|disembark|off|left|dropped)\b|\b(?:pob|p\.o\.b)\b/i, () => 'Rigging / Unrigging Of Pilot Ladder.'],
  ['moor', /\ball\s*(?:lines\s*)?fast\b|first\s+line\s+(?:ashore|sent)/i, (port) => `Mooring Operations Arrival Port${port ? ` (${port})` : ''}.`],
  ['unmoor', /all\s+(?:lines\s+)?(?:let\s+go|cast\s+off|clear)|last\s+line\s+(?:let\s+go|off|ashore|in)|\bcast\s+off\b|unmooring/i, (port) => `Unmooring Operations Departure Port${port ? ` (${port})` : ''}.`],
  ['connect', /\b(?:arms?|hoses?)\b.*\bconnected\b|\bconnected\b.*\b(?:arms?|hoses?)\b|connection\s+(?:of\s+)?(?:arms?|hoses?)|(?:arms?|hoses?)\s+connection/i, (port, text) => `${/hose/i.test(text) ? 'Cargo Hose' : 'Loading Arm'} Connection Carried Out.`],
  ['disconnect', /disconnect/i, (port, text) => `${/hose/i.test(text) ? 'Cargo Hose' : 'Loading Arm'} Disconnection Carried Out.`],
  ['anchor', /\banchor(?:ed|ing)?\b.*\b(?:let\s+go|dropped|down|brought\s+up|aweigh|up|heav)|\b(?:let\s+go|dropped)\b.*\banchor|anchor\s+aweigh|\banchored\b/i, (port) => `Anchor Station Carried Out${port ? ` @ ${port}` : ''}.`],
];

// The lines for one day, made by the app: [{ key, text, bold }].
// calls: the port calls (portLog); drills: work periods with drill: true.
export function autoLines(day, { calls = [], drills = [], daily = DAILY_DEFAULT, inPort = null } = {}) {
  const out = [];
  const add = (key, text, bold = false) => { if (!out.some((x) => x.key === key)) out.push({ key, text, bold }); };
  const d = { ...DAILY_DEFAULT, ...(daily || {}) };
  d.all.forEach((t, i) => add(`all${i}`, t));
  const call = inPort;
  const sofToday = calls.flatMap((e) => (e.sof || []).filter((x) => x.date === day).map((x) => ({ ...x, port: e.port || '' })));
  const anchored = sofToday.some((x) => SOF_JOBS[5][1].test(x.text));
  const arrival = call && call.arrival === day;
  const departure = call && call.departure === day;
  if (!call || arrival || departure) d.sea.forEach((t, i) => add(`sea${i}`, t));
  if (anchored) d.anchor.forEach((t, i) => add(`anchor${i}`, t));
  if (call) d.port.forEach((t, i) => add(`port${i}`, t));
  for (const x of sofToday.sort((a, b) => (a.time || '').localeCompare(b.time || ''))) {
    for (const [key, re, text] of SOF_JOBS) {
      if (key === 'connect' && /disconnect/i.test(x.text)) continue;
      if (re.test(x.text)) add(`sof-${key}`, text(x.port, x.text), true);
    }
  }
  for (const w of drills) {
    if (!w.start || w.start.slice(0, 10) !== day) continue;
    const t = (w.title || 'Drill').trim();
    add(`drill-${t.toLowerCase()}`, `${t.replace(/\b\w/g, (c) => c.toUpperCase())} Carried Out.`);
  }
  return out;
}
