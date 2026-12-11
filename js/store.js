// The data store: one JSON document kept in localStorage on the phone.
// Nothing is sent anywhere.
import { todayStr, nextRepeat, isDate, addDays, diffDays } from './dates.js';
import { fixCaps, cleanWord, DEFAULT_CAPS, DEFAULT_MEANINGS } from './text.js';
import { BUILT_IN_TEMPLATES, BUILT_IN_REV, BUILT_IN_ADDED, matchTemplate } from './templates.js';
import { stationOps, mooringOps, permitNumbers, permitTitle } from './sof.js';
import { workInDay } from './rest.js';
import { certDefaults } from './certs.js';
import { track, mergeData, snapshot, SYNC_SETTINGS } from './sync.js';

export const STORAGE_KEY = 'todo2026.v1';

const fmtDay = (ms) => { const d = new Date(ms); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };

export const uid = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);

// capsWords: words always written a set way (see text.js).
// capsApplied: whether text saved before that list existed has been fixed yet.
// templates: saved checklists, [{ id, title, items: [text] }].
// portLog: one entry per port call (see LOG_FIELDS).
export const emptyData = () => ({
  version: 1, tasks: [], projects: [], areas: [], tags: [], templates: [], portLog: [], work: [], crew: [], crewDays: {}, permits: [], workDone: [], workDoneOff: [], certificates: [],
  settings: {
    theme: 'system', installHintDismissed: false,
    capsWords: [...DEFAULT_CAPS], capsMeanings: { ...DEFAULT_MEANINGS }, capsApplied: true,
    certNotice: 30, // days before a certificate's survey or expiry that its to-do starts
  },
});

// The people whose work and rest hours are kept: fixed places, names filled in.
export const CREW_ROLES = [['co', 'Chief Officer'], ['cadet', 'Cadet'], ['bosun', 'Bosun'], ['ab1', 'AB'], ['ab2', 'AB'], ['ab3', 'AB'], ['os1', 'OS'], ['os2', 'OS']];
// Those who go to mooring and anchor stations (can be changed per person).
const STATION_ROLES = ['bosun', 'os1', 'os2'];
// All deck crew: shown working from tug made fast to all fast.
const DECK_ROLES = ['cadet', 'bosun', 'ab1', 'ab2', 'ab3', 'os1', 'os2'];

// The parts a backup can be made of, so only some of them can be passed on (say, to the
// ship's phone). A backup of only some parts lists them in `parts`; restoring it replaces
// just those parts and leaves the rest of the phone as it is.
export const BACKUP_PARTS = {
  todos: { label: 'To-dos and lists', keys: ['tasks', 'projects', 'areas', 'tags'] },
  checklists: { label: 'Checklists', keys: ['templates'] },
  portlog: { label: 'Port Log', note: 'with SOFs, documents and LOPs', keys: ['portLog'] },
  crew: { label: 'Crew and work & rest hours', keys: ['crew', 'crewDays', 'work'] },
  permits: { label: 'Permits', keys: ['permits'] },
  workdone: { label: 'Work done', note: 'with photos', keys: ['workDone', 'workDoneOff'] },
  certs: { label: 'Certificates', keys: ['certificates'] },
};

const taskDefaults = () => ({
  title: '', notes: '', checklist: [], tags: [], when: null, evening: false, deadline: null,
  projectId: null, areaId: null, headingId: null, repeat: null, reminder: null, status: 'open',
  completedAt: null, trashed: false, trashedBy: null, extId: null, photos: [],
});

const projectDefaults = () => ({
  title: '', notes: '', areaId: null, when: null, deadline: null, status: 'open',
  completedAt: null, trashed: false, headings: [],
});

// A port log entry (a port call). Yes/no answers are true, false, or null (not filled in).
// todoIds: the to-dos made from the Arrival and Departure checklists, { arrival, departure }.
export const logDefaults = () => ({
  port: '', terminal: '', arrival: null, arrivalTime: '', departure: null, departureTime: '', operation: '', cargo: '',
  manifoldConnection: '', side: '', manifolds: [],
  rate: '', rateUnit: 'm³/h', pumps: '', booster: null, heater: null, cargoTemp: '',
  densityExpected: '', densityObserved: '', notes: '', todoIds: {}, photos: [],
  cargoQty: '', cargoUnit: 'MT', draftArrFwd: '', draftArrAft: '', draftDepFwd: '', draftDepAft: '',
  sof: [], // Statement of Facts: [{ id, date, time, text }]
  docs: [], // scanned documents: [{ id, type, subject, date, photos, notes }] (see sof.js DOC_TYPES)
});

// What carries over from a previous visit to the same port.
const CARRY_OVER = ['terminal', 'operation', 'cargo', 'manifoldConnection', 'side', 'manifolds', 'rate', 'rateUnit',
  'pumps', 'booster', 'heater', 'cargoTemp'];

const pick = (o, keys) => Object.fromEntries(keys.filter((k) => o && o[k] !== undefined).map((k) => [k, o[k]]));
function normalizeRemote(r) {
  const d = normalize(r);
  return { ...d, settings: pick(r.settings || {}, SYNC_SETTINGS), sync: r.sync || { stamps: {}, gone: {} } };
}

export function normalize(d) {
  const base = emptyData();
  if (!d || typeof d !== 'object') return base;
  const out = { ...base, ...d };
  for (const k of ['tasks', 'projects', 'areas', 'tags', 'templates', 'portLog', 'work', 'crew', 'permits', 'workDone', 'workDoneOff', 'certificates']) if (!Array.isArray(out[k])) out[k] = [];
  out.certificates = out.certificates.filter((c) => c && c.id).map((c) => ({ ...certDefaults(), ...c }));
  out.portLog = out.portLog.filter((e) => e && e.id).map((e) => {
    // Entries from before arrival and departure dates had one date: the arrival.
    const { date, ...rest } = e;
    return { ...logDefaults(), ...(date && !e.arrival ? { arrival: date } : {}), ...rest };
  });
  out.templates = out.templates.filter((t) => t && t.id).map((t) => ({ title: '', items: [], ...t }));
  out.tasks = out.tasks.filter((t) => t && t.id).map((t) => ({ ...taskDefaults(), ...t }));
  out.projects = out.projects.filter((p) => p && p.id).map((p) => ({ ...projectDefaults(), ...p }));
  out.areas = out.areas.filter((a) => a && a.id);
  out.tags = [...new Set(out.tags.filter((t) => typeof t === 'string'))];
  out.crew = CREW_ROLES.map(([id, role]) => ({ id, name: '', sea: '', port: '', stations: STATION_ROLES.includes(id), mooring: DECK_ROLES.includes(id), ...((Array.isArray(d.crew) && d.crew.find((c) => c && c.id === id)) || {}), role }));
  out.crewDays = d.crewDays && typeof d.crewDays === 'object' && !Array.isArray(d.crewDays) ? d.crewDays : {};
  out.settings = { ...base.settings, ...(d.settings || {}) };
  if (!Array.isArray(out.settings.capsWords)) out.settings.capsWords = [...DEFAULT_CAPS];
  if (!out.settings.capsMeanings || typeof out.settings.capsMeanings !== 'object') out.settings.capsMeanings = { ...DEFAULT_MEANINGS };
  if (!d.settings || d.settings.capsApplied === undefined) out.settings.capsApplied = false;
  return out;
}

