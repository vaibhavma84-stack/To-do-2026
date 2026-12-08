// The data store: one JSON document kept in localStorage on the phone.
// Nothing is sent anywhere.
import { todayStr, nextRepeat, isDate, addDays, diffDays } from './dates.js';
import { fixCaps, cleanWord, DEFAULT_CAPS, DEFAULT_MEANINGS } from './text.js';
import { certDefaults } from './certs.js';
import { BUILT_IN_TEMPLATES, BUILT_IN_REV, BUILT_IN_ADDED, matchTemplate } from './templates.js';

export const STORAGE_KEY = 'todo2026.v1';

export const uid = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);

// capsWords: words always written a set way (see text.js).
// capsApplied: whether text saved before that list existed has been fixed yet.
// templates: saved checklists, [{ id, title, items: [text] }].
// portLog: one entry per port call (see LOG_FIELDS).
export const emptyData = () => ({
  version: 1, tasks: [], projects: [], areas: [], tags: [], templates: [], portLog: [], certificates: [],
  settings: {
    theme: 'system', installHintDismissed: false,
    capsWords: [...DEFAULT_CAPS], capsMeanings: { ...DEFAULT_MEANINGS }, capsApplied: true,
    certNotice: 30, // days before a certificate's survey or expiry that its to-do starts
  },
});

const taskDefaults = () => ({
  title: '', notes: '', checklist: [], tags: [], when: null, evening: false, deadline: null,
  projectId: null, areaId: null, headingId: null, repeat: null, reminder: null, status: 'open',
  completedAt: null, trashed: false, trashedBy: null, extId: null,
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
  densityExpected: '', densityObserved: '', notes: '', todoIds: {},
});

// What carries over from a previous visit to the same port.
const CARRY_OVER = ['terminal', 'operation', 'cargo', 'manifoldConnection', 'side', 'manifolds', 'rate', 'rateUnit',
  'pumps', 'booster', 'heater', 'cargoTemp'];

export function normalize(d) {
  const base = emptyData();
  if (!d || typeof d !== 'object') return base;
  const out = { ...base, ...d };
  for (const k of ['tasks', 'projects', 'areas', 'tags', 'templates', 'portLog', 'certificates']) if (!Array.isArray(out[k])) out[k] = [];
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
    return emptyData();
  }

  // Run several changes and save once at the end.
  batch(fn) {
    this.batching = (this.batching || 0) + 1;
    try { fn(); } finally { this.batching -= 1; }
    if (!this.batching) this.save();
  }

  save() {
    if (this.batching) return;
    this.saveError = null;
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
    let changed = false;
    this.batch(() => {
      for (const sp of specs) {
        const t = ids[sp.key] && this.task(ids[sp.key]);
        if (removing || !isDate(sp.date) || !port) {
          if (t && t.status === 'open' && !t.trashed && !t.checklist.some((c) => c.done)) this.trashTask(t.id);
          if (ids[sp.key]) { delete ids[sp.key]; changed = true; }
          continue;
        }
        if (ids[sp.key]) {
          if (t && !t.trashed && t.status === 'open' && (t.when !== sp.date || t.title !== sp.title)) this.updateTask(t.id, { when: sp.date, title: sp.title });
          continue;
        }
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

  // After a checklist's port call setting changes: update port calls still to come.
  syncComingPortCalls() {
    const today = this.today();
    this.batch(() => {
      for (const e of this.data.portLog) if ((e.departure || e.arrival || '') >= today) this.syncPortCall(e.id);
    });
  }

  // ---- Certificates ----

  cert(id) { return this.data.certificates.find((c) => c.id === id); }

  addCert(fields = {}) {
    const c = { ...certDefaults(), id: uid(), createdAt: Date.now(), ...fields };
    c.name = this.caps(c.name);
    this.data.certificates.push(c);
    this.syncCert(c.id);
    this.save();
    return c;
  }

  updateCert(id, patch, sync = true) {
    const c = this.cert(id);
    if (!c) return null;
    Object.assign(c, patch, { updatedAt: Date.now() });
    if (sync) this.syncCert(id);
    this.save();
    return c;
  }

  deleteCert(id) {
    this.syncCert(id, true);
    this.data.certificates = this.data.certificates.filter((c) => c.id !== id);
    this.save();
  }

  // Each certificate's survey/endorsement and expiry go on the to-do list: "Renew X" with
  // the expiry date as its deadline, and "X: survey / endorsement" with the survey date,
  // each starting certNotice days before. They move when the dates change; removed
  // (unless started) when a date is cleared or the certificate deleted. One you trash
  // yourself isn't made again for the same date.
  syncCert(id, removing = false) {
    const c = this.cert(id);
    if (!c) return;
    const notice = +this.data.settings.certNotice || 30;
    const today = this.today();
    const ids = { ...(c.todoIds || {}) };
    const specs = [
      { key: 'expiry', date: c.expiry, title: this.caps(`Renew ${c.name}`) },
      { key: 'survey', date: c.survey && c.survey !== c.expiry ? c.survey : null, title: this.caps(`${c.name}: survey / endorsement`) },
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
          // Done (or trashed) for an earlier date: a new date gets a new to-do.
          if (t.deadline === sp.date) continue;
        }
        const notes = [c.number && `Certificate no: ${c.number}`, c.issuedBy && `Issued by: ${c.issuedBy}`].filter(Boolean).join('\n');
        ids[sp.key] = this.addTask({ title: sp.title, when, deadline: sp.date, notes, tags: ['Certificates'] }).id;
      }
      c.todoIds = ids;
    });
  }

  // From certs.js buildCerts. The same certificate (extId) is updated, not added twice.
  importCerts(list, { dryRun = false } = {}) {
    const res = { added: 0, updated: 0, unchanged: 0 };
    const FIELDS = ['name', 'number', 'issuedBy', 'category', 'issued', 'expiry', 'survey', 'remarks'];
    const run = () => {
      for (const x of list) {
        const c = this.data.certificates.find((y) => y.extId && y.extId === x.extId);
        if (!c) { res.added++; if (!dryRun) this.addCert(Object.fromEntries([...FIELDS, 'extId'].map((k) => [k, x[k] ?? (k in certDefaults() ? certDefaults()[k] : null)]))); continue; }
        const patch = Object.fromEntries(FIELDS.filter((k) => (x[k] || null) !== (c[k] || null) && !(k === 'name' && this.caps(x.name) === c.name)).map((k) => [k, x[k]]));
        if (!Object.keys(patch).length) { res.unchanged++; continue; }
        res.updated++;
        if (!dryRun) this.updateCert(c.id, patch);
      }
    };
    if (dryRun) run(); else this.batch(run);
    return res;
  }

  // After the reminder lead time changes.
  syncAllCerts() {
    this.batch(() => this.data.certificates.forEach((c) => this.syncCert(c.id)));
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
    if (!this.data.settings.capsApplied) { this.applyCaps(); this.data.settings.capsApplied = true; }
    this.save();
  }
}
