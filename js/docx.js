// Making the weekly work done report as a Word (.docx) file, on the phone.
//
// A .docx is a zip of XML files. The report's look comes from the ship's own report
// (chosen once in the app): its header with the logo, its styles and its page. Only the
// week in the header and the body change. Without one, a plain report in the same
// layout is made.

const enc = new TextEncoder();
const dec = new TextDecoder();

// ---- zip ----

const CRC = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; }
  return t;
})();
function crc32(b) {
  let c = 0xffffffff;
  for (let i = 0; i < b.length; i++) c = CRC[(c ^ b[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

async function pipe(bytes, stream) {
  const s = new Blob([bytes]).stream().pipeThrough(stream);
  return new Uint8Array(await new Response(s).arrayBuffer());
}

// name -> Uint8Array
export async function unzip(buf) {
  const b = new Uint8Array(buf);
  const v = new DataView(b.buffer, b.byteOffset, b.byteLength);
  let end = -1;
  for (let i = b.length - 22; i >= Math.max(0, b.length - 65557); i--) if (v.getUint32(i, true) === 0x06054b50) { end = i; break; }
  if (end < 0) throw new Error('not a zip');
  const count = v.getUint16(end + 10, true);
  let p = v.getUint32(end + 16, true);
  const files = new Map();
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
    if (!name.endsWith('/')) files.set(name, method === 0 ? data.slice() : await pipe(data, new DecompressionStream('deflate-raw')));
    p += 46 + nameLen + extraLen + commentLen;
  }
  return files;
}

// Map name -> Uint8Array | string  ->  Uint8Array of the zip. XML is compressed when the
// phone can; pictures (already compressed) are stored.
export async function zip(files) {
  const parts = [];
  const central = [];
  let offset = 0;
  const canDeflate = typeof CompressionStream !== 'undefined';
  for (const [name, raw] of files) {
    const data = typeof raw === 'string' ? enc.encode(raw) : raw;
    const nameB = enc.encode(name);
    const crc = crc32(data);
    let body = data;
    let method = 0;
    if (canDeflate && /\.(xml|rels)$/i.test(name) && data.length > 200) {
      const z = await pipe(data, new CompressionStream('deflate-raw'));
      if (z.length < data.length) { body = z; method = 8; }
    }
    const h = new DataView(new ArrayBuffer(30));
    h.setUint32(0, 0x04034b50, true); h.setUint16(4, 20, true); h.setUint16(6, 0x0800, true); h.setUint16(8, method, true);
    h.setUint16(10, 0, true); h.setUint16(12, 0x21, true); h.setUint32(14, crc, true);
    h.setUint32(18, body.length, true); h.setUint32(22, data.length, true); h.setUint16(26, nameB.length, true); h.setUint16(28, 0, true);
    parts.push(new Uint8Array(h.buffer), nameB, body);
    const c = new DataView(new ArrayBuffer(46));
    c.setUint32(0, 0x02014b50, true); c.setUint16(4, 20, true); c.setUint16(6, 20, true); c.setUint16(8, 0x0800, true); c.setUint16(10, method, true);
    c.setUint16(12, 0, true); c.setUint16(14, 0x21, true); c.setUint32(16, crc, true); c.setUint32(20, body.length, true); c.setUint32(24, data.length, true);
    c.setUint16(28, nameB.length, true); c.setUint32(42, offset, true);
    central.push(new Uint8Array(c.buffer), nameB);
    offset += 30 + nameB.length + body.length;
  }
  const cdSize = central.reduce((s, x) => s + x.length, 0);
  const e = new DataView(new ArrayBuffer(22));
  e.setUint32(0, 0x06054b50, true); e.setUint16(8, files.size, true); e.setUint16(10, files.size, true);
  e.setUint32(12, cdSize, true); e.setUint32(16, offset, true);
  const all = [...parts, ...central, new Uint8Array(e.buffer)];
  const out = new Uint8Array(all.reduce((s, x) => s + x.length, 0));
  let at = 0;
  for (const x of all) { out.set(x, at); at += x.length; }
  return out;
}

// ---- the ship's report as the format ----

const textOf = (xml) => xml.replace(/<w:tab\/>|<\/w:p>/g, ' ').replace(/<[^>]+>/g, '').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>');
const isImageRel = (rel) => /relationships\/image"/.test(rel);

// From a report file: the same file without the body (its pages of photos), to keep on
// the phone as the format. Returns { bytes, ship } or throws if it is not a Word file.
export async function makeTemplate(buf) {
  const files = await unzip(buf);
  const doc = files.get('word/document.xml');
  if (!doc) throw new Error('not a Word file');
  let xml = dec.decode(doc);
  const bodyAt = xml.indexOf('<w:body>');
  const sect = xml.lastIndexOf('<w:sectPr');
  if (bodyAt < 0 || sect < 0) throw new Error('not a Word file');
  const body = xml.slice(bodyAt + 8, sect);
  // The bullet (➢) of its lists, to use for ours.
  const bullet = (body.match(/<w:pStyle w:val="ListParagraph"\/>\s*<w:numPr>\s*<w:ilvl w:val="0"\/>\s*<w:numId w:val="(\d+)"\/>/) || [])[1] || '';
  xml = `${xml.slice(0, bodyAt + 8)}<!--BODY-->${xml.slice(sect)}`;
  files.set('word/document.xml', enc.encode(xml));
  // Drop the pictures of the old body.
  const relsName = 'word/_rels/document.xml.rels';
  let rels = dec.decode(files.get(relsName));
  const keepMedia = new Set();
  for (const [name, data] of files) {
    if (name !== relsName && name.endsWith('.rels')) for (const m of dec.decode(data).matchAll(/Target="([^"]+)"/g)) keepMedia.add(m[1].replace(/^\.\.\//, '').replace(/^media\//, 'media/'));
  }
  const dropped = [];
  rels = rels.replace(/<Relationship [^>]*\/>/g, (r) => {
    if (!isImageRel(r) && !/relationships\/hyperlink"/.test(r)) return r;
    const t = (r.match(/Target="([^"]+)"/) || [])[1] || '';
    if (isImageRel(r)) dropped.push(`word/${t}`);
    return '';
  });
  files.set(relsName, enc.encode(rels));
  for (const name of dropped) if (!keepMedia.has(name.replace(/^word\//, ''))) files.delete(name);
  files.set('todo2026-template.json', JSON.stringify({ bullet }));
  // The ship's name, from the header ("LPG/c HOURAI MARU").
  const headerText = [...files].filter(([n]) => /^word\/header\d*\.xml$/.test(n)).map(([, d]) => textOf(dec.decode(d))).join(' ');
  const ship = (headerText.match(/\b((?:LPG|LNG|M\.?T|M\.?V|LPG\/C|LNG\/C)[\s/]*c?\.?\s+[A-Z][A-Z0-9 .-]+?)(?=\s+Week|\s*$|\s{2})/i) || [])[1] || '';
  return { bytes: await zip(files), ship: ship.trim() };
}

// ---- writing the report ----

const esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const NS = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture"';

const rPr = ({ b, u, sz = 28, sup } = {}) => `<w:rPr><w:rFonts w:cstheme="minorHAnsi"/>${b ? '<w:b/>' : ''}<w:sz w:val="${sz}"/><w:szCs w:val="${sz}"/>${u ? '<w:u w:val="single"/>' : ''}${sup ? '<w:vertAlign w:val="superscript"/>' : ''}</w:rPr>`;
const run = (text, f) => `<w:r>${rPr(f)}<w:t xml:space="preserve">${esc(text)}</w:t></w:r>`;
const para = (runs, { center, after = 0, keep } = {}) => `<w:p><w:pPr>${keep ? '<w:keepNext/>' : ''}<w:spacing w:after="${after}" w:line="259" w:lineRule="auto"/>${center ? '<w:jc w:val="center"/>' : ''}</w:pPr>${runs}</w:p>`;
const blank = () => para('');
const bulletP = (text, bullet, { b, center } = {}) => `<w:p><w:pPr><w:pStyle w:val="ListParagraph"/><w:numPr><w:ilvl w:val="0"/><w:numId w:val="${bullet}"/></w:numPr><w:spacing w:after="0" w:line="259" w:lineRule="auto"/>${center ? '<w:jc w:val="center"/>' : ''}</w:pPr>${run(text, { b })}</w:p>`;

const W1 = 5197;
const W2 = 5561;
// The size of each photo in the report (EMU), as in the ship's report.
export const PHOTO_CX = 3200400;
export const PHOTO_CY = 2750000;
const SHADE = '<w:shd w:val="clear" w:color="auto" w:fill="D0CECE"/>';

function picture(rid, n) {
  return `<w:r><w:rPr><w:noProof/></w:rPr><w:drawing><wp:inline distT="0" distB="0" distL="0" distR="0"><wp:extent cx="${PHOTO_CX}" cy="${PHOTO_CY}"/><wp:effectExtent l="0" t="0" r="0" b="0"/><wp:docPr id="${n}" name="Picture ${n}"/><wp:cNvGraphicFramePr><a:graphicFrameLocks xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" noChangeAspect="1"/></wp:cNvGraphicFramePr><a:graphic xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:pic xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:nvPicPr><pic:cNvPr id="${n}" name="photo${n}.jpeg"/><pic:cNvPicPr/></pic:nvPicPr><pic:blipFill><a:blip r:embed="${rid}"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill><pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="${PHOTO_CX}" cy="${PHOTO_CY}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr></pic:pic></a:graphicData></a:graphic></wp:inline></w:drawing></w:r>`;
}

const cell = (w, inner, span = 0) => `<w:tc><w:tcPr><w:tcW w:w="${w}" w:type="dxa"/>${span ? `<w:gridSpan w:val="${span}"/>` : ''}${SHADE}<w:vAlign w:val="center"/></w:tcPr>${inner}</w:tc>`;

// One job: its photos two by two, and what was done under them.
function photoTable(rids, caption, bullet, nextId) {
  const b = '<w:top w:val="double" w:sz="4" w:space="0" w:color="auto"/><w:left w:val="double" w:sz="4" w:space="0" w:color="auto"/><w:bottom w:val="double" w:sz="4" w:space="0" w:color="auto"/><w:right w:val="double" w:sz="4" w:space="0" w:color="auto"/><w:insideH w:val="double" w:sz="4" w:space="0" w:color="auto"/><w:insideV w:val="double" w:sz="4" w:space="0" w:color="auto"/>';
  let x = `<w:tbl><w:tblPr><w:tblStyle w:val="TableGrid"/><w:tblW w:w="${W1 + W2}" w:type="dxa"/><w:jc w:val="center"/><w:tblBorders>${b}</w:tblBorders>${SHADE}<w:tblLayout w:type="fixed"/><w:tblLook w:val="04A0" w:firstRow="1" w:lastRow="0" w:firstColumn="1" w:lastColumn="0" w:noHBand="0" w:noVBand="1"/></w:tblPr><w:tblGrid><w:gridCol w:w="${W1}"/><w:gridCol w:w="${W2}"/></w:tblGrid>`;
  for (let i = 0; i < rids.length; i += 2) {
    const pic = (rid) => (rid ? `<w:p><w:pPr><w:spacing w:after="0"/><w:jc w:val="center"/></w:pPr>${picture(rid, nextId())}</w:p>` : '<w:p/>');
    x += `<w:tr><w:trPr><w:cantSplit/><w:trHeight w:val="4400"/><w:jc w:val="center"/></w:trPr>${cell(W1, pic(rids[i]))}${cell(W2, pic(rids[i + 1]))}</w:tr>`;
  }
  const lines = String(caption || '').split(/\n+/).map((s) => s.trim()).filter(Boolean);
  x += `<w:tr><w:trPr><w:cantSplit/><w:trHeight w:val="1117"/><w:jc w:val="center"/></w:trPr>${cell(W1 + W2, lines.map((l) => (bullet ? bulletP(l, bullet, { center: true }) : para(run(l), { center: true }))).join('') || '<w:p/>', 2)}</w:tr></w:tbl>`;
  return x + para('', { after: 240 });
}

// The week in the header: "Week 49  (30th NOV 2026 ~ 06TH DEC 2026)".
function headerWeek(xml, r) {
  return xml.replace(/<w:p[ >](?:(?!<\/w:p>|<w:p[ >]).)*?<\/w:p>/gs, (p) => {
    if (!/\bWeek\b/i.test(textOf(p)) || !/\d/.test(textOf(p))) return p;
    const pPr = (p.match(/<w:pPr>.*?<\/w:pPr>/s) || [''])[0];
    const base = ((p.match(/<w:r[ >](?:(?!<\/w:r>).)*?<w:t[ >]/s) || [''])[0].match(/<w:rPr>.*?<\/w:rPr>/s) || ['<w:rPr/>'])[0].replace(/<w:vertAlign [^>]*\/>/g, '');
    const sup = base.replace('</w:rPr>', '<w:vertAlign w:val="superscript"/></w:rPr>').replace('<w:rPr/>', '<w:rPr><w:vertAlign w:val="superscript"/></w:rPr>');
    const t = (s, pr = base) => `<w:r>${pr}<w:t xml:space="preserve">${esc(s)}</w:t></w:r>`;
    return `${p.match(/^<w:p[^>]*>/)[0]}${pPr}${t(`Week ${r.week}  (${r.from.num}`)}${t(r.from.suf, sup)}${t(` ${r.from.month.slice(0, 3).toUpperCase()} ${r.from.year} ~ ${r.to.num}`)}${t(r.to.suf.toUpperCase(), sup)}${t(` ${r.to.month.slice(0, 3).toUpperCase()} ${r.to.year})`)}</w:p>`;
  });
}

function plainFiles(r) {
  const files = new Map();
  files.set('[Content_Types].xml', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Default Extension="jpeg" ContentType="image/jpeg"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/><Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/><Override PartName="/word/numbering.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.numbering+xml"/><Override PartName="/word/header1.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.header+xml"/></Types>');
  files.set('_rels/.rels', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>');
  files.set('word/_rels/document.xml.rels', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/numbering" Target="numbering.xml"/><Relationship Id="rId3" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/header" Target="header1.xml"/></Relationships>');
  files.set('word/styles.xml', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:styles ${NS}><w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii="Calibri" w:hAnsi="Calibri" w:cs="Calibri"/><w:sz w:val="22"/></w:rPr></w:rPrDefault><w:pPrDefault><w:pPr><w:spacing w:after="160" w:line="259" w:lineRule="auto"/></w:pPr></w:pPrDefault></w:docDefaults><w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/></w:style><w:style w:type="paragraph" w:styleId="ListParagraph"><w:name w:val="List Paragraph"/><w:basedOn w:val="Normal"/><w:pPr><w:ind w:left="720"/><w:contextualSpacing/></w:pPr></w:style><w:style w:type="table" w:styleId="TableGrid"><w:name w:val="Table Grid"/><w:tblPr><w:tblBorders><w:top w:val="single" w:sz="4" w:space="0" w:color="auto"/><w:left w:val="single" w:sz="4" w:space="0" w:color="auto"/><w:bottom w:val="single" w:sz="4" w:space="0" w:color="auto"/><w:right w:val="single" w:sz="4" w:space="0" w:color="auto"/><w:insideH w:val="single" w:sz="4" w:space="0" w:color="auto"/><w:insideV w:val="single" w:sz="4" w:space="0" w:color="auto"/></w:tblBorders></w:tblPr></w:style></w:styles>`);
  files.set('word/numbering.xml', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:numbering ${NS}><w:abstractNum w:abstractNumId="0"><w:multiLevelType w:val="hybridMultilevel"/><w:lvl w:ilvl="0"><w:start w:val="1"/><w:numFmt w:val="bullet"/><w:lvlText w:val="&#xF0D8;"/><w:lvlJc w:val="left"/><w:pPr><w:ind w:left="720" w:hanging="360"/></w:pPr><w:rPr><w:rFonts w:ascii="Wingdings" w:hAnsi="Wingdings" w:hint="default"/></w:rPr></w:lvl></w:abstractNum><w:num w:numId="1"><w:abstractNumId w:val="0"/></w:num></w:numbering>`);
  const h = (text, extra = '') => `<w:p><w:pPr><w:spacing w:after="0"/><w:jc w:val="center"/></w:pPr><w:r><w:rPr><w:b/><w:u w:val="single"/><w:sz w:val="24"/></w:rPr><w:t xml:space="preserve">${esc(text)}</w:t></w:r>${extra}</w:p>`;
  files.set('word/header1.xml', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:hdr ${NS}>${h('DECK WEEKLY WORKDONE REPORT')}${r.ship ? h(r.ship) : ''}${h('Week 1')}</w:hdr>`);
  files.set('word/document.xml', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:document ${NS}><w:body><!--BODY--><w:sectPr><w:headerReference w:type="default" r:id="rId3"/><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1418" w:right="1009" w:bottom="709" w:left="709" w:header="567" w:footer="394" w:gutter="0"/></w:sectPr></w:body></w:document>`);
  files.set('todo2026-template.json', JSON.stringify({ bullet: '1' }));
  return files;
}

// The report. r = {
//   week, from: dayParts, to: dayParts, ship,
//   days: [{ parts: dayParts, lines: [{ text, bold }] }],
//   jobs: [{ text, photos: [Uint8Array jpeg, already PHOTO_CX:PHOTO_CY] }],
// }
// template: the bytes from makeTemplate, or null. Returns the .docx bytes.
export async function buildReport(r, template = null) {
  const files = template ? await unzip(template) : plainFiles(r);
  const meta = JSON.parse(typeof files.get('todo2026-template.json') === 'string' ? files.get('todo2026-template.json') : dec.decode(files.get('todo2026-template.json') || enc.encode('{}')));
  files.delete('todo2026-template.json');
  const bullet = meta.bullet || '';
  const str = (name) => { const v = files.get(name); return typeof v === 'string' ? v : dec.decode(v); };

  let body = para(run('Work Done / Activity Carried Out:', { b: true, sz: 32 }), { center: true }) + blank();
  for (const d of r.days) {
    if (!d.lines.length) continue;
    body += para(run(d.parts.num, { b: true, u: true, sz: 32 }) + run(d.parts.suf, { b: true, u: true, sz: 32, sup: true }) + run(` ${d.parts.month} ${d.parts.year}`, { b: true, u: true, sz: 32 }), { keep: true }) + para('', { keep: true });
    body += d.lines.map((l) => (bullet ? bulletP(l.text, bullet, { b: l.bold }) : para(run(`➢ ${l.text}`, { b: l.bold })))).join('') + blank();
  }
  // The photos, from a new page.
  let rels = str('word/_rels/document.xml.rels');
  let pic = 0;
  let docId = 5000;
  const jobs = r.jobs.filter((j) => j.photos.length);
  if (jobs.length) body += '<w:p><w:r><w:br w:type="page"/></w:r></w:p>';
  for (const j of jobs) {
    const rids = j.photos.map((bytes) => {
      pic += 1;
      const rid = `rIdWd${pic}`;
      files.set(`word/media/wd${pic}.jpeg`, bytes);
      rels = rels.replace('</Relationships>', `<Relationship Id="${rid}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="media/wd${pic}.jpeg"/></Relationships>`);
      return rid;
    });
    body += photoTable(rids, j.text, bullet, () => { docId += 1; return docId; });
  }
  files.set('word/_rels/document.xml.rels', rels);

  // The document needs the picture namespaces on its root.
  let doc = str('word/document.xml').replace('<!--BODY-->', body);
  const root = doc.match(/<w:document[^>]*>/)[0];
  let fixed = root;
  for (const [p, uri] of [['wp', 'http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing'], ['a', 'http://schemas.openxmlformats.org/drawingml/2006/main'], ['pic', 'http://schemas.openxmlformats.org/drawingml/2006/picture'], ['r', 'http://schemas.openxmlformats.org/officeDocument/2006/relationships']]) {
    if (!fixed.includes(`xmlns:${p}=`)) fixed = fixed.replace('<w:document', `<w:document xmlns:${p}="${uri}"`);
  }
  doc = doc.replace(root, fixed);
  files.set('word/document.xml', doc);

  let ct = str('[Content_Types].xml');
  if (!/Extension="jpeg"/i.test(ct)) ct = ct.replace('<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">', '$&<Default Extension="jpeg" ContentType="image/jpeg"/>');
  files.set('[Content_Types].xml', ct);

  for (const [name] of files) if (/^word\/header\d*\.xml$/.test(name)) files.set(name, headerWeek(str(name), r));
  return zip(files);
}