const nextOrder = (list) => list.reduce((m, x) => Math.max(m, x.order || 0), 0) + 1;

export class Store {
  constructor(storage = null, clock = () => new Date()) {
    this.storage = storage;
    this.clock = clock;
    this.listeners = new Set();
    this.data = this.load();
    this._items = snapshot(this.data);
    const seed = (list) => this.data.templates.push(...list.map((t) => ({ id: uid(), ...(t.key ? { key: t.key } : {}), title: t.title, items: [...t.items], ...(t.portCall ? { portCall: { ...t.portCall } } : {}) })));
    const keyed = BUILT_IN_TEMPLATES.filter((t) => t.key).map((t) => t.key);
    if (!this.data.settings.templatesSeeded) {
      // First run with checklists: add the built-in ones (once, so deleted ones stay deleted).
      seed(BUILT_IN_TEMPLATES);
      this.data.settings.templatesSeeded = true;
      this.data.settings.seededKeys = keyed;
      this.data.settings.builtInRev = BUILT_IN_REV;
    } else {
      if ((this.data.settings.builtInRev || 1) < BUILT_IN_REV) {
        // Items added to built-in checklists since this phone got them.
        const from = this.data.settings.builtInRev || 1;
        for (const b of BUILT_IN_TEMPLATES.filter((x) => x.key)) {
          const t = this.data.templates.find((x) => x.key === b.key) || this.data.templates.find((x) => x.title === b.title);
          if (!t) continue;
          t.key = b.key;
          const have = new Set(t.items.map((x) => x.toLowerCase()));
          for (let rev = from + 1; rev <= BUILT_IN_REV; rev++) {
            for (const item of BUILT_IN_ADDED[rev]?.[b.key] || []) if (!have.has(item.toLowerCase())) { t.items.push(item); have.add(item.toLowerCase()); }
          }
        }
        this.data.settings.builtInRev = BUILT_IN_REV;
        this.save();
      }
      const have = this.data.settings.seededKeys || [];
      const fresh = BUILT_IN_TEMPLATES.filter((t) => t.key && !have.includes(t.key));
      if (fresh.length) {
        seed(fresh);
        this.data.settings.seededKeys = [...have, ...fresh.map((t) => t.key)];
        this.syncComingPortCalls();
        this.save();
      }
    }
    if (!this.data.settings.crewNamed) {
      for (const [id, name] of [['bosun', 'Amit'], ['os1', 'Sonu'], ['os2', 'Vivek']]) { const c = this.crew(id); if (c && !c.name) c.name = name; }
      this.data.settings.crewNamed = true;
      this.save();
    }
    if (!this.data.settings.portChecklistsOffApplied) {
      // Port calls stopped adding checklist to-dos by themselves: take away the ones
      // already added that haven't been started.
      this.data.settings.portChecklistsOffApplied = true;
      if (!this.data.settings.portChecklists) this.batch(() => this.data.portLog.forEach((e) => this.syncPortCall(e.id)));
      this.save();
    }
    if (!this.data.settings.backdatedCleaned && this.data.portLog.length) this.dropBackdatedPortTodos();
    else this.data.settings.backdatedCleaned = true;
    if (!this.data.settings.capsApplied) {
      // Data saved before the capitalisation list existed: fix it once.
      this.applyCaps();
      this.data.settings.capsApplied = true;
      if (this.data.tasks.length || this.data.projects.length) this.save();
    }
  }

  today() { return todayStr(this.clock()); }

  // ---- Always-capitalised words ----

  caps(text) { return fixCaps(text, this.data.settings.capsWords); }

  fixTaskText(t) {
    t.title = this.caps(t.title);
    t.notes = this.caps(t.notes);
    t.checklist = (t.checklist || []).map((c) => ({ ...c, title: this.caps(c.title) }));
    t.tags = (t.tags || []).map((x) => this.caps(x));
  }

  // Fix every saved title, note, checklist item, tag and name.
  applyCaps() {
    const d = this.data;
    for (const t of d.tasks) { this.fixTaskText(t); t.tags = [...new Set(t.tags)]; }
    for (const p of d.projects) {
      p.title = this.caps(p.title);
      p.notes = this.caps(p.notes);
      for (const h of p.headings) h.title = this.caps(h.title);
    }
    for (const a of d.areas) a.title = this.caps(a.title);
    for (const t of d.templates || []) { t.title = this.caps(t.title); t.items = t.items.map((x) => this.caps(x)); }
    d.tags = [...new Set(d.tags.map((x) => this.caps(x)))];
  }

  // meanings: optional { word: 'what it stands for' } to add or change.
  setCapsWords(words, meanings = {}) {
    const seen = new Set();
    const st = this.data.settings;
    st.capsWords = words.map(cleanWord).filter((w) => {
      const k = w.toLowerCase();
      if (!w || seen.has(k)) return false;
      seen.add(k);
      return true;
    });
    const all = { ...st.capsMeanings };
    for (const [w, m] of Object.entries(meanings)) {
      if (cleanWord(m)) all[w.toLowerCase()] = cleanWord(m); else delete all[w.toLowerCase()];
    }
    st.capsMeanings = Object.fromEntries(Object.entries(all).filter(([k]) => seen.has(k)));
    this.applyCaps();
    this.save();
  }

  load() {
    try {
      const raw = this.storage && this.storage.getItem(STORAGE_KEY);
      if (raw) return normalize(JSON.parse(raw));
    } catch (e) { console.error('Could not read saved data', e); }
    return normalize(emptyData());
  }

  // Run several changes and save once at the end.
  batch(fn) {
    this.batching = (this.batching || 0) + 1;
    try { fn(); } finally { this.batching -= 1; }
    if (!this.batching) this.save();
  }

  save() {
    this.saves = (this.saves || 0) + 1;
    if (this.batching) return;
    this.saveError = null;
    // Note what changed, for keeping two phones the same (sync.js).
    this._items = track(this.data, this._items);
    try { if (this.storage) this.storage.setItem(STORAGE_KEY, JSON.stringify(this.data)); }
    catch (e) { this.saveError = e; console.error('Could not save', e); }
    this.listeners.forEach((f) => f());
  }

  subscribe(f) { this.listeners.add(f); return () => this.listeners.delete(f); }

