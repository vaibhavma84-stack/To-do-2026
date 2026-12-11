// Keeping two phones the same: each phone notes when each thing was last changed or
// deleted (data.sync), and a file from the other phone is merged in: new things are
// added, where the same thing was changed on both phones the newer change is kept, and
// what was deleted on one phone is deleted on the other.
//
// This goes down to each field of a to-do or a port call, and to each line of a
// Statement of Facts, each document and each checklist item, so changes made to
// different parts of the same thing on the two phones are both kept: the ship's phone
// adds the SOF while your phone adds a document; one phone adds photos to a job while
// the other ticks it done.
//
// data.sync = { stamps: { key: time }, gone: { key: time } }. A key is the thing
// ('tasks:<id>'), one of its fields ('tasks:<id>¦title'), or an item in one of its lists
// ('portLog:<id>¦sof¦<line id>'); also 'crewDays:<who>:<day>' and 'settings:<name>'.
// A field without its own stamp was last changed when its thing was made.

export const SYNC_ARRAYS = ['tasks', 'projects', 'areas', 'tags', 'templates', 'portLog', 'work', 'crew', 'permits', 'workDone', 'workDoneOff', 'certificates'];
// The settings that belong to the ship's work, not to one phone.
export const SYNC_SETTINGS = ['permitStart', 'capsWords', 'capsMeanings', 'portChecklists', 'workDoneDaily', 'certNotice'];
// Lists inside a thing whose items are synced one by one.
const LISTS = { portLog: ['sof', 'docs'], tasks: ['checklist'], projects: ['headings'] };
const SEP = '¦';
const KEEP_GONE = 400 * 86400000; // deletions are remembered for about a year

// Checklists are the same checklist on both phones by their name (the built-in ones are
// made on each phone with their own ids).
const idOf = (x, k) => {
  if (!x || typeof x !== 'object') return x;
  if (k === 'templates') return x.key ? `key-${x.key}` : `name-${String(x.title || '').trim().toLowerCase()}`;
  return x.id;
};
const parentOf = (key) => key.split(SEP)[0];

// Every key in the data, as key -> { json, k, id, field, sid }.
export function itemsOf(data) {
  const out = new Map();
  const put = (key, value, meta) => out.set(key, { json: JSON.stringify(value), ...meta });
  for (const k of SYNC_ARRAYS) {
    for (const x of data[k] || []) {
      const id = idOf(x, k);
      if (id == null || id === '') continue;
      const base = `${k}:${id}`;
      if (!x || typeof x !== 'object') { put(base, x, { k, id }); continue; }
      put(base, 1, { k, id });
      const lists = LISTS[k] || [];
      for (const [field, v] of Object.entries(x)) {
        if (field === 'id') continue;
        if (lists.includes(field) && Array.isArray(v)) {
          for (const y of v) if (y && y.id) put(`${base}${SEP}${field}${SEP}${y.id}`, y, { k, id, field, sid: y.id });
          put(`${base}${SEP}${field}`, '[list]', { k, id, field, list: true });
        } else put(`${base}${SEP}${field}`, v, { k, id, field });
      }
    }
  }
  for (const [who, days] of Object.entries(data.crewDays || {})) {
    for (const [day, v] of Object.entries(days || {})) put(`crewDays:${who}:${day}`, v, { crewDay: [who, day] });
  }
  for (const k of SYNC_SETTINGS) {
    if (data.settings?.[k] !== undefined) put(`settings:${k}`, data.settings[k], { setting: k });
  }
  return out;
}

// One entry per thing (whole), per crew day and per shared setting: key -> JSON. Taken
// at each save; cheap, so a tap stays quick with years of data.
export function snapshot(data) {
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
  for (const k of SYNC_SETTINGS) if (data.settings?.[k] !== undefined) out.set(`settings:${k}`, JSON.stringify(data.settings[k]));
  return out;
}

// After a change: stamp what is new or changed since `before` (the snapshot at the last
// save) and note what went: a new thing gets one stamp; in a thing that changed, each
// field and list item that changed gets its own. Returns the snapshot now.
export function track(data, before, now = Date.now()) {
  const snap = snapshot(data);
  if (!before) return snap;
  const sync = (data.sync ||= { stamps: {}, gone: {} });
  sync.stamps ||= {};
  sync.gone ||= {};
  const set = (key) => { sync.stamps[key] = now; delete sync.gone[key]; };
  const went = (key) => { sync.gone[key] = now; delete sync.stamps[key]; };
  for (const [key, json] of snap) {
    const old = before.get(key);
    if (old === json) continue;
    if (old === undefined) { set(key); continue; }
    const k = key.slice(0, key.indexOf(':'));
    const o = JSON.parse(old);
    const n = JSON.parse(json);
    if (!SYNC_ARRAYS.includes(k) || !o || !n || typeof n !== 'object') { set(key); continue; }
    const lists = LISTS[k] || [];
    for (const f of new Set([...Object.keys(o), ...Object.keys(n)])) {
      if (f === 'id') continue;
      const fk = `${key}${SEP}${f}`;
      if (lists.includes(f) && (Array.isArray(o[f]) || Array.isArray(n[f]))) {
        const was = new Map((o[f] || []).filter((y) => y && y.id).map((y) => [y.id, JSON.stringify(y)]));
        const is = new Map((n[f] || []).filter((y) => y && y.id).map((y) => [y.id, JSON.stringify(y)]));
        for (const [sid, j] of is) if (was.get(sid) !== j) set(`${fk}${SEP}${sid}`);
        for (const sid of was.keys()) if (!is.has(sid)) went(`${fk}${SEP}${sid}`);
        continue;
      }
      if (!(f in n)) went(fk);
      else if (JSON.stringify(o[f]) !== JSON.stringify(n[f])) set(fk);
    }
  }
  for (const key of before.keys()) if (!snap.has(key)) went(key);
  for (const [key, t] of Object.entries(sync.gone)) if (now - t > KEEP_GONE) delete sync.gone[key];
  return snap;
}

