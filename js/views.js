// What each list shows. Pure functions of the data, so they can be tested.
// ctx = { today: 'YYYY-MM-DD', keep: Set of to-do ids just checked off, which stay
// visible in place until you leave the list (they then move to the Logbook).
import { isDate, addDays, fmt } from './dates.js';
import { expandQuery } from './text.js';
import { searchLog } from './portlog.js';
import { DOC_TYPES, PERMIT_TYPES, PERMIT_FULL, permitNumbers, permitTitle } from './sof.js';

const byOrder = (a, b) => (a.order || 0) - (b.order || 0);
export const sortTasks = (list) => list.slice().sort(byOrder);

export const live = (t, ctx) => !t.trashed && (t.status === 'open' || !!(ctx.keep && ctx.keep.has(t.id)));
export const projectById = (d, id) => d.projects.find((p) => p.id === id);
export const projectOpen = (p) => !!p && !p.trashed && p.status === 'open';
export const projectAvailable = (p, ctx) =>
  projectOpen(p) && p.when !== 'someday' && !(isDate(p.when) && p.when > ctx.today);

function inLiveProject(d, t) {
  if (!t.projectId) return true;
  const p = projectById(d, t.projectId);
  return !!p && !p.trashed && p.status === 'open';
}

export const isInbox = (t) => !t.projectId && !t.areaId && !t.when;

export function inboxTasks(d, ctx) {
  return sortTasks(d.tasks.filter((t) => live(t, ctx) && isInbox(t)));
}

export const isTodayTask = (t, ctx) =>
  (isDate(t.when) && t.when <= ctx.today) || (!!t.deadline && t.deadline <= ctx.today);

export function todayTasks(d, ctx) {
  const list = sortTasks(d.tasks.filter((t) => live(t, ctx) && inLiveProject(d, t) && isTodayTask(t, ctx)));
  return { day: list.filter((t) => !t.evening), evening: list.filter((t) => t.evening) };
}

export function todayProjects(d, ctx) {
  return d.projects
    .filter((p) => projectOpen(p) && ((isDate(p.when) && p.when <= ctx.today) || (p.deadline && p.deadline <= ctx.today)))
    .sort(byOrder);
}

export function counts(d, today) {
  const ctx = { today, keep: null };
  const t = todayTasks(d, ctx);
  const all = [...t.day, ...t.evening];
  return {
    inbox: inboxTasks(d, ctx).length,
    today: all.length,
    due: all.filter((x) => x.deadline && x.deadline <= today).length,
  };
}

function sortItems(items) {
  const rank = (it) => (it.type === 'project' ? 0 : 1);
  return items.sort((a, b) => rank(a) - rank(b) || byOrder(a.task || a.project, b.task || b.project));
}

// The next `days` days one by one, then later items month by month.
export function upcoming(d, ctx, days = 7) {
  const map = new Map();
  const add = (date, item) => { if (!map.has(date)) map.set(date, []); map.get(date).push(item); };
  for (const t of d.tasks) {
    if (!live(t, ctx) || !inLiveProject(d, t)) continue;
    if (isDate(t.when) && t.when > ctx.today) add(t.when, { type: 'task', task: t, kind: 'when' });
    if (t.deadline && t.deadline > ctx.today && t.deadline !== t.when) add(t.deadline, { type: 'task', task: t, kind: 'deadline' });
  }
  for (const p of d.projects) {
    if (!projectOpen(p)) continue;
    if (isDate(p.when) && p.when > ctx.today) add(p.when, { type: 'project', project: p, kind: 'when' });
    if (p.deadline && p.deadline > ctx.today && p.deadline !== p.when) add(p.deadline, { type: 'project', project: p, kind: 'deadline' });
  }
  const groups = [];
  for (let i = 1; i <= days; i++) {
    const date = addDays(ctx.today, i);
    groups.push({ kind: 'day', date, items: sortItems(map.get(date) || []) });
    map.delete(date);
  }
  const months = new Map();
  for (const date of [...map.keys()].sort()) {
    const key = date.slice(0, 7);
    if (!months.has(key)) months.set(key, []);
    months.get(key).push(...sortItems(map.get(date)).map((it) => ({ ...it, date })));
  }
  for (const [month, items] of months) groups.push({ kind: 'month', month, items });
  return groups;
}