  task(id) { return this.data.tasks.find((t) => t.id === id); }
  project(id) { return this.data.projects.find((p) => p.id === id); }
  area(id) { return this.data.areas.find((a) => a.id === id); }

  // ---- To-dos ----

  fixTask(t) {
    if (t.projectId) {
      const p = this.project(t.projectId);
      if (!p) t.projectId = null;
      else t.areaId = null;
    }
    if (t.areaId && !this.area(t.areaId)) t.areaId = null;
    const p = t.projectId && this.project(t.projectId);
    if (!p || !p.headings.some((h) => h.id === t.headingId)) t.headingId = null;
    if (t.when !== null && t.when !== 'someday' && !isDate(t.when)) t.when = null;
    if (t.repeat && !isDate(t.when) && !t.deadline) t.when = this.today();
    if (!isDate(t.when)) { t.evening = false; t.reminder = null; }
    if (t.reminder && !/^\d{2}:\d{2}$/.test(t.reminder)) t.reminder = null;
    t.tags = [...new Set((t.tags || []).filter(Boolean))];
  }

  addTask(fields = {}) {
    const t = { ...taskDefaults(), id: uid(), createdAt: Date.now(), order: nextOrder(this.data.tasks), ...fields };
    this.fixTaskText(t);
    this.fixTask(t);
    this.data.tasks.push(t);
    this.registerTags(t.tags, false);
    this.save();
    return t;
  }

  updateTask(id, patch) {
    const t = this.task(id);
    if (!t) return null;
    Object.assign(t, patch);
    this.fixTask(t);
    if (patch.tags) this.registerTags(patch.tags, false);
    this.save();
    return t;
  }

  // Completing a repeating to-do schedules its next one. Returns that new to-do, if any.
  // A to-do with only a deadline (such as an imported job) repeats its deadline.
  // "After completion" counts from today: due 12 Dec, closed 10 Dec, monthly -> due 10 Jan.
  // Otherwise it keeps to the schedule: due 12 Dec, monthly -> due 12 Jan.
  setStatus(id, status) {
    const t = this.task(id);
    if (!t) return null;
    const was = t.status;
    t.status = status;
    t.completedAt = status === 'open' ? null : Date.now();
    let next = null;
    if (status !== 'open' && was === 'open' && t.repeat && !t.repeatSpawned) {
      const today = this.today();
      const onDeadline = !isDate(t.when) && isDate(t.deadline);
      let date;
      if (t.repeat.after) date = nextRepeat(today, t.repeat);
      else {
        date = nextRepeat(onDeadline ? t.deadline : isDate(t.when) ? t.when : today, t.repeat);
        while (date <= today) date = nextRepeat(date, t.repeat);
      }
      const gap = t.deadline && isDate(t.when) ? diffDays(t.when, t.deadline) : null;
      next = {
        ...taskDefaults(), id: uid(), createdAt: Date.now(), order: nextOrder(this.data.tasks),
        title: t.title, notes: t.notes, tags: [...t.tags], projectId: t.projectId, areaId: t.areaId,
        headingId: t.headingId, repeat: { ...t.repeat }, reminder: onDeadline ? null : t.reminder,
        when: onDeadline ? null : date,
        deadline: onDeadline ? date : gap === null ? null : addDays(date, gap),
        checklist: t.checklist.map((c) => ({ ...c, id: uid(), done: false })),
        extId: t.extId || null,
      };
      this.data.tasks.push(next);
      t.repeatSpawned = next.id;
    }
    this.save();
    return next;
  }

  // Jobs from importer.js. A job already here (same extId) is updated, not added again.
  // A job whose due date you've already closed here is left alone, so importing an older
  // export doesn't bring it back. Returns counts.
  // With dryRun, only counts what would happen.
  importJobs(jobs, dest = {}, { dryRun = false } = {}) {
    const res = { added: 0, updated: 0, unchanged: 0, done: 0 };
    const run = (fn) => (dryRun ? fn() : this.batch(fn));
    run(() => {
      for (const j of jobs) {
        const same = this.data.tasks.filter((t) => j.extId && t.extId === j.extId && !t.trashed);
        if (same.some((t) => t.status !== 'open' && t.deadline === j.deadline)) { res.done++; continue; }
        const open = same.find((t) => t.status === 'open');
        if (open) {
          const patch = { title: this.caps(j.title), notes: this.caps(j.notes), deadline: j.deadline, repeat: j.repeat };
          if (Object.keys(patch).every((k) => JSON.stringify(open[k]) === JSON.stringify(patch[k]))) { res.unchanged++; continue; }
          if (!dryRun) this.updateTask(open.id, patch);
          res.updated++;
        } else {
          if (!dryRun) this.addTask({ title: j.title, notes: j.notes, deadline: j.deadline, repeat: j.repeat, extId: j.extId,
            projectId: dest.projectId || null, areaId: dest.projectId ? null : dest.areaId || null, headingId: dest.headingId || null });
          res.added++;
        }
      }
    });
    return res;
  }

  duplicateTask(id) {
    const t = this.task(id);
    if (!t) return null;
    const copy = {
      ...JSON.parse(JSON.stringify(t)), id: uid(), createdAt: Date.now(), status: 'open',
      completedAt: null, repeatSpawned: undefined, order: (t.order || 0) + 0.5,
    };
    copy.checklist = copy.checklist.map((c) => ({ ...c, id: uid() }));
    this.data.tasks.push(copy);
    this.save();
    return copy;
  }

  trashTask(id) { this.updateTask(id, { trashed: true, trashedBy: null }); }

  restoreTask(id) {
    const t = this.task(id);
    if (!t) return;
    const p = t.projectId && this.project(t.projectId);
    if (p && p.trashed) t.projectId = null;
    this.updateTask(id, { trashed: false, trashedBy: null });
  }

  deleteTaskForever(id) {
    this.data.tasks = this.data.tasks.filter((t) => t.id !== id);
    this.save();
  }

  // Place an item between two neighbours (either may be missing).
  placeBetween(list, item, prevId, nextId) {
    const prev = prevId && list.find((x) => x.id === prevId);
    const next = nextId && list.find((x) => x.id === nextId);
    let order = item.order;
    if (prev && next) order = (prev.order + next.order) / 2;
    else if (prev) order = prev.order + 1;
    else if (next) order = next.order - 1;
    item.order = order;
    if ((prev && Math.abs(order - prev.order) < 1e-6) || (next && Math.abs(order - next.order) < 1e-6)) {
      // Gaps got too small: renumber, keeping the new position.
      const sorted = list.filter((x) => x !== item).sort((a, b) => a.order - b.order);
      const at = next ? sorted.indexOf(next) : prev ? sorted.indexOf(prev) + 1 : sorted.length;
      sorted.splice(at, 0, item);
      sorted.forEach((x, i) => { x.order = i + 1; });
    }
  }

