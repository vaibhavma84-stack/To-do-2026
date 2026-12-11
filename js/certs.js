// Ship's certificates: reading them from the company's certificate list (Excel), and how
// soon each one is due. Works with the AD-04 "Certificate status" workbook (both files, one
// sheet each) and with simpler lists that have a name and an expiry column.
import { parseDate } from './importer.js';
import { diffDays, isDate, addDays, addMonths } from './dates.js';

const norm = (s) => String(s || '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();

// Column headings, tried in order; the first column that matches wins.
const COLS = {
  name: [/^list of certificate/, /^certificate name$/, /^name of certificate/, /^certificates?$/, /^document name$/, /^description$/, /^name$/],
  number: [/^cer\w* no$/, /^cert no$/, /^certificate number$/],
  ref: [/^certificate number$/, /^ref$/, /^ref no$/, /^s ?no$/, /^sr no$/],
  category: [/^functional category$/, /^category$/, /^section$/],
  applies: [/^applicability/],
  term: [/^certificate term$/, /^term$/, /^validity period$/],
  issued: [/^date of issue$/, /^issue date$/, /^issued on$/, /^date issued$/],
  expiry: [/^date of expiry$/, /^expiry date$/, /^expiry$/, /^valid until$/, /^valid till$/, /^expiration date$/],
  survey: [/^next survey/, /survey due$/, /^endorsement due$/, /^next endorsement/, /^annual survey/],
  office: [/^office remarks?$/],
  remarks: [/^vessel remarks?$/, /^remarks?$/, /^comments?$/],
};

function columns(header) {
  const cells = header.map(norm);
  const map = {};
  const used = new Set();
  for (const [k, list] of Object.entries(COLS)) {
    map[k] = -1;
    for (const re of list) {
      const i = cells.findIndex((c, j) => c && !used.has(j) && re.test(c));
      if (i >= 0) { map[k] = i; used.add(i); break; }
    }
  }
  // "Certificate Number" is the list's own reference when there's also a "Certificate No." column.
  return map;
}

// The heading row: the first of the top 15 rows with a name column and an expiry or term column.
function headerRow(rows) {
  for (let i = 0; i < Math.min(rows.length, 15); i++) {
    const m = columns(rows[i]);
    if (m.name >= 0 && (m.expiry >= 0 || m.term >= 0)) return i;
  }
  return -1;
}

// "5-yr", "1 Yr", "Annual", "6-m", "Permanent", "Full Term", "Voyage" ->
// { months } | { perm: true } | { voyage: true } | null
export function parseTerm(s) {
  const t = norm(s);
  if (!t) return null;
  if (/perm|full te/.test(t)) return { perm: true };
  if (/voyage/.test(t)) return { voyage: true };
  if (/annual|yearly/.test(t)) return { months: 12 };
  const m = String(s).toLowerCase().match(/(\d+(?:\.\d+)?)\s*-?\s*(y|yr|yrs|year|years|m|mo|mth|months?)\b/);
  if (m) return { months: Math.round(/^y/.test(m[2]) ? +m[1] * 12 : +m[1]) };
  return null;
}

export function termLabel(s) {
  const t = parseTerm(s);
  if (!t) return String(s || '').trim();
  if (t.perm) return 'Permanent';
  if (t.voyage) return 'Each voyage';
  return t.months % 12 === 0 ? `${t.months / 12} year${t.months > 12 ? 's' : ''}` : `${t.months} months`;
}

// The expiry a certificate issued on `issued` would have, from its term (a day before the
// anniversary), or null.
export function expiryFromTerm(issued, term) {
  const t = parseTerm(term);
  if (!isDate(issued) || !t?.months) return null;
  return addDays(addMonths(issued, t.months), -1);
}

// Gas carrier by default: rows only for other ship types are left out.
export function appliesTo(text, shipType = 'gas') {
  const t = norm(text);
  if (!t || /\ball\b/.test(t)) return true;
  if (shipType === 'gas' && /\blng\b/.test(t) && !/lpg|\bgas\b/.test(t)) return false; // LPG ship: not LNG-only
  const words = { gas: /\bgas\b|lpg/, oil: /\boil\b|crude|product/, chemical: /chem/, bulk: /bulk/, container: /container/ };
  return (words[shipType] || words.gas).test(t);
}

export const certDefaults = () => ({
  name: '', number: '', ref: '', category: '', term: '', issued: null, expiry: null, survey: null,
  office: '', remarks: '', extId: null, todoIds: {},
});

// sheets: [{ name, rows }] (xlsx.js readXlsxSheets). Returns { certs, other } where other
// counts rows left out as being for other ship types.
export function readCerts(sheets, { shipType = 'gas', dayFirst = true } = {}) {
  const certs = [];
  const seen = new Set();
  let other = 0;
  for (const sh of sheets) {
    const h = headerRow(sh.rows);
    if (h < 0) continue;
    const map = columns(sh.rows[h]);
    if (map.ref >= 0 && map.number < 0) { map.number = map.ref; map.ref = -1; }
    const get = (r, k) => {
      const v = map[k] >= 0 && r[map[k]] != null ? String(r[map[k]]).replace(/\s+/g, ' ').trim() : '';
      return /^[-–—.\s]*$|^n\/?a$/i.test(v) ? '' : v; // "-" and "N/A" are blank
    };
    let category = '';
    for (const r of sh.rows.slice(h + 1)) {
      const name = get(r, 'name');
      // Merged category cells are filled in only on their first row.
      category = get(r, 'category') || category;
      if (!name || /^any other\b|insert below/i.test(name)) continue;
      if (!appliesTo(get(r, 'applies'), shipType) || (category === 'LNG' && shipType === 'gas')) { other++; continue; }
      const ref = get(r, 'ref');
      let extId = `cert:${norm(ref)}|${norm(name)}`;
      while (seen.has(extId)) extId += '+';
      seen.add(extId);
      const date = (k) => { const v = get(r, k); return v ? parseDate(v, dayFirst) : null; };
      let expiry = date('expiry');
      const issued = date('issued');
      // A 2-digit year typed in Excel (13/07/31) is read as 1931.
      if (expiry && expiry < '1950' && expiry.slice(0, 4) >= '1930') {
        const later = `${+expiry.slice(0, 4) + 100}${expiry.slice(4)}`;
        if (!issued || later > issued) expiry = later;
      }
      certs.push({
        name, ref, number: get(r, 'number'), category, term: get(r, 'term'),
        issued, expiry, survey: date('survey'),
        office: get(r, 'office'), remarks: get(r, 'remarks'), extId,
      });
    }
  }
  return { certs, other };
}

// The next thing due: the survey/endorsement or the expiry, whichever comes first.
// { kind: 'survey' | 'expiry', date, days } or null.
export function nextDue(c, today) {
  const list = [];
  if (isDate(c.survey) && (!isDate(c.expiry) || c.survey <= c.expiry)) list.push({ kind: 'survey', date: c.survey });
  if (isDate(c.expiry)) list.push({ kind: 'expiry', date: c.expiry });
  list.sort((a, b) => a.date.localeCompare(b.date));
  return list[0] ? { ...list[0], days: diffDays(today, list[0].date) } : null;
}

// 'expired', 'overdue' (survey date passed), 'due' (within `notice` days), 'soon' (within
// 90 days), 'valid', 'perm' (permanent, no date) or 'none' (no dates yet).
export function certStatus(c, today, notice = 30) {
  if (isDate(c.expiry) && c.expiry < today) return 'expired';
  const n = nextDue(c, today);
  if (!n) return parseTerm(c.term)?.perm ? 'perm' : 'none';
  if (n.days < 0) return 'overdue';
  if (n.days <= notice) return 'due';
  if (n.days <= 90) return 'soon';
  return 'valid';
}
