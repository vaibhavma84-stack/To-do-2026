import { Store, uid } from './store.js';
import * as V from './views.js';
import * as D from './dates.js';

// ---------- setup ----------

function safeStorage() {
  try { localStorage.setItem('__t', '1'); localStorage.removeItem('__t'); return localStorage; }
  catch { return null; }
}

const store = new Store(safeStorage());
const S = { route: parseHash(), keep: new Set(), tag: null, showLogged: false };
const main = document.getElementById('main');
const fab = document.getElementById('fab');
const ctx = () => ({ today: store.today(), keep: S.keep });
const data = () => store.data;

const VIEWS = {
  inbox: { title: 'Inbox', icon: 'inbox' },
  today: { title: 'Today', icon: 'sun' },
  upcoming: { title: 'Upcoming', icon: 'calendar' },
  anytime: { title: 'Anytime', icon: 'layers' },
  someday: { title: 'Someday', icon: 'box' },
  logbook: { title: 'Logbook', icon: 'book' },
  trash: { title: 'Trash', icon: 'trash' },
};

// ---------- small helpers ----------

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

const ICONS = {
  inbox: '<path d="M3 13h5l1.5 3h5l1.5-3h5"/><path d="M5.5 5h13L21 13v6H3v-6z"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2.5v2M12 19.5v2M4.6 4.6l1.4 1.4M18 18l1.4 1.4M2.5 12h2M19.5 12h2M4.6 19.4 6 18M18 6l1.4-1.4"/>',
  moon: '<path d="M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5z"/>',
  calendar: '<rect x="3" y="5" width="18" height="16" rx="2.5"/><path d="M3 10h18M8 3v4M16 3v4"/>',
  layers: '<path d="m12 3 9 5-9 5-9-5z"/><path d="m3 13 9 5 9-5"/>',
  box: '<rect x="3" y="4" width="18" height="5" rx="1.2"/><path d="M5 9v10a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1V9M10 13h4"/>',
  book: '<path d="M5 4h11a3 3 0 0 1 3 3v13H8a3 3 0 0 1-3-3z"/><path d="m9 12 2 2 4-4"/>',
  trash: '<path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3"/>',
  sliders: '<path d="M4 6h9M17 6h3M4 12h3M11 12h9M4 18h11M19 18h1"/><circle cx="15" cy="6" r="2"/><circle cx="9" cy="12" r="2"/><circle cx="17" cy="18" r="2"/>',
  search: '<circle cx="11" cy="11" r="7"/><path d="m20 20-4-4"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  back: '<path d="m15 5-7 7 7 7"/>',
  more: '<circle cx="5" cy="12" r="1.3"/><circle cx="12" cy="12" r="1.3"/><circle cx="19" cy="12" r="1.3"/>',
  flag: '<path d="M5 21V4M5 4h12l-2.5 4L17 12H5"/>',
  tag: '<path d="M3 12V4h8l10 10-8 8z"/><circle cx="7.5" cy="8.5" r="1.3"/>',
  repeat: '<path d="m17 2 3 3-3 3"/><path d="M4 11V9a4 4 0 0 1 4-4h12M7 22l-3-3 3-3"/><path d="M20 13v2a4 4 0 0 1-4 4H4"/>',
  list: '<path d="M9 6h12M9 12h12M9 18h12"/><circle cx="4.5" cy="6" r=".6"/><circle cx="4.5" cy="12" r=".6"/><circle cx="4.5" cy="18" r=".6"/>',
  notes: '<path d="M6 3h9l4 4v14H6z"/><path d="M9 11h7M9 15h7M9 19h4"/>',
  checklist: '<path d="m3 6 2 2 3-3M3 13l2 2 3-3M12 7h9M12 14h9M12 20h9"/>',
  area: '<path d="m12 2.5 8.5 4.75v9.5L12 21.5l-8.5-4.75v-9.5z"/><path d="m3.5 7.25 8.5 4.75 8.5-4.75M12 12v9.5"/>',
  x: '<path d="M6 6l12 12M18 6 6 18"/>',
  check: '<path d="m5 12.5 4.5 4.5L19 7"/>',
  chevron: '<path d="m9 6 6 6-6 6"/>',
  copy: '<rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V5a1 1 0 0 0-1-1H5a1 1 0 0 0-1 1v10a1 1 0 0 0 1 1h3"/>',
  restore: '<path d="M4 4v6h6"/><path d="M4.5 15a8 8 0 1 0 1.9-8.3L4 10"/>',
  edit: '<path d="M4 20h4L19 9l-4-4L4 16z"/><path d="m13.5 6.5 4 4"/>',
  heading: '<path d="M5 5v14M19 5v14M5 12h14"/>',
  move: '<path d="M5 12h14M13 6l6 6-6 6"/>',
  circleX: '<circle cx="12" cy="12" r="9"/><path d="m9 9 6 6M15 9l-6 6"/>',
  download: '<path d="M12 4v11M7 10l5 5 5-5M5 20h14"/>',
  upload: '<path d="M12 15V4M7 9l5-5 5 5M5 20h14"/>',
  share: '<path d="M12 3v12M8 7l4-4 4 4"/><path d="M6 11H5v10h14V11h-1"/>',
};
const icon = (n, cls = '') => `<svg class="ic ${cls}" viewBox="0 0 24 24" aria-hidden="true">${ICONS[n] || ''}</svg>`;

function autosize(el) { el.style.height = 'auto'; el.style.height = el.scrollHeight + 'px'; }

function parseHash() {
  const [view, id] = location.hash.replace(/^#\/?/, '').split('/');
  return { view: view || 'home', id };
}
function go(h) { location.hash = h ? '#/' + h : '#/'; }

// ---------- toast ----------

let toastTimer;
function toast(msg, undo) {
  const el = document.getElementById('toast');
  el.innerHTML = `<span>${esc(msg)}</span>${undo ? '<button type="button">Undo</button>' : ''}`;
  if (undo) el.querySelector('button').onclick = () => { undo(); el.classList.remove('show'); };
  el.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('show'), 3500);
}

// ---------- sheets (bottom panels) ----------

const stack = [];

function fitViewport() {
  const vv = window.visualViewport;
  for (const s of stack) {
    if (vv) { s.wrap.style.height = vv.height + 'px'; s.wrap.style.top = vv.offsetTop + 'px'; }
  }
}
window.visualViewport?.addEventListener('resize', fitViewport);
window.visualViewport?.addEventListener('scroll', fitViewport);

function openSheet({ html, mount, cls = '', onClose }) {
  const wrap = document.createElement('div');
  wrap.className = 'sheet-wrap';
  wrap.innerHTML = `<div class="sheet-backdrop"></div><div class="sheet ${cls}" role="dialog" aria-modal="true"><div class="grabber"></div><div class="sheet-content"></div></div>`;
  document.body.append(wrap);
  const sheet = {
    wrap,
    el: wrap.querySelector('.sheet-content'),
    refresh(h) {
      const n = document.createElement('div');
      n.className = 'sheet-content';
      n.innerHTML = h;
      this.el.replaceWith(n);
      this.el = n;
      mount && mount(n, sheet);
    },
    close() {
      if (sheet.closed) return;
      sheet.closed = true;
      document.activeElement?.blur?.();
      wrap.classList.remove('open');
      stack.splice(stack.indexOf(sheet), 1);
      if (!stack.length) document.body.classList.remove('sheet-open');
      setTimeout(() => wrap.remove(), 280);
      onClose && onClose();
    },
  };
  stack.push(sheet);
  document.body.classList.add('sheet-open');
  sheet.el.innerHTML = html;
  fitViewport();
  mount && mount(sheet.el, sheet);
  wrap.querySelector('.sheet-backdrop').addEventListener('click', () => sheet.close());
  requestAnimationFrame(() => requestAnimationFrame(() => wrap.classList.add('open')));
  return sheet;
}

