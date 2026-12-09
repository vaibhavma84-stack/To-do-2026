// Statement of Facts: turning scanned or typed lines into timed entries, and the
// documents kept with a port call (with Letters of Protest counted across port calls).
import { parseDate } from './importer.js';

export const DOC_TYPES = {
  sof: 'Statement of Facts', nor: 'Notice of Readiness', lop: 'Letter of Protest', bl: 'Bill of Lading',
  manifest: 'Cargo Manifest', ullage: 'Ullage Report', draft: 'Draft Survey', other: 'Other',
};

// "08/12/2026 06:42 All fast", "0642 Pilot on board", "06:42 hrs - Commenced loading",
// "8 Dec 1530 Hoses connected", "All fast ........ 0642 hrs 08-12-26".
// A date applies to the lines after it until the next date. Lines without a time are
// added to the entry before them (scanned text often wraps). Returns
// [{ date, time: 'HH:MM', text }]; `start` is the date to use before one is found.
export function parseSOF(text, start = null, { dayFirst = true } = {}) {
  const out = [];
  let date = start;
  const timeRe = /(?:^|[^\d:./-])([01]?\d|2[0-3])[:.h]?([0-5]\d)(?:\s*(?:hrs?|lt|lmt|utc|h)\b)?(?=$|[^\d:./-])/i;
  const dateRes = [
    /\b(\d{4}[-/.]\d{1,2}[-/.]\d{1,2})\b/,
    /\b(\d{1,2}[-/.]\d{1,2}[-/.]\d{2,4})\b/,
    /\b(\d{1,2}[-/. ](?:jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec)[a-z]*[-/. ,]+\d{2,4})\b/i,
    /\b((?:jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec)[a-z]*[-/. ]\d{1,2}(?:st|nd|rd|th)?[-/. ,]+\d{2,4})\b/i,
  ];
  for (let raw of String(text).split(/\r?\n/)) {
    let line = raw.replace(/[–—]/g, '-').replace(/\s+/g, ' ').trim();
    if (!line) continue;
    for (const re of dateRes) {
      const m = line.match(re);
      const d = m && parseDate(m[1].replace(/(\d)(st|nd|rd|th)/, '$1'), dayFirst);
      if (d) { date = d; line = line.replace(m[0], ' ').trim(); break; }
    }
    const tm = line.match(timeRe);
    if (tm) {
      const time = `${tm[1].padStart(2, '0')}:${tm[2]}`;
      const rest = (line.slice(0, tm.index + (tm[0].length - tm[0].trimStart().length)) + ' ' + line.slice(tm.index + tm[0].length))
        .replace(/\.{2,}/g, ' ').replace(/^[\s:|,;-]+|[\s:|,;-]+$/g, '').replace(/\s+/g, ' ').trim();
      if (rest || date) out.push({ date, time, text: rest });
    } else if (out.length && !/^(date|time|remarks?|events?|description)\b/i.test(line)) {
      const last = out[out.length - 1];
      last.text = `${last.text} ${line.replace(/\.{2,}/g, ' ')}`.trim();
    }
  }
  return out.filter((x) => x.text);
}

export const sortSOF = (list) => list.slice().sort((a, b) => `${a.date || ''}${a.time}`.localeCompare(`${b.date || ''}${b.time}`));

// Every Letter of Protest across the Port Log, newest first, with counts by subject and
// by port. Subjects are matched without regard to case.
export function lopReport(log, { year = null } = {}) {
  const lops = [];
  for (const e of log) {
    for (const doc of e.docs || []) {
      if (doc.type !== 'lop') continue;
      const date = doc.date || e.arrival || e.departure || '';
      if (year && !date.startsWith(String(year))) continue;
      lops.push({ ...doc, date, port: e.port, callId: e.id });
    }
  }
  lops.sort((a, b) => (b.date || '').localeCompare(a.date || ''));
  const count = (key) => {
    const m = new Map();
    for (const l of lops) {
      const k = (l[key] || '').trim() || '(no subject)';
      const id = k.toLowerCase();
      const cur = m.get(id) || { name: k, count: 0 };
      cur.count++;
      m.set(id, cur);
    }
    return [...m.values()].sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));
  };
  return { lops, bySubject: count('subject'), byPort: count('port') };
}

// Mooring, pilotage and anchor stations, read from the Statement of Facts: the times the
// station crew are at work. Returns [{ start, end, title }] ('YYYY-MM-DDTHH:MM'), rounded out
// to whole half hours (start down, end up), with overlapping ones joined.
//  - "Pilot on board" to the next "Pilot away" (or, with no pilot away, to the next all
//    fast / anchored / brought up; or else one hour);
//  - anchoring: "let go anchor" / "commenced heaving" to the next "brought up" / "anchored" /
//    "anchor aweigh"; a lone anchor event counts as half an hour.
const RE = {
  pob: /\bpilot\b[^.]*?\b(on ?board|onboard|boarded|embarked|arrived)\b|\bp\.?o\.?b\b/i,
  poff: /\bpilot\b[^.]*?\b(away|off|left|disembark\w*|dropped|landed)\b|\bpilot ?off\b/i,
  berthed: /\b(all fast|made fast|all lines fast|anchored|brought up|anchor (?:holding|down))\b/i,
  anchorStart: /\b(let ?go|dropp?(?:ed|ing)?|drop)\b[^.]*\banchor\b|\banchor\b[^.]*\b(let ?go|dropped)\b|\bheav(?:e|ed|ing)\b[^.]*\b(anchor|up)\b|\bstand ?by anchor\b/i,
  anchorEnd: /\b(brought up|anchored|anchor (?:aweigh|up|home|secured|holding)|cable (?:up|home))\b/i,
};
const toMin = (date, time) => { const [y, m, d] = date.split('-').map(Number); const [h, mi] = time.split(':').map(Number); return Date.UTC(y, m - 1, d, h, mi) / 60000; };
const fromMin = (n) => new Date(n * 60000).toISOString().slice(0, 16);

