// Port log helpers: labels, search and spreadsheet (CSV) export.

export const MANIFOLD_CHOICES = ['L1', 'L1A', 'L2', 'L2A', 'L3', 'V1', 'V2'];
export const OPERATIONS = { load: 'Loading', discharge: 'Discharging' };
export const SIDES = { port: 'Port side', stbd: 'Starboard side' };
export const CARGO_TEMPS = { cryogenic: 'Cryogenic', heated: 'Heated', ambient: 'Neither' };

const yesNo = (v) => (v === true ? 'Yes' : v === false ? 'No' : '');

export const LOG_COLUMNS = [
  ['Port', (e) => e.port],
  ['Arrival', (e) => [e.arrival, e.arrivalTime].filter(Boolean).join(' ')],
  ['Departure', (e) => [e.departure, e.departureTime].filter(Boolean).join(' ')],
  ['Terminal / berth', (e) => e.terminal],
  ['Operation', (e) => OPERATIONS[e.operation] || ''],
  ['Cargo', (e) => e.cargo],
  ['Cargo quantity', (e) => (e.cargoQty ? `${e.cargoQty} ${e.cargoUnit || ''}`.trim() : '')],
  ['Arrival draft fwd / aft', (e) => [e.draftArrFwd, e.draftArrAft].some(Boolean) ? `${e.draftArrFwd || '-'} / ${e.draftArrAft || '-'}` : ''],
  ['Departure draft fwd / aft', (e) => [e.draftDepFwd, e.draftDepAft].some(Boolean) ? `${e.draftDepFwd || '-'} / ${e.draftDepAft || '-'}` : ''],
  ['Letters of Protest', (e) => (e.docs || []).filter((x) => x.type === 'lop').map((x) => x.subject || 'LOP').join('; ')],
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

export const callDate = (e) => e.arrival || e.departure || '';

// Newest port call first.
export function sortedLog(log) {
  return log.slice().sort((a, b) => callDate(b).localeCompare(callDate(a)) || (b.createdAt || 0) - (a.createdAt || 0));
}

// Time alongside: "2 days 6 h" when both times are known, else "3 days".
export function stayLabel(e) {
  if (!e.arrival || !e.departure) return '';
  const at = (d, t) => new Date(`${d}T${t || '00:00'}`).getTime();
  if (e.arrivalTime && e.departureTime) {
    const h = Math.round((at(e.departure, e.departureTime) - at(e.arrival, e.arrivalTime)) / 3600000);
    if (h < 0) return '';
    const d = Math.floor(h / 24);
    return d ? `${d} day${d > 1 ? 's' : ''}${h % 24 ? ` ${h % 24} h` : ''}` : `${h} h`;
  }
  const days = Math.round((at(e.departure) - at(e.arrival)) / 86400000);
  return days < 0 ? '' : days === 0 ? 'Same day' : `${days} day${days > 1 ? 's' : ''}`;
}

// 'now' (arrived, not yet sailed), 'next' (arrival still to come), 'past', or 'undated'.
export function callState(e, today) {
  if (!callDate(e)) return 'undated';
  if (e.arrival && e.arrival > today) return 'next';
  if (e.departure && e.departure < today) return 'past';
  if (!e.arrival) return e.departure >= today ? 'next' : 'past';
  return 'now';
}

export function searchLog(log, qs) {
  const text = (e) => [e.port, e.terminal, e.cargo, e.manifoldConnection, e.pumps, e.notes, e.manifolds.join(' ')].join(' ').toLowerCase();
  return sortedLog(log).filter((e) => qs.some((q) => text(e).includes(q)));
}

export function isEmptyEntry(e) {
  return !e.port.trim() && !e.notes.trim() && !e.cargo.trim() && !e.manifoldConnection.trim() && !e.terminal.trim()
    && !e.manifolds.length && !(e.photos || []).length && !(e.sof || []).length && !(e.docs || []).length && !e.cargoQty && !e.draftArrFwd && !e.draftDepFwd && !e.rate && !e.pumps.trim() && !e.densityExpected && !e.densityObserved;
}
