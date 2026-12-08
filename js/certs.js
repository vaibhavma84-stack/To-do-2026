// Ship's certificates: reading them from a spreadsheet, and how soon each one is due.
import { parseDate } from './importer.js';
import { diffDays, isDate } from './dates.js';

// Spreadsheet columns, recognised by their headings (see importer.js).
export const CERT_FIELDS = [
  { key: 'name', label: 'Certificate', words: ['certificate name', 'name of certificate', 'certificate title', 'certificate', 'certificates', 'document name', 'document', 'description', 'title', 'name'] },
  { key: 'expiry', label: 'Expiry date', words: ['expiry date', 'date of expiry', 'expiration date', 'expiry', 'expires', 'expires on', 'valid until', 'valid till', 'valid upto', 'valid up to', 'validity'] },
  { key: 'survey', label: 'Survey / endorsement due', words: ['next survey due', 'next survey', 'annual survey due', 'annual survey', 'next endorsement due', 'next endorsement', 'endorsement due', 'survey due', 'next due date', 'next due', 'due date'] },
  { key: 'issued', label: 'Issue date', words: ['issue date', 'date of issue', 'issued on', 'issued date', 'issue'] },
  { key: 'number', label: 'Certificate no.', words: ['certificate no', 'certificate number', 'cert no', 'cert number', 'number', 'no', 'ref no'] },
  { key: 'issuedBy', label: 'Issued by', words: ['issued by', 'issuing authority', 'issuing body', 'authority', 'issuer', 'issued at'] },
  { key: 'category', label: 'Category', words: ['category', 'type', 'group', 'certificate type', 'section'] },
  { key: 'remarks', label: 'Remarks', words: ['remarks', 'notes', 'comments', 'remark'] },
];

export const certDefaults = () => ({
  name: '', number: '', issuedBy: '', category: '', issued: null, expiry: null, survey: null, remarks: '', extId: null, todoIds: {},
});

// rows: data rows; map: field -> column. Rows without a name are skipped.
// Expiry text that isn't a date ("Permanent", "N/A", "Full term") means no expiry date.
export function buildCerts(rows, map, { dayFirst = true } = {}) {
  const get = (r, k) => (map[k] >= 0 && r[map[k]] != null ? String(r[map[k]]).trim() : '');
  const out = [];
  const seen = new Set();
  for (const r of rows) {
    const name = get(r, 'name');
    if (!name || /^(sr|s)\.? ?no\.?$/i.test(name)) continue;
    const number = get(r, 'number');
    const extId = `cert:${(number && number.length > 2 ? number : name).toLowerCase()}`;
    if (seen.has(extId)) continue;
    seen.add(extId);
    const expiryText = get(r, 'expiry');
    out.push({
      name, number, issuedBy: get(r, 'issuedBy'), category: get(r, 'category'), remarks: get(r, 'remarks'),
      issued: parseDate(get(r, 'issued'), dayFirst),
      expiry: parseDate(expiryText, dayFirst),
      survey: parseDate(get(r, 'survey'), dayFirst),
      extId,
      badDate: !!expiryText && !parseDate(expiryText, dayFirst) && !/perm|n\/?a|full|indef|none|nil|-/i.test(expiryText),
    });
  }
  return out;
}

// The next thing due for a certificate: its survey/endorsement or its expiry, whichever
// comes first. { kind: 'survey' | 'expiry', date, days } or null.
export function nextDue(c, today) {
  const list = [];
  if (isDate(c.survey) && (!isDate(c.expiry) || c.survey <= c.expiry)) list.push({ kind: 'survey', date: c.survey });
  if (isDate(c.expiry)) list.push({ kind: 'expiry', date: c.expiry });
  list.sort((a, b) => a.date.localeCompare(b.date));
  return list[0] ? { ...list[0], days: diffDays(today, list[0].date) } : null;
}

// 'expired', 'overdue' (survey date passed), 'due' (within `notice` days), 'soon' (within
// 90 days), 'valid', or 'none' (no dates).
export function certStatus(c, today, notice = 30) {
  if (isDate(c.expiry) && c.expiry < today) return 'expired';
  const n = nextDue(c, today);
  if (!n) return 'none';
  if (n.days < 0) return 'overdue';
  if (n.days <= notice) return 'due';
  if (n.days <= 90) return 'soon';
  return 'valid';
}
