import { test } from 'node:test';
import assert from 'node:assert/strict';
import { docTypeOf, groupPages } from '../js/sof.js';

test('a cargo document page is known by its heading', () => {
  assert.equal(docTypeOf('ORIGINAL\nBILL OF LADING\nShipper: ...\nNotify party'), 'bl');
  assert.equal(docTypeOf('SGS\nCERTIFICATE OF QUALITY\nProduct: Propane'), 'quality');
  assert.equal(docTypeOf('Certificate of Quantity\nVessel: ...'), 'quantity');
  assert.equal(docTypeOf("MATE'S RECEIPT\nReceived on board"), 'mates');
  assert.equal(docTypeOf('NOTICE OF READINESS\nPlease be advised'), 'nor');
  assert.equal(docTypeOf('ULLAGE REPORT\nTank 1P'), 'ullage');
  assert.equal(docTypeOf('CARGO MANIFEST\nPort of loading'), 'manifest');
  assert.equal(docTypeOf('Receipt of documents\nThe following documents: Bill of Lading, Manifest'), 'receipt');
  assert.equal(docTypeOf('Tank 1P  12.3 m3\nTank 2S 11.0 m3'), null);
});

test('pages are put together into documents', () => {
  const docs = groupPages([
    { photo: 'a', type: 'bl' }, { photo: 'b', type: null }, { photo: 'c', type: 'bl' },
    { photo: 'd', type: 'quality' }, { photo: 'e', type: null }, { photo: 'f', type: 'bl', newDoc: true },
  ]);
  assert.deepEqual(docs, [
    { type: 'bl', photos: ['a', 'b', 'c'] }, { type: 'quality', photos: ['d', 'e'] }, { type: 'bl', photos: ['f'] },
  ]);
  assert.deepEqual(groupPages([{ photo: 'x', type: null }]), [{ type: 'other', photos: ['x'] }]);
});