function actionSheet(title, items) {
  items = items.filter(Boolean);
  const html = `${title ? `<div class="as-title">${esc(title)}</div>` : ''}
    <div class="as-group">${items.map((it, i) => `<button type="button" class="as-item ${it.danger ? 'danger' : ''}" data-i="${i}">${it.icon ? icon(it.icon) : ''}<span>${esc(it.label)}</span></button>`).join('')}</div>
    <button type="button" class="as-item cancel" data-i="-1">Cancel</button>`;
  openSheet({
    cls: 'actions', html,
    mount: (el, sh) => el.addEventListener('click', (e) => {
      const b = e.target.closest('[data-i]');
      if (!b) return;
      sh.close();
      const it = items[+b.dataset.i];
      if (it) it.fn();
    }),
  });
}

const confirmSheet = (msg, label, fn) => actionSheet(msg, [{ label, danger: true, fn }]);

function inputSheet({ title, value = '', placeholder = '', multiline = false, saveLabel = 'Save', onSave }) {
  const field = multiline
    ? `<textarea class="in-field" rows="5" placeholder="${esc(placeholder)}">${esc(value)}</textarea>`
    : `<input class="in-field" type="text" value="${esc(value)}" placeholder="${esc(placeholder)}" enterkeyhint="done" autocomplete="off">`;
  openSheet({
    cls: 'input',
    html: `<div class="sheet-bar"><button type="button" class="text-btn" data-x="cancel">Cancel</button><span class="sheet-title">${esc(title)}</span><button type="button" class="text-btn strong" data-x="save">${esc(saveLabel)}</button></div>${field}`,
    mount: (el, sh) => {
      const f = el.querySelector('.in-field');
      f.focus();
      if (!multiline) f.select();
      const save = () => { const v = f.value.trim(); sh.close(); onSave(v); };
      f.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !multiline) { e.preventDefault(); save(); } });
      el.addEventListener('click', (e) => {
        const b = e.target.closest('[data-x]');
        if (!b) return;
        if (b.dataset.x === 'save') save(); else sh.close();
      });
    },
  });
}

// ---------- pickers ----------

function calendarHTML(month, value, today, minDate) {
  const [y, m] = month.split('-').map(Number);
  const startWd = (new Date(y, m - 1, 1).getDay() + 6) % 7;
  const daysIn = new Date(y, m, 0).getDate();
  const prevOk = !minDate || month > minDate.slice(0, 7);
  let cells = ['M', 'T', 'W', 'T', 'F', 'S', 'S'].map((d) => `<span class="cal-wd">${d}</span>`).join('');
  for (let i = 0; i < startWd; i++) cells += '<span></span>';
  for (let day = 1; day <= daysIn; day++) {
    const date = `${month}-${String(day).padStart(2, '0')}`;
    const cls = [date === today ? 'today' : '', date === value ? 'sel' : '', minDate && date < minDate ? 'past' : ''].join(' ');
    cells += minDate && date < minDate
      ? `<span class="cal-day ${cls}">${day}</span>`
      : `<button type="button" class="cal-day ${cls}" data-day="${date}">${date === today ? icon('sun') : day}</button>`;
  }
  return `<div class="cal-head"><button type="button" class="icon-btn" data-nav="-1" ${prevOk ? '' : 'disabled'} aria-label="Previous month">${icon('back')}</button>
    <span>${D.MONTHS[m - 1]} ${y}</span>
    <button type="button" class="icon-btn flip" data-nav="1" aria-label="Next month">${icon('back')}</button></div>
    <div class="cal-grid">${cells}</div>`;
}

// Options are { label, icon, color, v } where v is [date|'someday'|null, evening].
function calendarSheet({ title, value, top = [], bottom = [], minDate = null, onPick }) {
  const today = store.today();
  let month = (D.isDate(value) ? value : today).slice(0, 7);
  const opt = (o, i, g) => `<button type="button" class="pick-item" data-g="${g}" data-i="${i}">${icon(o.icon, 'c-' + (o.color || 'muted'))}<span>${esc(o.label)}</span>${o.selected ? icon('check', 'sel-ic') : ''}</button>`;
  openSheet({
    cls: 'picker',
    html: `<div class="sheet-bar"><span class="sheet-title left">${esc(title)}</span><button type="button" class="text-btn" data-x="1">Cancel</button></div>
      ${top.length ? `<div class="pick-list">${top.map((o, i) => opt(o, i, 't')).join('')}</div>` : ''}
      <div class="cal"></div>
      ${bottom.length ? `<div class="pick-list">${bottom.map((o, i) => opt(o, i, 'b')).join('')}</div>` : ''}`,
    mount: (el, sh) => {
      const cal = el.querySelector('.cal');
      const draw = () => { cal.innerHTML = calendarHTML(month, value, today, minDate); };
      draw();
      el.addEventListener('click', (e) => {
        const b = e.target.closest('[data-g],[data-day],[data-nav],[data-x]');
        if (!b || b.disabled) return;
        if (b.dataset.x) return sh.close();
        if (b.dataset.nav) { month = D.shiftMonth(month, +b.dataset.nav); draw(); return; }
        sh.close();
        if (b.dataset.day) onPick([b.dataset.day, false]);
        else onPick((b.dataset.g === 't' ? top : bottom)[+b.dataset.i].v);
      });
    },
  });
}

function pickWhen(item, onPick, { evening = true, title = 'When' } = {}) {
  const today = store.today();
  const isToday = item.when === today;
  calendarSheet({
    title,
    value: item.when,
    minDate: today,
    top: [
      { label: 'Today', icon: 'sun', color: 'today', v: [today, false], selected: isToday && !item.evening },
      evening && { label: 'This Evening', icon: 'moon', color: 'evening', v: [today, true], selected: isToday && item.evening },
    ].filter(Boolean),
    bottom: [
      { label: 'Someday', icon: 'box', color: 'someday', v: ['someday', false], selected: item.when === 'someday' },
      item.when && { label: 'Clear', icon: 'circleX', color: 'muted', v: [null, false] },
    ].filter(Boolean),
    onPick: ([when, ev]) => onPick(when, ev),
  });
}

function pickDeadline(value, onPick) {
  calendarSheet({
    title: 'Deadline',
    value,
    bottom: value ? [{ label: 'Clear Deadline', icon: 'circleX', color: 'muted', v: [null] }] : [],
    onPick: ([d]) => onPick(d),
  });
}

function pickTags(current, onChange) {
  const sel = new Set(current);
  const listHTML = () => {
    const tags = data().tags.slice().sort((a, b) => a.localeCompare(b));
    return tags.length
      ? tags.map((t) => `<button type="button" class="pick-item" data-tag="${esc(t)}">${icon('tag', 'c-muted')}<span>${esc(t)}</span>${sel.has(t) ? icon('check', 'sel-ic') : ''}</button>`).join('')
      : '<div class="muted pad">No tags yet. Create one below.</div>';
  };
  openSheet({
    cls: 'picker',
    html: `<div class="sheet-bar"><span class="sheet-title left">Tags</span><button type="button" class="text-btn strong" data-x="1">Done</button></div>
      <div class="pick-list tag-list">${listHTML()}</div>
      <div class="new-tag"><input type="text" placeholder="New tag" enterkeyhint="done" autocomplete="off"><button type="button" class="text-btn strong" data-add="1">Add</button></div>`,
    mount: (el, sh) => {
      const list = el.querySelector('.tag-list');
      const input = el.querySelector('input');
      const add = () => {
        const name = input.value.trim().replace(/^#/, '');
        if (!name) return;
        store.registerTags([name]);
        sel.add(name);
        input.value = '';
        onChange([...sel]);
        list.innerHTML = listHTML();
      };
      input.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); add(); } });
      el.addEventListener('click', (e) => {
        if (e.target.closest('[data-x]')) return sh.close();
        if (e.target.closest('[data-add]')) return add();
        const b = e.target.closest('[data-tag]');
        if (!b) return;
        const t = b.dataset.tag;
        if (sel.has(t)) sel.delete(t); else sel.add(t);
        onChange([...sel]);
        list.innerHTML = listHTML();
      });
    },
  });
}

