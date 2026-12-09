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