// Group to-dos the way Things lays out Anytime and Someday: loose ones first,
// then projects without an area, then each area with its own to-dos and projects.
export function groupByList(d, tasks, extraProjects = []) {
  const loose = [];
  const byProject = new Map();
  const byArea = new Map();
  const push = (m, k, v) => { if (!m.has(k)) m.set(k, []); m.get(k).push(v); };
  for (const t of tasks) {
    if (t.projectId) push(byProject, t.projectId, t);
    else if (t.areaId) push(byArea, t.areaId, t);
    else loose.push(t);
  }
  for (const p of extraProjects) if (!byProject.has(p.id)) byProject.set(p.id, []);
  const projects = [...byProject.entries()]
    .map(([id, ts]) => ({ project: projectById(d, id), tasks: sortTasks(ts) }))
    .filter((g) => g.project)
    .sort((a, b) => byOrder(a.project, b.project));
  const areaIds = new Set(d.areas.map((a) => a.id));
  const areas = d.areas.slice().sort(byOrder)
    .map((a) => ({ area: a, tasks: sortTasks(byArea.get(a.id) || []), projects: projects.filter((g) => g.project.areaId === a.id) }))
    .filter((g) => g.tasks.length || g.projects.length);
  return { loose: sortTasks(loose), projects: projects.filter((g) => !areaIds.has(g.project.areaId)), areas };
}

export function anytime(d, ctx) {
  const areaIds = new Set(d.areas.map((a) => a.id));
  const tasks = d.tasks.filter((t) => live(t, ctx)
    && t.when !== 'someday'
    && !(isDate(t.when) && t.when > ctx.today)
    && !isInbox(t)
    && (!t.projectId || projectAvailable(projectById(d, t.projectId), ctx))
    && (!t.areaId || areaIds.has(t.areaId)));
  return groupByList(d, tasks, d.projects.filter((p) => projectAvailable(p, ctx)));
}

export function someday(d, ctx) {
  const tasks = d.tasks.filter((t) => live(t, ctx) && t.when === 'someday' && inLiveProject(d, t));
  return groupByList(d, tasks, d.projects.filter((p) => projectOpen(p) && p.when === 'someday'));
}

export function logbook(d) {
  const items = [
    ...d.tasks.filter((t) => !t.trashed && t.status !== 'open').map((t) => ({ type: 'task', task: t, at: t.completedAt || 0 })),
    ...d.projects.filter((p) => !p.trashed && p.status !== 'open').map((p) => ({ type: 'project', project: p, at: p.completedAt || 0 })),
  ].sort((a, b) => b.at - a.at);
  const groups = [];
  for (const it of items) {
    const date = fmt(new Date(it.at));
    if (!groups.length || groups[groups.length - 1].date !== date) groups.push({ date, items: [] });
    groups[groups.length - 1].items.push(it);
  }
  return groups;
}

export function trash(d) {
  const trashedProjects = d.projects.filter((p) => p.trashed);
  const ids = new Set(trashedProjects.map((p) => p.id));
  return {
    projects: trashedProjects,
    tasks: sortTasks(d.tasks.filter((t) => t.trashed && !(t.trashedBy && ids.has(t.trashedBy)))),
  };
}

export function projectProgress(d, p) {
  const ts = d.tasks.filter((t) => t.projectId === p.id && !t.trashed);
  const done = ts.filter((t) => t.status !== 'open').length;
  return { total: ts.length, done, open: ts.length - done, ratio: p.status !== 'open' ? 1 : ts.length ? done / ts.length : 0 };
}

export function projectContents(d, p, ctx) {
  const ts = d.tasks.filter((t) => t.projectId === p.id && !t.trashed);
  const open = sortTasks(ts.filter((t) => live(t, ctx)));
  const headingIds = new Set(p.headings.map((h) => h.id));
  return {
    loose: open.filter((t) => !headingIds.has(t.headingId)),
    headings: p.headings.map((h) => ({ heading: h, tasks: open.filter((t) => t.headingId === h.id) })),
    done: ts.filter((t) => t.status !== 'open' && !(ctx.keep && ctx.keep.has(t.id)))
      .sort((a, b) => (b.completedAt || 0) - (a.completedAt || 0)),
    open,
  };
}

export function areaContents(d, a, ctx) {
  return {
    tasks: sortTasks(d.tasks.filter((t) => t.areaId === a.id && !t.projectId && live(t, ctx))),
    projects: d.projects.filter((p) => p.areaId === a.id && projectOpen(p)).sort(byOrder),
  };
}

export function sidebarProjects(d) {
  return d.projects.filter(projectOpen).sort(byOrder);
}