// Move a to-do: Inbox, an area, a project, or a heading inside a project.
function pickList(item, onPick, { allowProjects = true, title = 'Move' } = {}) {
  const d = data();
  const rows = [];
  const row = (label, ic, dest, selected, indent = 0) => {
    rows.push({ dest });
    return `<button type="button" class="pick-item indent-${indent}" data-r="${rows.length - 1}">${ic}<span>${esc(label)}</span>${selected ? icon('check', 'sel-ic') : ''}</button>`;
  };
  let html = '';
  if (allowProjects) html += row('Inbox', icon('inbox', 'c-inbox'), { projectId: null, areaId: null, headingId: null }, !item.projectId && !item.areaId);
  else html += row('No Area', icon('circleX', 'c-muted'), { areaId: null }, !item.areaId);
  const projectRows = (p, indent) => {
    let h = row(p.title || 'New Project', ring(p), { projectId: p.id, areaId: null, headingId: null }, item.projectId === p.id && !item.headingId, indent);
    for (const hd of p.headings) h += row(hd.title || 'Heading', icon('heading', 'c-muted'), { projectId: p.id, areaId: null, headingId: hd.id }, item.headingId === hd.id, indent + 1);
    return h;
  };
  const projects = V.sidebarProjects(d);
  const areaIds = new Set(d.areas.map((a) => a.id));
  if (allowProjects) for (const p of projects.filter((x) => !areaIds.has(x.areaId))) html += projectRows(p, 0);
  for (const a of d.areas.slice().sort((x, y) => x.order - y.order)) {
    html += row(a.title, icon('area', 'c-area'), allowProjects ? { areaId: a.id, projectId: null, headingId: null } : { areaId: a.id },
      allowProjects ? item.areaId === a.id && !item.projectId : item.areaId === a.id);
    if (allowProjects) for (const p of projects.filter((x) => x.areaId === a.id)) html += projectRows(p, 1);
  }
  openSheet({
    cls: 'picker',
    html: `<div class="sheet-bar"><span class="sheet-title left">${esc(title)}</span><button type="button" class="text-btn" data-x="1">Cancel</button></div><div class="pick-list">${html}</div>`,
    mount: (el, sh) => el.addEventListener('click', (e) => {
      if (e.target.closest('[data-x]')) return sh.close();
      const b = e.target.closest('[data-r]');
      if (!b) return;
      sh.close();
      onPick(rows[+b.dataset.r].dest);
    }),
  });
}

function pickRepeat(current, onPick) {
  const opts = [
    { label: 'Never', v: null },
    { label: 'Every day', v: { every: 1, unit: 'day' } },
    { label: 'Every week', v: { every: 1, unit: 'week' } },
    { label: 'Every 2 weeks', v: { every: 2, unit: 'week' } },
    { label: 'Every month', v: { every: 1, unit: 'month' } },
    { label: 'Every year', v: { every: 1, unit: 'year' } },
  ];
  const same = (a, b) => (!a && !b) || (a && b && a.unit === b.unit && +a.every === +b.every);
  const custom = current && !opts.some((o) => same(o.v, current));
  openSheet({
    cls: 'picker',
    html: `<div class="sheet-bar"><span class="sheet-title left">Repeat</span><button type="button" class="text-btn" data-x="1">Cancel</button></div>
      <div class="pick-list">${opts.map((o, i) => `<button type="button" class="pick-item" data-i="${i}">${icon('repeat', 'c-muted')}<span>${o.label}</span>${same(o.v, current) ? icon('check', 'sel-ic') : ''}</button>`).join('')}</div>
      <div class="repeat-custom">
        <span>Every</span><input type="number" min="1" max="365" inputmode="numeric" value="${custom ? current.every : 3}">
        <select>${['day', 'week', 'month', 'year'].map((u) => `<option value="${u}" ${custom && current.unit === u ? 'selected' : ''}>${u}s</option>`).join('')}</select>
        <button type="button" class="text-btn strong" data-set="1">Set</button>
      </div>
      <p class="hint pad">When you complete a repeating to-do, the next one is scheduled from its date.</p>`,
    mount: (el, sh) => el.addEventListener('click', (e) => {
      if (e.target.closest('[data-x]')) return sh.close();
      if (e.target.closest('[data-set]')) {
        const every = Math.max(1, parseInt(el.querySelector('input').value, 10) || 1);
        sh.close();
        return onPick({ every, unit: el.querySelector('select').value });
      }
      const b = e.target.closest('[data-i]');
      if (!b) return;
      sh.close();
      onPick(opts[+b.dataset.i].v);
    }),
  });
}

// ---------- rendering pieces ----------

function ring(p, cls = '') {
  const pr = V.projectProgress(data(), p);
  const r = 4.5;
  const c = 2 * Math.PI * r;
  return `<svg class="ring ${cls} ${p.when === 'someday' ? 'someday' : ''}" viewBox="0 0 20 20" aria-hidden="true">
    <circle cx="10" cy="10" r="8.3" class="ring-o"/>
    <circle cx="10" cy="10" r="${r}" class="ring-p" stroke-dasharray="${(pr.ratio * c).toFixed(2)} ${c.toFixed(2)}" transform="rotate(-90 10 10)"/></svg>`;
}

function listLabel(t) {
  if (t.projectId) {
    const p = store.project(t.projectId);
    if (!p) return '';
    const h = t.headingId && p.headings.find((x) => x.id === t.headingId);
    return (p.title || 'New Project') + (h ? ` › ${h.title}` : '');
  }
  if (t.areaId) return store.area(t.areaId)?.title || '';
  return '';
}

function whenChip(item, today) {
  if (!item.when) return '';
  if (item.when === 'someday') return `<span class="m-when">${icon('box')}Someday</span>`;
  if (item.when <= today) return `<span class="m-when today">${icon(item.evening ? 'moon' : 'sun')}${item.evening ? 'This Evening' : 'Today'}</span>`;
  return `<span class="m-when">${icon('calendar')}${esc(D.whenLabel(item.when, today))}</span>`;
}

function deadlineChip(item, today) {
  if (!item.deadline) return '';
  return `<span class="m-dl ${item.deadline <= today ? 'over' : ''}">${icon('flag')}${esc(D.deadlineLabel(item.deadline, today))}</span>`;
}

function taskRow(t, o = {}) {
  const today = store.today();
  const bits = [];
  if (o.date) bits.push(`<span class="m-date">${esc(D.shortDate(o.date, today))}</span>`);
  if (o.deadlineMark) bits.push(`<span class="m-dl">${icon('flag')}Deadline</span>`);
  if (!o.hideWhen) bits.push(whenChip(t, today));
  if (!o.hideList) { const ln = listLabel(t); if (ln) bits.push(`<span class="m-list">${esc(ln)}</span>`); }
  if (!o.deadlineMark) bits.push(deadlineChip(t, today));
  if (t.repeat) bits.push(icon('repeat', 'm-ic'));
  if (t.checklist.length) bits.push(`<span class="m-cl">${icon('checklist')}${t.checklist.filter((c) => c.done).length}/${t.checklist.length}</span>`);
  if (t.notes.trim()) bits.push(icon('notes', 'm-ic'));
  for (const tag of t.tags) bits.push(`<span class="m-tag">${esc(tag)}</span>`);
  const meta = bits.filter(Boolean).join('');
  const attr = o.trash ? `data-act="trashItem" data-kind="task" data-id="${t.id}"` : `data-task="${t.id}"`;
  const check = o.trash ? `<span class="check ${t.status}"></span>` : `<button type="button" class="check ${t.status}" data-check="${t.id}" aria-label="${t.status === 'open' ? 'Complete' : 'Reopen'}"></button>`;
  return `<div class="task ${t.status}" ${attr}>${check}<div class="tbody"><div class="ttitle">${esc(t.title) || '<span class="muted">New To-Do</span>'}</div>${meta ? `<div class="tmeta">${meta}</div>` : ''}</div></div>`;
}

