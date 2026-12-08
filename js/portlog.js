// Port log helpers: labels, search and spreadsheet (CSV) export.

export const MANIFOLD_CHOICES = ['L1', 'L1A', 'L2', 'L2A', 'L3', 'V1', 'V2'];
export const OPERATIONS = { load: 'Loading', discharge: 'Discharging' };
export const SIDES = { port: 'Port side', stbd: 'Starboard side' };
export const CARGO_TEMPS = { cryogenic: 'Cryogenic', heated: 'Heated', ambient: 'Neither' };

const yesNo = (v) => (v === true ? 'Yes' : v === false ? 'No' : '');

export const LOG_COLUMNS = [
  ['Date', (e) => e.date || ''],
  ['Port', (e) => e.port],
  ['Terminal / berth', (e) => e.terminal],
  ['Operation', (e) => OPERATIONS[e.operation] || ''],
  ['Cargo', (e) => e.cargo],
  ['Manifold connection', (e) => e.manifoldConnection],
  ['Side alongside', (e) => SIDES[e.side] || ''],
  ['Manifolds in use', (e) => e.manifolds.join(' ')],
  ['Average rate', (e) => (e.rate ? `${e.rate} ${e.rateUnit}` : '')],
  ['Pumps used', (e) => e.pumps],
  ['Booster pumps required', (e) => yesNo(e.booster)],
  ['Cargo heater required', (e) => yesNo(e.heater)],
  ['Cryogenic / heated', (e) => CARGO_TEMPS[e.cargoTemp] || ''],
  ['Water density, pre-arrival', (e) => e.densityExpected],
  ['Water density, observed', (e) => e.densityObserved],
  ['Notes', (e) => e.notes],
];

const cell = (v) => {
  const s = String(v ?? '');
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

export function logCSV(entries) {
  const rows = [LOG_COLUMNS.map(([h]) => h), ...entries.map((e) => LOG_COLUMNS.map(([, f]) => f(e)))];
  // The byte-order mark makes Excel and Numbers read the file as UTF-8 (for "m³").
  return '﻿' + rows.map((r) => r.map(cell).join(',')).join('\r\n') + '\r\n';
}

export function sortedLog(log) {
  return log.slice().sort((a, b) => (b.date || '').localeCompare(a.date || '') || (b.createdAt || 0) - (a.createdAt || 0));
}

export function searchLog(log, qs) {
  const text = (e) => [e.port, e.terminal, e.cargo, e.manifoldConnection, e.pumps, e.notes, e.manifolds.join(' ')].join(' ').toLowerCase();
  return sortedLog(log).filter((e) => qs.some((q) => text(e).includes(q)));
}

export function isEmptyEntry(e) {
  return !e.port.trim() && !e.notes.trim() && !e.cargo.trim() && !e.manifoldConnection.trim() && !e.terminal.trim()
    && !e.manifolds.length && !e.rate && !e.pumps.trim() && !e.densityExpected && !e.densityObserved;
}
