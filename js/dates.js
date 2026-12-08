// Date helpers. Every date in the app is a plain local "YYYY-MM-DD" string,
// so comparing two dates is a string comparison and time zones never shift a day.

const DAY = 86400000;
export const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
export const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July',
  'August', 'September', 'October', 'November', 'December'];

export function fmt(d) {
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${d.getFullYear()}-${m}-${day}`;
}

export function parse(s) {
  const [y, m, d] = s.split('-').map(Number);
  return new Date(y, m - 1, d);
}

export const todayStr = (d = new Date()) => fmt(d);
export const isDate = (w) => typeof w === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(w);
export const weekday = (s) => parse(s).getDay();

export function addDays(s, n) {
  const d = parse(s);
  d.setDate(d.getDate() + n);
  return fmt(d);
}

export function addMonths(s, n) {
  const d = parse(s);
  const day = d.getDate();
  d.setDate(1);
  d.setMonth(d.getMonth() + n);
  const last = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate();
  d.setDate(Math.min(day, last));
  return fmt(d);
}

export const diffDays = (a, b) => Math.round((parse(b) - parse(a)) / DAY);

export function nextMonday(today) {
  const n = (8 - weekday(today)) % 7 || 7;
  return addDays(today, n);
}

export function shiftMonth(month, n) {
  const [y, m] = month.split('-').map(Number);
  const d = new Date(y, m - 1 + n, 1);
  return fmt(d).slice(0, 7);
}

export function nextRepeat(s, rep) {
  const n = Math.max(1, parseInt(rep.every, 10) || 1);
  switch (rep.unit) {
    case 'week': return addDays(s, 7 * n);
    case 'month': return addMonths(s, n);
    case 'year': return addMonths(s, 12 * n);
    default: return addDays(s, n);
  }
}

export function repeatLabel(rep) {
  if (!rep) return '';
  const n = parseInt(rep.every, 10) || 1;
  const base = n === 1 ? { day: 'Daily', week: 'Weekly', month: 'Monthly', year: 'Yearly' }[rep.unit] || '' : `Every ${n} ${rep.unit}s`;
  return rep.after ? `${base}, after completion` : base;
}

// "18:30" -> "6:30 pm"
export function timeLabel(hm) {
  if (!hm) return '';
  const [h, m] = hm.split(':').map(Number);
  return `${h % 12 || 12}:${String(m).padStart(2, '0')} ${h < 12 ? 'am' : 'pm'}`;
}

export const nowHM = (d = new Date()) => `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;

export function shortDate(s, today) {
  const d = parse(s);
  const sameYear = !today || d.getFullYear() === parse(today).getFullYear();
  return `${WEEKDAYS[d.getDay()].slice(0, 3)} ${d.getDate()} ${MONTHS[d.getMonth()].slice(0, 3)}${sameYear ? '' : ' ' + d.getFullYear()}`;
}

export function whenLabel(s, today) {
  if (s === 'someday') return 'Someday';
  if (!isDate(s)) return '';
  const n = diffDays(today, s);
  if (n === 0) return 'Today';
  if (n === 1) return 'Tomorrow';
  if (n === -1) return 'Yesterday';
  if (n > 1 && n < 7) return WEEKDAYS[weekday(s)];
  return shortDate(s, today);
}

export function deadlineLabel(s, today) {
  const n = diffDays(today, s);
  if (n === 0) return 'Due today';
  if (n === 1) return 'Due tomorrow';
  if (n < 0) return n === -1 ? '1 day overdue' : `${-n} days overdue`;
  if (n < 7) return `${n} days left`;
  return 'Due ' + shortDate(s, today);
}

// ---- Quick-entry parsing: "Renew passport friday by 20 jan #admin" ----

// Short weekday forms that are also ordinary words (sun, sat, wed) are left out on purpose.
const WD = { sunday: 0, monday: 1, mon: 1, tuesday: 2, tue: 2, tues: 2, wednesday: 3,
  thursday: 4, thu: 4, thur: 4, thurs: 4, friday: 5, fri: 5, saturday: 6 };
const MON = { jan: 0, january: 0, feb: 1, february: 1, mar: 2, march: 2, apr: 3, april: 3, may: 4,
  jun: 5, june: 5, jul: 6, july: 6, aug: 7, august: 7, sep: 8, sept: 8, september: 8, oct: 9,
  october: 9, nov: 10, november: 10, dec: 11, december: 11 };
const alt = (o) => Object.keys(o).sort((a, b) => b.length - a.length).join('|');
const WD_ALT = alt(WD);
const MON_ALT = alt(MON);
// Tomorrow, as it often gets typed in a hurry.
const TOMORROW = /^(?:tomorrow|tommorow|tommorrow|tomorow|tomorro|tmrw|tmr|tmw|tomo|2moro|2morrow)$/;
const PHRASE = `(?:today|tonight|this evening|tomorrow|tommorow|tommorrow|tomorow|tomorro|tmrw|tmr|tmw|tomo|2moro|2morrow|someday|next week|next month|` +
  `in \\d+ (?:days?|weeks?|months?)|(?:next |this )?(?:${WD_ALT})|\\d{4}-\\d{2}-\\d{2}|` +
  `(?:${MON_ALT}) \\d{1,2}(?:st|nd|rd|th)?|\\d{1,2}(?:st|nd|rd|th)? (?:${MON_ALT}))`;

function monthDay(mi, day, today) {
  const t = parse(today);
  let d = new Date(t.getFullYear(), mi, day);
  if (d.getMonth() !== mi) return null;
  if (fmt(d) < today) d = new Date(t.getFullYear() + 1, mi, day);
  return fmt(d);
}

export function resolvePhrase(phrase, today) {
  const p = phrase.toLowerCase().trim().replace(/\s+/g, ' ');
  if (p === 'today') return { date: today };
  if (p === 'tonight' || p === 'this evening') return { date: today, evening: true };
  if (TOMORROW.test(p)) return { date: addDays(today, 1) };
  if (p === 'someday') return { date: 'someday' };
  if (p === 'next week') return { date: nextMonday(today) };
  if (p === 'next month') return { date: fmt(new Date(parse(today).getFullYear(), parse(today).getMonth() + 1, 1)) };
  let m = p.match(/^in (\d+) (day|week|month)s?$/);
  if (m) {
    const n = +m[1];
    return { date: m[2] === 'day' ? addDays(today, n) : m[2] === 'week' ? addDays(today, 7 * n) : addMonths(today, n) };
  }
  m = p.match(/^(?:(?:next|this) )?([a-z]+)$/);
  if (m && WD[m[1]] !== undefined) {
    const n = (WD[m[1]] - weekday(today) + 7) % 7 || 7;
    return { date: addDays(today, n) };
  }
  if (/^\d{4}-\d{2}-\d{2}$/.test(p)) return { date: p };
  m = p.match(/^([a-z]+) (\d{1,2})(?:st|nd|rd|th)?$/) || p.match(/^(\d{1,2})(?:st|nd|rd|th)? ([a-z]+)$/);
  if (m) {
    const [name, day] = isNaN(+m[1]) ? [m[1], +m[2]] : [m[2], +m[1]];
    if (MON[name] !== undefined) {
      const date = monthDay(MON[name], day, today);
      if (date) return { date };
    }
  }
  return null;
}

export function parseQuick(text, today) {
  let s = ` ${text} `;
  const out = { title: '', when: null, evening: false, deadline: null, tags: [] };
  const dl = new RegExp(`\\s(?:by|due)\\s+(${PHRASE})(?=[\\s.,!?])`, 'i');
  let m = s.match(dl);
  if (m) {
    const r = resolvePhrase(m[1], today);
    if (r && r.date !== 'someday') { out.deadline = r.date; s = s.replace(m[0], ' '); }
  }
  const wh = new RegExp(`\\s(${PHRASE})(?=[\\s.,!?])`, 'i');
  m = s.match(wh);
  if (m) {
    const r = resolvePhrase(m[1], today);
    if (r) { out.when = r.date; out.evening = !!r.evening; s = s.replace(m[0], ' '); }
  }
  s = s.replace(/\s#([\p{L}\p{N}_-]+)/gu, (_, tag) => { out.tags.push(tag); return ' '; });
  out.title = s.replace(/\s+/g, ' ').trim();
  return out;
}