function projectRow(p, o = {}) {
  const today = store.today();
  const pr = V.projectProgress(data(), p);
  const bits = [];
  if (o.date) bits.push(`<span class="m-date">${esc(D.shortDate(o.date, today))}</span>`);
  if (o.deadlineMark) bits.push(`<span class="m-dl">${icon('flag')}Deadline</span>`);
  else bits.push(deadlineChip(p, today));
  if (o.showArea && p.areaId) bits.push(`<span class="m-list">${esc(store.area(p.areaId)?.title || '')}</span>`);
  const attr = o.trash ? `data-act="trashItem" data-kind="project" data-id="${p.id}"` : `data-go="project/${p.id}"`;
  return `<div class="prow ${p.status}" ${attr}>${ring(p)}<div class="tbody"><div class="ttitle">${esc(p.title) || '<span class="muted">New Project</span>'}</div>${bits.join('') ? `<div class="tmeta">${bits.join('')}</div>` : ''}</div>${o.count !== false && pr.open ? `<span class="count">${pr.open}</span>` : ''}</div>`;
}

const filterT = (list) => (S.tag ? list.filter((t) => t.tags.includes(S.tag)) : list);
const list = (tasks, o) => (tasks.length ? `<div class="tlist">${tasks.map((t) => taskRow(t, o)).join('')}</div>` : '');

function tagBar(tasks) {
  const tags = [...new Set(tasks.flatMap((t) => t.tags))].sort((a, b) => a.localeCompare(b));
  if (!tags.length) return '';
  if (S.tag && !tags.includes(S.tag)) S.tag = null;
  return `<div class="tagbar">${['', ...tags].map((t) => `<button type="button" class="chip ${S.tag === t || (!S.tag && !t) ? 'on' : ''}" data-act="tag" data-tag="${esc(t)}">${t ? esc(t) : 'All'}</button>`).join('')}</div>`;
}

function topbar(back = '', right = '') {
  const label = back.startsWith('area/') ? store.area(back.split('/')[1])?.title || 'Back' : 'Lists';
  return `<header class="topbar"><button type="button" class="back-btn" data-go="${back}">${icon('back')}<span>${esc(label)}</span></button><div class="spacer"></div>${right}</header>`;
}

const viewTitle = (v) => `<h1 class="vtitle">${icon(VIEWS[v].icon, 'c-' + v)}<span>${VIEWS[v].title}</span></h1>`;
const empty = (ic, title, text = '') => `<div class="empty">${icon(ic)}<div class="empty-title">${esc(title)}</div>${text ? `<div class="empty-text">${esc(text)}</div>` : ''}</div>`;

function groupsHTML(g, o = {}) {
  let h = list(filterT(g.loose), o);
  const projectBlock = (pg) => {
    const ts = filterT(pg.tasks);
    if (S.tag && !ts.length) return '';
    return `<div class="group-head proj" data-go="project/${pg.project.id}">${ring(pg.project)}<span>${esc(pg.project.title) || 'New Project'}</span>${icon('chevron', 'chev')}</div>${list(ts, { ...o, hideList: true })}`;
  };
  for (const pg of g.projects) h += projectBlock(pg);
  for (const ag of g.areas) {
    const ts = filterT(ag.tasks);
    const inner = list(ts, { ...o, hideList: true }) + ag.projects.map(projectBlock).join('');
    if (S.tag && !inner) continue;
    h += `<div class="group-head area" data-go="area/${ag.area.id}">${icon('area', 'c-area')}<span>${esc(ag.area.title)}</span>${icon('chevron', 'chev')}</div>${inner}`;
  }
  return h;
}

const allTasksOf = (g) => [...g.loose, ...g.projects.flatMap((p) => p.tasks), ...g.areas.flatMap((a) => [...a.tasks, ...a.projects.flatMap((p) => p.tasks)])];

// ---------- views ----------

function homeView() {
  const d = data();
  const today = store.today();
  const c = V.counts(d, today);
  const row = (v, count = 0, red = 0) => `<a class="vrow" data-go="${v}">${icon(VIEWS[v].icon, 'c-' + v)}<span class="vrow-title">${VIEWS[v].title}</span>${red ? `<span class="badge">${red}</span>` : ''}${count ? `<span class="count">${count}</span>` : ''}</a>`;
  const projects = V.sidebarProjects(d);
  const areaIds = new Set(d.areas.map((a) => a.id));
  let lists = projects.filter((p) => !areaIds.has(p.areaId)).map((p) => projectRow(p)).join('');
  for (const a of d.areas.slice().sort((x, y) => x.order - y.order)) {
    lists += `<a class="arow" data-go="area/${a.id}">${icon('area', 'c-area')}<span>${esc(a.title)}</span></a>`;
    lists += projects.filter((p) => p.areaId === a.id).map((p) => projectRow(p)).join('');
  }
  return `<header class="home-top"><button type="button" class="search-pill" data-act="search">${icon('search')}<span>Quick Find</span></button><button type="button" class="icon-btn" data-go="settings" aria-label="Settings">${icon('sliders')}</button></header>
    ${installHint()}
    ${store.saveError ? '<div class="warn">Your changes could not be saved on this phone. Free some storage, then try again.</div>' : ''}
    <nav class="group">${row('inbox', c.inbox)}</nav>
    <nav class="group">${row('today', c.today, c.due)}${row('upcoming')}${row('anytime')}${row('someday')}</nav>
    <nav class="group">${row('logbook')}${row('trash')}</nav>
    ${lists ? `<section class="lists">${lists}</section>` : ''}
    <button type="button" class="new-list" data-act="newList">${icon('plus')}<span>New List</span></button>`;
}

function installHint() {
  const standalone = window.navigator.standalone || matchMedia('(display-mode: standalone)').matches;
  if (standalone || data().settings.installHintDismissed) return '';
  return `<div class="install"><div>${icon('share')}</div><div><b>Install on your iPhone</b><br>In Safari, tap the Share button, then <b>Add to Home Screen</b>. It then opens full screen and works offline.</div><button type="button" class="icon-btn" data-act="dismissInstall" aria-label="Dismiss">${icon('x')}</button></div>`;
}

function inboxView() {
  const ts = V.inboxTasks(data(), ctx());
  return topbar() + viewTitle('inbox') + tagBar(ts)
    + (ts.length ? list(filterT(ts)) : empty('inbox', 'Inbox is clear', 'New to-dos land here until you give them a date or a list.'));
}

function todayView() {
  const c = ctx();
  const { day, evening } = V.todayTasks(data(), c);
  const projects = V.todayProjects(data(), c);
  const all = [...day, ...evening];
  if (!all.length && !projects.length) return topbar() + viewTitle('today') + empty('sun', 'Nothing for today', 'Enjoy the free time, or plan something from Anytime.');
  return topbar() + viewTitle('today') + tagBar(all)
    + (projects.length ? `<div class="tlist">${projects.map((p) => projectRow(p)).join('')}</div>` : '')
    + list(filterT(day), { hideWhen: true })
    + (evening.length ? `<h2 class="section evening">${icon('moon', 'c-evening')}This Evening</h2>${list(filterT(evening), { hideWhen: true })}` : '');
}