export function stationOps(sof, fallbackDate = null, port = '') {
  const list = sortSOF((sof || []).map((x) => ({ ...x, date: x.date || fallbackDate }))).filter((x) => x.date && x.time)
    .map((x) => ({ ...x, at: toMin(x.date, x.time) }));
  const ops = [];
  const used = new Set();
  const within = (from, hours, re) => list.find((y) => y.at >= from.at && y !== from && y.at - from.at <= hours * 60 && re.test(y.text));
  for (const x of list) {
    if (RE.pob.test(x.text) && !RE.poff.test(x.text)) {
      const end = within(x, 12, RE.poff) || within(x, 12, RE.berthed);
      if (end) used.add(end);
      ops.push({ from: x.at, to: end ? end.at : x.at + 60, title: 'Pilot on board – pilot away' });
    }
  }
  for (const x of list) {
    if (used.has(x)) continue;
    if (RE.anchorStart.test(x.text) && !RE.anchorEnd.test(x.text)) {
      const end = within(x, 6, RE.anchorEnd);
      if (end) used.add(end);
      ops.push({ from: x.at, to: end ? end.at : x.at + 30, title: 'Anchor stations' });
    } else if (RE.anchorEnd.test(x.text) || RE.anchorStart.test(x.text)) {
      ops.push({ from: x.at, to: x.at + 30, title: 'Anchor stations' });
    }
  }
  // Round to half hours and join overlapping ones.
  const r = ops.map((o) => ({ ...o, from: Math.floor(o.from / 30) * 30, to: Math.max(Math.ceil(o.to / 30) * 30, Math.floor(o.from / 30) * 30 + 30) }))
    .sort((a, b) => a.from - b.from);
  const out = [];
  for (const o of r) {
    const last = out[out.length - 1];
    if (last && o.from <= last.to) {
      last.to = Math.max(last.to, o.to);
      if (!last.title.includes(o.title)) last.title += `, ${o.title.toLowerCase()}`;
    } else out.push({ ...o });
  }
  return out.map((o) => ({ start: fromMin(o.from), end: fromMin(o.to), title: port ? `${o.title} (${port})` : o.title }));
}

// Mooring and unmooring, for all deck crew: from "tug made fast" to "all fast" (berthing),
// or on sailing to "all lines let go" / "last line" / "cast off" (within 6 hours). A tug
// made fast with neither after it counts as one hour. Same shape and rounding as stationOps.
const TUG = /\btugs?\b[^.]*?\b(made fast|fast|secured|connected)\b|\bfirst tug\b/i;
const MOOR_END = /\b(all fast|made fast alongside|all lines fast|all lines (?:let go|cast off|released)|last line(?: let go| ashore| on board| in)?|cast off|unberthed|let go all)\b/i;
export function mooringOps(sof, fallbackDate = null, port = '') {
  const list = sortSOF((sof || []).map((x) => ({ ...x, date: x.date || fallbackDate }))).filter((x) => x.date && x.time)
    .map((x) => ({ ...x, at: toMin(x.date, x.time) }));
  const ops = [];
  let until = -Infinity;
  for (const x of list) {
    if (x.at < until || !TUG.test(x.text) || /\b(let go|cast off|released|away)\b/i.test(x.text)) continue;
    const end = list.find((y) => y !== x && y.at >= x.at && y.at - x.at <= 360 && MOOR_END.test(y.text) && !TUG.test(y.text));
    const to = end ? end.at : x.at + 60;
    until = to;
    const from = Math.floor(x.at / 30) * 30;
    ops.push({ start: fromMin(from), end: fromMin(Math.max(Math.ceil(to / 30) * 30, from + 30)), title: `Mooring stations${port ? ` (${port})` : ''}` });
  }
  return ops;
}

// Permits to work, for the permit log.
export const PERMIT_TYPES = {
  hot: 'HW', enclosed: 'ESE', aloft: 'WAH', overside: 'Work Overside',
  cold: 'CW', pressure: 'PT', electrical: 'Electrical Isolation', other: 'Other',
};
// The full names behind the short ones (shown in the list of types, and found by search).
export const PERMIT_FULL = { hot: 'Hot Work', enclosed: 'Enclosed Space Entry', aloft: 'Working at Height', cold: 'Cold Work', pressure: 'Pressure Testing' };