  moveTask(id, prevId, nextId, patch = {}) {
    const t = this.task(id);
    if (!t) return;
    this.placeBetween(this.data.tasks, t, prevId, nextId);
    Object.assign(t, patch);
    this.fixTask(t);
    this.save();
  }

  moveProject(id, prevId, nextId, patch = {}) {
    const p = this.project(id);
    if (!p) return;
    this.placeBetween(this.data.projects, p, prevId, nextId);
    Object.assign(p, patch);
    if (p.areaId && !this.area(p.areaId)) p.areaId = null;
    this.save();
  }

  moveArea(id, prevId, nextId) {
    const a = this.area(id);
    if (!a) return;
    this.placeBetween(this.data.areas, a, prevId, nextId);
    this.save();
  }

  // ---- Projects and headings ----

  addProject(fields = {}) {
    const p = { ...projectDefaults(), id: uid(), createdAt: Date.now(), order: nextOrder(this.data.projects), ...fields };
    p.title = this.caps(p.title);
    p.notes = this.caps(p.notes);
    this.data.projects.push(p);
    this.save();
    return p;
  }

  updateProject(id, patch) {
    const p = this.project(id);
    if (!p) return null;
    Object.assign(p, patch);
    if ('title' in patch) p.title = this.caps(p.title);
    if ('notes' in patch) p.notes = this.caps(p.notes);
    if (p.areaId && !this.area(p.areaId)) p.areaId = null;
    if (p.when !== null && p.when !== 'someday' && !isDate(p.when)) p.when = null;
    this.save();
    return p;
  }

  // Completing (or cancelling) a project closes its open to-dos too.
  setProjectStatus(id, status) {
    const p = this.project(id);
    if (!p) return;
    p.status = status;
    p.completedAt = status === 'open' ? null : Date.now();
    if (status !== 'open') {
      for (const t of this.data.tasks) {
        if (t.projectId === id && t.status === 'open' && !t.trashed) {
          t.status = status;
          t.completedAt = Date.now();
        }
      }
    }
    this.save();
  }

  trashProject(id) {
    const p = this.project(id);
    if (!p) return;
    p.trashed = true;
    for (const t of this.data.tasks) {
      if (t.projectId === id && !t.trashed) { t.trashed = true; t.trashedBy = id; }
    }
    this.save();
  }

  restoreProject(id) {
    const p = this.project(id);
    if (!p) return;
    p.trashed = false;
    if (p.areaId && !this.area(p.areaId)) p.areaId = null;
    for (const t of this.data.tasks) {
      if (t.trashedBy === id) { t.trashed = false; t.trashedBy = null; }
    }
    this.save();
  }

  deleteProjectForever(id) {
    this.data.projects = this.data.projects.filter((p) => p.id !== id);
    this.data.tasks = this.data.tasks.filter((t) => t.projectId !== id);
    this.save();
  }

  addHeading(projectId, title) {
    const p = this.project(projectId);
    if (!p) return null;
    const h = { id: uid(), title: this.caps(title) };
    p.headings.push(h);
    this.save();
    return h;
  }

  renameHeading(projectId, headingId, title) {
    const h = this.project(projectId)?.headings.find((x) => x.id === headingId);
    if (h) { h.title = this.caps(title); this.save(); }
  }

  deleteHeading(projectId, headingId) {
    const p = this.project(projectId);
    if (!p) return;
    p.headings = p.headings.filter((h) => h.id !== headingId);
    for (const t of this.data.tasks) if (t.headingId === headingId) t.headingId = null;
    this.save();
  }

  // ---- Areas ----

  addArea(title) {
    const a = { id: uid(), title: this.caps(title), order: nextOrder(this.data.areas), createdAt: Date.now() };
    this.data.areas.push(a);
    this.save();
    return a;
  }

  renameArea(id, title) {
    const a = this.area(id);
    if (a) { a.title = this.caps(title); this.save(); }
  }

  // Deleting an area moves its projects and to-dos to the Trash.
  deleteArea(id) {
    for (const p of this.data.projects) {
      if (p.areaId === id && !p.trashed) {
        p.trashed = true;
        for (const t of this.data.tasks) {
          if (t.projectId === p.id && !t.trashed) { t.trashed = true; t.trashedBy = p.id; }
        }
      }
    }
    for (const t of this.data.tasks) {
      if (t.areaId === id && !t.trashed) { t.trashed = true; t.trashedBy = null; }
    }
    this.data.areas = this.data.areas.filter((a) => a.id !== id);
    this.save();
  }

  // ---- Port log ----

  logEntry(id) { return this.data.portLog.find((e) => e.id === id); }

  addLog(fields = {}) {
    const e = { ...logDefaults(), id: uid(), arrival: this.today(), createdAt: Date.now(), updatedAt: Date.now(), ...fields };
    this.data.portLog.push(e);
    this.save();
    return e;
  }

  updateLog(id, patch) {
    const e = this.logEntry(id);
    if (!e) return null;
    Object.assign(e, patch, { updatedAt: Date.now() });
    this.save();
    return e;
  }

  deleteLog(id) {
    this.syncPortCall(id, true);
    this.data.portLog = this.data.portLog.filter((e) => e.id !== id);
    this.save();
  }

  // The most recent other entry for the same port (names compared loosely).
  // A port call puts checklists on the to-do list, each as one to-do with its items:
  // - Arrival / Departure, on the arrival and departure dates, such as "Arrival Immingham"
  //   (the "Arrival Immingham" checklist if there is one, or else "Arrival");
  // - every checklist set to be added to port calls (portCall), on its day, such as
  //   "Cargo Readiness – Before Arrival (Immingham)" the day before arrival.
  // Changing a date moves the to-do; clearing it (or deleting the port call, or turning
  // the checklist's port call setting off) removes the to-do unless you've ticked
  // something in it. A to-do you trash isn't made again.
  syncPortCall(id, removing = false) {
    const e = this.logEntry(id);
    if (!e) return;
    const ids = { ...(e.todoIds || {}) };
    const port = e.port.trim();
    const specs = [];
    for (const [kind, word] of [['arrival', 'Arrival'], ['departure', 'Departure']]) {
      const title = this.caps(`${word} ${port}`);
      specs.push({ key: kind, date: e[kind], title,
        template: () => matchTemplate(title, this.data.templates.filter((x) => x.title.toLowerCase().split(/\s+/)[0] === word.toLowerCase())) });
    }
    for (const tpl of this.data.templates.filter((x) => x.portCall)) {
      const base = e[tpl.portCall.to];
      specs.push({ key: `tpl:${tpl.id}`, date: isDate(base) ? addDays(base, tpl.portCall.days || 0) : null,
        title: `${tpl.title} (${port})`, template: () => tpl });
    }
    // Checklists no longer added to port calls.
    for (const key of Object.keys(ids)) if (!specs.some((sp) => sp.key === key)) specs.push({ key, date: null });
    // Turned off in Checklists: no checklist to-dos for port calls (untouched ones go).
    const off = !this.data.settings.portChecklists;
    let changed = false;
    this.batch(() => {
      for (const sp of specs) {
        const t = ids[sp.key] && this.task(ids[sp.key]);
        if (removing || off || !isDate(sp.date) || !port) {
          if (t && t.status === 'open' && !t.trashed && !t.checklist.some((c) => c.done)) this.trashTask(t.id);
          if (ids[sp.key]) { delete ids[sp.key]; changed = true; }
          continue;
        }
        if (ids[sp.key]) {
          if (t && !t.trashed && t.status === 'open' && (t.when !== sp.date || t.title !== sp.title)) this.updateTask(t.id, { when: sp.date, title: sp.title });
          continue;
        }
        // A port call entered after the fact: no checklists for days already past.
        if (sp.date < this.today()) continue;
        const tpl = sp.template();
        if (!tpl) continue;
        const n = this.addTask({ title: sp.title, when: sp.date, notes: e.terminal ? `Terminal: ${e.terminal}` : '',
          checklist: tpl.items.map((x) => ({ id: uid(), title: x, done: false })) });
        ids[sp.key] = n.id;
        changed = true;
      }
      if (changed) e.todoIds = ids;
    });
  }