function upcomingView() {
  const today = store.today();
  const groups = V.upcoming(data(), ctx());
  let h = '';
  for (const g of groups) {
    const items = g.items.filter((it) => it.type === 'project' || !S.tag || it.task.tags.includes(S.tag));
    const rows = items.map((it) => (it.type === 'project'
      ? projectRow(it.project, { deadlineMark: it.kind === 'deadline', date: g.kind === 'month' ? it.date : null })
      : taskRow(it.task, { hideWhen: true, deadlineMark: it.kind === 'deadline', date: g.kind === 'month' ? it.date : null }))).join('');
    if (g.kind === 'day') {
      const dd = D.parse(g.date);
      const name = D.diffDays(today, g.date) === 1 ? 'Tomorrow' : D.WEEKDAYS[dd.getDay()];
      h += `<div class="day-head"><span class="day-num">${dd.getDate()}</span><span class="day-name">${name}</span></div>${rows ? `<div class="tlist">${rows}</div>` : ''}`;
    } else if (rows) {
      const [y, m] = g.month.split('-').map(Number);
      const label = g.month === today.slice(0, 7) ? `Rest of ${D.MONTHS[m - 1]}` : D.MONTHS[m - 1] + (y !== +today.slice(0, 4) ? ` ${y}` : '');
      h += `<div class="month-head">${label}</div><div class="tlist">${rows}</div>`;
    }
  }
  const tasks = groups.flatMap((g) => g.items.filter((it) => it.type === 'task').map((it) => it.task));
  return topbar() + viewTitle('upcoming') + tagBar(tasks) + h;
}

function anytimeView() {
  const g = V.anytime(data(), ctx());
  const body = groupsHTML(g);
  return topbar() + viewTitle('anytime') + tagBar(allTasksOf(g))
    + (body || empty('layers', 'Nothing here yet', 'To-dos you could do any time, filed in projects and areas, show up here.'));
}

function somedayView() {
  const g = V.someday(data(), ctx());
  const body = groupsHTML(g);
  return topbar() + viewTitle('someday') + tagBar(allTasksOf(g))
    + (body || empty('box', 'No someday items', 'Ideas you’re not ready to commit to go here.'));
}

function logbookView() {
  const today = store.today();
  const groups = V.logbook(data());
  if (!groups.length) return topbar() + viewTitle('logbook') + empty('book', 'Nothing logged yet', 'Completed to-dos and projects are kept here.');
  return topbar() + viewTitle('logbook') + groups.map((g) => {
    const n = D.diffDays(g.date, today);
    const label = n === 0 ? 'Today' : n === 1 ? 'Yesterday' : D.shortDate(g.date, today);
    return `<div class="month-head">${label}</div><div class="tlist">${g.items.map((it) => (it.type === 'project' ? projectRow(it.project, { count: false }) : taskRow(it.task, { hideWhen: true }))).join('')}</div>`;
  }).join('');
}

function trashView() {
  const t = V.trash(data());
  const n = t.projects.length + t.tasks.length;
  return topbar('', n ? `<button type="button" class="text-btn danger" data-act="emptyTrash">Empty</button>` : '') + viewTitle('trash')
    + (n ? `<div class="tlist">${t.projects.map((p) => projectRow(p, { trash: true, count: false })).join('')}${t.tasks.map((x) => taskRow(x, { trash: true })).join('')}</div><p class="hint">Tap an item to restore it or delete it for good.</p>`
      : empty('trash', 'Trash is empty'));
}

function projectView(id) {
  const p = store.project(id);
  if (!p || p.trashed) return topbar() + empty('layers', 'This project no longer exists');
  const today = store.today();
  const pc = V.projectContents(data(), p, ctx());
  const back = p.areaId && store.area(p.areaId) ? `area/${p.areaId}` : '';
  const chips = [whenChip(p, today), deadlineChip(p, today)].filter(Boolean).join('');
  let h = topbar(back, `<button type="button" class="icon-btn" data-act="projMenu" data-id="${p.id}" aria-label="Project actions">${icon('more')}</button>`);
  h += `<div class="phead"><h1 class="vtitle proj" data-act="projRename" data-id="${p.id}">${ring(p, 'big')}<span>${esc(p.title) || '<span class="muted">New Project</span>'}</span></h1>
    ${chips ? `<div class="tmeta pchips">${chips}</div>` : ''}
    <div class="pnotes" data-act="projNotes" data-id="${p.id}">${p.notes ? esc(p.notes) : '<span class="muted">Notes</span>'}</div></div>`;
  if (p.status !== 'open') h += `<div class="banner">${p.status === 'done' ? 'Completed' : 'Canceled'} project. <button type="button" class="text-btn strong" data-act="projReopen" data-id="${p.id}">Reopen</button></div>`;
  h += tagBar(pc.open) + list(filterT(pc.loose), { hideList: true });
  for (const g of pc.headings) {
    h += `<div class="heading" data-act="headingMenu" data-pid="${p.id}" data-hid="${g.heading.id}"><span>${esc(g.heading.title) || 'Heading'}</span>${icon('more')}</div>${list(filterT(g.tasks), { hideList: true })}`;
  }
  if (!pc.open.length && p.status === 'open') h += `<div class="empty small"><div class="empty-text">No to-dos yet. Tap + to add one.</div></div>`;
  if (pc.done.length) {
    h += `<button type="button" class="show-logged" data-act="toggleLogged">${S.showLogged ? 'Hide' : 'Show'} ${pc.done.length} logged item${pc.done.length > 1 ? 's' : ''}</button>`;
    if (S.showLogged) h += list(pc.done, { hideList: true });
  }
  return h;
}

function areaView(id) {
  const a = store.area(id);
  if (!a) return topbar() + empty('area', 'This area no longer exists');
  const ac = V.areaContents(data(), a, ctx());
  return topbar('', `<button type="button" class="icon-btn" data-act="areaMenu" data-id="${a.id}" aria-label="Area actions">${icon('more')}</button>`)
    + `<h1 class="vtitle" data-act="areaRename" data-id="${a.id}">${icon('area', 'c-area')}<span>${esc(a.title)}</span></h1>`
    + tagBar(ac.tasks)
    + (ac.projects.length ? `<div class="tlist">${ac.projects.map((p) => projectRow(p)).join('')}</div>` : '')
    + list(filterT(ac.tasks), { hideList: true })
    + (!ac.projects.length && !ac.tasks.length ? empty('area', 'This area is empty', 'Add to-dos with +, or create a project in this area from the ••• menu.') : '');
}

function settingsView() {
  const theme = data().settings.theme;
  const seg = (v, l) => `<button type="button" class="${theme === v ? 'on' : ''}" data-act="theme" data-v="${v}">${l}</button>`;
  const tags = data().tags.slice().sort((a, b) => a.localeCompare(b));
  const d = data();
  return topbar() + `<h1 class="vtitle">${icon('sliders', 'c-muted')}<span>Settings</span></h1>
    <h2 class="section">Appearance</h2>
    <div class="segmented">${seg('system', 'Automatic')}${seg('light', 'Light')}${seg('dark', 'Dark')}</div>
    <h2 class="section">Tags</h2>
    <div class="card">${tags.length ? tags.map((t) => `<button type="button" class="srow" data-act="tagMenu" data-tag="${esc(t)}">${icon('tag', 'c-muted')}<span>${esc(t)}</span>${icon('chevron', 'chev')}</button>`).join('') : '<div class="srow muted">No tags yet.</div>'}</div>
    <h2 class="section">Backup</h2>
    <div class="card">
      <button type="button" class="srow" data-act="export">${icon('download', 'c-muted')}<span>Export a backup file</span></button>
      <label class="srow">${icon('upload', 'c-muted')}<span>Restore from a backup file</span><input type="file" accept="application/json,.json" data-act="import" hidden></label>
    </div>
    <p class="hint">Everything is stored only on this iPhone. Export a backup now and then, and save it to Files or iCloud Drive.</p>
    <h2 class="section">Data</h2>
    <div class="card"><button type="button" class="srow danger" data-act="eraseAll">${icon('trash')}<span>Erase all data</span></button></div>
    <p class="hint">${d.tasks.length} to-dos · ${d.projects.length} projects · ${d.areas.length} areas<br>To-do 2026 · version 1.0</p>`;
}