const clone = (x) => (x === undefined ? undefined : JSON.parse(JSON.stringify(x)));

// Merges the other phone's data into this phone's. Settings that belong to one phone
// (theme, backup dates...) stay as they are here.
// Returns { data, added, changed, removed } (counted in things: to-dos, port calls...).
export function mergeData(local, remote) {
  const ls = { stamps: {}, gone: {}, ...(local.sync || {}) };
  const rs = { stamps: {}, gone: {}, ...(remote.sync || {}) };
  const li = itemsOf(local);
  const ri = itemsOf(remote);
  const stamp = (s, key) => s.stamps[key] || s.stamps[parentOf(key)] || 0;
  const out = clone(local);
  const stamps = { ...ls.stamps };
  const gone = { ...ls.gone };
  for (const [k, t] of Object.entries(rs.gone)) gone[k] = Math.max(gone[k] || 0, t);
  const added = new Set();
  const changed = new Set();
  const removed = new Set();

  // What to do with each key: 'remote' (take theirs) or 'drop' (delete here); else keep ours.
  const plan = new Map();
  for (const key of new Set([...li.keys(), ...ri.keys()])) {
    const l = li.get(key);
    const r = ri.get(key);
    const thing = parentOf(key);
    if (l && r) {
      if (l.json !== r.json && stamp(rs, key) > stamp(ls, key)) { plan.set(key, 'remote'); stamps[key] = stamp(rs, key); changed.add(thing); }
      delete gone[key];
    } else if (r) {
      if (ls.gone[key] && ls.gone[key] >= stamp(rs, key)) continue; // deleted here after their last change
      if (key.includes(SEP) && !li.has(thing) && ls.gone[thing] && ls.gone[thing] >= stamp(rs, key)) continue;
      plan.set(key, 'remote');
      stamps[key] = stamp(rs, key);
      delete gone[key];
      if (key.includes(SEP)) changed.add(thing); else added.add(thing);
    } else if (l) {
      if (rs.gone[key] && rs.gone[key] >= stamp(ls, key)) {
        plan.set(key, 'drop');
        delete stamps[key];
        if (key.includes(SEP)) changed.add(thing); else removed.add(thing);
      }
    }
  }

  for (const k of SYNC_ARRAYS) {
    const theirs = new Map((remote[k] || []).map((x) => [`${k}:${idOf(x, k)}`, x]));
    const list = [];
    for (const x of out[k] || []) {
      const base = `${k}:${idOf(x, k)}`;
      if (plan.get(base) === 'drop') continue;
      if (plan.get(base) === 'remote' && (!x || typeof x !== 'object')) { list.push(clone(theirs.get(base))); continue; }
      list.push(x);
    }
    for (const [base, x] of theirs) if (plan.get(base) === 'remote' && !li.has(base)) list.push(clone(x));
    out[k] = list;
  }
  const things = new Map();
  for (const k of SYNC_ARRAYS) for (const x of out[k]) if (x && typeof x === 'object') things.set(`${k}:${idOf(x, k)}`, x);
  const theirThings = new Map();
  for (const k of SYNC_ARRAYS) for (const x of remote[k] || []) if (x && typeof x === 'object') theirThings.set(`${k}:${idOf(x, k)}`, x);

  out.crewDays ||= {};
  out.settings ||= {};
  for (const [key, p] of plan) {
    const it = ri.get(key) || li.get(key);
    if (it.crewDay) {
      const [a, b] = it.crewDay;
      if (p === 'drop') { if (out.crewDays[a]) delete out.crewDays[a][b]; } else out.crewDays[a] = { ...(out.crewDays[a] || {}), [b]: remote.crewDays[a][b] };
      continue;
    }
    if (it.setting) {
      if (p === 'drop') delete out.settings[it.setting]; else out.settings[it.setting] = clone(remote.settings[it.setting]);
      continue;
    }
    if (!it.field || it.list) continue;
    const base = parentOf(key);
    const x = things.get(base);
    const theirX = theirThings.get(base);
    if (!x || (plan.get(base) === 'remote' && !li.has(base))) continue; // came whole from the other phone
    if (it.sid === undefined) {
      if (p === 'drop') delete x[it.field]; else x[it.field] = clone(theirX[it.field]);
      continue;
    }
    const arr = Array.isArray(x[it.field]) ? x[it.field] : (x[it.field] = []);
    const at = arr.findIndex((y) => y && y.id === it.sid);
    if (p === 'drop') { if (at >= 0) arr.splice(at, 1); continue; }
    const theirs = clone((theirX[it.field] || []).find((y) => y && y.id === it.sid));
    if (at >= 0) arr[at] = theirs;
    else {
      // Put it after the item it follows on the other phone.
      const list = theirX[it.field] || [];
      const prev = list[list.findIndex((y) => y && y.id === it.sid) - 1];
      const after = prev ? arr.findIndex((y) => y && y.id === prev.id) : -1;
      arr.splice(after >= 0 ? after + 1 : arr.length, 0, theirs);
    }
  }
  for (const t of added) changed.delete(t);
  for (const t of removed) changed.delete(t);
  out.sync = { stamps, gone };
  return { data: out, added: added.size, changed: changed.size, removed: removed.size };
}