  // Earlier versions made checklist to-dos for back-dated port calls, dated in the past,
  // so they showed in Today. Remove those that were made after their date and are
  // still untouched. Runs once.
  dropBackdatedPortTodos() {
    if (this.data.settings.backdatedCleaned) return 0;
    let n = 0;
    this.batch(() => {
      for (const e of this.data.portLog) {
        const ids = { ...(e.todoIds || {}) };
        for (const [k, tid] of Object.entries(ids)) {
          const t = this.task(tid);
          if (!t || t.trashed || t.status !== 'open' || !isDate(t.when) || t.checklist.some((c) => c.done)) continue;
          const [y, m, d] = t.when.split('-').map(Number);
          if (t.createdAt > new Date(y, m - 1, d + 1).getTime()) { this.trashTask(t.id); delete ids[k]; n++; }
        }
        e.todoIds = ids;
      }
      this.data.settings.backdatedCleaned = true;
    });
    return n;
  }

  // After a checklist's port call setting changes: update port calls still to come.
  syncComingPortCalls() {
    const today = this.today();
    this.batch(() => {
      for (const e of this.data.portLog) if ((e.departure || e.arrival || '') >= today) this.syncPortCall(e.id);
    });
  }

  // ---- Statement of Facts and documents (on a port call) ----

  addSOF(lid, entries) {
    const e = this.logEntry(lid);
    if (!e) return [];
    const add = entries.map((x) => ({ id: uid(), date: x.date || null, time: x.time, text: this.caps(x.text) }));
    this.updateLog(lid, { sof: [...(e.sof || []), ...add] });
    return add;
  }

  updateSOF(lid, sid, patch) {
    const e = this.logEntry(lid);
    if (!e) return;
    this.updateLog(lid, { sof: e.sof.map((x) => (x.id === sid ? { ...x, ...patch, text: this.caps(patch.text ?? x.text) } : x)) });
  }

  deleteSOF(lid, sid) {
    const e = this.logEntry(lid);
    if (e) this.updateLog(lid, { sof: e.sof.filter((x) => x.id !== sid) });
  }

  saveDoc(lid, doc) {
    const e = this.logEntry(lid);
    if (!e) return null;
    const d = { type: 'other', subject: '', date: null, photos: [], notes: '', ...doc, subject: this.caps((doc.subject || '').trim()) };
    if (!d.id) d.id = uid();
    const docs = (e.docs || []).some((x) => x.id === d.id) ? e.docs.map((x) => (x.id === d.id ? d : x)) : [...(e.docs || []), d];
    this.updateLog(lid, { docs });
    return d;
  }

  deleteDoc(lid, did) {
    const e = this.logEntry(lid);
    if (e) this.updateLog(lid, { docs: e.docs.filter((x) => x.id !== did) });
  }

  // ---- Work periods (for rest hours; see rest.js) ----

  addWork(fields) {
    const w = { id: uid(), title: '', start: null, end: null, ...fields, title: this.caps((fields.title || '').trim()) };
    this.data.work.push(w);
    this.save();
    return w;
  }

  updateWork(id, patch) {
    const w = this.data.work.find((x) => x.id === id);
    if (!w) return null;
    Object.assign(w, patch);
    if (patch.title !== undefined) w.title = this.caps(patch.title.trim());
    this.save();
    return w;
  }

  deleteWork(id) {
    this.data.work = this.data.work.filter((x) => x.id !== id);
    this.save();
  }

  // The same work for several people at once (a drill, bunkering...), one period each.
  addGroupWork(ids, fields) {
    const group = uid();
    this.batch(() => { for (const who of ids) this.addWork({ ...fields, who, group }); });
    return group;
  }

  openWork() { return this.data.work.find((w) => w.start && !w.end && (w.who || 'co') === 'co') || null; }

  // ---- Crew and their work and rest record (see rest.js) ----
  // Each person has usual hours at sea and in port (48 half hours, a string of 0s and 1s).
  // A day's record is worked out: the usual hours for a sea or port day, plus mooring and
  // anchor stations from the Statement of Facts for those marked for stations, plus any
  // work periods added (for the Chief Officer, Start/Stop too). Tapping boxes on a day
  // saves that day as changed by hand (crewDays), which then stands in for the usual hours.

  workOf(id) { return this.data.work.filter((w) => (w.who || 'co') === id); }

  crew(id) { return this.data.crew.find((c) => c.id === id) || null; }

  updateCrew(id, patch) {
    const c = this.crew(id);
    if (!c) return;
    Object.assign(c, patch);
    if (patch.name !== undefined) c.name = patch.name.trim();
    this.save();
  }

  setRoutine(id, kind, slots) { this.updateCrew(id, { [kind]: slots.map((x) => (x ? '1' : '0')).join('') }); }

  // A port day: between a port call's arrival and departure (to today if not sailed yet).
  portCallOn(day) {
    return this.data.portLog.find((e) => e.arrival && e.arrival <= day && day <= (e.departure || (e.arrival > this.today() ? e.arrival : this.today()))) || null;
  }