// ---------- main render ----------

function render() {
  const r = S.route;
  let html;
  try {
    switch (r.view) {
      case 'inbox': html = inboxView(); break;
      case 'today': html = todayView(); break;
      case 'upcoming': html = upcomingView(); break;
      case 'anytime': html = anytimeView(); break;
      case 'someday': html = somedayView(); break;
      case 'logbook': html = logbookView(); break;
      case 'trash': html = trashView(); break;
      case 'project': html = projectView(r.id); break;
      case 'area': html = areaView(r.id); break;
      case 'settings': html = settingsView(); break;
      default: html = homeView();
    }
  } catch (e) {
    console.error(e);
    html = topbar() + `<div class="warn">Something went wrong: ${esc(e.message)}</div>`;
  }
  main.innerHTML = html;
  main.dataset.view = r.view;
  fab.hidden = ['logbook', 'trash', 'settings'].includes(r.view)
    || (r.view === 'project' && !store.project(r.id)) || (r.view === 'area' && !store.area(r.id));
}

function applyTheme() {
  const t = data().settings.theme;
  if (t === 'light' || t === 'dark') document.documentElement.dataset.theme = t;
  else delete document.documentElement.dataset.theme;
}

store.subscribe(render);

window.addEventListener('hashchange', () => {
  S.route = parseHash();
  S.keep.clear();
  S.tag = null;
  S.showLogged = false;
  render();
  window.scrollTo(0, 0);
});

// Past midnight, or back from the background: the day may have changed.
let lastDay = store.today();
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible' && store.today() !== lastDay) { lastDay = store.today(); render(); }
});

// ---------- to-do actions ----------

function setTaskStatus(id, status) {
  const next = store.setStatus(id, status);
  if (status !== 'open') S.keep.add(id);
  render();
  if (next) toast(`Repeating to-do. Next one: ${D.whenLabel(next.when, store.today())}`);
}

function editorHTML(t) {
  return `<div class="sheet-bar"><button type="button" class="icon-btn" data-e="menu" aria-label="More">${icon('more')}</button><div class="spacer"></div><button type="button" class="text-btn strong" data-e="close">Done</button></div>
    <div class="ed-head"><button type="button" class="check big ${t.status}" data-e="toggle" aria-label="Complete"></button><textarea class="ed-title" rows="1" placeholder="New To-Do" enterkeyhint="next">${esc(t.title)}</textarea></div>
    <textarea class="ed-notes" rows="2" placeholder="Notes">${esc(t.notes)}</textarea>
    <div class="ed-checklist"></div>
    <div class="ed-fields card"></div>`;
}

function checklistHTML(t) {
  return t.checklist.map((c) => `<div class="ci ${c.done ? 'done' : ''}" data-ci="${c.id}"><button type="button" class="ci-check" data-c="toggle" aria-label="Toggle item"></button><input type="text" value="${esc(c.title)}" placeholder="Item" enterkeyhint="next" autocomplete="off"><button type="button" class="ci-del" data-c="del" aria-label="Remove item">${icon('x')}</button></div>`).join('')
    + `<button type="button" class="ci-add" data-c="add">${icon('checklist')}<span>Add checklist item</span></button>`;
}

function fieldsHTML(t) {
  const today = store.today();
  const f = (e, ic, label, val, cls = '') => `<button type="button" class="field" data-e="${e}">${icon(ic, cls)}<span class="f-label">${label}</span><span class="f-val">${val || '<span class="muted">None</span>'}</span>${icon('chevron', 'chev')}</button>`;
  const whenVal = !t.when ? '' : t.when === today && t.evening ? 'This Evening' : D.whenLabel(t.when, today);
  const whenIc = t.when === 'someday' ? 'box' : t.evening ? 'moon' : t.when && t.when <= today ? 'sun' : 'calendar';
  return f('when', whenIc, 'When', esc(whenVal), t.when && t.when !== 'someday' && t.when <= today ? (t.evening ? 'c-evening' : 'c-today') : 'c-muted')
    + f('deadline', 'flag', 'Deadline', t.deadline ? `<span class="${t.deadline <= today ? 'red' : ''}">${esc(D.shortDate(t.deadline, today))}</span>` : '', t.deadline ? 'c-upcoming' : 'c-muted')
    + f('list', 'list', 'List', esc(listLabel(t) || (V.isInbox(t) ? 'Inbox' : '')), 'c-muted')
    + f('tags', 'tag', 'Tags', t.tags.map((x) => `<span class="m-tag">${esc(x)}</span>`).join(' '), 'c-muted')
    + f('repeat', 'repeat', 'Repeat', esc(D.repeatLabel(t.repeat)), 'c-muted');
}

function openEditor(id) {
  const t = store.task(id);
  if (!t) return;
  openSheet({ cls: 'editor', html: editorHTML(t), mount: (el, sh) => bindEditor(el, id, sh) });
}

function bindEditor(el, id, sh) {
  const t = () => store.task(id);
  const title = el.querySelector('.ed-title');
  const notes = el.querySelector('.ed-notes');
  const cl = el.querySelector('.ed-checklist');
  const fields = el.querySelector('.ed-fields');
  requestAnimationFrame(() => { autosize(title); autosize(notes); });
  title.addEventListener('input', () => { autosize(title); store.updateTask(id, { title: title.value.replace(/\n/g, ' ') }); });
  title.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); notes.focus(); } });
  notes.addEventListener('input', () => { autosize(notes); store.updateTask(id, { notes: notes.value }); });

  const renderCL = (focusId) => {
    cl.innerHTML = checklistHTML(t());
    if (focusId) cl.querySelector(`[data-ci="${focusId}"] input`)?.focus();
  };
  const renderFields = () => { fields.innerHTML = fieldsHTML(t()); };
  renderCL();
  renderFields();

  const setList = (fn) => store.updateTask(id, { checklist: fn(t().checklist.slice()) });
  cl.addEventListener('input', (e) => {
    const row = e.target.closest('[data-ci]');
    if (row) setList((l) => l.map((c) => (c.id === row.dataset.ci ? { ...c, title: e.target.value } : c)));
  });
  cl.addEventListener('keydown', (e) => {
    const row = e.target.closest('[data-ci]');
    if (!row) return;
    const i = t().checklist.findIndex((c) => c.id === row.dataset.ci);
    if (e.key === 'Enter') {
      e.preventDefault();
      const item = { id: uid(), title: '', done: false };
      setList((l) => { l.splice(i + 1, 0, item); return l; });
      renderCL(item.id);
    } else if (e.key === 'Backspace' && e.target.value === '') {
      e.preventDefault();
      const prev = t().checklist[i - 1];
      setList((l) => { l.splice(i, 1); return l; });
      renderCL(prev?.id);
    }
  });
  cl.addEventListener('click', (e) => {
    const b = e.target.closest('[data-c]');
    if (!b) return;
    const cid = b.closest('[data-ci]')?.dataset.ci;
    if (b.dataset.c === 'add') {
      const item = { id: uid(), title: '', done: false };
      setList((l) => [...l, item]);
      renderCL(item.id);
    } else if (b.dataset.c === 'toggle') {
      setList((l) => l.map((c) => (c.id === cid ? { ...c, done: !c.done } : c)));
      renderCL();
    } else if (b.dataset.c === 'del') {
      setList((l) => l.filter((c) => c.id !== cid));
      renderCL();
    }
  });

  el.addEventListener('click', (e) => {
    const b = e.target.closest('[data-e]');
    if (!b) return;
    const a = b.dataset.e;
    if (a === 'close') sh.close();
    else if (a === 'toggle') {
      setTaskStatus(id, t().status === 'open' ? 'done' : 'open');
      b.className = `check big ${t().status}`;
    } else if (a === 'menu') taskMenu(id, sh);
    else if (a === 'when') pickWhen(t(), (when, evening) => { store.updateTask(id, { when, evening }); renderFields(); });
    else if (a === 'deadline') pickDeadline(t().deadline, (deadline) => { store.updateTask(id, { deadline }); renderFields(); });
    else if (a === 'tags') pickTags(t().tags, (tags) => { store.updateTask(id, { tags }); renderFields(); });
    else if (a === 'list') pickList(t(), (dest) => { store.updateTask(id, dest); renderFields(); });
    else if (a === 'repeat') pickRepeat(t().repeat, (repeat) => { store.updateTask(id, { repeat }); renderFields(); });
  });
}

