import test from 'node:test';
import assert from 'node:assert/strict';
import { readCerts, parseTerm, expiryFromTerm, certStatus, appliesTo } from '../js/certs.js';
import { Store } from '../js/store.js';

const sheet = { name: 'File 1', rows: [
  ['Vessel Name', '', '', '', '', 'Vessel Type'],
  ['AD04 File No. 1', 'Certificate Number', 'Ref Doc', 'Category ', 'Applicability -Vessel Type', 'LIST OF CERTIFICATE / SURVEY', 'Type of Certificate', 'Certificate Term', 'Certficate No.', 'Date of Issue', 'Date of Expiry', 'Office Remarks', 'Vessel Remarks'],
  ['1', '4.4a', '2.12.00', 'SOLAS', 'All Vessels', 'Cargo Ship Safety Equipment', 'ERP', '5-yr', 'SE-123', '46000', '47826', '', ''],
  ['1', '4.11', '', '', 'Oil/Chem Tankers', 'Certificate of Fitness - Chemicals', 'ERP', '5-yr'],
  ['1', '4.12', '', '', 'Gas Carriers', 'Certificate of Fitness - Liquified Gases', 'ERP', '5-yr', '', '', '', 'IGC Code'],
  ['1', '', '', '', '', 'Any other VESSEL SPECIFIC Certificates insert below here'],
] };

test('reads the AD-04 layout, leaving out other ship types', () => {
  const { certs, other } = readCerts([sheet]);
  assert.equal(other, 1);
  assert.deepEqual(certs.map((c) => c.name), ['Cargo Ship Safety Equipment', 'Certificate of Fitness - Liquified Gases']);
  assert.equal(certs[0].number, 'SE-123');
  assert.equal(certs[0].ref, '4.4a');
  assert.equal(certs[0].issued, '2025-12-09');
  assert.equal(certs[0].expiry, '2030-12-09');
  assert.equal(certs[1].category, 'SOLAS'); // merged cell carried down
  assert.equal(certs[1].office, 'IGC Code');
});

test('terms and status', () => {
  assert.deepEqual(parseTerm('2.5-yr'), { months: 30 });
  const two = readCerts([{ name: 'x', rows: [sheet.rows[1], ['1', '5.1', '', 'X', 'All Vessels', 'Fixed CO2 weight', '', '10-yr', 'Y', '2021-07-14', '1931-07-13']] }]).certs[0];
  assert.equal(two.expiry, '2031-07-13'); // 2-digit year read by Excel as 19xx
  assert.deepEqual(parseTerm('Full Tem'), { perm: true });
  assert.equal(expiryFromTerm('2026-12-11', '5-yr'), '2031-12-10');
  assert.equal(certStatus({ expiry: '2026-12-01' }, '2026-12-11'), 'expired');
  assert.equal(certStatus({ expiry: '2027-01-01' }, '2026-12-11'), 'due');
  assert.equal(certStatus({ term: 'Permanent' }, '2026-12-11'), 'perm');
  assert.equal(appliesTo('LNG'), false);
  assert.equal(appliesTo('Oil Tanker; Chemical Tanker; Gas Tanker'), true);
});

test('import makes renewal to-dos and never wipes dates', () => {
  const mem = {};
  const s = new Store({ getItem: (k) => mem[k] ?? null, setItem: (k, v) => { mem[k] = v; }, removeItem: (k) => { delete mem[k]; } }, () => new Date(2026, 11, 11));
  const { certs } = readCerts([sheet]);
  let r = s.importCerts(certs);
  assert.equal(r.added, 2);
  const c = s.data.certificates.find((x) => x.ref === '4.12');
  s.updateCert(c.id, { expiry: '2027-01-05' });
  const t = s.task(s.cert(c.id).todoIds.expiry);
  assert.equal(t.title, 'Renew Certificate of Fitness - Liquified Gases');
  assert.equal(t.deadline, '2027-01-05');
  assert.equal(t.when, '2026-12-11');
  // A date months away makes no to-do yet: it comes 30 days before.
  s.updateCert(c.id, { survey: '2027-06-01' });
  assert.equal(s.cert(c.id).todoIds.survey, undefined);
  r = s.importCerts(readCerts([sheet]).certs);
  assert.equal(r.updated + r.added, 0);
  assert.equal(s.cert(c.id).expiry, '2027-01-05');
  s.deleteCert(c.id);
  assert.equal(s.task(t.id).trashed, true);
});