  stationOpsOn(day, kind = 'ops') {
    const next = addDays(day, 1);
    if (!this.opsCache || this.opsCache.data !== this.data || this.opsCache.v !== this.saves) {
      this.opsCache = {
        data: this.data, v: this.saves,
        ops: this.data.portLog.flatMap((e) => stationOps(e.sof, e.arrival, e.port)),
        mooring: this.data.portLog.flatMap((e) => mooringOps(e.sof, e.arrival, e.port)),
      };
    }
    return this.opsCache[kind].filter((o) => o.start < `${next}T00:00` && o.end > `${day}T00:00`);
  }

  crewDay(id, day, base = false) {
    const c = this.crew(id);
    const port = !!this.portCallOn(day);
    const saved = this.data.crewDays[id]?.[day];
    const bits = (str) => Array.from({ length: 48 }, (_, i) => str?.[i] === '1');
    const slots = saved ? bits(saved) : bits(c?.[port ? 'port' : 'sea']);
    const mark = (ranges) => { for (const [a, b] of ranges) for (let i = Math.floor(a / 30); i < Math.ceil(b / 30); i++) slots[i] = true; };
    const ops = saved ? [] : [...(c?.mooring ? this.stationOpsOn(day, 'mooring') : []), ...(c?.stations ? this.stationOpsOn(day) : [])].sort((a, b) => a.start.localeCompare(b.start));
    mark(workInDay(ops, day));
    const now = this.clock();
    const nowStamp = `${this.today()}T${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
    // base: the day without drills and permit signings (they are laid on top, so a day
    // changed by hand keeps them apart and the D / P stay).
    mark(workInDay(this.workOf(id).filter((w) => !(base && w.drill)).map((w) => (w.start && !w.end ? { ...w, end: nowStamp } : w)), day));
    // Signing a permit is work for the Chief Officer: half an hour at each signing.
    const permits = id === 'co' && !base ? this.permitSigningsOn(day) : [];
    mark(workInDay(permits, day));
    // Letters on the boxes: D for a drill, P for a permit signing.
    const marks = Array(48).fill('');
    const letter = (ranges, ch) => { for (const [a, b] of ranges) for (let i = Math.floor(a / 30); i < Math.ceil(b / 30); i++) marks[i] = marks[i] || ch; };
    letter(workInDay(this.workOf(id).filter((w) => w.drill && w.end), day), 'D');
    letter(workInDay(permits, day), 'P');
    return { slots, edited: !!saved, port, ops, permits, marks };
  }

  // ---- Permits (hot work, enclosed space entry...) ----
  // { id, type, job, signedAt, closedAt, createdAt } with times as
  // 'YYYY-MM-DDTHH:MM'. Signing and closing each count as 30 minutes' work. Numbers are set by the app.

  savePermit(fields) {
    const p = { type: 'hot', job: '', signedAt: null, closedAt: null, ...fields };
    p.job = this.caps((p.job || '').trim());
    if (!p.id) { p.id = uid(); p.createdAt = Date.now(); this.data.permits.push(p); }
    else this.data.permits = this.data.permits.map((x) => (x.id === p.id ? p : x));
    this.save();
    return p;
  }

  // Permit numbers, set by the app (see permitNumbers): Map of id -> number.
  permitNumbers() {
    if (this._pn?.saves !== this.saves) this._pn = { saves: this.saves, map: permitNumbers(this.data.permits, this.data.settings.permitStart) };
    return this._pn.map;
  }

  permitTitle(p) { return permitTitle(p.type, this.permitNumbers().get(p.id)); }

  // The number the next permit of this type would get, if signed at that time.
  permitNumberIf(type, signedAt, id = null) {
    const test = { id: id || '_new', type, signedAt, createdAt: Infinity };
    return permitNumbers([...this.data.permits.filter((x) => x.id !== test.id), test], this.data.settings.permitStart).get(test.id);
  }

  // The first number of the year for a type (when the count did not begin in this app).
  setPermitStart(year, type, n) {
    const all = { ...(this.data.settings.permitStart || {}) };
    all[year] = { ...(all[year] || {}), [type]: Math.max(1, Math.floor(Number(n)) || 1) };
    this.data.settings.permitStart = all;
    this.save();
  }

  deletePermit(id) {
    this.data.permits = this.data.permits.filter((x) => x.id !== id);
    this.save();
  }

  permitSigningsOn(day) {
    const out = [];
    const slot = (stamp) => {
      const m = Number(stamp.slice(14, 16)) < 30 ? '00' : '30';
      const start = `${stamp.slice(0, 13)}:${m}`;
      const [h] = stamp.slice(11, 13).split(':').map(Number);
      const end = m === '00' ? `${stamp.slice(0, 13)}:30` : (h === 23 ? `${addDays(stamp.slice(0, 10), 1)}T00:00` : `${stamp.slice(0, 11)}${String(h + 1).padStart(2, '0')}:00`);
      return { start, end };
    };
    for (const p of this.data.permits) {
      for (const [k, what] of [['signedAt', 'signed'], ['closedAt', 'closed']]) {
        if (p[k] && p[k].slice(0, 10) === day) out.push({ ...slot(p[k]), title: `Permit ${what}`, permit: p, at: p[k], what });
      }
    }
    return out.sort((a, b) => a.at.localeCompare(b.at));
  }

  // Was the Chief Officer at work, by the record, at this moment (leaving permits out)?
  // 'work' or 'rest'.
  workOrRestAt(stamp) {
    const day = stamp.slice(0, 10);
    const i = Number(stamp.slice(11, 13)) * 2 + (Number(stamp.slice(14, 16)) >= 30 ? 1 : 0);
    return this.crewDay('co', day, true).slots[i] || this.crewDay('co', day).marks[i] === 'D' ? 'work' : 'rest';
  }

  // Save one person's day as changed by hand. Work periods in it are folded in (parts
  // outside the day stay; a period still running is left alone).
  setCrewDay(id, day, slots) {
    const a = `${day}T00:00`;
    const b = `${addDays(day, 1)}T00:00`;
    const inDay = (w) => (w.who || 'co') === id && !w.drill && w.end && w.start < b && w.end > a; // drills stay, to keep their D
    const old = this.data.work.filter(inDay);
    this.data.work = this.data.work.filter((w) => !inDay(w));
    for (const w of old) {
      if (w.start < a) this.data.work.push({ ...w, id: uid(), end: a });
      if (w.end > b) this.data.work.push({ ...w, id: uid(), start: b });
    }
    this.data.crewDays[id] = { ...(this.data.crewDays[id] || {}), [day]: slots.map((x) => (x ? '1' : '0')).join('') };
    this.save();
  }

  // Back to the usual hours (and stations) for that day.
  resetCrewDay(id, day) {
    if (this.data.crewDays[id]) delete this.data.crewDays[id][day];
    this.save();
  }

  // Every photo id still in use (to-dos, trashed ones too, and port calls).
  photoIds(parts = null) {
    const d = this.data;
    const want = (p) => !parts || parts.includes(p);
    return [...(want('todos') ? d.tasks : []), ...(want('portlog') ? [...d.portLog, ...d.portLog.flatMap((e) => e.docs || [])] : []),
      ...(want('workdone') ? d.workDone || [] : [])].flatMap((x) => x.photos || []);
  }

  // The data for a backup of some parts (all of them: the whole store as it is).
  backupData(parts) {
    const all = Object.keys(BACKUP_PARTS);
    if (all.every((p) => parts.includes(p))) return JSON.parse(JSON.stringify(this.data));
    const out = { version: this.data.version, parts: all.filter((p) => parts.includes(p)) };
    for (const p of out.parts) for (const k of BACKUP_PARTS[p].keys) out[k] = JSON.parse(JSON.stringify(this.data[k]));
    // Port calls without the to-dos: their links to checklist to-dos mean nothing there.
    if (out.portLog && !out.parts.includes('todos')) out.portLog.forEach((e) => { e.todoIds = {}; });
    return out;
  }

  // Restore a backup of some parts: those parts are replaced, the rest stays.
  // ---- Work done (the weekly report) ----
  // workDone: jobs added for the report, [{ id, date, text, photos }].
  // workDoneOff: lines left out of the report, [{ id: 'YYYY-MM-DD|key' }].

  saveWorkDone(fields) {
    const j = { date: this.today(), text: '', photos: [], ...fields };
    j.text = this.caps((j.text || '').trim());
    if (!j.id) { j.id = uid(); j.createdAt = Date.now(); this.data.workDone.push(j); }
    else this.data.workDone = this.data.workDone.map((x) => (x.id === j.id ? j : x));
    this.save();
    return j;
  }

  deleteWorkDone(id) {
    this.data.workDone = this.data.workDone.filter((x) => x.id !== id);
    this.save();
  }

  workLineOff(day, key) { return this.data.workDoneOff.some((x) => x.id === `${day}|${key}`); }

  toggleWorkLine(day, key) {
    const id = `${day}|${key}`;
    this.data.workDoneOff = this.workLineOff(day, key) ? this.data.workDoneOff.filter((x) => x.id !== id) : [...this.data.workDoneOff, { id }];
    this.save();
  }

  // To-dos ticked done on a day (not in the Trash).
  doneOn(day) {
    return this.data.tasks.filter((t) => t.status === 'completed' && t.completedAt && !t.trashed && fmtDay(t.completedAt) === day);
  }

  // ---- Two phones ----

  // What goes to the other phone: everything but the settings that belong to this phone.
  syncData() {
    const d = JSON.parse(JSON.stringify(this.data));
    const keep = {};
    for (const k of SYNC_SETTINGS) if (d.settings[k] !== undefined) keep[k] = d.settings[k];
    d.settings = keep;
    return d;
  }

  // Merges the other phone's data in. Returns { added, changed, removed }.
  syncFrom(remote) {
    const r = mergeData(this.data, normalizeRemote(remote));
    this.data = normalize({ ...r.data, settings: { ...this.data.settings, ...pick(r.data.settings, SYNC_SETTINGS) } });
    this.data.settings.lastSync = Date.now();
    this._items = snapshot(this.data);
    this.save();
    return { added: r.added, changed: r.changed, removed: r.removed };
  }

  restoreParts(obj) {
    const parts = (obj.parts || []).filter((p) => BACKUP_PARTS[p]);
    const merged = { ...this.data };
    for (const p of parts) for (const k of BACKUP_PARTS[p].keys) if (obj[k] !== undefined) merged[k] = obj[k];
    this.data = normalize(merged);
    this._items = null; // what came in keeps its own change times
    this.save();
    // Port calls brought in: their coming checklists go on this phone's to-do list.
    if (parts.includes('portlog') && !parts.includes('todos')) this.syncComingPortCalls();
    return parts;
  }

  lastVisit(port, excludeId = null) {
    const key = (s) => (s || '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '');
    const k = key(port);
    if (!k) return null;
    return this.data.portLog
      .filter((e) => e.id !== excludeId && key(e.port) === k)
      .sort((a, b) => (b.arrival || b.departure || '').localeCompare(a.arrival || a.departure || '') || b.createdAt - a.createdAt)[0] || null;
  }

  // Fill an entry from the last visit: port set-up carries over, and last time's
  // observed density becomes this time's pre-arrival figure.
  // The port call before this one (any port), by date.
  lastCall(excludeId = null) {
    return this.data.portLog
      .filter((e) => e.id !== excludeId && (e.arrival || e.departure))
      .sort((a, b) => (b.arrival || b.departure).localeCompare(a.arrival || a.departure) || b.createdAt - a.createdAt)[0] || null;
  }

  // Fill a new port call from the last one, at whatever port: the cargo and how it was
  // worked carry over; the terminal, side, manifold connection and densities don't.
  copyLastCall(id) {
    const e = this.logEntry(id);
    const last = e && this.lastCall(id);
    if (!last) return null;
    const patch = {};
    for (const k of ['operation', 'cargo', 'cargoUnit', 'manifolds', 'rate', 'rateUnit', 'pumps', 'booster', 'heater', 'cargoTemp']) {
      patch[k] = Array.isArray(last[k]) ? [...last[k]] : last[k];
    }
    this.updateLog(id, patch);
    return last;
  }

  copyLastVisit(id) {
    const e = this.logEntry(id);
    const last = e && this.lastVisit(e.port, id);
    if (!last) return null;
    const patch = { port: last.port };
    for (const k of CARRY_OVER) patch[k] = Array.isArray(last[k]) ? [...last[k]] : last[k];
    patch.densityExpected = last.densityObserved || last.densityExpected || e.densityExpected;
    this.updateLog(id, patch);
    return last;
  }

  // ---- Checklist templates ----

  template(id) { return this.data.templates.find((t) => t.id === id); }

  // portCall: { to: 'arrival' | 'departure', days } adds the checklist to every port call's
  // to-dos, that many days from the arrival or departure date; null for no.
  saveTemplate({ id, title, items, portCall }) {
    title = this.caps(cleanWord(title));
    items = items.map((x) => this.caps(x.trim())).filter(Boolean);
    let t = id && this.template(id);
    if (t) Object.assign(t, { title, items });
    else { t = { id: uid(), title, items }; this.data.templates.push(t); }
    if (portCall !== undefined) {
      if (portCall) t.portCall = { to: portCall.to, days: +portCall.days || 0 };
      else delete t.portCall;
    }
    this.save();
    return t;
  }

  deleteTemplate(id) {
    this.data.templates = this.data.templates.filter((t) => t.id !== id);
    this.save();
  }

  // Add a checklist's items to a to-do, skipping any it already has.
  applyTemplate(taskId, templateId) {
    const t = this.task(taskId);
    const tpl = this.template(templateId);
    if (!t || !tpl) return 0;
    const have = new Set(t.checklist.map((c) => c.title.toLowerCase()));
    const add = tpl.items.filter((x) => !have.has(x.toLowerCase())).map((title) => ({ id: uid(), title, done: false }));
    this.updateTask(taskId, { checklist: [...t.checklist, ...add] });
    return add.length;
  }

  // ---- Certificates ----

  cert(id) { return this.data.certificates.find((c) => c.id === id); }

  addCert(fields = {}) {
    const c = { ...certDefaults(), id: uid(), createdAt: Date.now(), ...fields };
    this.data.certificates.push(c);
    this.syncCert(c.id);
    this.save();
    return c;
  }

  updateCert(id, patch) {
    const c = this.cert(id);
    if (!c) return null;
    Object.assign(c, patch, { updatedAt: Date.now() });
    this.syncCert(id);
    this.save();
    return c;
  }

  deleteCert(id) {
    this.syncCert(id, true);
    this.data.certificates = this.data.certificates.filter((c) => c.id !== id);
    this.save();
  }

  // Each certificate's expiry and survey/endorsement go on the to-do list: "Renew X" with the
  // expiry as its deadline, "X: survey / endorsement" with the survey date, each made
  // certNotice days before (not earlier, so next year's don't crowd the list). They move when the dates change and go (unless started) when a
  // date is cleared or the certificate deleted. One you trash isn't made again for that date.
  syncCert(id, removing = false) {
    const c = this.cert(id);
    if (!c) return;
    const notice = +this.data.settings.certNotice || 30;
    const today = this.today();
    const ids = { ...(c.todoIds || {}) };
    const specs = [
      { key: 'expiry', date: c.expiry, title: `Renew ${c.name}` },
      { key: 'survey', date: c.survey && c.survey !== c.expiry ? c.survey : null, title: `${c.name}: survey / endorsement` },
    ];
    this.batch(() => {
      for (const sp of specs) {
        const t = ids[sp.key] && this.task(ids[sp.key]);
        if (removing || !isDate(sp.date) || !c.name.trim()) {
          if (t && t.status === 'open' && !t.trashed && !t.checklist.some((x) => x.done)) this.trashTask(t.id);
          delete ids[sp.key];
          continue;
        }
        let when = addDays(sp.date, -notice);
        if (when < today) when = today;
        if (t) {
          if (t.trashed && t.deadline === sp.date) continue;
          if (t.status === 'open' && !t.trashed) {
            if (t.deadline !== sp.date || t.title !== sp.title) this.updateTask(t.id, { deadline: sp.date, when, title: sp.title });
            continue;
          }
          if (t.deadline === sp.date) continue; // done for this date
        }
        if (when > today) { delete ids[sp.key]; continue; } // made when its time comes (syncAllCerts each day)
        const notes = [c.number && `Certificate no: ${c.number}`, c.office].filter(Boolean).join('\n');
        ids[sp.key] = this.addTask({ title: sp.title, when, deadline: sp.date, notes, tags: ['Certificates'] }).id;
      }
      c.todoIds = ids;
    });
  }

  // From certs.js readCerts. The same certificate is updated, not added twice: found by its
  // row in the list (extId), or by its reference number when its name was changed. A blank
  // cell never wipes what was filled in on the phone. With `drop`, certificates from an
  // earlier list that are no longer in this one are taken off (ones added by hand stay).
  importCerts(list, { dryRun = false, drop = false } = {}) {
    const res = { added: 0, updated: 0, unchanged: 0, gone: 0 };
    const FIELDS = ['name', 'ref', 'number', 'category', 'term', 'issued', 'expiry', 'survey', 'office', 'remarks'];
    const matched = new Set();
    const byExt = new Set(list.map((x) => x.extId));
    const find = (x) => {
      let c = this.data.certificates.find((y) => y.extId && y.extId === x.extId && !matched.has(y.id));
      if (!c && x.ref) {
        const same = this.data.certificates.filter((y) => y.ref === x.ref && y.extId && !byExt.has(y.extId) && !matched.has(y.id));
        if (same.length === 1) c = same[0];
      }
      if (c) matched.add(c.id);
      return c;
    };
    const run = () => {
      for (const x of list) {
        const c = find(x);
        if (!c) {
          res.added++;
          if (!dryRun) this.addCert(Object.fromEntries([...FIELDS, 'extId'].map((k) => [k, x[k] || certDefaults()[k]])));
          continue;
        }
        const patch = Object.fromEntries(FIELDS.filter((k) => x[k] && x[k] !== c[k]).map((k) => [k, x[k]]));
        if (c.extId !== x.extId) patch.extId = x.extId;
        if (!Object.keys(patch).length) { res.unchanged++; continue; }
        res.updated++;
        if (!dryRun) this.updateCert(c.id, patch);
      }
      const gone = this.data.certificates.filter((c) => c.extId && !matched.has(c.id) && !byExt.has(c.extId));
      res.gone = gone.length;
      if (drop && !dryRun) gone.forEach((c) => this.deleteCert(c.id));
    };
    if (dryRun) run(); else this.batch(run);
    return res;
  }

  // After the reminder lead time changes, and once a day.
  syncAllCerts() {
    if (!this.data.certificates.length) return;
    this.batch(() => this.data.certificates.forEach((c) => this.syncCert(c.id)));
  }

  // ---- Trash, tags, settings, backup ----

  emptyTrash() {
    const gone = new Set(this.data.projects.filter((p) => p.trashed).map((p) => p.id));
    this.data.projects = this.data.projects.filter((p) => !p.trashed);
    this.data.tasks = this.data.tasks.filter((t) => !t.trashed && !gone.has(t.projectId));
    this.save();
  }

  registerTags(tags, save = true) {
    let changed = false;
    for (const raw of tags || []) {
      const tag = this.caps(raw);
      if (tag && !this.data.tags.includes(tag)) { this.data.tags.push(tag); changed = true; }
    }
    if (changed && save) this.save();
  }

  renameTag(from, to) {
    to = this.caps(to.trim());
    if (!to) return;
    this.data.tags = [...new Set(this.data.tags.map((t) => (t === from ? to : t)))];
    for (const t of this.data.tasks) if (t.tags.includes(from)) t.tags = [...new Set(t.tags.map((x) => (x === from ? to : x)))];
    this.save();
  }

  deleteTag(tag) {
    this.data.tags = this.data.tags.filter((t) => t !== tag);
    for (const t of this.data.tasks) t.tags = t.tags.filter((x) => x !== tag);
    this.save();
  }

  setSetting(key, value) {
    this.data.settings[key] = value;
    this.save();
  }

  replaceAll(data) {
    this.data = normalize(data);
    this._items = null;
    if (!this.data.settings.capsApplied) { this.applyCaps(); this.data.settings.capsApplied = true; }
    this.save();
  }
}