function taskMenu(id, sh) {
  const t = store.task(id);
  actionSheet(null, [
    t.status === 'canceled'
      ? { label: 'Reopen', icon: 'restore', fn: () => { setTaskStatus(id, 'open'); sh.refresh(editorHTML(store.task(id))); } }
      : { label: 'Mark as Canceled', icon: 'circleX', fn: () => { setTaskStatus(id, 'canceled'); sh.refresh(editorHTML(store.task(id))); } },
    { label: 'Duplicate', icon: 'copy', fn: () => { store.duplicateTask(id); toast('Duplicated'); } },
    { label: 'Move to Trash', icon: 'trash', danger: true, fn: () => { store.trashTask(id); sh.close(); toast('Moved to Trash', () => store.restoreTask(id)); } },
  ]);
}

// ---------- new to-do (quick entry) ----------

function defaultsForRoute() {
  const r = S.route;
  const today = store.today();
  switch (r.view) {
    case 'today': return { when: today };
    case 'upcoming': return { when: D.addDays(today, 1) };
    case 'someday': return { when: 'someday' };
    case 'project': return { projectId: r.id };
    case 'area': return { areaId: r.id };
    default: return {};
  }
}

function destinationLabel(f) {
  const today = store.today();
  const parts = [];
  if (f.projectId) parts.push(store.project(f.projectId)?.title || 'Project');
  else if (f.areaId) parts.push(store.area(f.areaId)?.title || 'Area');
  if (f.when) parts.push(f.when === today && f.evening ? 'This Evening' : D.whenLabel(f.when, today));
  return parts.join(' · ') || 'Inbox';
}

function newTask(defaults = {}) {
  const today = store.today();
  const build = (titleText, notesText) => {
    const p = D.parseQuick(titleText, today);
    const f = { ...defaults, title: p.title, notes: notesText.trim() };
    if (p.when) { f.when = p.when; f.evening = p.evening; }
    if (p.deadline) f.deadline = p.deadline;
    if (p.tags.length) f.tags = [...new Set([...(defaults.tags || []), ...p.tags])];
    return { f, p };
  };
  openSheet({
    cls: 'quick',
    html: `<div class="sheet-bar"><button type="button" class="text-btn" data-x="cancel">Cancel</button><span class="sheet-title">New To-Do</span><button type="button" class="text-btn strong" data-x="add">Add</button></div>
      <div class="qe"><div class="qe-row"><span class="check"></span><input class="qe-title" type="text" placeholder="New To-Do" enterkeyhint="done" autocomplete="off" autocapitalize="sentences"></div>
      <textarea class="qe-notes" rows="2" placeholder="Notes"></textarea>
      <div class="qe-preview"></div>
      <div class="hint">Type dates and tags in the title: “tomorrow”, “friday”, “tonight”, “in 3 days”, “by 15 jan”, “#home”.</div></div>`,
    mount: (el, sh) => {
      const ti = el.querySelector('.qe-title');
      const no = el.querySelector('.qe-notes');
      const pv = el.querySelector('.qe-preview');
      ti.focus();
      const preview = () => {
        const { f, p } = build(ti.value, no.value);
        const chips = [`<span class="m-list">${icon('list')}${esc(destinationLabel(f))}</span>`];
        if (p.deadline) chips.push(`<span class="m-dl">${icon('flag')}${esc(D.deadlineLabel(p.deadline, today))}</span>`);
        for (const tag of f.tags || []) chips.push(`<span class="m-tag">${esc(tag)}</span>`);
        pv.innerHTML = chips.join('');
      };
      preview();
      ti.addEventListener('input', preview);
      autosize(no);
      no.addEventListener('input', () => autosize(no));
      const add = () => {
        const { f } = build(ti.value, no.value);
        sh.close();
        if (!f.title && !f.notes) return;
        const t = store.addTask(f);
        toast(`Added to ${destinationLabel(t)}`);
      };
      ti.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); add(); } });
      el.addEventListener('click', (e) => {
        const b = e.target.closest('[data-x]');
        if (!b) return;
        if (b.dataset.x === 'add') add(); else sh.close();
      });
    },
  });
}

// ---------- search ----------

function openSearch() {
  const viewMatches = (q) => Object.keys(VIEWS).filter((v) => VIEWS[v].title.toLowerCase().startsWith(q));
  openSheet({
    cls: 'search',
    html: `<div class="search-bar">${icon('search')}<input type="search" placeholder="Quick Find" enterkeyhint="search" autocomplete="off"><button type="button" class="text-btn" data-x="1">Cancel</button></div><div class="search-results"><p class="hint pad">Search to-dos, notes, checklists, tags, projects and areas.</p></div>`,
    mount: (el, sh) => {
      const input = el.querySelector('input');
      const out = el.querySelector('.search-results');
      input.focus();
      input.addEventListener('input', () => {
        const q = input.value.trim().toLowerCase();
        if (!q) { out.innerHTML = ''; return; }
        const r = V.search(data(), q);
        const vs = viewMatches(q);
        let h = vs.map((v) => `<button type="button" class="srow" data-r-go="${v}">${icon(VIEWS[v].icon, 'c-' + v)}<span>${VIEWS[v].title}</span></button>`).join('');
        h += r.areas.map((a) => `<button type="button" class="srow" data-r-go="area/${a.id}">${icon('area', 'c-area')}<span>${esc(a.title)}</span></button>`).join('');
        h += r.projects.map((p) => `<button type="button" class="srow" data-r-go="project/${p.id}">${ring(p)}<span>${esc(p.title) || 'New Project'}</span></button>`).join('');
        h += r.tasks.map((t) => `<div class="sr-task" data-r-task="${t.id}">${taskRow(t).replace(/data-task="[^"]*"/, '').replace(/data-check="[^"]*"/, 'tabindex="-1"')}</div>`).join('');
        out.innerHTML = h || '<p class="hint pad">No results.</p>';
      });
      el.addEventListener('click', (e) => {
        if (e.target.closest('[data-x]')) return sh.close();
        const g = e.target.closest('[data-r-go]');
        if (g) { sh.close(); go(g.dataset.rGo); return; }
        const t = e.target.closest('[data-r-task]');
        if (t) { sh.close(); openEditor(t.dataset.rTask); }
      });
    },
  });
}

// ---------- project / area / heading menus ----------

