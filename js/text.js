// Words that are always written a set way, e.g. "bwrb" -> "BWRB".
// Matching ignores case and only touches whole words, so "dlbs" or "grbx" are left alone.

export const DEFAULT_CAPS = ['BWRB', 'GRB', 'DLB'];

// What the short forms stand for (keyed by lower case), so Quick Find matches either.
export const DEFAULT_MEANINGS = {
  bwrb: 'Ballast Water Record Book',
  grb: 'Garbage Record Book',
  dlb: 'Deck Log Book',
};

// "garbage" -> also look for "grb"; "dlb entry" -> also "deck log book entry".
export function expandQuery(q, meanings) {
  const out = new Set([q]);
  for (const [abbr, meaning] of Object.entries(meanings || {})) {
    const m = meaning.toLowerCase();
    if (!m) continue;
    if (new RegExp(`(^|[^\\p{L}\\p{N}])${abbr.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}($|[^\\p{L}\\p{N}])`, 'u').test(q)) {
      out.add(q.replace(new RegExp(abbr.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'g'), m));
    }
    if (q.length >= 3 && (m.includes(q) || q.includes(m))) {
      out.add(q.includes(m) ? q.replace(m, abbr) : abbr);
    }
  }
  return [...out];
}

const NOT_WORD = '[^\\p{L}\\p{N}_]';
const escapeRx = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

function pattern(words, live) {
  const alt = words.filter(Boolean).map(escapeRx).sort((a, b) => b.length - a.length).join('|');
  if (!alt) return null;
  // While typing (live), only fix a word once something follows it, so a longer word can still be typed.
  return new RegExp(`(^|${NOT_WORD})(${alt})(?=${NOT_WORD}${live ? '' : '|$'})`, 'giu');
}

export function fixCaps(text, words, { live = false } = {}) {
  if (!text || !words || !words.length) return text;
  const rx = pattern(words, live);
  if (!rx) return text;
  const want = new Map(words.map((w) => [w.toLowerCase(), w]));
  return text.replace(rx, (_, pre, w) => pre + (want.get(w.toLowerCase()) || w));
}

// ---- One sentence, several jobs ----
// "need to complete cargo plan and bwrb" -> ["Complete cargo plan", "Complete bwrb"]

const FILLER = /^(?:(?:i|we)\s+)?(?:also\s+)?(?:need to|needs to|have to|has to|got to|gotta|must|should|to)\s+/i;
const LEADING_AND = /^(?:also|and)\s+/i;

// Common job verbs. When the first job starts with one and a later job doesn't
// ("complete cargo plan and BWRB"), the later job borrows it.
const VERBS = new Set(`complete finish do check update prepare prep send submit call email mail phone text buy order
sign review print fill make write book pay renew clean fix get collect test inspect read take file plan
arrange organise organize schedule confirm cancel attend visit return pick drop bring pack ask tell remind
report log record enter upload download scan copy close open start finish sort tidy wash cook study learn
practise practice train meet see watch fetch deliver issue request apply verify calibrate service repair
replace change install measure sound calculate draft approve brief discuss`.split(/\s+/));

const firstWord = (s) => (s.match(/^[\p{L}\p{N}'-]+/u) || [''])[0].toLowerCase();
const capFirst = (s) => s.charAt(0).toUpperCase() + s.slice(1);

export function cleanJob(s) {
  return capFirst(s.trim().replace(FILLER, '').replace(LEADING_AND, '').replace(/[.,;]+$/, '').trim());
}

export function splitJobs(title) {
  const parts = title
    .split(/\s*(?:,|;|&|\+|\band then\b|\band also\b|\band\b|\bthen\b)\s*/i)
    .map((p) => p.trim().replace(FILLER, '').replace(LEADING_AND, '').trim())
    .filter(Boolean);
  if (parts.length < 2) return [cleanJob(title)].filter(Boolean);
  const verb = VERBS.has(firstWord(parts[0])) ? parts[0].match(/^\S+/)[0].toLowerCase() : null;
  return parts.map((p, i) => (i > 0 && verb && !VERBS.has(firstWord(p)) ? `${verb} ${p}` : p)).map(cleanJob);
}

export function cleanWord(w) {
  return String(w || '').trim().replace(/\s+/g, ' ');
}
