// Statement of Facts: turning scanned or typed lines into timed entries, and the
// documents kept with a port call (with Letters of Protest counted across port calls).
import { parseDate } from './importer.js';

export const DOC_TYPES = {
  sof: 'Statement of Facts', nor: 'Notice of Readiness', lop: 'Letter of Protest', bl: 'Bill of Lading',
  manifest: 'Cargo Manifest', ullage: 'Ullage Report', draft: 'Draft Survey',
  mates: "Mate's Receipt", quality: 'Certificate of Quality', quantity: 'Certificate of Quantity',
  origin: 'Certificate of Origin', timesheet: 'Time Sheet', tankcert: 'Tank Inspection Certificate',
  samples: 'Sample Receipt', msds: 'Safety Data Sheet (MSDS)', cargodecl: 'Cargo Declaration',
  loi: 'Letter of Indemnity', receipt: 'Receipt of Documents', other: 'Other',
};

// The heading words of each document, to sort the pages of a scanned set of cargo documents.
const DOC_WORDS = [
  ['lop', /letter\s+of\s+protest|note\s+of\s+protest/i],
  ['nor', /notice\s+of\s+readiness|\bN\.?O\.?R\.?\b(?=.*tender)/i],
  ['sof', /statement\s+of\s+facts?/i],
  ['timesheet', /time\s*sheet|laytime\s+(?:statement|calculation)/i],
  ['receipt', /receipt\s+(?:of|for)\s+(?:the\s+)?(?:ship'?s?\s+|cargo\s+)?documents|documents?\s+receipt/i],
  ['mates', /mate'?s'?\s+receipt/i],
  ['bl', /bill\s+of\s+lading|\bB\s?\/\s?L\b/i],
  ['manifest', /\bmanifest\b/i],
  ['quality', /certificate\s+of\s+(?:quality|analysis)|quality\s+certificate|analysis\s+certificate/i],
  ['quantity', /certificate\s+of\s+quantity|quantity\s+certificate/i],
  ['origin', /certificate\s+of\s+origin/i],
  ['tankcert', /tank\s+(?:inspection|cleanliness|dryness)|dry\s+(?:tank\s+)?certificate|gas\s*free\s+certificate|tanks?\s+suitab/i],
  ['samples', /receipt\s+(?:of|for)\s+samples?|samples?\s+receipt/i],
  ['msds', /safety\s+data\s+sheet|\bM?SDS\b/i],
  ['cargodecl', /cargo\s+(?:declaration|information)|shipper'?s'?\s+declaration/i],
  ['loi', /letter\s+of\s+indemnity/i],
  ['ullage', /ullage|on[\s-]*board\s+quantity|\bOBQ\b|\bROB\b|vessel'?s?\s+(?:arrival|departure|loaded|discharged)?\s*(?:quantity|figures)/i],
  ['draft', /draft\s+survey|draught\s+survey/i],
];

// The type of a document page from its text: the heading named first in the top part of
// the page. null when none is found (a following page of the document before it).
export function docTypeOf(text) {
  const top = String(text || '').slice(0, 600);
  let best = null;
  for (const [type, re] of DOC_WORDS) {
    const m = re.exec(top);
    if (m && (!best || m.index < best.at)) best = { type, at: m.index };
  }
  return best ? best.type : null;
}

// Pages in order, each { photo, type } (type null: goes with the page before), into
// documents: one per run of pages of the same type.
export function groupPages(pages) {
  const docs = [];
  for (const p of pages) {
    const type = p.type || docs[docs.length - 1]?.type || 'other';
    const last = docs[docs.length - 1];
    if (last && last.type === type && !p.newDoc) last.photos.push(p.photo);
    else docs.push({ type, photos: [p.photo] });
  }
  return docs;
}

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

// ---- Permit numbers ----
// Numbered by the app: for each type, 1, 2, 3... in the order signed, starting again each
// year (or from the number set for that year and type). A permit put in later with an
// earlier time takes its place and the ones after it move up.
export function permitNumbers(permits, start = {}) {
  const out = new Map();
  const groups = new Map();
  for (const p of permits) {
    const key = `${(p.signedAt || '').slice(0, 4)}|${p.type}`;
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(p);
  }
  for (const [key, list] of groups) {
    const [year, type] = key.split('|');
    const first = Number(start?.[year]?.[type]) || 1;
    list.sort((a, b) => (a.signedAt || '').localeCompare(b.signedAt || '') || (a.createdAt || 0) - (b.createdAt || 0));
    list.forEach((p, i) => out.set(p.id, first + i));
  }
  return out;
}

// 'HW-13', or 'Work Overside No. 3' for a type with no short name.
export function permitTitle(type, n) {
  const label = PERMIT_TYPES[type] || 'Permit';
  if (!n) return label;
  return PERMIT_FULL[type] ? `${label}-${n}` : `${label} No. ${n}`;
}

// ---- Reading a permit from speech or from a photo of the form ----
// Gives what it can find: { type, job, signedAt, closedAt } (times
// 'YYYY-MM-DDTHH:MM'). `now` is 'YYYY-MM-DDTHH:MM'.
const TYPE_WORDS = [
  ['enclosed', /\bE\.?\s?S\.?\s?E\b|(?:enclosed|confined)\s+space(?:\s+entry)?|space\s+entry/i],
  ['aloft', /\bW\.?\s?A\.?\s?H\b|work(?:ing)?\s+(?:at|on)\s+heights?|\baloft\b/i],
  ['pressure', /\bP\.?\s?T\b|pressure\s+test(?:ing)?/i],
  ['hot', /\bH\.?\s?W\b|hot\s*work|\bwelding\b|\bgrinding\b|\bburning\b|gas\s+cutting/i],
  ['cold', /\bC\.?\s?W\b|cold\s*work/i],
  ['overside', /over\s*-?\s*side/i],
  ['electrical', /electrical|isolation|lock\s*out/i],
];

const MONTHS = { jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, oct: 10, nov: 11, dec: 12 };
const pad = (n) => String(n).padStart(2, '0');

// A time in the text: 0930, 09:30, 9.30, 9 30, 9:30 pm, 930 hrs.
const TIME = String.raw`(?:([01]?\d|2[0-3])\s?[:.h]?\s?([0-5]\d)|([1-9]|1[0-2]))\s*(a\.?m\.?|p\.?m\.?|hrs?|hours|lt)?`;
function readTime(m) {
  let h = Number(m[1] ?? m[3]);
  const min = m[2] !== undefined ? Number(m[2]) : 0;
  const ap = (m[4] || '').toLowerCase().replace(/\./g, '');
  if (m[3] !== undefined && !/^(am|pm)$/.test(ap)) return null; // a bare "9" is too unsure
  if (ap === 'pm' && h < 12) h += 12;
  if (ap === 'am' && h === 12) h = 0;
  return `${pad(h)}:${pad(min)}`;
}

function readDate(text, now) {
  const year = Number(now.slice(0, 4));
  let m = text.match(/\b(\d{1,2})[./-](\d{1,2})[./-](\d{2,4})\b/);
  if (m) {
    const y = m[3].length === 2 ? 2000 + Number(m[3]) : Number(m[3]);
    if (Number(m[2]) <= 12 && Number(m[1]) <= 31) return `${y}-${pad(m[2])}-${pad(m[1])}`;
  }
  m = text.match(/\b(\d{1,2})(?:st|nd|rd|th)?\s+(?:of\s+)?(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.?,?\s*(\d{4})?/i);
  if (m) return `${m[3] || year}-${pad(MONTHS[m[2].toLowerCase()])}-${pad(m[1])}`;
  m = text.match(/\b(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.?\s+(\d{1,2})(?:st|nd|rd|th)?,?\s*(\d{4})?/i);
  if (m) return `${m[3] || year}-${pad(MONTHS[m[1].toLowerCase()])}-${pad(m[2])}`;
  return null;
}

function addDay(day, n) {
  const d = new Date(`${day}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

// "signed now", "issued at 0930", "closed at 2 pm yesterday"
function spokenStamp(text, words, now) {
  const re = new RegExp(String.raw`\b(?:${words})\b(?:\s+(?:it|the permit|on|at|by|time|was|is))*\s*(?:(now|right now|just now)|${TIME})?\s*(yesterday|today)?`, 'i');
  const m = text.match(re);
  if (!m) return null;
  const today = now.slice(0, 10);
  const day = /yesterday/i.test(m[6] || '') ? addDay(today, -1) : today;
  if (m[1]) return now;
  const t = readTime(m.slice(1).length ? [m[0], m[2], m[3], m[4], m[5]] : m);
  return t ? `${day}T${t}` : null;
}

export function parsePermit(text, now) {
  const out = {};
  const src = String(text || '').replace(/[ \t]+/g, ' ');
  if (!src.trim()) return out;
  const lines = src.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  const form = lines.length > 2; // a photo of a form, not a sentence

  // Type: the one named first (a form's title comes before its other words).
  let best = null;
  for (const [type, re] of TYPE_WORDS) {
    const m = re.exec(src);
    if (m && (!best || m.index < best.at)) best = { type, at: m.index };
  }
  if (best) out.type = best.type;

  if (form) {
    const label = (re) => {
      for (let i = 0; i < lines.length; i++) {
        const m = lines[i].match(re);
        if (!m) continue;
        const v = (m[1] || '').replace(/^[\s:.\-–]+/, '').trim();
        if (v.length > 1) return v;
        if (lines[i + 1] && !/:\s*$/.test(lines[i + 1])) return lines[i + 1];
      }
      return '';
    };
    out.location = label(/^(?:exact\s+)?(?:location|place|area|site|space|tank|compartment)(?:\s+of\s+(?:the\s+)?work)?\s*[:.\-–]?\s*(.*)$/i);
    out.job = label(/^(?:description|nature|details|scope|type)\s+of\s+(?:the\s+)?(?:work|job)\s*[:.\-–]?\s*(.*)$|^(?:work\s+to\s+be\s+(?:done|carried\s+out)|job|work)\s*[:.\-–]\s*(.*)$/i);
    const day = readDate(src, now) || now.slice(0, 10);
    const near = (re) => {
      for (let i = 0; i < lines.length; i++) {
        if (!re.test(lines[i])) continue;
        for (const l of [lines[i], lines[i + 1] || '']) {
          const m = l.replace(/\b\d{1,2}[./-]\d{1,2}[./-]\d{2,4}\b/g, ' ').match(new RegExp(String.raw`\b${TIME}`, 'i'));
          const t = m && m[2] !== undefined ? readTime(m) : null;
          if (t) return `${readDate(l, now) || day}T${t}`;
        }
      }
      return null;
    };
    out.signedAt = near(/\b(?:issued|issue|signed|valid\s+from|from|start(?:ed)?|commence)/i);
    out.closedAt = near(/\b(?:closed|closing|completed|completion|cancell?ed|cancellation|returned|finished)/i);
    if (out.location) out.job = out.job ? `${out.job}, ${out.location}` : out.location;
    delete out.location;
    for (const k of Object.keys(out)) if (!out[k]) delete out[k];
    return out;
  }

  // Spoken: "Hot work, welding rail bracket on the main deck, signed at 0930"
  const s = src.trim();
  const signedAt = spokenStamp(s, 'signed|issued|opened|started', now);
  const closedAt = spokenStamp(s, 'closed|completed|finished|cancell?ed', now);
  if (signedAt) out.signedAt = signedAt;
  if (closedAt) out.closedAt = closedAt;
  let rest = s
    .replace(new RegExp(String.raw`\b(?:signed|issued|opened|started|closed|completed|finished|cancell?ed)\b(?:\s+(?:it|the permit|on|at|by|time|was|is))*\s*(?:now|right now|just now|${TIME})?\s*(?:yesterday|today)?`, 'gi'), ' ')
    .replace(/\bpermit\b/gi, ' ')
    .replace(/\bnumber\s+(\d)/gi, 'No\u2024 $1');
  for (const [, re] of TYPE_WORDS) {
    rest = rest.replace(new RegExp(re.source, 'i'), (w) => (/^(?:welding|grinding|burning|gas\s+cutting)$/i.test(w) ? w : ' '));
  }
  const job = rest.replace(/\s*[,.;]+\s*/g, ', ').replace(/\s+/g, ' ').replace(/^[\s,]*(?:for|job|work)?\s*[:,]?\s*/i, '').replace(/[\s,]+(?:and)?$/i, '').replace(/^[\s,]+|[\s,]+$/g, '');
  if (job) out.job = job.replace(/\u2024/g, '.').replace(/[\s,]+and$/i, '').replace(/^and[\s,]+/i, '');
  return out;
}