function projectMenu(id) {
  const p = store.project(id);
  const open = V.projectProgress(data(), p).open;
  actionSheet(p.title, [
    { label: 'Rename', icon: 'edit', fn: () => renameProject(id) },
    { label: 'Add Heading', icon: 'heading', fn: () => inputSheet({ title: 'New Heading', placeholder: 'Heading', saveLabel: 'Add', onSave: (v) => v && store.addHeading(id, v) }) },
    { label: 'When', icon: 'calendar', fn: () => pickWhen(p, (when) => store.updateProject(id, { when }), { evening: false }) },
    { label: 'Deadline', icon: 'flag', fn: () => pickDeadline(p.deadline, (deadline) => store.updateProject(id, { deadline })) },
    { label: 'Move to Area', icon: 'move', fn: () => pickList(p, (dest) => store.updateProject(id, { areaId: dest.areaId }), { allowProjects: false, title: 'Move to Area' }) },
    p.status === 'open' && { label: 'Complete Project', icon: 'check', fn: () => (open ? confirmSheet(`This also completes its ${open} open to-do${open > 1 ? 's' : ''}.`, 'Complete Project', () => completeProject(id)) : completeProject(id)) },
    p.status === 'open' && { label: 'Cancel Project', icon: 'circleX', fn: () => { store.setProjectStatus(id, 'canceled'); toast('Project canceled'); } },
    { label: 'Delete Project', icon: 'trash', danger: true, fn: () => confirmSheet('Delete this project and its to-dos? They go to the Trash.', 'Delete Project', () => { const back = p.areaId ? `area/${p.areaId}` : ''; store.trashProject(id); go(back); toast('Project moved to Trash', () => store.restoreProject(id)); }) },
  ]);
}

function completeProject(id) {
  store.setProjectStatus(id, 'done');
  toast('Project completed', () => store.setProjectStatus(id, 'open'));
}

const renameProject = (id) => inputSheet({ title: 'Rename Project', value: store.project(id).title, placeholder: 'Project name', onSave: (v) => store.updateProject(id, { title: v }) });
const renameArea = (id) => inputSheet({ title: 'Rename Area', value: store.area(id).title, placeholder: 'Area name', onSave: (v) => v && store.renameArea(id, v) });

function areaMenu(id) {
  const a = store.area(id);
  actionSheet(a.title, [
    { label: 'Rename', icon: 'edit', fn: () => renameArea(id) },
    { label: 'New Project in this Area', icon: 'plus', fn: () => inputSheet({ title: 'New Project', placeholder: 'Project name', saveLabel: 'Create', onSave: (v) => { const p = store.addProject({ title: v, areaId: id }); go(`project/${p.id}`); } }) },
    { label: 'Delete Area', icon: 'trash', danger: true, fn: () => confirmSheet('Delete this area? Its projects and to-dos go to the Trash.', 'Delete Area', () => { store.deleteArea(id); go(''); toast('Area deleted'); }) },
  ]);
}

function headingMenu(pid, hid) {
  const h = store.project(pid)?.headings.find((x) => x.id === hid);
  if (!h) return;
  actionSheet(h.title, [
    { label: 'Rename', icon: 'edit', fn: () => inputSheet({ title: 'Rename Heading', value: h.title, onSave: (v) => v && store.renameHeading(pid, hid, v) }) },
    { label: 'Delete Heading', icon: 'trash', danger: true, fn: () => store.deleteHeading(pid, hid) },
  ]);
}

function newList() {
  actionSheet(null, [
    { label: 'New Project', icon: 'layers', fn: () => inputSheet({ title: 'New Project', placeholder: 'Project name', saveLabel: 'Create', onSave: (v) => { const p = store.addProject({ title: v }); go(`project/${p.id}`); } }) },
    { label: 'New Area', icon: 'area', fn: () => inputSheet({ title: 'New Area', placeholder: 'e.g. Work, Home, Health', saveLabel: 'Create', onSave: (v) => { if (!v) return; const a = store.addArea(v); go(`area/${a.id}`); } }) },
  ]);
}

function trashItem(kind, id) {
  if (kind === 'project') {
    actionSheet(store.project(id)?.title, [
      { label: 'Restore Project', icon: 'restore', fn: () => { store.restoreProject(id); toast('Restored'); } },
      { label: 'Delete Permanently', icon: 'trash', danger: true, fn: () => store.deleteProjectForever(id) },
    ]);
  } else {
    actionSheet(store.task(id)?.title, [
      { label: 'Restore', icon: 'restore', fn: () => { store.restoreTask(id); toast('Restored'); } },
      { label: 'Delete Permanently', icon: 'trash', danger: true, fn: () => store.deleteTaskForever(id) },
    ]);
  }
}

// ---------- backup ----------

async function exportBackup() {
  const name = `todo-2026-backup-${store.today()}.json`;
  const blob = new Blob([JSON.stringify(store.data, null, 2)], { type: 'application/json' });
  try {
    const file = new File([blob], name, { type: 'application/json' });
    if (navigator.canShare && navigator.canShare({ files: [file] })) {
      await navigator.share({ files: [file], title: name });
      return;
    }
  } catch (e) {
    if (e.name === 'AbortError') return;
  }
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = name;
  document.body.append(a);
  a.click();
  setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
}

async function importBackup(file) {
  try {
    const obj = JSON.parse(await file.text());
    if (!obj || !Array.isArray(obj.tasks)) throw new Error('not a backup');
    confirmSheet(`Replace everything on this phone with this backup (${obj.tasks.length} to-dos)?`, 'Restore Backup', () => {
      store.replaceAll(obj);
      applyTheme();
      toast('Backup restored');
    });
  } catch {
    toast('That file is not a To-do 2026 backup');
  }
}

// ---------- events ----------

const actions = {
  search: () => openSearch(),
  newList: () => newList(),
  tag: (b) => { S.tag = b.dataset.tag || null; render(); },
  toggleLogged: () => { S.showLogged = !S.showLogged; render(); },
  projMenu: (b) => projectMenu(b.dataset.id),
  projRename: (b) => renameProject(b.dataset.id),
  projNotes: (b) => inputSheet({ title: 'Project Notes', value: store.project(b.dataset.id).notes, multiline: true, onSave: (v) => store.updateProject(b.dataset.id, { notes: v }) }),
  projReopen: (b) => store.setProjectStatus(b.dataset.id, 'open'),
  areaMenu: (b) => areaMenu(b.dataset.id),
  areaRename: (b) => renameArea(b.dataset.id),
  headingMenu: (b) => headingMenu(b.dataset.pid, b.dataset.hid),
  trashItem: (b) => trashItem(b.dataset.kind, b.dataset.id),
  emptyTrash: () => confirmSheet('Delete everything in the Trash for good?', 'Empty Trash', () => store.emptyTrash()),
  dismissInstall: () => store.setSetting('installHintDismissed', true),
  theme: (b) => { store.setSetting('theme', b.dataset.v); applyTheme(); },
  export: () => exportBackup(),
  eraseAll: () => confirmSheet('Erase all to-dos, projects and areas from this phone? This cannot be undone.', 'Erase Everything', () => { store.replaceAll({}); applyTheme(); go(''); }),
  tagMenu: (b) => {
    const tag = b.dataset.tag;
    actionSheet(tag, [
      { label: 'Rename Tag', icon: 'edit', fn: () => inputSheet({ title: 'Rename Tag', value: tag, onSave: (v) => v && store.renameTag(tag, v) }) },
      { label: 'Delete Tag', icon: 'trash', danger: true, fn: () => store.deleteTag(tag) },
    ]);
  },
};

main.addEventListener('click', (e) => {
  const a = e.target.closest('[data-check],[data-task],[data-go],[data-act]');
  if (!a || a.tagName === 'INPUT') return;
  if (a.dataset.check) {
    const t = store.task(a.dataset.check);
    if (t) setTaskStatus(t.id, t.status === 'open' ? 'done' : 'open');
  } else if (a.dataset.task) openEditor(a.dataset.task);
  else if (a.dataset.go !== undefined) go(a.dataset.go);
  else if (actions[a.dataset.act]) actions[a.dataset.act](a, e);
});

main.addEventListener('change', (e) => {
  if (e.target.dataset.act === 'import' && e.target.files[0]) {
    importBackup(e.target.files[0]);
    e.target.value = '';
  }
});

fab.addEventListener('click', () => newTask(defaultsForRoute()));

// ---------- start ----------

applyTheme();
render();
navigator.storage?.persist?.().catch(() => {});

if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register('./sw.js').catch((e) => console.warn('Offline mode unavailable', e));
}

// For testing in a browser console.
window.__todo = { store, render };