export function search(d, query) {
  const q = query.trim().toLowerCase();
  if (!q) return { tasks: [], projects: [], areas: [], log: [], sof: [], docs: [], permits: [] };
  // Short forms and what they stand for match each other (BWRB = ballast water record book).
  const qs = expandQuery(q, d.settings && d.settings.capsMeanings);
  const has = (s) => { const t = (s || '').toLowerCase(); return qs.some((x) => t.includes(x)); };
  // Statement of Facts entries and documents: the whole phrase, or every word of it
  // ("pilot delay" finds "Pilot boarding delayed"), newest first.
  const words = q.split(/\s+/).filter(Boolean);
  const hasAll = (s) => { const t = (s || '').toLowerCase(); return has(t) || (words.length > 1 && words.every((w) => expandQuery(w, d.settings && d.settings.capsMeanings).some((x) => t.includes(x)))); };
  const sof = [];
  const docs = [];
  for (const e of d.portLog || []) {
    for (const x of e.sof || []) if (hasAll(x.text)) sof.push({ ...x, date: x.date || e.arrival, callId: e.id, port: e.port });
    for (const doc of e.docs || []) {
      if (hasAll([DOC_TYPES[doc.type], doc.type === 'lop' ? 'LOP' : '', doc.subject, doc.notes].join(' '))) docs.push({ ...doc, date: doc.date || e.arrival, callId: e.id, port: e.port });
    }
  }
  const newest = (a, b) => `${b.date || ''}${b.time || ''}`.localeCompare(`${a.date || ''}${a.time || ''}`);
  const nums = permitNumbers(d.permits || [], d.settings?.permitStart);
  return {
    permits: (d.permits || []).filter((p) => hasAll([permitTitle(p.type, nums.get(p.id)), PERMIT_FULL[p.type], p.job].join(' ')))
      .sort((a, b) => (b.signedAt || '').localeCompare(a.signedAt || '')).slice(0, 50),
    sof: sof.sort(newest).slice(0, 100),
    docs: docs.sort(newest).slice(0, 50),
    log: searchLog(d.portLog || [], qs).slice(0, 20),
    areas: d.areas.filter((a) => has(a.title)),
    projects: d.projects.filter((p) => !p.trashed && (has(p.title) || has(p.notes))),
    tasks: d.tasks.filter((t) => !t.trashed && (has(t.title) || has(t.notes)
      || t.checklist.some((c) => has(c.title)) || t.tags.some(has)))
      .sort((a, b) => (a.status === 'open' ? 0 : 1) - (b.status === 'open' ? 0 : 1) || byOrder(a, b))
      .slice(0, 60),
  };
}

// ---- Morning briefing ----

const isJob = (t) => (t.extId || '').startsWith('shippalm:');

// Everything worth saying at the morning meeting, from what's already in the app.
// The port call: in port now, else the next one. Port call checklist to-dos and
// ShipPalm jobs are counted on their own, so they aren't listed twice.
export function briefing(d, ctx, { week = 7 } = {}) {
  const today = ctx.today;
  const soon = addDays(today, week);
  const open = d.tasks.filter((t) => !t.trashed && t.status === 'open' && inLiveProject(d, t));
  const portTodoIds = new Set(d.portLog.flatMap((e) => Object.values(e.todoIds || {})));

  const dated = d.portLog.filter((e) => e.arrival || e.departure).slice()
    .sort((a, b) => (b.arrival || b.departure).localeCompare(a.arrival || a.departure));
  const current = dated.find((e) => e.arrival && e.arrival <= today && (!e.departure || e.departure >= today));
  const inPort = current && !dated.some((x) => x !== current && (x.arrival || '') > current.arrival && (x.arrival || '') <= today) ? current : null;
  const next = dated.filter((e) => (e.arrival || e.departure) > today).sort((a, b) => (a.arrival || a.departure).localeCompare(b.arrival || b.departure))[0] || null;
  const portChecklists = (e) => (e ? Object.values(e.todoIds || {}).map((id) => d.tasks.find((t) => t.id === id)).filter((t) => t && !t.trashed) : []);

  const jobs = open.filter(isJob);
  const rest = open.filter((t) => !isJob(t) && !portTodoIds.has(t.id));
  const byDeadline = (a, b) => a.deadline.localeCompare(b.deadline);
  return {
    today,
    inPort,
    next,
    portChecklists: portChecklists(inPort || next).sort((a, b) => (a.when || '').localeCompare(b.when || '')),
    overdue: rest.filter((t) => t.deadline && t.deadline < today).sort(byDeadline),
    dueToday: rest.filter((t) => t.deadline === today),
    todayList: sortTasks(rest.filter((t) => isDate(t.when) && t.when <= today && !(t.deadline && t.deadline <= today))),
    reminders: rest.filter((t) => t.reminder && t.when === today).sort((a, b) => a.reminder.localeCompare(b.reminder)),
    week: rest.filter((t) => t.deadline && t.deadline > today && t.deadline <= soon).sort(byDeadline),
    jobsOverdue: jobs.filter((t) => t.deadline && t.deadline < today).sort(byDeadline),
    jobsWeek: jobs.filter((t) => t.deadline && t.deadline >= today && t.deadline <= soon).sort(byDeadline),
    inbox: inboxTasks(d, ctx).length,
  };
}
