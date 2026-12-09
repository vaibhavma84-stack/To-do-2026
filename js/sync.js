// Keeping two phones the same: each phone notes when each thing was last changed or
// deleted (data.sync), and a file from the other phone is merged in: new things are
// added, where the same thing was changed on both phones the newer change is kept, and
// what was deleted on one phone is deleted on the other.
//
// data.sync = { stamps: { key: time }, gone: { key: time } } with keys like
// 'tasks:<id>', 'crewDays:<who>:<day>', 'settings:permitStart'.

export const SYNC_ARRAYS = ['tasks', 'projects', 'areas', 'tags', 'templates', 'portLog', 'work', 'crew', 'permits'];
// The settings that belong to the ship's work, not to one phone.
export const SYNC_SETTINGS = ['permitStart', 'capsWords', 'capsMeanings', 'portChecklists'];
const KEEP_GONE = 400 * 86400000; // deletions are remembered for about a year

// Checklists are the same checklist on both phones by their name (the built-in ones are
// made on each phone with their own ids).
const idOf = (x, k) => {
  if (!x || typeof x !== 'object') return x;
  if (k === 'templates') return x.key ? `key-${x.key}` : `name-${String(x.title || '').trim().toLowerCase()}`;
  return x.id;
};

// Every thing in the data, as key -> its JSON.
export function itemsOf(data) {
  const out = new Map();
  for (const k of SYNC_ARRAYS) {
    for (const x of data[k] || []) {
      const id = idOf(x, k);
      if (id != null && id !== '') out.set(`${k}:${id}`, JSON.stringify(x));
    }
  }
  for (const [who, days] of Object.entries(data.crewDays || {})) {
    for (const [day, v] of Object.entries(days || {})) out.set(`crewDays:${who}:${day}`, JSON.stringify(v));
  }
  for (const k of SYNC_SETTINGS) {
    if (data.settings?.[k] !== undefined) out.set(`settings:${k}`, JSON.stringify(data.settings[k]));
  }
  return out;
}

// After a change: stamp what is new or changed since `before` (the items at the last
// save) and note what went. Returns the items now.
export function track(data, before, now = Date.now()) {
  const items = itemsOf(data);
  if (!before) return items;
  const sync = (data.sync ||= { stamps: {}, gone: {} });
  sync.stamps ||= {};
  sync.gone ||= {};
  for (const [key, json] of items) {
    if (before.get(key) !== json) { sync.stamps[key] = now; delete sync.gone[key]; }
  }
  for (const key of before.keys()) {
    if (!items.has(key)) { sync.gone[key] = now; delete sync.stamps[key]; }
  }
  for (const [key, t] of Object.entries(sync.gone)) if (now - t > KEEP_GONE) delete sync.gone[key];
  return items;
}

// Merges the other phone's data into this phone's. Settings that belong to one phone
// (theme, backup dates...) stay as they are here. Returns { data, added, changed, removed }.
export function mergeData(local, remote) {
  const ls = { stamps: {}, gone: {}, ...(local.sync || {}) };
  const rs = { stamps: {}, gone: {}, ...(remote.sync || {}) };
  const li = itemsOf(local);
  const ri = itemsOf(remote);
  const stamp = (s, key) => s.stamps[key] || 0;
  const out = JSON.parse(JSON.stringify(local));
  const stamps = { ...ls.stamps };
  const gone = { ...ls.gone };
  for (const [k, t] of Object.entries(rs.gone)) gone[k] = Math.max(gone[k] || 0, t);
  let added = 0;
  let changed = 0;
  let removed = 0;

  // What to do with each key: 'remote' (take theirs), 'drop' (delete here), or keep ours.
  const plan = new Map();
  for (const key of new Set([...li.keys(), ...ri.keys()])) {
    const inL = li.has(key);
    const inR = ri.has(key);
    if (inL && inR) {
      if (li.get(key) !== ri.get(key) && stamp(rs, key) > stamp(ls, key)) { plan.set(key, 'remote'); changed += 1; stamps[key] = stamp(rs, key); }
      delete gone[key];
    } else if (inR) {
      if ((ls.gone[key] || 0) >= stamp(rs, key) && ls.gone[key]) continue; // deleted here after their last change
      plan.set(key, 'remote'); added += 1; stamps[key] = stamp(rs, key); delete gone[key];
    } else if (inL) {
      if (rs.gone[key] && rs.gone[key] >= stamp(ls, key)) { plan.set(key, 'drop'); removed += 1; delete stamps[key]; }
    }
  }

  for (const k of SYNC_ARRAYS) {
    const theirs = new Map((remote[k] || []).map((x) => [`${k}:${idOf(x, k)}`, x]));
    const list = [];
    for (const x of out[k] || []) {
      const key = `${k}:${idOf(x, k)}`;
      const p = plan.get(key);
      if (p === 'drop') continue;
      list.push(p === 'remote' ? JSON.parse(JSON.stringify(theirs.get(key))) : x);
      plan.delete(key);
    }
    for (const [key, x] of theirs) if (plan.get(key) === 'remote') list.push(JSON.parse(JSON.stringify(x)));
    out[k] = list;
  }
  out.crewDays ||= {};
  for (const [key, p] of plan) {
    const [kind, a, b] = key.split(':');
    if (kind === 'crewDays') {
      if (p === 'drop') { if (out.crewDays[a]) delete out.crewDays[a][b]; } else out.crewDays[a] = { ...(out.crewDays[a] || {}), [b]: remote.crewDays[a][b] };
    } else if (kind === 'settings') {
      out.settings ||= {};
      if (p === 'drop') delete out.settings[a]; else out.settings[a] = JSON.parse(JSON.stringify(remote.settings[a]));
    }
  }
  out.sync = { stamps, gone };
  return { data: out, added, changed, removed };
}
