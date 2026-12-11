// Reads the first sheet of an Excel .xlsx file into rows of text, on the phone.
// An .xlsx file is a zip of XML files; the browser's DecompressionStream unzips it.
// Dates come out as Excel day numbers (importer.js turns them into dates).

const dec = new TextDecoder();

async function inflate(bytes) {
  const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

// name -> async () => text
function unzip(buf) {
  const b = new Uint8Array(buf);
  const v = new DataView(b.buffer, b.byteOffset, b.byteLength);
  let end = -1;
  for (let i = b.length - 22; i >= Math.max(0, b.length - 66000); i--) {
    if (v.getUint32(i, true) === 0x06054b50) { end = i; break; }
  }
  if (end < 0) throw new Error('not a zip file');
  const count = v.getUint16(end + 10, true);
  let p = v.getUint32(end + 16, true);
  const files = {};
  for (let n = 0; n < count; n++) {
    if (v.getUint32(p, true) !== 0x02014b50) break;
    const method = v.getUint16(p + 10, true);
    const size = v.getUint32(p + 20, true);
    const nameLen = v.getUint16(p + 28, true);
    const extraLen = v.getUint16(p + 30, true);
    const commentLen = v.getUint16(p + 32, true);
    const local = v.getUint32(p + 42, true);
    const name = dec.decode(b.subarray(p + 46, p + 46 + nameLen));
    const start = local + 30 + v.getUint16(local + 26, true) + v.getUint16(local + 28, true);
    const data = b.subarray(start, start + size);
    files[name] = async () => dec.decode(method === 0 ? data : await inflate(data));
    p += 46 + nameLen + extraLen + commentLen;
  }
  return files;
}

const unescape = (s) => s.replace(/&(lt|gt|amp|quot|apos|#\d+|#x[0-9a-f]+);/gi, (m, e) => {
  const named = { lt: '<', gt: '>', amp: '&', quot: '"', apos: "'" }[e.toLowerCase()];
  if (named) return named;
  return String.fromCodePoint(e[1].toLowerCase() === 'x' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10));
});

const attr = (s, name) => {
  const m = s.match(new RegExp(`\\b${name}="([^"]*)"`));
  return m ? unescape(m[1]) : null;
};

// All the text runs in a piece of XML, joined (skipping phonetic guides).
const texts = (xml) => [...xml.replace(/<rPh\b[\s\S]*?<\/rPh>/g, '').matchAll(/<t\b[^>]*>([\s\S]*?)<\/t>/g)].map((m) => unescape(m[1])).join('');

function colIndex(ref) {
  const letters = (ref || '').match(/^[A-Z]+/);
  if (!letters) return -1;
  let n = 0;
  for (const ch of letters[0]) n = n * 26 + ch.charCodeAt(0) - 64;
  return n - 1;
}

export function isXlsx(buf) {
  const b = new Uint8Array(buf);
  return b[0] === 0x50 && b[1] === 0x4b;
}

// Every sheet: [{ name, rows }], in workbook order.
export async function readXlsxSheets(buf) {
  const files = unzip(buf);
  const shared = files['xl/sharedStrings.xml']
    ? [...(await files['xl/sharedStrings.xml']()).matchAll(/<si\b[^>]*>([\s\S]*?)<\/si>/g)].map((m) => texts(m[1]))
    : [];
  let list = [];
  try {
    const wb = await files['xl/workbook.xml']();
    const rels = [...(await files['xl/_rels/workbook.xml.rels']()).matchAll(/<Relationship\b[^>]*>/g)].map((m) => m[0]);
    for (const m of wb.matchAll(/<sheet\b[^>]*>/g)) {
      const rel = rels.find((r) => attr(r, 'Id') === attr(m[0], 'r:id'));
      const target = rel && attr(rel, 'Target');
      if (target) list.push({ name: attr(m[0], 'name') || '', path: target.startsWith('/') ? target.slice(1) : `xl/${target.replace(/^\.\//, '')}` });
    }
  } catch { /* below */ }
  list = list.filter((x) => files[x.path]);
  if (!list.length) list = Object.keys(files).filter((f) => /^xl\/worksheets\/[^/]+\.xml$/.test(f)).sort().map((path) => ({ name: '', path }));
  if (!list.length) throw new Error('no sheet');
  const out = [];
  for (const x of list) out.push({ name: x.name, rows: sheetRows(await files[x.path](), shared) });
  return out;
}

export async function readXlsx(buf) {
  return (await readXlsxSheets(buf))[0].rows;
}

function sheetRows(xml, shared) {
  const rows = [];
  for (const rm of xml.matchAll(/<row\b[^>]*?(?:\/>|>([\s\S]*?)<\/row>)/g)) {
    const row = [];
    for (const cm of (rm[1] || '').matchAll(/<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) {
      let i = colIndex(attr(cm[1], 'r'));
      if (i < 0) i = row.length;
      const t = attr(cm[1], 't');
      const inner = cm[2] || '';
      const vm = inner.match(/<v\b[^>]*>([\s\S]*?)<\/v>/);
      const v = vm ? unescape(vm[1]) : '';
      let val;
      if (t === 's') val = shared[+v] ?? '';
      else if (t === 'inlineStr') val = texts(inner);
      else if (t === 'b') val = v === '1' ? 'TRUE' : 'FALSE';
      else val = v;
      while (row.length < i) row.push('');
      row[i] = String(val).trim();
    }
    rows.push(row);
  }
  return rows.filter((r) => r.some((x) => x));
}
