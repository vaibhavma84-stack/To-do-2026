// Build an .ics calendar file so reminders and deadlines can live in Apple Calendar,
// which alerts you even when this app is closed.
import { addDays, isDate } from './dates.js';

const esc = (s) => String(s || '').replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n');
const day = (d) => d.replace(/-/g, '');
const stamp = () => new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d+Z$/, 'Z');

// Lines longer than 75 bytes must be folded.
function fold(line) {
  const out = [];
  let cur = '';
  for (const ch of line) {
    if (new TextEncoder().encode(cur + ch).length > 74) { out.push(cur); cur = ' ' + ch; } else cur += ch;
  }
  out.push(cur);
  return out.join('\r\n');
}

function rrule(rep) {
  if (!rep || rep.after) return null; // "after completion" can't be expressed as a fixed rule
  const freq = { day: 'DAILY', week: 'WEEKLY', month: 'MONTHLY', year: 'YEARLY' }[rep.unit];
  return freq ? `RRULE:FREQ=${freq};INTERVAL=${Math.max(1, parseInt(rep.every, 10) || 1)}` : null;
}

function describe(t, listName) {
  return [listName ? `List: ${listName}` : '', t.notes || '',
    t.checklist.length ? t.checklist.map((c) => `${c.done ? '☑' : '☐'} ${c.title}`).join('\n') : '']
    .filter(Boolean).join('\n\n');
}

export function eventsForTask(t, listName = '') {
  const ev = [];
  const st = stamp();
  if (t.reminder && isDate(t.when)) {
    const [h, m] = t.reminder.split(':').map(Number);
    const endH = String((h + (m + 15 >= 60 ? 1 : 0)) % 24).padStart(2, '0');
    const endM = String((m + 15) % 60).padStart(2, '0');
    const end = h === 23 && m >= 45 ? `${day(t.when)}T235900` : `${day(t.when)}T${endH}${endM}00`;
    ev.push([
      'BEGIN:VEVENT', `UID:${t.id}-reminder@todo2026`, `DTSTAMP:${st}`,
      `DTSTART:${day(t.when)}T${t.reminder.replace(':', '')}00`, `DTEND:${end}`,
      `SUMMARY:${esc(t.title || 'To-do')}`, `DESCRIPTION:${esc(describe(t, listName))}`,
      rrule(t.repeat),
      'BEGIN:VALARM', 'ACTION:DISPLAY', `DESCRIPTION:${esc(t.title || 'To-do')}`, 'TRIGGER:PT0M', 'END:VALARM',
      'END:VEVENT',
    ].filter(Boolean));
  }
  if (t.deadline) {
    ev.push([
      'BEGIN:VEVENT', `UID:${t.id}-deadline@todo2026`, `DTSTAMP:${st}`,
      `DTSTART;VALUE=DATE:${day(t.deadline)}`, `DTEND;VALUE=DATE:${day(addDays(t.deadline, 1))}`,
      `SUMMARY:${esc('Due: ' + (t.title || 'To-do'))}`, `DESCRIPTION:${esc(describe(t, listName))}`,
      'TRANSP:TRANSPARENT',
      // 9 am the day before, and 9 am on the day
      'BEGIN:VALARM', 'ACTION:DISPLAY', `DESCRIPTION:${esc('Due tomorrow: ' + t.title)}`, 'TRIGGER:-PT15H', 'END:VALARM',
      'BEGIN:VALARM', 'ACTION:DISPLAY', `DESCRIPTION:${esc('Due today: ' + t.title)}`, 'TRIGGER:PT9H', 'END:VALARM',
      'END:VEVENT',
    ]);
  }
  return ev;
}

export function buildICS(items) {
  const events = items.flatMap(({ task, listName }) => eventsForTask(task, listName));
  if (!events.length) return null;
  const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//To-do 2026//EN', 'CALSCALE:GREGORIAN',
    ...events.flat(), 'END:VCALENDAR'];
  return { ics: lines.map(fold).join('\r\n') + '\r\n', count: events.length };
}
