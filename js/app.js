import { Store, uid, BACKUP_PARTS } from './store.js';
import * as V from './views.js';
import * as D from './dates.js';
import { buildICS } from './ics.js';
import { setupGestures } from './gestures.js';
import { fixCaps, splitJobs, cleanJob } from './text.js';
import { matchTemplate } from './templates.js';
import { parseCSV, findHeader, guessColumns, buildJobs, isClosed, FIELDS } from './importer.js';
import { readXlsx, readXlsxSheets, isXlsx } from './xlsx.js';
import { readCerts, certStatus, nextDue, termLabel, expiryFromTerm } from './certs.js';
import { parseSOF, sortSOF, lopReport, DOC_TYPES, docTypeOf, groupPages, PERMIT_TYPES, PERMIT_FULL, parsePermit, permitTitle as permitTitleOf, stationOps, mooringOps } from './sof.js';
import { dayReport, reportFor, slotRanges, hm } from './rest.js';
import { weekOf, daysOf, dayParts, autoLines, DAILY_DEFAULT } from './workdone.js';
import { buildReport, makeTemplate, PHOTO_CX, PHOTO_CY } from './docx.js';
import { saveFile, getFile, addPhoto, getPhoto, deletePhoto, photoURL, showPhotos, cleanUp, exportPhotos, importPhotos } from './photos.js';
import { MANIFOLD_CHOICES, OPERATIONS, SIDES, CARGO_TEMPS, logCSV, sortedLog, isEmptyEntry, stayLabel, callState } from './portlog.js';

// ---------- setup ----------

function safeStorage() {
  try { localStorage.setItem('__t', '1'); localStorage.removeItem('__t'); return localStorage; }
  catch { return null; }
}

const store = new Store(safeStorage());
// sel: a Set of selected to-do ids while in Select mode, otherwise null.
const S = { route: parseHash(), keep: new Set(), tag: null, showLogged: false, sel: null };
const main = document.getElementById('main');
const fab = document.getElementById('fab');
const ctx = () => ({ today: store.today(), keep: S.keep });
const data = () => store.data;

const VIEWS = {
  briefing: { title: 'Morning Briefing', icon: 'sunrise' },
  inbox: { title: 'Inbox', icon: 'inbox' },
  today: { title: 'Today', icon: 'sun' },
  upcoming: { title: 'Upcoming', icon: 'calendar' },
  anytime: { title: 'Anytime', icon: 'layers' },
  someday: { title: 'Someday', icon: 'box' },
  logbook: { title: 'Logbook', icon: 'book' },
  trash: { title: 'Trash', icon: 'trash' },
  checklists: { title: 'Checklists', icon: 'checklist' },
  portlog: { title: 'Port Log', icon: 'anchor' },
  permits: { title: 'Permits', icon: 'permit' },
  certs: { title: 'Certificates', icon: 'cert' },
  workdone: { title: 'Work Done Report', icon: 'photo' },
  rest: { title: 'Work & Rest Hours', icon: 'clock' },
  crew: { title: 'Crew', icon: 'person' },
};

// ---------- small helpers ----------

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

const ICONS = {
  inbox: '<path d="M3 13h5l1.5 3h5l1.5-3h5"/><path d="M5.5 5h13L21 13v6H3v-6z"/>',
  sunrise: '<path d="M4 18a8 8 0 0 1 16 0"/><path d="M2 21h20M12 3v4M9.5 5.5 12 3l2.5 2.5M4.2 11.2l1.4 1.4M19.8 11.2l-1.4 1.4"/>',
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
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  camera: '<path d="M4 8h3l2-3h6l2 3h3v11H4z"/><circle cx="12" cy="13" r="3.5"/>',
  photo: '<rect x="4" y="5" width="16" height="14" rx="2"/><circle cx="9" cy="10" r="1.5"/><path d="M20 16l-5-5-8 8"/>',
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
  bell: '<path d="M6 16V11a6 6 0 0 1 12 0v5l1.5 2h-15z"/><path d="M10 20.5a2.2 2.2 0 0 0 4 0"/>',
  select: '<circle cx="12" cy="12" r="9"/><path d="m8 12.5 2.8 2.8L16.5 9.5"/>',
  person: '<circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/>',
  cert: '<circle cx="12" cy="9" r="5.5"/><path d="m9 14-1.5 7.5L12 19l4.5 2.5L15 14"/><path d="m9.8 9 1.6 1.6 3-3"/>',
  chevronDown: '<path d="m6 9 6 6 6-6"/>',
  permit: '<path d="M7 3h7l4 4v14H7z"/><path d="M14 3v4h4M10 12h5M10 16h5"/><path d="M4.5 9.5 6 11l2.5-3"/>',
  mic: '<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21M8.5 21h7"/>',
  anchor: '<circle cx="12" cy="5" r="2"/><path d="M12 7v14M8 10h8M4.5 13.5A7.5 7.5 0 0 0 12 21a7.5 7.5 0 0 0 7.5-7.5"/><path d="m3 15 1.5-1.5L6 15M18 15l1.5-1.5L21 15"/>',
};
const icon = (n, cls = '') => `<svg class="ic ${cls}" viewBox="0 0 24 24" aria-hidden="true">${ICONS[n] || ''}</svg>`;

const plural = (n, word, many = `${word}s`) => `${n} ${n === 1 ? word : many}`;

function autosize(el) { el.style.height = 'auto'; el.style.height = el.scrollHeight + 'px'; }

function parseHash() {
  const [view, id] = location.hash.replace(/^#\/?/, '').split('/');
  return { view: view || 'home', id };
}
// Android: the Back button (or gesture) closes an open sheet instead of leaving the page.
const ANDROID = /Android/i.test(navigator.userAgent);
const BRIDGE = window.AndroidBridge || null; // inside the Android app
const CREDIT = 'Designed by C/O Vaibhav';
const PHONE = ANDROID ? 'phone' : 'iPhone';
let backPending = false;
let hashAfterBack = null;
function go(h) {
  const hash = h ? '#/' + h : '#/';
  if (backPending) { hashAfterBack = hash; return; }
  location.hash = hash;
}
window.addEventListener('popstate', () => {
  if (!ANDROID) return;
  if (backPending) {
    backPending = false;
    if (hashAfterBack) { const h = hashAfterBack; hashAfterBack = null; location.hash = h; }
    return;
  }
  if (stack.length) stack.slice().reverse().forEach((s) => s.close(true));
});
// Chrome on Android offers its own install prompt; keep it for the Install button.
let installPrompt = null;
window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); installPrompt = e; if (S.route.view === 'home') render(); });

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
    close(fromBack = false) {
      if (sheet.closed) return;
      if (dictation) dictation.abort();
      sheet.closed = true;
      document.activeElement?.blur?.();
      wrap.classList.remove('open');
      stack.splice(stack.indexOf(sheet), 1);
      if (!stack.length) {
        document.body.classList.remove('sheet-open');
        if (ANDROID && !fromBack && history.state?.sheet) { backPending = true; history.back(); }
      }
      setTimeout(() => wrap.remove(), 280);
      onClose && onClose();
    },
  };
  if (ANDROID && !stack.length && !history.state?.sheet) history.pushState({ sheet: true }, '');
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

function pickTags(current, onChange, { onDone, title = 'Tags' } = {}) {
  const sel = new Set(current);
  const listHTML = () => {
    const tags = data().tags.slice().sort((a, b) => a.localeCompare(b));
    return tags.length
      ? tags.map((t) => `<button type="button" class="pick-item" data-tag="${esc(t)}">${icon('tag', 'c-muted')}<span>${esc(t)}</span>${sel.has(t) ? icon('check', 'sel-ic') : ''}</button>`).join('')
      : '<div class="muted pad">No tags yet. Create one below.</div>';
  };
  openSheet({
    cls: 'picker',
    onClose: () => onDone && onDone([...sel]),
    html: `<div class="sheet-bar"><span class="sheet-title left">${esc(title)}</span><button type="button" class="text-btn strong" data-x="1">Done</button></div>
      <div class="pick-list tag-list">${listHTML()}</div>
      <div class="new-tag"><input type="text" placeholder="New tag" enterkeyhint="done" autocomplete="off"><button type="button" class="text-btn strong" data-add="1">Add</button></div>`,
    mount: (el, sh) => {
      const list = el.querySelector('.tag-list');
      const input = el.querySelector('input');
      const add = () => {
        const name = store.caps(input.value.trim().replace(/^#/, ''));
        if (!name) return;
        store.registerTags([name]);
        sel.add(name);
        input.value = '';
        onChange && onChange([...sel]);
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
        onChange && onChange([...sel]);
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
  let after = !!(current && current.after);
  const afterHTML = () => `${icon(after ? 'select' : 'repeat', after ? 'sel-ic' : 'c-muted')}<span>Repeat after completion</span><span class="f-val muted">${after ? 'On' : 'Off'}</span>`;
  openSheet({
    cls: 'picker',
    html: `<div class="sheet-bar"><span class="sheet-title left">Repeat</span><button type="button" class="text-btn" data-x="1">Cancel</button></div>
      <div class="pick-list">${opts.map((o, i) => `<button type="button" class="pick-item" data-i="${i}">${icon('repeat', 'c-muted')}<span>${o.label}</span>${same(o.v, current) ? icon('check', 'sel-ic') : ''}</button>`).join('')}</div>
      <div class="repeat-custom">
        <span>Every</span><input type="number" min="1" max="365" inputmode="numeric" value="${custom ? current.every : 3}">
        <select>${['day', 'week', 'month', 'year'].map((u) => `<option value="${u}" ${custom && current.unit === u ? 'selected' : ''}>${u}s</option>`).join('')}</select>
        <button type="button" class="text-btn strong" data-set="1">Set</button>
      </div>
      <div class="pick-list"><button type="button" class="pick-item" data-after="1">${afterHTML()}</button></div>
      <p class="hint pad">Off: the next one keeps to the schedule (every Monday stays on Mondays). On: the next one is counted from the day you complete it.</p>`,
    mount: (el, sh) => el.addEventListener('click', (e) => {
      if (e.target.closest('[data-x]')) return sh.close();
      const ab = e.target.closest('[data-after]');
      if (ab) { after = !after; ab.innerHTML = afterHTML(); return; }
      const withAfter = (v) => (v ? { ...v, after } : null);
      if (e.target.closest('[data-set]')) {
        const every = Math.max(1, parseInt(el.querySelector('input').value, 10) || 1);
        sh.close();
        return onPick(withAfter({ every, unit: el.querySelector('select').value }));
      }
      const b = e.target.closest('[data-i]');
      if (!b) return;
      sh.close();
      onPick(withAfter(opts[+b.dataset.i].v));
    }),
  });
}

function pickReminder(value, onPick) {
  const presets = ['08:00', '09:00', '12:00', '15:00', '18:00', '20:00'];
  openSheet({
    cls: 'picker',
    html: `<div class="sheet-bar"><span class="sheet-title left">Reminder</span><button type="button" class="text-btn" data-x="1">Cancel</button></div>
      <div class="time-grid">${presets.map((p) => `<button type="button" class="chip ${p === value ? 'on' : ''}" data-t="${p}">${D.timeLabel(p)}</button>`).join('')}</div>
      <div class="repeat-custom"><span>Time</span><input type="time" class="time-in" value="${value || '09:00'}"><button type="button" class="text-btn strong" data-set="1">Set</button></div>
      ${value ? `<div class="pick-list"><button type="button" class="pick-item" data-clear="1">${icon('circleX', 'c-muted')}<span>Remove Reminder</span></button></div>` : ''}
      <p class="hint pad">The reminder goes off on the to-do’s When date. ${ANDROID ? 'A web app can alert you only while it is open.' : 'iPhone only lets a web app alert you while it is open.'} To be alerted when it’s closed, use <b>Add to Calendar</b> in the to-do’s ••• menu, or Settings → Send to ${ANDROID ? 'your calendar' : 'Apple Calendar'}.</p>`,
    mount: (el, sh) => el.addEventListener('click', (e) => {
      if (e.target.closest('[data-x]')) return sh.close();
      const p = e.target.closest('[data-t]');
      if (p) { sh.close(); return onPick(p.dataset.t); }
      if (e.target.closest('[data-clear]')) { sh.close(); return onPick(null); }
      if (e.target.closest('[data-set]')) {
        const v = el.querySelector('.time-in').value;
        sh.close();
        if (/^\d{2}:\d{2}/.test(v)) onPick(v.slice(0, 5));
      }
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
  if (t.reminder && D.isDate(t.when)) bits.push(`<span class="m-rem">${icon('bell')}${esc(D.timeLabel(t.reminder))}</span>`);
  if (t.repeat) bits.push(icon('repeat', 'm-ic'));
  if (t.checklist.length) bits.push(`<span class="m-cl">${icon('checklist')}${t.checklist.filter((c) => c.done).length}/${t.checklist.length}</span>`);
  if (t.notes.trim()) bits.push(icon('notes', 'm-ic'));
  if (t.photos?.length) bits.push(icon('camera', 'm-ic'));
  for (const tag of t.tags) bits.push(`<span class="m-tag">${esc(tag)}</span>`);
  const meta = bits.filter(Boolean).join('');
  const selected = S.sel && S.sel.has(t.id);
  const drag = o.drag && !o.trash && t.status === 'open' ? `data-drag="task" data-id="${t.id}"` : '';
  const attr = o.trash ? `data-act="trashItem" data-kind="task" data-id="${t.id}"` : `data-task="${t.id}" ${drag}`;
  const check = o.trash ? `<span class="check ${t.status}"></span>` : `<button type="button" class="check ${t.status}" data-check="${t.id}" aria-label="${t.status === 'open' ? 'Complete' : 'Reopen'}"></button>`;
  const row = `<div class="task ${t.status} ${selected ? 'selected' : ''}" ${attr}>${check}<div class="tbody"><div class="ttitle">${esc(t.title) || '<span class="muted">New To-Do</span>'}</div>${meta ? `<div class="tmeta">${meta}</div>` : ''}</div>${S.sel && !o.trash ? (selected ? icon('select', 'sel-mark on') : '<span class="sel-mark off"></span>') : ''}</div>`;
  if (o.trash || o.plain) return row;
  // The wrapper holds what shows underneath while the row is swiped.
  return `<div class="rw"><div class="swipe-bg" aria-hidden="true"><span class="sb-done">${icon('check')}</span><span class="sb-when">${icon('calendar')}</span><span class="sb-trash">${icon('trash')}</span></div>${row}</div>`;
}

function projectRow(p, o = {}) {
  const today = store.today();
  const pr = V.projectProgress(data(), p);
  const bits = [];
  if (o.date) bits.push(`<span class="m-date">${esc(D.shortDate(o.date, today))}</span>`);
  if (o.deadlineMark) bits.push(`<span class="m-dl">${icon('flag')}Deadline</span>`);
  else bits.push(deadlineChip(p, today));
  if (o.showArea && p.areaId) bits.push(`<span class="m-list">${esc(store.area(p.areaId)?.title || '')}</span>`);
  const attr = o.trash ? `data-act="trashItem" data-kind="project" data-id="${p.id}"`
    : `data-go="project/${p.id}" ${o.drag ? `data-drag="project" data-id="${p.id}"` : ''}`;
  return `<div class="prow ${p.status}" ${attr}>${ring(p)}<div class="tbody"><div class="ttitle">${esc(p.title) || '<span class="muted">New Project</span>'}</div>${bits.join('') ? `<div class="tmeta">${bits.join('')}</div>` : ''}</div>${o.count !== false && pr.open ? `<span class="count">${pr.open}</span>` : ''}</div>`;
}

const filterT = (list) => (S.tag ? list.filter((t) => t.tags.includes(S.tag)) : list);

// A list of to-do rows. With a zone, it is also a drop target for dragging:
// zone = { group, patch, id } (see gestures.js).
function list(tasks, o = {}, zone = null) {
  if (!zone) return tasks.length ? `<div class="tlist">${tasks.map((t) => taskRow(t, o)).join('')}</div>` : '';
  const attrs = `class="tlist dz" data-kind="task" data-group="${esc(zone.group)}" data-patch="${esc(JSON.stringify(zone.patch || {}))}"${zone.id ? ` id="${zone.id}"` : ''}`;
  return `<div ${attrs}>${tasks.map((t) => taskRow(t, { ...o, drag: true })).join('')}</div>`;
}

function projectZone(projects, group, patch, o = {}) {
  return `<div class="tlist dz pz" data-kind="project" data-group="${esc(group)}" data-patch="${esc(JSON.stringify(patch))}">${projects.map((p) => projectRow(p, { ...o, drag: true })).join('')}</div>`;
}

function tagBar(tasks) {
  const tags = [...new Set(tasks.flatMap((t) => t.tags))].sort((a, b) => a.localeCompare(b));
  if (!tags.length) return '';
  if (S.tag && !tags.includes(S.tag)) S.tag = null;
  return `<div class="tagbar">${['', ...tags].map((t) => `<button type="button" class="chip ${S.tag === t || (!S.tag && !t) ? 'on' : ''}" data-act="tag" data-tag="${esc(t)}">${t ? esc(t) : 'All'}</button>`).join('')}</div>`;
}

// Views whose to-dos can be selected together.
const SELECTABLE = ['inbox', 'today', 'upcoming', 'anytime', 'someday', 'project', 'area'];

function topbar(back = '', right = '') {
  if (S.sel) {
    const n = S.sel.size;
    return `<header class="topbar selecting"><span class="sel-count">${n ? `${n} selected` : 'Tap to-dos to select'}</span><div class="spacer"></div><button type="button" class="text-btn strong" data-act="selectDone">Done</button></header>`;
  }
  const label = back.startsWith('area/') ? store.area(back.split('/')[1])?.title || 'Back' : back === 'portlog' ? 'Port Log' : back === 'rest' ? 'Work & Rest' : back === 'crew' ? 'Crew' : 'Lists';
  const select = SELECTABLE.includes(S.route.view) ? `<button type="button" class="text-btn" data-act="selectStart">Select</button>` : '';
  return `<header class="topbar"><button type="button" class="back-btn" data-go="${back}">${icon('back')}<span>${esc(label)}</span></button><div class="spacer"></div>${select}${right}</header>`;
}

function selectBar() {
  if (!S.sel) return '';
  const off = S.sel.size ? '' : 'disabled';
  const b = (act, ic, label, cls = '') => `<button type="button" class="${cls}" data-act="${act}" ${off}>${icon(ic)}<span>${label}</span></button>`;
  return `<div class="selbar">${b('bulkWhen', 'calendar', 'When')}${b('bulkMove', 'move', 'Move')}${b('bulkTags', 'tag', 'Tags')}${b('bulkDone', 'check', 'Complete')}${b('bulkTrash', 'trash', 'Delete', 'danger')}</div>`;
}

const viewTitle = (v) => `<h1 class="vtitle">${icon(VIEWS[v].icon, 'c-' + v)}<span>${VIEWS[v].title}</span></h1>`;
const empty = (ic, title, text = '') => `<div class="empty">${icon(ic)}<div class="empty-title">${esc(title)}</div>${text ? `<div class="empty-text">${esc(text)}</div>` : ''}</div>`;

// Each group is its own drop zone: dragging here only reorders.
function groupsHTML(g, o = {}) {
  const v = S.route.view;
  const zl = (tasks, key, opts) => (tasks.length ? list(tasks, opts, { group: `${v}-${key}` }) : '');
  let h = zl(filterT(g.loose), 'loose', o);
  const projectBlock = (pg) => {
    const ts = filterT(pg.tasks);
    if (S.tag && !ts.length) return '';
    return `<div class="group-head proj" data-go="project/${pg.project.id}">${ring(pg.project)}<span>${esc(pg.project.title) || 'New Project'}</span>${icon('chevron', 'chev')}</div>${zl(ts, 'p' + pg.project.id, { ...o, hideList: true })}`;
  };
  for (const pg of g.projects) h += projectBlock(pg);
  for (const ag of g.areas) {
    const ts = filterT(ag.tasks);
    const inner = zl(ts, 'a' + ag.area.id, { ...o, hideList: true }) + ag.projects.map(projectBlock).join('');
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
  const loose = projects.filter((p) => !areaIds.has(p.areaId));
  let lists = loose.length || d.areas.length ? projectZone(loose, 'home', { areaId: null }) : '';
  for (const a of d.areas.slice().sort((x, y) => x.order - y.order)) {
    lists += `<a class="arow" data-go="area/${a.id}">${icon('area', 'c-area')}<span>${esc(a.title)}</span></a>`;
    lists += projectZone(projects.filter((p) => p.areaId === a.id), 'home', { areaId: a.id });
  }
  return `<header class="home-top"><button type="button" class="search-pill" data-act="search">${icon('search')}<span>Quick Find</span></button><button type="button" class="icon-btn ${d.settings.theme === 'night' ? 'night-on' : ''}" data-act="nightToggle" aria-label="Night mode">${icon('moon')}</button><button type="button" class="icon-btn" data-go="settings" aria-label="Settings">${icon('sliders')}</button></header>
    ${installHint()}
    ${backupHint()}
    ${store.saveError ? '<div class="warn">Your changes could not be saved on this phone. Free some storage, then try again.</div>' : ''}
    <nav class="group">${row('briefing')}${row('inbox', c.inbox)}</nav>
    <nav class="group">${row('today', c.today, c.due)}${row('upcoming')}${row('anytime')}${row('someday')}</nav>
    <nav class="group">${row('checklists', d.templates.length)}${row('portlog', d.portLog.length)}${row('workdone', weekJobs())}${row('permits', d.permits.length)}${row('certs', d.certificates.length, certAlerts())}${row('rest', 0, restWarnings())}${row('crew')}</nav>
    <nav class="group">${row('logbook')}${row('trash')}</nav>
    ${lists ? `<section class="lists">${lists}</section>` : ''}
    <button type="button" class="new-list" data-act="newList">${icon('plus')}<span>New List</span></button>
    <p class="credit">To-do 2026 · ${CREDIT}</p>`;
}

// Weekly backup reminder: a full backup more than 7 days old (or none yet, once there is
// something to keep). "Later" hides it until tomorrow.
const BACKUP_DAYS = 7;
function backupDue() {
  const d = data();
  const today = store.today();
  if (!(d.tasks.length || d.portLog.length || d.work.length || Object.keys(d.crewDays).length)) return null;
  if (d.settings.backupSnoozed === today) return null;
  const last = d.settings.lastBackup;
  if (last && D.diffDays(last, today) < BACKUP_DAYS) return null;
  return { last, days: last ? D.diffDays(last, today) : null };
}
function backupHint() {
  const due = backupDue();
  if (!due) return '';
  return `<div class="install backup-due"><div>${icon('download')}</div><div><b>Time to back up</b><br>${due.last ? `Last backup ${due.days} days ago.` : 'No backup made on this phone yet.'} Everything is kept only on this phone. ${ANDROID ? 'Save a backup on the phone (it goes to Downloads).' : 'Save a backup to Files or iCloud Drive.'}<div class="bd-btns"><button type="button" class="text-btn strong" data-act="export">Back up now</button><button type="button" class="text-btn" data-act="backupLater">Later</button></div></div></div>`;
}

function installHint() {
  const standalone = BRIDGE || window.navigator.standalone || matchMedia('(display-mode: standalone)').matches;
  if (standalone || data().settings.installHintDismissed) return '';
  if (ANDROID) {
    return `<div class="install"><div>${icon('download')}</div><div><b>Install on your phone</b><br>${installPrompt
      ? `Add it to your home screen: it then opens full screen and works offline.<br><button type="button" class="text-btn strong" data-act="installApp">Install app</button>`
      : 'In Chrome, tap the ⋮ menu, then <b>Install app</b> (or <b>Add to Home screen</b>). It then opens full screen and works offline.'}</div><button type="button" class="icon-btn" data-act="dismissInstall" aria-label="Dismiss">${icon('x')}</button></div>`;
  }
  return `<div class="install"><div>${icon('share')}</div><div><b>Install on your iPhone</b><br>In Safari, tap the Share button, then <b>Add to Home Screen</b>. It then opens full screen and works offline.</div><button type="button" class="icon-btn" data-act="dismissInstall" aria-label="Dismiss">${icon('x')}</button></div>`;
}

function inboxView() {
  const ts = V.inboxTasks(data(), ctx());
  return topbar() + viewTitle('inbox') + tagBar(ts)
    + (ts.length ? list(filterT(ts), {}, { group: 'inbox' }) : empty('inbox', 'Inbox is clear', 'New to-dos land here until you give them a date or a list.'));
}

function todayView() {
  const c = ctx();
  const { day, evening } = V.todayTasks(data(), c);
  const projects = V.todayProjects(data(), c);
  const all = [...day, ...evening];
  if (!all.length && !projects.length) return topbar() + viewTitle('today') + empty('sun', 'Nothing for today', 'Enjoy the free time, or plan something from Anytime.');
  return topbar() + viewTitle('today') + tagBar(all)
    + (projects.length ? `<div class="tlist">${projects.map((p) => projectRow(p)).join('')}</div>` : '')
    + list(filterT(day), { hideWhen: true }, { group: 'today', patch: { evening: false } })
    // The evening section is always there to drop into while dragging, and hidden when empty otherwise.
    + `<div class="evening-wrap ${evening.length ? '' : 'is-empty'}"><h2 class="section evening" data-zone-for="z-evening">${icon('moon', 'c-evening')}This Evening</h2>${list(filterT(evening), { hideWhen: true }, { group: 'today', patch: { evening: true, when: c.today }, id: 'z-evening' })}</div>`;
}

function upcomingView() {
  const today = store.today();
  const groups = V.upcoming(data(), ctx());
  let h = '';
  for (const g of groups) {
    const items = g.items.filter((it) => it.type === 'project' || !S.tag || it.task.tags.includes(S.tag));
    const rowsOf = (drag) => items.map((it) => (it.type === 'project'
      ? projectRow(it.project, { deadlineMark: it.kind === 'deadline', date: g.kind === 'month' ? it.date : null })
      : taskRow(it.task, { hideWhen: true, drag: drag && it.kind === 'when', deadlineMark: it.kind === 'deadline', date: g.kind === 'month' ? it.date : null }))).join('');
    if (g.kind === 'day') {
      // Dropping a to-do on another day reschedules it to that day.
      const dd = D.parse(g.date);
      const name = D.diffDays(today, g.date) === 1 ? 'Tomorrow' : D.WEEKDAYS[dd.getDay()];
      h += `<div class="day-head" data-zone-for="z-${g.date}"><span class="day-num">${dd.getDate()}</span><span class="day-name">${name}</span></div>
        <div class="tlist dz day-zone" id="z-${g.date}" data-kind="task" data-group="upcoming" data-patch="${esc(JSON.stringify({ when: g.date, evening: false }))}">${rowsOf(true)}</div>`;
    } else if (items.length) {
      const rows = rowsOf(false);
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

function checklistsView() {
  const tpls = data().templates.slice().sort((a, b) => a.title.localeCompare(b.title));
  const on = !!data().settings.portChecklists;
  return topbar() + viewTitle('checklists')
    + `<div class="card lcard"><label class="lf"><span class="lf-label">Add to port calls by themselves<br><span class="muted small">${on ? 'Arrival, departure and checklists set for port calls go on your to-do list on their days' : 'Off: port calls add no checklist to-dos'}</span></span><input type="checkbox" class="pc-auto" ${on ? 'checked' : ''}></label></div>`
    + (tpls.length
      ? `<div class="card">${tpls.map((t) => `<button type="button" class="srow" data-act="tplOpen" data-id="${t.id}">${icon('checklist', 'c-checklists')}<span>${esc(t.title)}<br><span class="caps-meaning">${plural(t.items.length, 'item')}${t.portCall ? ` · ${esc(PORT_CALL_DAYS.find(([v]) => v === pcValue(t.portCall))?.[1] || 'Port calls')}` : ''}</span></span>${icon('chevron', 'chev')}</button>`).join('')}</div>`
      : empty('checklist', 'No checklists yet', 'Tap + to make one.'))
    + `<p class="hint">Tap a checklist to add it as a to-do, with every item ready to tick off. Typing a checklist's name in a new to-do (“arrival immingham tomorrow”) adds it too.</p>`;
}

// Make a to-do from a checklist, for a given day (null: Inbox).
function addFromTemplate(tplId, when, evening = false) {
  const tpl = store.template(tplId);
  if (!tpl) return;
  const t = store.addTask({ title: tpl.title, when, evening, checklist: tpl.items.map((title) => ({ id: uid(), title, done: false })) });
  toast(`Added to ${destinationLabel(t)}`);
}

function templateMenu(id) {
  const tpl = store.template(id);
  const today = store.today();
  actionSheet(`${tpl.title} · ${plural(tpl.items.length, 'item')}`, [
    { label: 'Add to Today', icon: 'sun', fn: () => addFromTemplate(id, today) },
    { label: 'Add to Tomorrow', icon: 'calendar', fn: () => addFromTemplate(id, D.addDays(today, 1)) },
    { label: 'Choose a Date…', icon: 'calendar', fn: () => pickWhen({ when: null }, (when, evening) => addFromTemplate(id, when, evening)) },
    { label: 'Add to Inbox', icon: 'inbox', fn: () => addFromTemplate(id, null) },
    { label: 'Edit Checklist', icon: 'edit', fn: () => editTemplate(id) },
    { label: 'Delete Checklist', icon: 'trash', danger: true, fn: () => confirmSheet(`Delete the “${tpl.title}” checklist? To-dos made from it keep their items.`, 'Delete', () => store.deleteTemplate(id)) },
  ]);
}

const PORT_CALL_DAYS = [
  ['', 'No'], ['arrival:-2', '2 days before arrival'], ['arrival:-1', 'Day before arrival'], ['arrival:0', 'Arrival day'],
  ['departure:-1', 'Day before departure'], ['departure:0', 'Departure day'],
];
const pcValue = (pc) => (pc ? `${pc.to}:${pc.days || 0}` : '');

function editTemplate(id = null, preset = null) {
  const tpl = id ? store.template(id) : preset || { title: '', items: [] };
  openSheet({
    cls: 'editor',
    html: `<div class="sheet-bar"><button type="button" class="text-btn" data-x="cancel">Cancel</button><span class="sheet-title">${id ? 'Edit Checklist' : 'New Checklist'}</span><button type="button" class="text-btn strong" data-x="save">Save</button></div>
      <input class="in-field tpl-title" type="text" placeholder="Name, e.g. Arrival Immingham" value="${esc(tpl.title)}" autocomplete="off">
      <textarea class="in-field tpl-items" rows="14" placeholder="One item per line">${esc(tpl.items.join('\n'))}</textarea>
      <p class="hint">One item per line. Changes apply to to-dos you add from now on.</p>
      <div class="card"><label class="srow">${icon('anchor', 'c-portlog')}<span>Add to port calls</span><select class="tpl-pc">${PORT_CALL_DAYS.map(([v, l]) => `<option value="${v}" ${v === pcValue(tpl.portCall) ? 'selected' : ''}>${l}</option>`).join('')}</select></label></div>
      <p class="hint">Adds this checklist to your to-dos for every port call, on the day you choose.</p>`,
    mount: (el, sh) => {
      const ti = el.querySelector('.tpl-title');
      if (!id) ti.focus();
      el.addEventListener('click', (e) => {
        const b = e.target.closest('[data-x]');
        if (!b) return;
        if (b.dataset.x !== 'save') return sh.close();
        const title = ti.value.trim();
        if (!title) { toast('Give the checklist a name'); return; }
        // Read the boxes before closing, while the last word is fixed on leaving them.
        const items = el.querySelector('.tpl-items').value.split('\n');
        const pc = el.querySelector('.tpl-pc').value;
        const portCall = pc ? { to: pc.split(':')[0], days: +pc.split(':')[1] } : null;
        const before = pcValue(tpl.portCall);
        sh.close();
        store.saveTemplate({ id, title, items, portCall });
        if (pc !== before) store.syncComingPortCalls();
        toast(id ? 'Checklist saved' : `“${store.caps(title)}” added to Checklists`);
      });
    },
  });
}

function pickTemplate(onPick) {
  const tpls = data().templates.slice().sort((a, b) => a.title.localeCompare(b.title));
  openSheet({
    cls: 'picker',
    html: `<div class="sheet-bar"><span class="sheet-title left">Add a Checklist</span><button type="button" class="text-btn" data-x="1">Cancel</button></div>
      <div class="pick-list">${tpls.map((t) => `<button type="button" class="pick-item" data-id="${t.id}">${icon('checklist', 'c-checklists')}<span>${esc(t.title)}</span><span class="muted">${t.items.length}</span></button>`).join('') || '<div class="pad muted">No checklists yet.</div>'}</div>`,
    mount: (el, sh) => el.addEventListener('click', (e) => {
      if (e.target.closest('[data-x]')) return sh.close();
      const b = e.target.closest('[data-id]');
      if (!b) return;
      sh.close();
      onPick(b.dataset.id);
    }),
  });
}

// ---------- port log ----------

const yesNoLabel = (v, what) => (v === true ? `${what}: yes` : v === false ? `${what}: no` : '');

const dateTime = (d, t, today) => (d ? `${D.shortDate(d, today)}${t ? ` ${t}` : ''}` : '');

function callDates(e, today) {
  const arr = dateTime(e.arrival, e.arrivalTime, today);
  const dep = dateTime(e.departure, e.departureTime, today);
  if (arr && dep) return `${arr} – ${dep}`;
  if (arr) return `Arrival ${arr}`;
  if (dep) return `Departure ${dep}`;
  return 'No dates yet';
}

function logRow(e) {
  const today = store.today();
  const stay = stayLabel(e);
  const line2 = [e.terminal, OPERATIONS[e.operation], e.cargo].filter(Boolean).map(esc).join(' · ');
  return `<button type="button" class="logrow" data-act="logView" data-id="${e.id}">
    <div class="log-top"><span class="log-port">${esc(e.port) || '<span class="muted">No port</span>'}</span>${icon('chevron', 'chev')}</div>
    <div class="log-dates">${esc(callDates(e, today))}${stay ? ` · ${esc(stay)}` : ''}</div>
    ${line2 ? `<div class="log-sub">${line2}</div>` : ''}
  </button>`;
}

function portLogView(id) {
  if (id === 'lops') return lopView();
  if (id) return portCallView(id);
  const today = store.today();
  const log = sortedLog(data().portLog);
  // Only the latest arrival without a departure date counts as in port now, and only if no
  // later port call is logged; older ones are past.
  const open = log.filter((e) => callState(e, today) === 'now' && !e.departure);
  // A later port call also means the ship has left.
  const later = (e) => log.some((x) => (x.arrival || x.departure || '') > e.arrival);
  const state = (e) => (open.includes(e) && (e !== open[0] || later(e)) ? 'past' : callState(e, today));
  const groups = [['now', 'In port now'], ['next', 'Next ports'], ['undated', 'No dates yet']];
  let h = '';
  for (const [st, title] of groups) {
    let calls = log.filter((e) => state(e) === st);
    if (st === 'next') calls = calls.reverse(); // soonest first
    if (calls.length) h += `<h2 class="section">${title}</h2><div class="card">${calls.map(logRow).join('')}</div>`;
  }
  const past = log.filter((e) => state(e) === 'past');
  const years = [...new Set(past.map((e) => (e.arrival || e.departure).slice(0, 4)))];
  for (const y of years) {
    const calls = past.filter((e) => (e.arrival || e.departure).startsWith(y));
    h += `<h2 class="section">${y === today.slice(0, 4) ? 'Earlier this year' : y}</h2><div class="card">${calls.map(logRow).join('')}</div>`;
  }
  const lops = lopReport(data().portLog).lops.length;
  if (lops) h = `<div class="card"><button type="button" class="srow" data-go="portlog/lops">${icon('notes', 'red')}<span>Letters of Protest</span><span class="f-val">${lops}</span>${icon('chevron', 'chev')}</button></div>` + h;
  return topbar('', log.length ? `<button type="button" class="text-btn" data-act="logExport">Export</button>` : '') + viewTitle('portlog')
    + (log.length ? h : empty('anchor', 'No port calls logged yet', 'Tap + to add a port call with its arrival and departure dates.'))
    + (log.length ? '<p class="hint">Tap a port call to see its details. Export saves the whole log as a spreadsheet file (CSV) that opens in Numbers or Excel.</p>' : '');
}

// ---------- work and rest hours ----------

const nowStamp = () => `${store.today()}T${D.nowHM()}`;
// Whose hours are shown (a crew place: co, cadet, bosun, ab1…).
const restWho = () => (store.crew(S.restWho) ? S.restWho : 'co');
const roleLabel = (c) => (/\d$/.test(c.id) ? `${c.role} ${c.id.slice(-1)}` : c.role);
const crewName = (id) => { const c = store.crew(id); return c ? `${roleLabel(c)}${c.name ? ` ${c.name}` : ''}` : ''; };
const shortName = (c) => c.name || roleLabel(c);
const restDay = (day, who = restWho()) => reportFor((d) => slotRanges(store.crewDay(who, d).slots), day);
const slotTime = (i) => `${String(Math.floor(i / 2)).padStart(2, '0')}:${i % 2 ? '30' : '00'}`;
const slotsHours = (slots) => hm(slots.filter(Boolean).length * 30);
const routineBits = (str) => Array.from({ length: 48 }, (_, i) => str?.[i] === '1');
const rangesText = (slots) => slotRanges(slots).map(([a, b]) => `${slotTime(a / 30)}–${b === 1440 ? '24:00' : slotTime(b / 30)}`).join(', ');
// People to check: the Chief Officer and anyone with a name or usual hours.
const crewInUse = () => data().crew.filter((c) => c.id === 'co' || c.name || c.sea.includes('1') || c.port.includes('1'));
// Days with a problem in the last 7 days (anyone's), for the red badge on the main screen.
function restWarnings() {
  let n = 0;
  for (const c of crewInUse()) {
    if (c.id === 'co' && !store.workOf('co').length && !c.sea.includes('1') && !c.port.includes('1') && !data().crewDays.co) continue;
    for (let i = 0; i < 7; i++) if (restDay(D.addDays(store.today(), -i), c.id).problems.length) n++;
  }
  return n;
}

function dayBar(rep) {
  return `<div class="rbar">${rep.work.map(([a, b]) => `<span style="left:${(a / 14.4).toFixed(2)}%;width:${((b - a) / 14.4).toFixed(2)}%"></span>`).join('')}</div>`;
}

function whoPicker() {
  const who = restWho();
  return `<div class="chips">${data().crew.map((c) => `<button type="button" class="chip ${who === c.id ? 'on' : ''}" data-act="restWho" data-who="${c.id}">${esc(shortName(c))}</button>`).join('')}</div>`;
}

// 48 half hours in 4 rows of 6 hours; each box toggles with data-act.
function slotGrid(slots, act, attrs = '', marks = []) {
  let h = '<div class="sgrid">';
  for (let row = 0; row < 4; row++) {
    h += `<div class="sg-hours">${[0, 1, 2, 3, 4, 5].map((k) => `<span>${String(row * 6 + k).padStart(2, '0')}</span>`).join('')}</div><div class="sg-cells">`;
    for (let k = 0; k < 12; k++) {
      const i = row * 12 + k;
      h += `<button type="button" class="sg-cell ${slots[i] ? 'on' : ''}" data-act="${act}" data-i="${i}" ${attrs} aria-label="${slotTime(i)}${marks[i] === 'D' ? ' drill' : marks[i] === 'P' ? ' permit' : ''}">${marks[i] || ''}</button>`;
    }
    h += '</div>';
  }
  return h + `</div><p class="sg-key"><span class="sg-cell on"></span> work <span class="sg-cell"></span> rest · each box is 30 minutes${marks.includes('D') ? ' · D drill' : ''}${marks.includes('P') ? ' · P permit signed' : ''}</p>`;
}

function restView(day) {
  if (D.isDate(day)) return restDayView(day);
  const today = store.today();
  const who = restWho();
  const running = who === 'co' ? store.openWork() : null;
  const r = restDay(today);
  const since = running ? D.diffDays(running.start.slice(0, 10), today) : 0;
  let h = topbar('', `<button type="button" class="text-btn" data-act="restExport">Export</button>`) + viewTitle('rest') + whoPicker();
  h += `<h2 class="section">${esc(crewName(who))}</h2>`;
  if (who === 'co') {
    h += running
      ? `<button type="button" class="big-btn stop" data-act="workStop">${icon('clock')}<span>Stop work<br><small>Working since ${esc(running.start.slice(11))}${since ? ` (${since === 1 ? 'yesterday' : D.shortDate(running.start.slice(0, 10), today)})` : ''}${running.title ? ` · ${esc(running.title)}` : ''}</small></span></button>`
      : `<button type="button" class="big-btn" data-act="workStart">${icon('clock')}<span>Start work now</span></button>`;
  }
  h += `<div class="card lcard">
      <div class="lf"><span class="lf-label">Rest today</span><span class="lf-val ${r.rest < 600 ? 'red' : ''}">${hm(r.rest)}</span></div>
      <div class="lf"><span class="lf-label">Rest in last 7 days</span><span class="lf-val ${r.week < 4620 ? 'red' : ''}">${hm(r.week)}</span></div>
      ${r.problems.map((p) => `<div class="lf red">${icon('flag')}<span>${esc(p)}</span></div>`).join('')}
    </div>`;
  h += `<h2 class="section">Last 14 days</h2><div class="card">`;
  for (let i = 0; i < 14; i++) {
    const d = D.addDays(today, -i);
    const rep = restDay(d);
    const cd = store.crewDay(who, d);
    h += `<button type="button" class="rrow" data-go="rest/${d}"><span class="rday">${i === 0 ? 'Today' : esc(D.shortDate(d, today))}<br><span class="muted small">${cd.port ? 'Port' : 'Sea'}${cd.edited ? ' · edited' : ''}</span></span>${dayBar(rep)}<span class="rrest ${rep.problems.length ? 'red' : ''}">${rep.problems.length ? icon('flag') : ''}${esc(hm(rep.rest))}</span></button>`;
  }
  h += `</div><div class="card"><button type="button" class="srow" data-act="drillAdd">${icon('person', 'c-rest')}<span>Drill or job for several people<br><span class="muted small">Fire drill, bunkering… added to everyone you tick</span></span>${icon('chevron', 'chev')}</button>
    <button type="button" class="srow" data-go="crew/${who}">${icon('person', 'c-crew')}<span>Usual hours for ${esc(shortName(store.crew(who)))}</span>${icon('chevron', 'chev')}</button></div>
    <p class="hint">Each day is filled in from the usual hours at sea or in port (set in Crew), plus stations from the Statement of Facts: all deck crew from tug made fast to all fast, and the pilot & anchor crew from pilot on board to pilot away and while anchoring. Tap a day to change its 30-minute boxes. Hours shown are rest; each day is checked against the minimums: 10 hours of rest in the day, 77 hours in the last 7 days, rest in no more than 2 periods with one of at least 6 hours.</p>`;
  return h;
}

function restDayView(day) {
  const today = store.today();
  const who = restWho();
  const r = restDay(day);
  const cd = store.crewDay(who, day);
  const call = store.portCallOn(day);
  const end = D.addDays(day, 1);
  const periods = store.workOf(who).filter((w) => w.start && w.start < `${end}T00:00` && (!w.end || w.end > `${day}T00:00`)).sort((a, b) => a.start.localeCompare(b.start));
  const time = (stamp) => (stamp.slice(0, 10) === day ? stamp.slice(11) : `${D.shortDate(stamp.slice(0, 10), today)} ${stamp.slice(11)}`);
  const source = cd.edited
    ? `<div class="lf"><span class="lf-label">Changed by hand</span><button type="button" class="text-btn" data-act="slotReset" data-day="${day}">Reset</button></div>`
    : `<div class="lf"><span class="lf-label">${cd.port ? `In port${call?.port ? ` · ${esc(call.port)}` : ''}` : 'At sea'}</span><span class="lf-val muted">usual hours</span></div>
       ${cd.ops.map((o) => `<div class="lf"><span class="lf-label">${esc(o.title)}</span><span class="lf-val">${esc(time(o.start))}–${esc(time(o.end))}</span></div>`).join('')}`;
  const permitLines = (cd.permits || []).map((o) => `<button type="button" class="lf" data-act="permitOpen" data-id="${o.permit.id}"><span class="lf-label">${icon('permit', 'c-permits')} ${esc(store.permitTitle(o.permit))} ${o.what}<br><span class="small ${store.workOrRestAt(o.at) === 'rest' ? 'red' : 'muted'}">${store.workOrRestAt(o.at) === 'rest' ? 'You were resting' : 'In your work time'}</span></span><span class="lf-val">${esc(o.at.slice(11))}</span></button>`).join('');
  return topbar('rest') + `<h1 class="vtitle">${icon('clock', 'c-rest')}<span>${esc(D.parse(day).toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' }))}</span></h1>
    ${whoPicker()}
    <h2 class="section">${esc(crewName(who))}</h2>
    <div class="card rday-card">${slotGrid(cd.slots, 'slot', `data-day="${day}"`, cd.marks)}</div>
    <div class="card lcard">${source}${permitLines}
      <div class="lf"><span class="lf-label">Work</span><span class="lf-val">${hm(r.worked)}</span></div>
      <div class="lf"><span class="lf-label">Rest</span><span class="lf-val ${r.rest < 600 ? 'red' : ''}">${hm(r.rest)}${r.rests.length ? ` in ${plural(r.rests.length, 'period')}` : ''}</span></div>
      <div class="lf"><span class="lf-label">Rest in 7 days to here</span><span class="lf-val ${r.week < 4620 ? 'red' : ''}">${hm(r.week)}</span></div>
      ${r.problems.map((p) => `<div class="lf red">${icon('flag')}<span>${esc(p)}</span></div>`).join('')}
    </div>
    ${periods.length ? `<h2 class="section">Work periods added</h2>
    <div class="card">${periods.map((w) => `<button type="button" class="srow" data-act="workEdit" data-id="${w.id}"><span><b>${esc(time(w.start))} – ${w.end ? esc(time(w.end)) : 'now'}</b>${w.title ? `<br><span class="muted small">${esc(w.title)}</span>` : ''}</span>${icon('chevron', 'chev')}</button>`).join('')}</div>` : ''}
    <div class="card"><button type="button" class="srow" data-act="workAdd" data-day="${day}">${icon('plus', 'c-rest')}<span>Add work period</span></button>
      <button type="button" class="srow" data-act="drillAdd">${icon('person', 'c-rest')}<span>Drill or job for several people</span></button></div>`;
}

// Crew: the fixed places, each with a name and usual hours at sea and in port.
function crewView(id) {
  if (id && store.crew(id)) return personView(id);
  let h = topbar() + viewTitle('crew') + '<div class="card">';
  for (const c of data().crew) {
    const sea = routineBits(c.sea);
    const port = routineBits(c.port);
    h += `<button type="button" class="srow" data-go="crew/${c.id}">${icon('person', 'c-crew')}<span><b>${esc(roleLabel(c))}</b> ${c.name ? esc(c.name) : '<span class="muted">add name</span>'}<br><span class="muted small">Sea ${esc(slotsHours(sea))} · Port ${esc(slotsHours(port))}${[c.mooring && 'mooring', c.stations && 'pilot & anchor'].filter(Boolean).map((x) => ` · ${x}`).join('')}</span></span>${icon('chevron', 'chev')}</button>`;
  }
  return h + '</div><p class="hint">Tap a person to enter their name and their usual working hours at sea and in port. Their daily work and rest record (Work & Rest Hours) is filled in from these, and from the Statement of Facts for those who go to stations.</p>';
}

function personView(id) {
  const c = store.crew(id);
  const sea = routineBits(c.sea);
  const port = routineBits(c.port);
  return topbar('crew') + `<h1 class="vtitle">${icon('person', 'c-crew')}<span>${esc(roleLabel(c))}</span></h1>
    <div class="card lcard">
      <label class="lf"><span class="lf-label">Name</span><input type="text" class="crew-name" data-id="${id}" value="${esc(c.name)}" placeholder="Name" autocomplete="off"></label>
      <label class="lf"><span class="lf-label">Mooring stations<br><span class="muted small">tug made fast to all fast</span></span><input type="checkbox" class="crew-moor" data-id="${id}" ${c.mooring ? 'checked' : ''}></label>
      <label class="lf"><span class="lf-label">Pilot &amp; anchor stations<br><span class="muted small">pilot on board to pilot away, anchoring</span></span><input type="checkbox" class="crew-st" data-id="${id}" ${c.stations ? 'checked' : ''}></label>
    </div>
    <h2 class="section">Usual hours at sea · ${esc(slotsHours(sea))}</h2>
    <div class="card rday-card">${slotGrid(sea, 'routineSlot', `data-id="${id}" data-kind="sea"`)}<p class="muted small">${esc(rangesText(sea) || 'Tap the boxes worked at sea, e.g. 04:00–08:00 and 16:00–20:00.')}</p></div>
    <h2 class="section">Usual hours in port · ${esc(slotsHours(port))}</h2>
    <div class="card rday-card">${slotGrid(port, 'routineSlot', `data-id="${id}" data-kind="port"`)}<p class="muted small">${esc(rangesText(port) || 'Tap the boxes worked on a port day.')}</p></div>
    <div class="card"><button type="button" class="srow" data-act="restOf" data-id="${id}">${icon('clock', 'c-rest')}<span>Work &amp; rest record</span>${icon('chevron', 'chev')}</button></div>
    <p class="hint">A port day is any day from a port call’s arrival to its departure.${c.mooring || c.stations ? ' Ticked stations are added from the Statement of Facts.' : ''}</p>`;
}

// A drill or job for several people: one work period for each person ticked.
const DRILLS = ['Fire drill', 'Abandon ship drill', 'Enclosed space drill', 'Oil spill drill', 'Bunkering', 'Cargo operations'];
function openDrill(day) {
  const crew = data().crew;
  openSheet({
    cls: 'editor',
    html: `<div class="sheet-bar"><button type="button" class="text-btn" data-x="cancel">Cancel</button><span class="sheet-title">Drill or Job</span><button type="button" class="text-btn strong" data-x="save">Add</button></div>
      <input type="text" class="in-field d-title" placeholder="What, e.g. Fire drill" autocomplete="off">
      <div class="chips d-presets">${DRILLS.map((x) => `<button type="button" class="chip" data-x="preset">${esc(x)}</button>`).join('')}</div>
      <div class="card lcard">
        <label class="lf"><span class="lf-label">Date</span><input type="date" class="d-date" value="${esc(day)}"></label>
        <label class="lf"><span class="lf-label">From</span><input type="time" class="d-from" step="1800"></label>
        <label class="lf"><span class="lf-label">To</span><input type="time" class="d-to" step="1800"></label>
      </div>
      <h2 class="section">Who <button type="button" class="text-btn" data-x="all">All</button><button type="button" class="text-btn" data-x="none">None</button></h2>
      <div class="card lcard">${crew.map((c) => `<label class="lf"><span class="lf-label">${esc(roleLabel(c))}${c.name ? ` ${esc(c.name)}` : ''}</span><input type="checkbox" class="d-who" value="${c.id}" checked></label>`).join('')}</div>
      <p class="hint">A “to” time earlier than “from” ends the next day. Each person gets their own work period, which you can change or delete on their day.</p>`,
    mount: (el, sh) => el.addEventListener('click', (ev) => {
      const b = ev.target.closest('[data-x]');
      if (!b) return;
      const x = b.dataset.x;
      if (x === 'cancel') return sh.close();
      if (x === 'preset') { el.querySelector('.d-title').value = b.textContent; return; }
      if (x === 'all' || x === 'none') { el.querySelectorAll('.d-who').forEach((c) => { c.checked = x === 'all'; }); return; }
      const date = el.querySelector('.d-date').value;
      const f = el.querySelector('.d-from').value;
      const t = el.querySelector('.d-to').value;
      const ids = [...el.querySelectorAll('.d-who:checked')].map((c) => c.value);
      if (!date || !f || !t) return toast('Fill in the date, from and to');
      if (!ids.length) return toast('Tick at least one person');
      const title = el.querySelector('.d-title').value.trim() || 'Drill';
      sh.close();
      store.addGroupWork(ids, { title, drill: /drill/i.test(title), start: `${date}T${f}`, end: `${t > f ? date : D.addDays(date, 1)}T${t}` });
      toast(`${title} added for ${plural(ids.length, 'person', 'people')}`);
    }),
  });
}

// Add or change a work period. A "to" time before the "from" time ends the next day.
function openWork(id, day) {
  const w = id ? data().work.find((x) => x.id === id) : null;
  const who = w ? w.who || 'co' : restWho();
  const startDay = w ? w.start.slice(0, 10) : day;
  const from = w ? w.start.slice(11) : '';
  const to = w && w.end ? w.end.slice(11) : '';
  openSheet({
    cls: 'picker',
    html: `<div class="sheet-bar"><button type="button" class="text-btn" data-x="cancel">Cancel</button><span class="sheet-title">${id ? 'Work Period' : 'Add Work Period'}</span><button type="button" class="text-btn strong" data-x="save">Save</button></div>
      <p class="hint">${esc(crewName(who))}</p>
      <input type="text" class="in-field w-title" placeholder="What (optional), e.g. Cargo watch" value="${esc(w?.title || '')}" autocomplete="off">
      <div class="card lcard">
        <label class="lf"><span class="lf-label">Date</span><input type="date" class="w-date" value="${esc(startDay)}"></label>
        <label class="lf"><span class="lf-label">From</span><input type="time" class="w-from" step="1800" value="${esc(from)}"></label>
        <label class="lf"><span class="lf-label">To</span><input type="time" class="w-to" step="1800" value="${esc(to)}"></label>
      </div>
      <p class="hint w-note">A “to” time earlier than “from” ends the next day.</p>
      ${id ? `<div class="card"><button type="button" class="srow danger" data-x="del">${icon('trash')}<span>Delete work period</span></button></div>` : ''}`,
    mount: (el, sh) => el.addEventListener('click', (ev) => {
      const b = ev.target.closest('[data-x]');
      if (!b) return;
      if (b.dataset.x === 'cancel') return sh.close();
      if (b.dataset.x === 'del') { sh.close(); store.deleteWork(id); return; }
      const date = el.querySelector('.w-date').value;
      const f = el.querySelector('.w-from').value;
      const t = el.querySelector('.w-to').value;
      if (!date || !f || (!t && !(w && !w.end))) return toast('Fill in the date, from and to');
      const start = `${date}T${f}`;
      const end = t ? `${t > f ? date : D.addDays(date, 1)}T${t}` : null;
      const title = el.querySelector('.w-title').value;
      sh.close();
      if (id) store.updateWork(id, { title, start, end });
      else store.addWork({ title, start, end, who });
    }),
  });
}

// Everyone's record for the last month, one row per person per day.
function restCSV(days = 31) {
  const today = store.today();
  const rows = [['Rank', 'Name', 'Date', 'Sea/Port', 'Work periods', 'Hours of work', 'Hours of rest', 'Rest in last 7 days', 'Problems']];
  const fmtRange = ([a, b]) => `${String(Math.floor(a / 60)).padStart(2, '0')}${String(a % 60).padStart(2, '0')}-${String(Math.floor(b / 60)).padStart(2, '0')}${String(b % 60).padStart(2, '0')}`;
  for (const c of crewInUse()) {
    for (let i = days - 1; i >= 0; i--) {
      const d = D.addDays(today, -i);
      const r = restDay(d, c.id);
      rows.push([roleLabel(c), c.name, d, store.portCallOn(d) ? 'Port' : 'Sea', r.work.map(fmtRange).join(' '), (r.worked / 60).toFixed(1), (r.rest / 60).toFixed(1), (r.week / 60).toFixed(1), r.problems.join('; ')]);
    }
  }
  const cell = (v) => (/[",\n\r;]/.test(String(v)) ? `"${String(v).replace(/"/g, '""')}"` : String(v));
  return '﻿' + rows.map((x) => x.map(cell).join(',')).join('\r\n') + '\r\n';
}

// ---------- work done report ----------

const wdWeek = () => weekOf(S.wdDay || store.today());
const wdDefaultDay = () => { const w = wdWeek(); const t = store.today(); return t >= w.start && t <= w.end ? t : w.start; };
const weekJobs = () => { const w = weekOf(store.today()); return data().workDone.filter((j) => j.date >= w.start && j.date <= w.end).length; };

// Everything in the report for one day: [{ key, text, bold, kind: 'auto'|'todo'|'job', off, item }].
function wdLines(day) {
  const d = data();
  const auto = autoLines(day, { calls: d.portLog, drills: d.work.filter((w) => w.drill && (w.who || 'co') === 'co'), daily: d.settings.workDoneDaily, inPort: store.portCallOn(day) })
    .map((l) => ({ ...l, kind: 'auto' }));
  const jobs = d.workDone.filter((j) => j.date === day).sort((a, b) => (a.createdAt || 0) - (b.createdAt || 0)).map((j) => ({ key: `job-${j.id}`, text: j.text, kind: 'job', item: j }));
  const todos = store.doneOn(day).map((t) => ({ key: `todo-${t.id}`, text: t.title, kind: 'todo', item: t }));
  return [...auto, ...jobs, ...todos].map((l) => ({ ...l, off: l.kind !== 'job' && store.workLineOff(day, l.key) }));
}

function workDoneView() {
  const w = wdWeek();
  const today = store.today();
  const head = `${D.parse(w.start).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })} – ${D.parse(w.end).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })}`;
  let h = topbar('') + viewTitle('workdone')
    + `<div class="wd-week"><button type="button" class="icon-btn" data-act="wdWeek" data-n="-7" aria-label="Week before">${icon('back')}</button><span><b>Week ${w.week}</b><br><span class="muted small">${esc(head)}</span></span><button type="button" class="icon-btn wd-next" data-act="wdWeek" data-n="7" aria-label="Week after" ${w.end >= today ? 'disabled' : ''}>${icon('chevron')}</button></div>`;
  let photos = 0;
  for (const day of daysOf(w)) {
    if (day > today) break;
    const lines = wdLines(day);
    h += `<h2 class="section">${esc(D.parse(day).toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' }))}</h2><div class="card">`;
    for (const l of lines) {
      const ph = l.item?.photos?.length || 0;
      if (!l.off) photos += ph;
      const sub = l.kind === 'todo' ? 'To-do ticked done' : l.kind === 'job' ? '' : 'Written by the app';
      h += l.kind === 'job'
        ? `<button type="button" class="srow wd-line" data-act="wdJob" data-id="${l.item.id}">${icon('check', 'c-portlog')}<span>${esc(l.text) || '<span class="muted">No text</span>'}${ph ? `<br><span class="muted small">${plural(ph, 'photo')}</span>` : ''}</span>${icon('chevron', 'chev')}</button>`
        : `<button type="button" class="srow wd-line ${l.off ? 'wd-off' : ''}" data-act="wdLine" data-day="${day}" data-key="${esc(l.key)}">${icon(l.off ? 'x' : 'check', l.off ? 'c-muted' : 'c-portlog')}<span class="${l.bold ? 'wd-bold' : ''}">${esc(l.text)}<br><span class="muted small">${sub}${ph ? ` · ${plural(ph, 'photo')}` : ''}${l.off ? ' · left out' : ''}</span></span></button>`;
    }
    h += `<button type="button" class="srow" data-act="wdAdd" data-day="${day}">${icon('plus', 'c-portlog')}<span>Add a job done</span></button></div>`;
  }
  h += `<div class="card"><button type="button" class="srow" data-act="wdMake">${icon('download', 'c-portlog')}<span><b>Make the Word report</b><br><span class="muted small">Week ${w.week}${photos ? ` · ${plural(photos, 'photo')}` : ''}</span></span></button>
    <button type="button" class="srow" data-act="wdFormat">${icon('notes', 'c-muted')}<span>Report format<br><span class="muted small wd-fmt">${data().settings.wdFormatName ? esc(data().settings.wdFormatName) : 'Choose your last report (Word file)'}</span></span>${icon('chevron', 'chev')}</button>
    <button type="button" class="srow" data-act="wdDaily">${icon('repeat', 'c-muted')}<span>Lines written every day</span>${icon('chevron', 'chev')}</button></div>
    <p class="hint">Tap a line written by the app to leave it out of the report (tap again to put it back). Jobs you add go in with their photos, 2 by 2, as in your report. To-dos ticked done that day are put in too, with their photos.</p>`;
  return h;
}

function openWorkJob(id, day) {
  const old = id ? data().workDone.find((x) => x.id === id) : null;
  const j = old ? { ...old, photos: [...(old.photos || [])] } : { date: day || store.today(), text: '', photos: [] };
  let saved = false;
  const html = () => `<div class="sheet-bar"><button type="button" class="text-btn" data-x="cancel">Cancel</button><span class="sheet-title">${old ? 'Job Done' : 'Add Job Done'}</span><button type="button" class="text-btn strong" data-x="save">Save</button></div>
    <div class="card lcard"><label class="lf"><span class="lf-label">Date</span><input type="date" class="wj-date" value="${esc(j.date)}"></label></div>
    <div class="qe-row wj-row"><textarea class="in-field wj-text" rows="3" placeholder="What was done, e.g. Greasing of gangway wire port and stbd side carried out">${esc(j.text)}</textarea>${micBtn()}</div>
    <h2 class="section">Photos</h2>
    <div class="wj-photos">${photoStrip(j.photos, { add: true })}</div>
    <p class="hint">Usually 4: they go in the report 2 by 2 with the job written under them.</p>
    ${old ? `<div class="card"><button type="button" class="srow danger" data-x="del">${icon('trash')}<span>Delete job</span></button></div>` : ''}`;
  const read = (el) => { j.date = el.querySelector('.wj-date').value || j.date; j.text = el.querySelector('.wj-text').value; };
  openSheet({
    cls: 'editor',
    html: html(),
    onClose: () => { if (!saved) dropUnused(j.photos.filter((p) => !(old?.photos || []).includes(p))); },
    mount: (el, sh) => {
      showPhotos(el);
      el.addEventListener('change', async (ev) => {
        if (!ev.target.matches('[data-photo-add]')) return;
        read(el);
        j.photos = [...j.photos, ...(await savePicked(ev.target))];
        sh.refresh(html());
        showPhotos(el);
      });
      el.addEventListener('click', (ev) => {
        const ph = ev.target.closest('[data-photo]');
        if (ph) {
          read(el);
          const pid = ph.dataset.photo;
          return viewPhoto(pid, () => { j.photos = j.photos.filter((x) => x !== pid); sh.refresh(html()); showPhotos(el); });
        }
        const b = ev.target.closest('[data-x]');
        if (!b) return;
        if (b.dataset.x === 'mic') return dictate(el.querySelector('.wj-text'), b);
        if (b.dataset.x === 'cancel') return sh.close();
        if (b.dataset.x === 'del') return confirmSheet('Delete this job and its photos?', 'Delete', () => { saved = true; sh.close(); store.deleteWorkDone(id); dropUnused(j.photos); });
        read(el);
        if (!j.text.trim() && !j.photos.length) return toast('Write what was done');
        saved = true;
        sh.close();
        const gone = (old?.photos || []).filter((p) => !j.photos.includes(p));
        store.saveWorkDone(j);
        dropUnused(gone);
        toast(old ? 'Job saved' : 'Job added');
      });
    },
  });
}

function openWorkDaily() {
  const cur = { ...DAILY_DEFAULT, ...(data().settings.workDoneDaily || {}) };
  const box = (k, label) => `<h2 class="section">${label}</h2><textarea class="in-field wdd-${k}" rows="${Math.max(2, cur[k].length + 1)}" data-nocaps="1">${esc(cur[k].join('\n'))}</textarea>`;
  openSheet({
    cls: 'editor',
    html: `<div class="sheet-bar"><button type="button" class="text-btn" data-x="cancel">Cancel</button><span class="sheet-title">Every Day</span><button type="button" class="text-btn strong" data-x="save">Save</button></div>
      <p class="hint">One line each. The app writes these for each day of the report, as the day was: at sea, in port (from the port log) or at anchor (from the Statement of Facts).</p>
      ${box('all', 'Every day')}${box('sea', 'At sea (and arrival / departure days)')}${box('port', 'In port')}${box('anchor', 'At anchor')}
      <div class="card"><button type="button" class="srow" data-x="reset">${icon('restore', 'c-muted')}<span>Back to the usual lines</span></button></div>`,
    mount: (el, sh) => {
      el.addEventListener('click', (ev) => {
        const b = ev.target.closest('[data-x]');
        if (!b) return;
        if (b.dataset.x === 'cancel') return sh.close();
        if (b.dataset.x === 'reset') { store.setSetting('workDoneDaily', null); return sh.close(); }
        const v = {};
        for (const k of ['all', 'sea', 'port', 'anchor']) v[k] = el.querySelector(`.wdd-${k}`).value.split('\n').map((x) => x.trim()).filter(Boolean);
        store.setSetting('workDoneDaily', v);
        sh.close();
      });
    },
  });
}

function openWorkFormat() {
  const name = data().settings.wdFormatName;
  openSheet({
    cls: 'editor',
    html: `<div class="sheet-bar"><span></span><span class="sheet-title">Report Format</span><button type="button" class="text-btn strong" data-x="close">Done</button></div>
      <p class="hint">Choose one of your weekly reports (the Word file). The app makes the new report like it: the same header with the logo and the ship's name, the same page and lines; only the week, the days and the photos change. The file is kept on this ${PHONE} only.</p>
      <div class="card"><label class="srow">${icon('upload', 'c-portlog')}<span>${name ? 'Choose another report' : 'Choose your report'}<br><span class="muted small">${name ? `Now: ${esc(name)}` : 'A .docx file'}</span></span><input type="file" accept=".docx,application/vnd.openxmlformats-officedocument.wordprocessingml.document" class="wf-file" hidden></label>
      ${name ? `<button type="button" class="srow danger" data-x="clear">${icon('trash')}<span>Use the plain format instead</span></button>` : ''}</div>
      ${name ? '' : '<p class="hint">Without one, a plain report is made with the same layout and “DECK WEEKLY WORKDONE REPORT” at the top.</p>'}`,
    mount: (el, sh) => {
      el.querySelector('.wf-file').addEventListener('change', async (ev) => {
        const f = ev.target.files[0];
        ev.target.value = '';
        if (!f) return;
        try {
          const t = await makeTemplate(await f.arrayBuffer());
          await saveFile('wdTemplate', new Blob([t.bytes]));
          store.setSetting('wdFormatName', f.name.replace(/\.docx$/i, ''));
          sh.close();
          toast('Report format saved');
        } catch { toast('That is not a Word (.docx) file'); }
      });
      el.addEventListener('click', async (ev) => {
        const b = ev.target.closest('[data-x]');
        if (!b) return;
        if (b.dataset.x === 'clear') { await saveFile('wdTemplate', null); store.setSetting('wdFormatName', null); }
        sh.close();
      });
    },
  });
}

// A photo cut to the report's frame (the middle of it), as JPEG bytes.
async function framedJpeg(id) {
  const p = await getPhoto(id).catch(() => null);
  if (!p?.full) return null;
  const bmp = await createImageBitmap(p.full);
  const want = PHOTO_CX / PHOTO_CY;
  let sw = bmp.width;
  let sh = bmp.height;
  if (sw / sh > want) sw = Math.round(sh * want); else sh = Math.round(sw / want);
  const W = Math.min(1000, sw);
  const c = document.createElement('canvas');
  c.width = W;
  c.height = Math.round(W / want);
  c.getContext('2d').drawImage(bmp, (bmp.width - sw) / 2, (bmp.height - sh) / 2, sw, sh, 0, 0, c.width, c.height);
  const blob = await new Promise((ok) => c.toBlob(ok, 'image/jpeg', 0.8));
  return new Uint8Array(await blob.arrayBuffer());
}

async function makeWorkDoneReport() {
  const w = wdWeek();
  const today = store.today();
  const days = [];
  const jobs = [];
  for (const day of daysOf(w)) {
    if (day > today) break;
    const lines = wdLines(day).filter((l) => !l.off && l.text);
    days.push({ parts: dayParts(day), lines: lines.map((l) => ({ text: l.text, bold: l.bold })) });
    for (const l of lines) if (l.item?.photos?.length) jobs.push({ text: l.text, ids: l.item.photos });
  }
  if (!days.some((d) => d.lines.length)) return toast('Nothing in this week yet');
  const all = jobs.reduce((n, j) => n + j.ids.length, 0);
  toast(all ? `Making the report with ${plural(all, 'photo')}…` : 'Making the report…');
  for (const j of jobs) j.photos = (await Promise.all(j.ids.map((id) => framedJpeg(id).catch(() => null)))).filter(Boolean);
  const tpl = await getFile('wdTemplate').catch(() => null);
  const bytes = await buildReport({ week: w.week, from: dayParts(w.start), to: dayParts(w.end), ship: data().settings.shipName || '', days, jobs },
    tpl ? new Uint8Array(await tpl.arrayBuffer()) : null);
  const f = dayParts(w.start);
  const t = dayParts(w.end);
  const name = `${w.week}. Deck Weekly Work done Report - Week ${w.week} (${f.num}${f.suf} ${f.month} ${f.year} - ${t.num}${t.suf} ${t.month} ${t.year}).docx`;
  const blob = new Blob([bytes], { type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' });
  openSheet({
    cls: 'picker',
    html: `<div class="sheet-bar"><span></span><span class="sheet-title">Report Ready</span><button type="button" class="text-btn strong" data-x="close">Done</button></div>
      <p class="hint">${esc(name)}<br>${(bytes.length / 1048576).toFixed(1)} MB</p>
      <div class="card"><button type="button" class="srow" data-x="send">${icon('share', 'c-portlog')}<span>Send (email, WhatsApp…)</span></button>
      <button type="button" class="srow" data-x="save">${icon('download', 'c-portlog')}<span>Save on this ${PHONE}${ANDROID || BRIDGE ? ' (Downloads)' : ''}</span></button></div>`,
    mount: (el, sh) => el.addEventListener('click', async (ev) => {
      const b = ev.target.closest('[data-x]');
      if (!b) return;
      if (b.dataset.x === 'close') return sh.close();
      const ok = await shareFile(blob, name, blob.type, { save: b.dataset.x === 'save' });
      if (b.dataset.x === 'save') toast(ok === false ? 'Could not save the report' : 'Report saved in Downloads');
    }),
  });
}

// ---------- permits ----------

// Work or rest, by your work & rest record, when a permit was signed or closed.
function signedState(stamp) {
  if (!stamp) return '';
  const st = store.workOrRestAt(stamp);
  return st === 'rest'
    ? `<span class="red">in your rest time</span>`
    : '<span class="muted">in your work time</span>';
}
const stampLabel = (stamp) => (stamp ? `${D.shortDate(stamp.slice(0, 10), store.today())} ${stamp.slice(11)}` : '');

function permitsView() {
  const list = data().permits.slice().sort((a, b) => (b.signedAt || '').localeCompare(a.signedAt || ''));
  const month = store.today().slice(0, 7);
  const thisMonth = list.filter((p) => (p.signedAt || '').startsWith(month));
  const inRest = thisMonth.filter((p) => p.signedAt && store.workOrRestAt(p.signedAt) === 'rest').length;
  let h = topbar('', `<button type="button" class="text-btn" data-act="permitStart">Numbers</button>${list.length ? `<button type="button" class="text-btn" data-act="permitExport">Export</button>` : ''}`) + viewTitle('permits');
  if (!list.length) return h + empty('permit', 'No permits logged yet', 'Tap + to log a permit: say it, scan it, or type it.') + permitHint();
  h += `<p class="hint">This month: ${plural(thisMonth.length, 'permit')}${inRest ? ` · <span class="red">${inRest} signed in your rest time</span>` : ''}</p>`;
  let cur = '';
  for (const p of list) {
    const m = (p.signedAt || '').slice(0, 7);
    if (m !== cur) {
      if (cur) h += '</div>';
      cur = m;
      h += `<h2 class="section">${m ? esc(D.parse(`${m}-01`).toLocaleDateString('en-GB', { month: 'long', year: 'numeric' })) : 'No date'}</h2><div class="card">`;
    }
    h += `<button type="button" class="srow" data-act="permitOpen" data-id="${p.id}">${icon('permit', 'c-permits')}<span><b>${esc(store.permitTitle(p))}</b>${p.job ? ` ${esc(p.job)}` : ''}
      <br><span class="small">Signed ${esc(stampLabel(p.signedAt))} ${signedState(p.signedAt)}${p.closedAt ? ` · closed ${esc(stampLabel(p.closedAt))} ${signedState(p.closedAt)}` : ' · <b>open</b>'}</span></span>${icon('chevron', 'chev')}</button>`;
  }
  return h + '</div>' + permitHint();
}

const permitHint = () => '<p class="hint">The app numbers the permits: for each type 1, 2, 3… in the order signed, from 1 each year (tap Numbers to start from another number). A permit put in later with an earlier time takes its place and the ones after it move up. Signing and closing each count as half an hour of work in your work &amp; rest record (P on the boxes), and each permit shows whether you were resting then.</p>';

function openPermit(id) {
  const old = id ? data().permits.find((x) => x.id === id) : null;
  const p = old ? { ...old } : { type: 'hot', job: '', signedAt: nowStamp() };
  const scanOK = !!BRIDGE?.scanText;
  const dt = (k) => `<input type="date" class="p-${k}-d" value="${esc(p[k] ? p[k].slice(0, 10) : '')}"><input type="time" class="p-${k}-t" value="${esc(p[k] ? p[k].slice(11) : '')}">`;
  openSheet({
    cls: 'editor',
    html: `<div class="sheet-bar"><button type="button" class="text-btn" data-x="cancel">Cancel</button><span class="sheet-title">${old ? 'Permit' : 'New Permit'}</span><button type="button" class="text-btn strong" data-x="save">Save</button></div>
      ${old ? '' : `<div class="p-quick">${SpeechRec ? `<button type="button" class="p-qbtn" data-x="speak">${icon('mic')}<span>Say it</span></button>` : ''}<button type="button" class="p-qbtn" data-x="scan">${icon('camera')}<span>Scan the permit</span></button></div>
      <p class="hint p-heard">${SpeechRec ? 'Say e.g. “Hot work, welding rail bracket on main deck, signed at 0930”, and later “closed at 1600”. ' : ''}Or take a photo of the permit and the app reads it. Check what it fills in, then Save.</p>
      <textarea class="in-field p-paste" rows="5" hidden placeholder="Paste the permit's text here" data-nocaps="1"></textarea>`}
      <div class="card lcard">
        <div class="lf"><span class="lf-label">Permit no.</span><span class="lf-val p-no"></span></div>
        <label class="lf"><span class="lf-label">Type</span><select class="p-type">${Object.entries(PERMIT_TYPES).map(([k, l]) => `<option value="${k}" ${p.type === k ? 'selected' : ''}>${esc(l)}${PERMIT_FULL[k] ? ` – ${esc(PERMIT_FULL[k])}` : ''}</option>`).join('')}</select></label>
      </div>
      <h2 class="section">Signed</h2>
      <div class="card lcard"><div class="lf p-when">${dt('signedAt')}<button type="button" class="text-btn" data-x="now" data-k="signedAt">Now</button></div><div class="lf p-state p-state-signedAt"></div></div>
      <h2 class="section">Closed</h2>
      <div class="card lcard"><div class="lf p-when">${dt('closedAt')}<button type="button" class="text-btn" data-x="now" data-k="closedAt">Now</button></div><div class="lf p-state p-state-closedAt"></div></div>
      <textarea class="in-field p-job" rows="2" placeholder="What work, e.g. Welding rail bracket, main deck stbd">${esc(p.job || '')}</textarea>
      ${old ? `<div class="card"><button type="button" class="srow danger" data-x="del">${icon('trash')}<span>Delete permit</span></button></div>` : ''}
      <textarea class="p-said" hidden></textarea>`,
    mount: (el, sh) => {
      const $ = (c) => el.querySelector(c);
      const read = (k = 'signedAt') => ($(`.p-${k}-d`).value && $(`.p-${k}-t`).value ? `${$(`.p-${k}-d`).value}T${$(`.p-${k}-t`).value}` : null);
      const show = () => {
        const at = read();
        const type = $('.p-type').value;
        const n = at ? store.permitNumberIf(type, at, id) : null;
        const later = at ? data().permits.filter((x) => x.id !== id && x.type === type && x.signedAt > at && x.signedAt.slice(0, 4) === at.slice(0, 4)).length : 0;
        $('.p-no').innerHTML = n ? `<b>${esc(permitTitleOf(type, n))}</b>${later && (!old || old.signedAt !== at || old.type !== type) ? `<br><span class="small muted">${plural(later, 'later permit')} move${later === 1 ? 's' : ''} up by one</span>` : ''}` : '<span class="muted">Enter the date and time</span>';
        for (const k of ['signedAt', 'closedAt']) {
          const t = read(k);
          $(`.p-state-${k}`).innerHTML = t ? `<span>By your work &amp; rest record you were <b>${store.workOrRestAt(t) === 'rest' ? '<span class="red">resting</span>' : 'working'}</b> at ${esc(t.slice(11))}. Counted as work ${esc(t.slice(11, 13))}:${Number(t.slice(14, 16)) < 30 ? '00' : '30'} for half an hour.</span>` : `<span class="muted">${k === 'closedAt' ? 'Not closed yet' : 'Enter the date and time you signed'}</span>`;
        }
      };
      const fill = (text) => {
        const f = parsePermit(text, nowStamp());
        if (f.type) $('.p-type').value = f.type;
        if (f.job) $('.p-job').value = f.job.charAt(0).toUpperCase() + f.job.slice(1);
        for (const k of ['signedAt', 'closedAt']) if (f[k]) { $(`.p-${k}-d`).value = f[k].slice(0, 10); $(`.p-${k}-t`).value = f[k].slice(11); }
        show();
        return f;
      };
      show();
      el.addEventListener('input', (ev) => {
        if (ev.target.classList.contains('p-said')) {
          const t = ev.target.value;
          $('.p-heard').innerHTML = `Heard: “${esc(t)}”`;
          fill(t);
          return;
        }
        if (ev.target.classList.contains('p-paste')) { fill(ev.target.value); return; }
        show();
      });
      el.addEventListener('change', show);
      el.addEventListener('click', (ev) => {
        const b = ev.target.closest('[data-x]');
        if (!b) return;
        const x = b.dataset.x;
        if (x === 'cancel') return sh.close();
        if (x === 'speak') {
          const said = $('.p-said');
          if (!dictation) said.value = '';
          return dictate(said, b);
        }
        if (x === 'scan') {
          if (scanOK) {
            window.__scan = (kind, text) => {
              window.__scan = null;
              if (kind !== 'text') return toast(kind === 'error' ? 'Could not read the photo. Try again in good light.' : 'No photo taken');
              const f = fill(text);
              const got = [f.type && 'type', f.job && 'work', f.signedAt && 'time signed', f.closedAt && 'time closed'].filter(Boolean);
              $('.p-heard').innerHTML = got.length ? `Read from the photo: ${got.join(', ')}. Check them, then Save.` : 'Could not find the permit details in the photo. Type them in.';
            };
            BRIDGE.scanText();
            return;
          }
          const pa = $('.p-paste');
          pa.hidden = false;
          $('.p-heard').innerHTML = ANDROID
            ? 'Open <b>Google Lens</b> on the permit, tap <b>Text</b>, <b>Select all</b>, <b>Copy</b>, and paste it in the box below.'
            : 'Tap the box, then <b>Scan Text</b> and point the camera at the permit.';
          pa.focus();
          return;
        }
        if (x === 'now') {
          const n = nowStamp();
          $(`.p-${b.dataset.k}-d`).value = n.slice(0, 10);
          $(`.p-${b.dataset.k}-t`).value = n.slice(11);
          return show();
        }
        if (x === 'del') return confirmSheet('Delete this permit? The later permits of this type move down by one.', 'Delete', () => { sh.close(); store.deletePermit(id); });
        if (x !== 'save') return;
        const signedAt = read();
        if (!signedAt) return toast('Enter the date and time you signed');
        const closedAt = read('closedAt');
        if (closedAt && closedAt < signedAt) return toast('Closed is before signed');
        sh.close();
        const saved = store.savePermit({ ...p, type: $('.p-type').value, job: $('.p-job').value, signedAt, closedAt });
        const rest = [signedAt, closedAt].filter(Boolean).some((t) => store.workOrRestAt(t) === 'rest');
        toast(`${store.permitTitle(saved)} saved${rest ? '. Signed in your rest time: counted as work.' : ''}`);
      });
    },
  });
}

// Where the year's count starts, for each type (when it did not begin in this app).
function openPermitStart() {
  const year = store.today().slice(0, 4);
  const st = data().settings.permitStart?.[year] || {};
  openSheet({
    cls: 'editor',
    html: `<div class="sheet-bar"><button type="button" class="text-btn" data-x="cancel">Cancel</button><span class="sheet-title">Permit Numbers ${year}</span><button type="button" class="text-btn strong" data-x="save">Done</button></div>
      <p class="hint">The first number of ${year} for each type. Leave 1 if this app has all of this year's permits.</p>
      <div class="card lcard">${Object.entries(PERMIT_TYPES).map(([k, l]) => `<label class="lf"><span class="lf-label">${esc(l)}${PERMIT_FULL[k] ? ` <span class="muted small">${esc(PERMIT_FULL[k])}</span>` : ''}</span><input type="number" inputmode="numeric" min="1" class="ps-n" data-k="${k}" value="${Number(st[k]) || 1}" style="width:5em;text-align:right"></label>`).join('')}</div>`,
    mount: (el, sh) => {
      el.addEventListener('click', (ev) => {
        const b = ev.target.closest('[data-x]');
        if (!b) return;
        if (b.dataset.x === 'save') store.batch(() => el.querySelectorAll('.ps-n').forEach((i) => store.setPermitStart(year, i.dataset.k, i.value)));
        sh.close();
      });
    },
  });
}

function permitsCSV() {
  const rows = [['Permit no.', 'Type', 'Work', 'Signed date', 'Signed time', 'Signed in', 'Closed date', 'Closed time', 'Closed in']];
  for (const p of data().permits.slice().sort((a, b) => (a.signedAt || '').localeCompare(b.signedAt || ''))) {
    const inn = (t) => (t ? (store.workOrRestAt(t) === 'rest' ? 'Rest time' : 'Work time') : '');
    rows.push([store.permitTitle(p), PERMIT_FULL[p.type] || PERMIT_TYPES[p.type] || 'Permit', p.job, (p.signedAt || '').slice(0, 10), (p.signedAt || '').slice(11), inn(p.signedAt),
      (p.closedAt || '').slice(0, 10), (p.closedAt || '').slice(11), inn(p.closedAt)]);
  }
  const cell = (v) => (/[",\n\r;]/.test(String(v ?? '')) ? `"${String(v).replace(/"/g, '""')}"` : String(v ?? ''));
  return '﻿' + rows.map((x) => x.map(cell).join(',')).join('\r\n') + '\r\n';
}

// ---------- morning briefing ----------

function portLine(e, today) {
  if (!e) return '';
  const days = D.diffDays(today, e.arrival || e.departure);
  if (e.arrival && e.arrival <= today) {
    const dep = e.departure ? `sailing ${dateTime(e.departure, e.departureTime, today)}` : 'no departure date yet';
    return `In port: ${e.port || 'port'}${e.terminal ? ` (${e.terminal})` : ''} · ${dep}`;
  }
  return `Next port: ${e.port || 'port'} · arriving ${dateTime(e.arrival, e.arrivalTime, today) || '?'}${days > 1 ? ` (in ${days} days)` : ''}`;
}

const progress = (t) => (t.checklist.length ? ` · ${t.checklist.filter((c) => c.done).length}/${t.checklist.length} done` : '');

function briefingView() {
  const today = store.today();
  const b = V.briefing(data(), ctx());
  const longDate = D.parse(today).toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' });
  const section = (title, tasks, cls = '') => (tasks.length ? `<h2 class="section ${cls}">${title} <span class="sec-count">${tasks.length}</span></h2>${list(tasks)}` : '');
  const port = b.inPort || b.next;
  let h = topbar('', `<button type="button" class="text-btn" data-act="briefingShare">Share</button>`)
    + `<h1 class="vtitle">${icon('sunrise', 'c-briefing')}<span>Morning Briefing</span></h1><p class="pc-sub">${esc(longDate)}</p>`;
  h += `<h2 class="section">Port</h2><div class="card">`
    + (port ? `<button type="button" class="srow" data-act="logView" data-id="${port.id}">${icon('anchor', 'c-portlog')}<span>${esc(portLine(port, today))}</span>${icon('chevron', 'chev')}</button>`
      : `<div class="srow muted">${icon('anchor', 'c-muted')}<span>No port call coming up. Add one in Port Log.</span></div>`)
    + b.portChecklists.map((t) => `<button type="button" class="srow" data-act="pcTodo" data-id="${t.id}">${icon(t.status === 'done' ? 'check' : 'checklist', 'c-checklists')}<span>${esc(t.title)}<br><span class="muted small">${esc(D.whenLabel(t.when, today))}${progress(t)}</span></span>${icon('chevron', 'chev')}</button>`).join('')
    + `</div>`;
  h += section('Overdue', b.overdue, 'red');
  h += section('Due today', b.dueToday);
  h += section('Reminders today', b.reminders);
  h += section('Today', b.todayList.filter((t) => !b.reminders.includes(t)));
  if (b.jobsOverdue.length || b.jobsWeek.length) {
    h += `<h2 class="section">ShipPalm jobs</h2><div class="card">
      <div class="srow">${icon('flag', b.jobsOverdue.length ? 'red' : 'c-muted')}<span>${plural(b.jobsOverdue.length, 'job')} overdue · ${b.jobsWeek.length} due in the next 7 days</span></div></div>`;
    h += list([...b.jobsOverdue.slice(0, 5), ...b.jobsWeek.slice(0, 5)]);
    if (b.jobsOverdue.length + b.jobsWeek.length > 10) h += `<p class="hint">Showing the first few. The rest are in Today and Upcoming.</p>`;
  }
  h += section('Coming up this week', b.week);
  const quiet = !b.overdue.length && !b.dueToday.length && !b.todayList.length && !b.jobsOverdue.length && !b.jobsWeek.length && !b.week.length;
  if (quiet) h += empty('sunrise', 'Nothing due', 'A quiet day.');
  if (b.inbox) h += `<p class="hint">${plural(b.inbox, 'to-do')} in the Inbox still to sort.</p>`;
  return h;
}

// Plain text for the morning meeting, to share or paste.
function briefingText() {
  const today = store.today();
  const b = V.briefing(data(), ctx());
  const line = (t) => `- ${t.title}${t.deadline && t.deadline !== today ? ` (due ${D.shortDate(t.deadline, today)})` : ''}`;
  const part = (title, tasks) => (tasks.length ? `\n${title}:\n${tasks.map(line).join('\n')}` : '');
  const port = b.inPort || b.next;
  return [
    `Morning Briefing – ${D.parse(today).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' })}`,
    port ? `\n${portLine(port, today)}` + b.portChecklists.map((t) => `\n- ${t.title}: ${D.whenLabel(t.when, today)}${progress(t)}`).join('') : '',
    part('Overdue', b.overdue),
    part('Due today', b.dueToday),
    part('Reminders today', b.reminders.map((t) => ({ ...t, title: `${D.timeLabel(t.reminder)} ${t.title}` }))),
    part('Today', b.todayList.filter((t) => !b.reminders.includes(t))),
    b.jobsOverdue.length || b.jobsWeek.length ? `\nShipPalm jobs: ${b.jobsOverdue.length} overdue, ${b.jobsWeek.length} due in the next 7 days` : '',
    part('Overdue jobs', b.jobsOverdue),
    part('Coming up this week', b.week),
    `\n— To-do 2026 · ${CREDIT}`,
  ].filter(Boolean).join('\n');
}

// "7.20 / 7.80 · mean 7.50 · trim 0.60 by the stern"
function draftText(f, a) {
  if (!f && !a) return '';
  const x = parseFloat(f);
  const y = parseFloat(a);
  if (isNaN(x) || isNaN(y)) return `Fwd ${f || '–'} / Aft ${a || '–'}`;
  const trim = y - x;
  return `Fwd ${f} / Aft ${a} · mean ${((x + y) / 2).toFixed(2)} · ${trim === 0 ? 'even keel' : `trim ${Math.abs(trim).toFixed(2)} by the ${trim > 0 ? 'stern' : 'head'}`}`;
}

function sofSection(e) {
  const today = store.today();
  const list = sortSOF(e.sof || []);
  let lastDate = null;
  const rows = list.map((x) => {
    const head = x.date && x.date !== lastDate ? `<div class="sof-day">${esc(D.shortDate(x.date, today))}</div>` : '';
    lastDate = x.date || lastDate;
    return `${head}<button type="button" class="sof-row" data-act="sofEdit" data-log="${e.id}" data-id="${x.id}"><span class="sof-time">${esc(x.time)}</span><span>${esc(x.text)}</span></button>`;
  }).join('');
  const opsLine = (ops, who) => (ops.length && who ? `<div class="sof-st"><b>${esc(ops[0].title.replace(/ \(.*\)$/, ''))}</b> (${esc(who)} shown working): ${ops.map((o) => `${esc(D.shortDate(o.start.slice(0, 10), today).replace(/^\w+ /, ''))} ${esc(o.start.slice(11))}–${esc(o.end.slice(11))}`).join('; ')}</div>` : '');
  const names = (key) => data().crew.filter((c) => c[key]).map(shortName).join(', ');
  const st = opsLine(mooringOps(e.sof, e.arrival, e.port), names('mooring'))
    + opsLine(stationOps(e.sof, e.arrival, e.port).map((o) => ({ ...o, title: 'Pilot & anchor stations' })), names('stations'));
  return `<h2 class="section">Statement of Facts</h2>
    <div class="card sof">${rows}${st}<button type="button" class="srow" data-act="sofAdd" data-log="${e.id}">${icon('plus', 'c-portlog')}<span>${list.length ? 'Add more entries' : 'Add entries (scan or type)'}</span></button></div>`;
}

function docsSection(e) {
  const docs = (e.docs || []).slice().sort((a, b) => (a.date || '').localeCompare(b.date || ''));
  return `<h2 class="section">Documents</h2>
    <div class="card">${docs.map((d) => `<button type="button" class="srow" data-act="docOpen" data-log="${e.id}" data-id="${d.id}">${icon('notes', d.type === 'lop' ? 'red' : 'c-portlog')}<span>${esc(DOC_TYPES[d.type] || 'Document')}${d.subject ? `: ${esc(d.subject)}` : ''}<br><span class="muted small">${[d.date && D.shortDate(d.date, store.today()), d.photos?.length && plural(d.photos.length, 'page')].filter(Boolean).map(esc).join(' · ')}</span></span>${icon('chevron', 'chev')}</button>`).join('')}
      <button type="button" class="srow" data-act="cargoDocs" data-log="${e.id}">${icon('photo', 'c-portlog')}<span>Scan cargo documents (full set)<br><span class="muted small">Photos of all the pages: the app makes the list</span></span></button>
      <button type="button" class="srow" data-act="docOpen" data-log="${e.id}">${icon('camera', 'c-portlog')}<span>Scan one document</span></button>
      ${docs.length ? `<button type="button" class="srow" data-act="docList" data-log="${e.id}">${icon('share', 'c-portlog')}<span>Share the list of documents</span></button>` : ''}</div>`;
}

// Add Statement of Facts entries from scanned or typed text.
function openSOFAdd(lid) {
  const e = store.logEntry(lid);
  if (!e) return;
  const start = e.arrival || store.today();
  let entries = [];
  let pages = 0;
  openSheet({
    cls: 'editor',
    html: `<div class="sheet-bar"><button type="button" class="text-btn" data-x="cancel">Cancel</button><span class="sheet-title">Statement of Facts</span><button type="button" class="text-btn strong" data-x="add">Add</button></div>
      ${BRIDGE?.scanText ? `<div class="p-quick"><button type="button" class="p-qbtn" data-x="scan">${icon('camera')}<span class="sof-cam">Take photos</span></button>${BRIDGE.scanMany ? `<button type="button" class="p-qbtn" data-x="scanMany">${icon('photo')}<span>Choose photos</span></button>` : ''}</div>
      <p class="hint sof-pages" hidden></p>` : ''}
      <p class="hint">${BRIDGE?.scanText ? 'Take a photo of each page, or choose all the pages from the gallery: the app reads the times from them, in order.' : ANDROID
        ? 'Open <b>Google Lens</b> (or the camera) on the Statement of Facts, tap <b>Text</b>, then <b>Select all</b> and <b>Copy</b>, and paste it into the box. If your keyboard has a <b>Scan text</b> button, you can use that instead.'
        : 'Tap the box, then tap <b>Scan Text</b> (or touch and hold the box and choose Scan Text) and point the camera at the Statement of Facts.'} Or type one line per event, e.g. “0642 Pilot on board”. A date on its own line applies to the lines after it.</p>
      <textarea class="in-field sof-in" rows="8" placeholder="08/12/2026&#10;0600 EOSP&#10;0642 Pilot on board&#10;0730 All fast" data-nocaps="1"></textarea>
      <h2 class="section">Entries found</h2>
      <div class="card sof sof-prev"><div class="srow muted">Nothing yet.</div></div>`,
    mount: (el, sh) => {
      const ta = el.querySelector('.sof-in');
      const pv = el.querySelector('.sof-prev');
      const show = () => {
        entries = parseSOF(ta.value, start);
        pv.innerHTML = entries.length ? entries.map((x) => `<div class="sof-row"><span class="sof-time">${esc(x.date ? D.shortDate(x.date, store.today()).replace(/^\w+ /, '') : '')} ${esc(x.time)}</span><span>${esc(x.text)}</span></div>`).join('') : '<div class="srow muted">No times found yet. Each event needs a time like 0642 or 06:42.</div>';
        el.querySelector('[data-x="add"]').textContent = entries.length ? `Add ${entries.length}` : 'Add';
      };
      ta.addEventListener('input', () => { autosize(ta); show(); });
      setTimeout(() => ta.focus(), 300);
      el.addEventListener('click', (ev) => {
        const b = ev.target.closest('[data-x]');
        if (!b) return;
        if (b.dataset.x === 'cancel') return sh.close();
        if (b.dataset.x === 'scan' || b.dataset.x === 'scanMany') {
          const many = b.dataset.x === 'scanMany';
          window.__scan = (kind, text) => {
            window.__scan = null;
            if (kind !== 'text') return toast(kind === 'error' ? 'Could not read the photo. Try again in good light.' : 'No photo taken');
            const before = entries.length;
            ta.value = ta.value.trim() ? `${ta.value.trim()}\n${text}` : text;
            autosize(ta);
            show();
            pages += many ? 0 : 1;
            const found = entries.length - before;
            const note = el.querySelector('.sof-pages');
            note.hidden = false;
            note.innerHTML = `${many ? 'Photos read' : `${plural(pages, 'page')} read`}: <b>${plural(entries.length, 'entry', 'entries')}</b> found${found ? '' : ' (none on the last one)'}. ${many ? 'Check' : 'Tap <b>Next page</b> for the next one, or check'} the list, then <b>Add</b>.`;
            if (!many) el.querySelector('.sof-cam').textContent = 'Next page';
          };
          if (many) BRIDGE.scanMany(); else BRIDGE.scanText();
          return;
        }
        if (!entries.length) return toast('No entries with times found');
        store.addSOF(lid, entries);
        sh.close();
        toast(`${plural(entries.length, 'entry', 'entries')} added`);
      });
    },
  });
}

function openSOFEdit(lid, sid) {
  const x = (store.logEntry(lid)?.sof || []).find((y) => y.id === sid);
  if (!x) return;
  openSheet({
    cls: 'picker',
    html: `<div class="sheet-bar"><button type="button" class="text-btn" data-x="cancel">Cancel</button><span class="sheet-title">Entry</span><button type="button" class="text-btn strong" data-x="save">Save</button></div>
      <div class="card lcard">
        <label class="lf"><span class="lf-label">Date</span><input type="date" class="s-date" value="${esc(x.date || '')}"></label>
        <label class="lf"><span class="lf-label">Time</span><input type="time" class="s-time" value="${esc(x.time)}"></label>
      </div>
      <textarea class="in-field s-text" rows="2">${esc(x.text)}</textarea>
      <div class="card"><button type="button" class="srow danger" data-x="del">${icon('trash')}<span>Delete entry</span></button></div>`,
    mount: (el, sh) => el.addEventListener('click', (ev) => {
      const b = ev.target.closest('[data-x]');
      if (!b) return;
      if (b.dataset.x === 'cancel') return sh.close();
      if (b.dataset.x === 'del') { sh.close(); store.deleteSOF(lid, sid); return; }
      const text = el.querySelector('.s-text').value.trim();
      sh.close();
      store.updateSOF(lid, sid, { date: el.querySelector('.s-date').value || null, time: el.querySelector('.s-time').value || x.time, text: text || x.text });
    }),
  });
}

// A scanned document: its type, subject (for a Letter of Protest), date and pages.
function openDoc(lid, did = null) {
  const e = store.logEntry(lid);
  if (!e) return;
  const doc = did ? { ...(e.docs || []).find((x) => x.id === did) } : { type: 'sof', subject: '', date: e.arrival || store.today(), photos: [], notes: '' };
  if (!doc.type) return;
  const subjects = [...new Set(data().portLog.flatMap((x) => (x.docs || []).filter((d) => d.type === 'lop' && d.subject).map((d) => d.subject)))].sort();
  const html = () => `<div class="sheet-bar"><button type="button" class="text-btn" data-x="cancel">Cancel</button><span class="sheet-title">${did ? 'Document' : 'Scan a Document'}</span><button type="button" class="text-btn strong" data-x="save">Save</button></div>
    <div class="card lcard">
      <label class="lf"><span class="lf-label">Type</span><select class="d-type">${Object.entries(DOC_TYPES).map(([k, v]) => `<option value="${k}" ${doc.type === k ? 'selected' : ''}>${v}</option>`).join('')}</select></label>
      <label class="lf"><span class="lf-label">${doc.type === 'lop' ? 'Subject' : 'Title'}</span><input type="text" class="d-subject" value="${esc(doc.subject)}" placeholder="${doc.type === 'lop' ? 'e.g. Slow discharge rate' : 'Optional'}" list="lop-subjects" autocomplete="off"></label>
      <datalist id="lop-subjects">${doc.type === 'lop' ? subjects.map((x) => `<option value="${esc(x)}">`).join('') : ''}</datalist>
      <label class="lf"><span class="lf-label">Date</span><input type="date" class="d-date" value="${esc(doc.date || '')}"></label>
    </div>
    <h2 class="section">Pages</h2>
    <div class="d-pages">${photoStrip(doc.photos, { add: true })}</div>
    <p class="hint">Tap Add, then Take Photo for each page (or choose scans from your photo library).</p>
    <textarea class="in-field d-notes" rows="2" placeholder="Notes">${esc(doc.notes)}</textarea>
    ${did ? `<div class="card"><button type="button" class="srow danger" data-x="del">${icon('trash')}<span>Delete document</span></button></div>` : ''}`;
  const read = (el) => {
    doc.type = el.querySelector('.d-type').value;
    doc.subject = el.querySelector('.d-subject').value;
    doc.date = el.querySelector('.d-date').value || null;
    doc.notes = el.querySelector('.d-notes').value;
  };
  const used = () => new Set(store.photoIds());
  openSheet({
    cls: 'editor',
    html: html(),
    onClose: () => {
      // Pages added to a document that wasn't saved.
      if (!doc.saved) doc.photos.filter((p) => !used().has(p)).forEach((p) => deletePhoto(p).catch(() => {}));
    },
    mount: (el, sh) => {
      showPhotos(el);
      el.querySelector('.d-type').addEventListener('change', () => { read(el); sh.refresh(html()); });
      el.addEventListener('change', async (ev) => {
        if (!ev.target.matches('[data-photo-add]')) return;
        read(el);
        doc.photos = [...doc.photos, ...(await savePicked(ev.target))];
        sh.refresh(html());
      });
      el.addEventListener('click', (ev) => {
        const ph = ev.target.closest('[data-photo]');
        if (ph) {
          read(el);
          const pid = ph.dataset.photo;
          return viewPhoto(pid, () => { doc.photos = doc.photos.filter((x) => x !== pid); if (!used().has(pid)) deletePhoto(pid).catch(() => {}); sh.refresh(html()); });
        }
        const b = ev.target.closest('[data-x]');
        if (!b) return;
        if (b.dataset.x === 'cancel') return sh.close();
        if (b.dataset.x === 'del') {
          return confirmSheet('Delete this document and its pages?', 'Delete', () => { doc.saved = true; sh.close(); store.deleteDoc(lid, did); dropUnused(doc.photos); });
        }
        read(el);
        if (doc.type === 'lop' && !doc.subject.trim()) return toast('Give the Letter of Protest a subject');
        doc.saved = true;
        sh.close();
        store.saveDoc(lid, doc);
        toast(did ? 'Document saved' : `${DOC_TYPES[doc.type]} added`);
      });
    },
  });
}

// A full set of cargo documents: photos of every page, in order. In the Android app each
// page is read and sorted by its heading (Bill of Lading, Certificate of Quality...);
// pages without a heading go with the document before them. Check, then save.
function openCargoDocs(lid) {
  const e = store.logEntry(lid);
  if (!e) return;
  const canRead = !!BRIDGE?.readText;
  let pages = []; // { photo, type: null | key, reading }
  let saved = false;
  const typeSelect = (p, i) => `<select class="cd-type" data-i="${i}">${i ? `<option value="" ${p.type ? '' : 'selected'}>Same document as above</option>` : ''}${Object.entries(DOC_TYPES).map(([k, v]) => `<option value="${k}" ${p.type === k ? 'selected' : ''}>${esc(v)}</option>`).join('')}</select>`;
  const summary = () => {
    const docs = groupPages(pages.filter((p) => !p.reading));
    return docs.length ? `<h2 class="section">Documents found (${docs.length})</h2><div class="card">${docs.map((d, i) => `<div class="srow"><span>${i + 1}. ${esc(DOC_TYPES[d.type])}</span><span class="f-val">${plural(d.photos.length, 'page')}</span></div>`).join('')}</div>` : '';
  };
  const reading = () => pages.filter((p) => p.reading).length;
  const html = () => `<div class="sheet-bar"><button type="button" class="text-btn" data-x="cancel">Cancel</button><span class="sheet-title">Cargo Documents</span><button type="button" class="text-btn strong" data-x="save">Save</button></div>
    <p class="hint">${canRead ? 'Add photos of every page, in order (take them one by one, or choose them all from the gallery). The app reads each page and makes the list. Check the type of each page, then Save.' : 'Add photos of every page, in order, then choose the type of the first page of each document.'}</p>
    <div class="cd-add">${photoStrip([], { add: true })}</div>
    <p class="hint cd-status">${reading() ? `Reading page ${pages.length - reading() + 1} of ${pages.length}…` : pages.length ? plural(pages.length, 'page') : ''}</p>
    ${pages.length ? `<h2 class="section">Pages</h2><div class="card">${pages.map((p, i) => `<div class="srow cd-page"><button type="button" class="ph" data-photo="${p.photo}"><img data-photo-src="${p.photo}" alt=""></button><span class="cd-n">${i + 1}</span>${p.reading ? '<span class="muted">Reading…</span>' : typeSelect(p, i)}</div>`).join('')}</div>` : ''}
    ${summary()}`;
  const toB64 = (blob) => new Promise((res) => { const r = new FileReader(); r.onload = () => res(String(r.result).split(',')[1] || ''); r.onerror = () => res(''); r.readAsDataURL(blob); });
  const readPage = (id) => new Promise(async (res) => {
    const ph = await getPhoto(id).catch(() => null);
    const b64 = ph?.full ? await toB64(ph.full) : '';
    if (!b64) return res('');
    const prev = window.__ocr;
    window.__ocr = (pid, kind, text) => { if (pid !== id) return prev?.(pid, kind, text); window.__ocr = prev; res(kind === 'text' ? text : ''); };
    BRIDGE.readText(id, b64);
  });
  openSheet({
    cls: 'editor',
    html: html(),
    onClose: () => { if (!saved) dropUnused(pages.map((p) => p.photo)); },
    mount: (el, sh) => {
      const redraw = () => { sh.refresh(html()); showPhotos(el); };
      showPhotos(el);
      el.addEventListener('change', async (ev) => {
        if (ev.target.matches('.cd-type')) {
          pages[Number(ev.target.dataset.i)].type = ev.target.value || null;
          return redraw();
        }
        if (!ev.target.matches('[data-photo-add]')) return;
        const ids = await savePicked(ev.target);
        const fresh = ids.map((photo) => ({ photo, type: null, reading: canRead }));
        if (!canRead && !pages.length && fresh[0]) fresh[0].type = 'other';
        pages = [...pages, ...fresh];
        redraw();
        if (!canRead) return;
        for (const p of fresh) {
          const text = await readPage(p.photo);
          p.type = docTypeOf(text);
          p.reading = false;
          if (sh.closed) return;
          redraw();
        }
      });
      el.addEventListener('click', (ev) => {
        const ph = ev.target.closest('[data-photo]');
        if (ph) {
          const pid = ph.dataset.photo;
          return viewPhoto(pid, () => { pages = pages.filter((x) => x.photo !== pid); dropUnused([pid]); redraw(); });
        }
        const b = ev.target.closest('[data-x]');
        if (!b) return;
        if (b.dataset.x === 'cancel') return sh.close();
        if (reading()) return toast('Still reading the pages…');
        if (!pages.length) return toast('Add photos of the pages first');
        const docs = groupPages(pages);
        saved = true;
        sh.close();
        store.batch(() => docs.forEach((d) => store.saveDoc(lid, { type: d.type, date: e.arrival || store.today(), photos: d.photos })));
        toast(`${plural(docs.length, 'document')} added`);
      });
    },
  });
}

// "Cargo documents, Antwerp, 8 Dec 2026: 1. Bill of Lading (3 pages)..."
function docListText(e) {
  const docs = (e.docs || []).slice().sort((a, b) => (a.date || '').localeCompare(b.date || ''));
  const when = e.arrival ? D.parse(e.arrival).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }) : '';
  return [`Documents${e.port ? ` – ${e.port}` : ''}${when ? `, ${when}` : ''}`, '',
    ...docs.map((d, i) => `${i + 1}. ${DOC_TYPES[d.type] || 'Document'}${d.subject ? `: ${d.subject}` : ''}${d.photos?.length ? ` (${plural(d.photos.length, 'page')})` : ''}`),
    '', `Total: ${plural(docs.length, 'document')}`].join('\n');
}

function dropUnused(ids) {
  const used = new Set(store.photoIds());
  ids.filter((p) => !used.has(p)).forEach((p) => deletePhoto(p).catch(() => {}));
}

// Letters of Protest across all port calls.
function lopView() {
  const years = [...new Set(lopReport(data().portLog).lops.map((l) => (l.date || '').slice(0, 4)).filter(Boolean))].sort().reverse();
  const year = S.lopYear && years.includes(S.lopYear) ? S.lopYear : null;
  const r = lopReport(data().portLog, { year });
  const today = store.today();
  const counts = (list) => `<div class="card">${list.map((x) => `<div class="srow"><span>${esc(x.name)}</span><span class="f-val">${x.count}</span></div>`).join('')}</div>`;
  return topbar('portlog', r.lops.length ? `<button type="button" class="text-btn" data-act="lopExport">Export</button>` : '')
    + `<h1 class="vtitle">${icon('notes', 'red')}<span>Letters of Protest</span></h1>`
    + (years.length > 1 ? `<div class="segmented small">${[null, ...years].map((y) => `<button type="button" class="${year === y ? 'on' : ''}" data-act="lopYear" data-y="${y || ''}">${y || 'All'}</button>`).join('')}</div>` : '')
    + (r.lops.length
      ? `<p class="pc-sub big">${plural(r.lops.length, 'Letter of Protest', 'Letters of Protest')}${year ? ` in ${year}` : ''} at ${plural(r.byPort.length, 'port')}</p>
        <h2 class="section">By subject</h2>${counts(r.bySubject)}
        <h2 class="section">By port</h2>${counts(r.byPort)}
        <h2 class="section">All</h2><div class="card">${r.lops.map((l) => `<button type="button" class="srow" data-act="logView" data-id="${l.callId}"><span>${esc(l.subject || 'No subject')}<br><span class="muted small">${esc(l.port || 'Port')} · ${l.date ? esc(D.shortDate(l.date, today)) : ''}</span></span>${icon('chevron', 'chev')}</button>`).join('')}</div>`
      : empty('notes', 'No Letters of Protest yet', 'Scan one into a port call under Documents and choose “Letter of Protest”.'));
}

// The details of one port call.
function portCallView(id) {
  const e = store.logEntry(id);
  if (!e) return topbar('portlog') + empty('anchor', 'This port call no longer exists');
  const today = store.today();
  const none = '<span class="muted">—</span>';
  const row = (label, value) => `<div class="lf"><span class="lf-label">${label}</span><span class="lf-val">${value ? esc(value) : none}</span></div>`;
  const yn = (v) => (v === true ? 'Yes' : v === false ? 'No' : '');
  const a = parseFloat(e.densityExpected);
  const b = parseFloat(e.densityObserved);
  const diff = !isNaN(a) && !isNaN(b) ? (b === a ? 'Same as pre-arrival' : `${Math.abs(b - a).toFixed(3)} ${b > a ? 'higher' : 'lower'} than pre-arrival`) : '';
  const todos = Object.values(e.todoIds || {}).map((tid) => store.task(tid)).filter((t) => t && !t.trashed)
    .sort((x, y) => (x.when || '').localeCompare(y.when || ''));
  const others = sortedLog(data().portLog).filter((x) => x.id !== e.id && x.port.trim().toLowerCase() === e.port.trim().toLowerCase() && e.port.trim());
  return topbar('portlog', `<button type="button" class="text-btn strong" data-act="logOpen" data-id="${e.id}">Edit</button>`)
    + `<h1 class="vtitle">${icon('anchor', 'c-portlog')}<span>${esc(e.port) || '<span class="muted">No port</span>'}</span></h1>
    ${e.terminal ? `<p class="pc-sub">${esc(e.terminal)}</p>` : ''}
    <h2 class="section">Port call</h2>
    <div class="card lcard">
      ${row('Arrival', dateTime(e.arrival, e.arrivalTime, today))}
      ${row('Departure', dateTime(e.departure, e.departureTime, today))}
      ${row('Time alongside', stayLabel(e))}
      ${row('Operation', OPERATIONS[e.operation])}
      ${row('Cargo', e.cargo)}
      ${row(e.operation === 'load' ? 'Quantity loaded' : e.operation === 'discharge' ? 'Quantity discharged' : 'Cargo quantity', e.cargoQty ? `${e.cargoQty} ${e.cargoUnit || ''}` : '')}
    </div>
    ${todos.length ? `<h2 class="section">Checklists</h2><div class="card">${todos.map((t) => {
      const done = t.checklist.filter((c) => c.done).length;
      return `<button type="button" class="srow" data-act="pcTodo" data-id="${t.id}">${icon(t.status === 'done' ? 'check' : 'checklist', 'c-checklists')}<span>${esc(t.title)}<br><span class="muted small">${esc(D.whenLabel(t.when, today))} · ${done}/${t.checklist.length} done</span></span>${icon('chevron', 'chev')}</button>`;
    }).join('')}</div>` : ''}
    ${sofSection(e)}
    ${docsSection(e)}
    <h2 class="section">Drafts</h2>
    <div class="card lcard">
      ${row('Arrival', draftText(e.draftArrFwd, e.draftArrAft))}
      ${row('Departure', draftText(e.draftDepFwd, e.draftDepAft))}
    </div>
    <h2 class="section">Manifold</h2>
    <div class="card lcard">
      ${row('Connection', e.manifoldConnection)}
      ${row('Side alongside', SIDES[e.side])}
      ${row('Manifolds in use', e.manifolds.join(', '))}
    </div>
    <h2 class="section">Rate &amp; pumps</h2>
    <div class="card lcard">
      ${row('Average rate', e.rate ? `${e.rate} ${e.rateUnit}` : '')}
      ${row('Pumps used', e.pumps)}
      ${row('Booster pumps required', yn(e.booster))}
      ${row('Cargo heater required', yn(e.heater))}
      ${row('Cryogenic / heated', CARGO_TEMPS[e.cargoTemp])}
    </div>
    <h2 class="section">Water density</h2>
    <div class="card lcard">
      ${row('Pre-arrival', e.densityExpected)}
      ${row('Observed', e.densityObserved)}
      ${diff ? `<div class="density-diff">${esc(diff)}</div>` : ''}
    </div>
    ${e.photos?.length ? `<h2 class="section">Photos</h2>${photoStrip(e.photos).replace(/data-photo="/g, 'data-act="photoLog" data-log="' + e.id + '" data-photo="')}` : ''}
    <h2 class="section">Notes</h2>
    <div class="card pc-notes">${e.notes ? esc(e.notes).replace(/\n/g, '<br>') : '<span class="muted">No notes</span>'}</div>
    ${others.length ? `<h2 class="section">Other visits to ${esc(e.port)}</h2><div class="card">${others.map(logRow).join('')}</div>` : ''}`;
}

function logFormHTML(e) {
  const seg = (field, options) => `<div class="segmented small">${Object.entries(options).map(([v, l]) => `<button type="button" class="${e[field] === v ? 'on' : ''}" data-seg="${field}" data-v="${v}">${esc(l)}</button>`).join('')}</div>`;
  const yn = (field) => `<div class="segmented small yn">${[['true', 'Yes'], ['false', 'No']].map(([v, l]) => `<button type="button" class="${String(e[field]) === v ? 'on' : ''}" data-yn="${field}" data-v="${v}">${l}</button>`).join('')}</div>`;
  const text = (field, label, ph = '', extra = '') => `<label class="lf"><span class="lf-label">${label}</span><input type="text" data-lf="${field}" value="${esc(e[field])}" placeholder="${esc(ph)}" autocomplete="off" ${extra}></label>`;
  const ports = [...new Set(data().portLog.map((x) => x.port).filter(Boolean))].sort();
  const choices = [...new Set([...MANIFOLD_CHOICES, ...e.manifolds])];
  return `<div class="sheet-bar"><button type="button" class="icon-btn" data-l="menu" aria-label="More">${icon('more')}</button><span class="sheet-title">Port Log</span><button type="button" class="text-btn strong" data-l="close">Done</button></div>
    <h2 class="section">Port</h2>
    <div class="card lcard">
      ${text('port', 'Port', 'e.g. Immingham', 'list="log-ports" autocapitalize="words"')}
      <datalist id="log-ports">${ports.map((p) => `<option value="${esc(p)}">`).join('')}</datalist>
      <div class="log-copy"></div>
      ${text('terminal', 'Terminal / berth', 'e.g. IGT, berth 1', 'autocapitalize="words"')}
      <div class="lf"><span class="lf-label">Arrival</span><input type="date" data-lf="arrival" value="${esc(e.arrival || '')}"><input type="time" data-lf="arrivalTime" value="${esc(e.arrivalTime || '')}" class="lf-time"></div>
      <div class="lf"><span class="lf-label">Departure</span><input type="date" data-lf="departure" value="${esc(e.departure || '')}"><input type="time" data-lf="departureTime" value="${esc(e.departureTime || '')}" class="lf-time"></div>
      <div class="lf"><span class="lf-label">Operation</span>${seg('operation', { load: 'Loading', discharge: 'Discharging' })}</div>
      ${text('cargo', 'Cargo', 'e.g. Propane')}
      <div class="lf"><span class="lf-label">${e.operation === 'load' ? 'Quantity loaded' : e.operation === 'discharge' ? 'Quantity discharged' : 'Cargo quantity'}</span><input type="text" inputmode="decimal" data-lf="cargoQty" value="${esc(e.cargoQty)}" placeholder="e.g. 23 450.5" data-nocaps="1" class="short">${seg('cargoUnit', { MT: 'MT', 'm³': 'm³' })}</div>
    </div>
    <h2 class="section">Manifold</h2>
    <div class="card lcard">
      ${text('manifoldConnection', 'Connection', 'e.g. 12" ANSI 300, reducer 16"→12"')}
      <div class="lf"><span class="lf-label">Side alongside</span>${seg('side', { port: 'Port', stbd: 'Starboard' })}</div>
      <div class="lf column"><span class="lf-label">Manifolds in use</span>
        <div class="mf-chips">${choices.map((m) => `<button type="button" class="chip ${e.manifolds.includes(m) ? 'on' : ''}" data-mf="${esc(m)}">${esc(m)}</button>`).join('')}
          <span class="mf-add"><input type="text" placeholder="Other" data-nocaps="1" autocapitalize="characters" autocomplete="off" class="mf-in"><button type="button" class="text-btn strong" data-l="mfadd">Add</button></span></div>
      </div>
    </div>
    <h2 class="section">Rate &amp; pumps</h2>
    <div class="card lcard">
      <div class="lf"><span class="lf-label">Average rate</span><input type="text" inputmode="decimal" data-lf="rate" value="${esc(e.rate)}" placeholder="e.g. 850" data-nocaps="1" class="short">${seg('rateUnit', { 'm³/h': 'm³/h', 't/h': 't/h' })}</div>
      ${text('pumps', 'Pumps used', 'e.g. No.1 & 2 cargo pumps')}
      <div class="lf"><span class="lf-label">Booster pumps required</span>${yn('booster')}</div>
      <div class="lf"><span class="lf-label">Cargo heater required</span>${yn('heater')}</div>
      <div class="lf"><span class="lf-label">Cargo</span>${seg('cargoTemp', { cryogenic: 'Cryogenic', heated: 'Heated', ambient: 'Neither' })}</div>
    </div>
    <h2 class="section">Drafts (m)</h2>
    <div class="card lcard">
      <div class="lf"><span class="lf-label">Arrival</span><input type="text" inputmode="decimal" data-lf="draftArrFwd" value="${esc(e.draftArrFwd)}" placeholder="Fwd" data-nocaps="1" class="draft"><input type="text" inputmode="decimal" data-lf="draftArrAft" value="${esc(e.draftArrAft)}" placeholder="Aft" data-nocaps="1" class="draft"></div>
      <div class="lf"><span class="lf-label">Departure</span><input type="text" inputmode="decimal" data-lf="draftDepFwd" value="${esc(e.draftDepFwd)}" placeholder="Fwd" data-nocaps="1" class="draft"><input type="text" inputmode="decimal" data-lf="draftDepAft" value="${esc(e.draftDepAft)}" placeholder="Aft" data-nocaps="1" class="draft"></div>
    </div>
    <h2 class="section">Water density</h2>
    <div class="card lcard">
      <div class="lf"><span class="lf-label">Pre-arrival</span><input type="text" inputmode="decimal" data-lf="densityExpected" value="${esc(e.densityExpected)}" placeholder="e.g. 1.020" data-nocaps="1"></div>
      <div class="lf"><span class="lf-label">Observed</span><input type="text" inputmode="decimal" data-lf="densityObserved" value="${esc(e.densityObserved)}" placeholder="e.g. 1.015" data-nocaps="1"></div>
      <div class="density-diff"></div>
    </div>
    <h2 class="section">Photos</h2>
    <div class="log-photos">${photoStrip(e.photos || [], { add: true })}</div>
    <h2 class="section">Notes</h2>
    <textarea class="in-field log-notes" data-lf="notes" rows="5" placeholder="Anything to remember for next time">${esc(e.notes)}</textarea>`;
}

function openLog(id) {
  const e0 = id ? store.logEntry(id) : store.addLog();
  if (!e0) return;
  const lid = e0.id;
  const isNew = !id;
  const e = () => store.logEntry(lid);
  openSheet({
    cls: 'editor',
    html: logFormHTML(e0),
    onClose: () => {
      if (!e()) return;
      if (isEmptyEntry(e())) { store.deleteLog(lid); return; }
      // "immingham" -> "Immingham" (names typed with some capitals are left as they are).
      const port = e().port.trim();
      if (port && port === port.toLowerCase()) store.updateLog(lid, { port: store.caps(port.replace(/(^|[\s-])(\p{L})/gu, (m, a, b) => a + b.toUpperCase())) });
      const before = { ...(e().todoIds || {}) };
      store.syncPortCall(lid);
      const added = Object.entries(e().todoIds || {}).filter(([k, v]) => v !== before[k]).map(([, v]) => store.task(v)).filter(Boolean);
      if (added.length) toast(`Added ${plural(added.length, 'checklist')} to your to-dos`);
      if (isNew) go(`portlog/${lid}`);
    },
    mount: (el, sh) => {
      const notes = el.querySelector('.log-notes');
      autosize(notes);
      const phBox = el.querySelector('.log-photos');
      const drawPhotos = () => { phBox.innerHTML = photoStrip(e().photos || [], { add: true }); showPhotos(phBox); };
      showPhotos(phBox);
      el.addEventListener('change', async (ev) => {
        if (!ev.target.matches('[data-photo-add]')) return;
        const ids = await savePicked(ev.target);
        if (ids.length && e()) { store.updateLog(lid, { photos: [...(e().photos || []), ...ids] }); drawPhotos(); }
      });
      phBox.addEventListener('click', (ev) => {
        const b = ev.target.closest('[data-photo]');
        if (!b) return;
        const pid = b.dataset.photo;
        viewPhoto(pid, () => { store.updateLog(lid, { photos: e().photos.filter((x) => x !== pid) }); dropPhoto(pid); drawPhotos(); });
      });
      const copyBox = el.querySelector('.log-copy');
      const diffBox = el.querySelector('.density-diff');
      const showCopy = () => {
        const last = store.lastVisit(e().port, lid);
        const prev = store.lastCall(lid);
        const when = (x) => (x.arrival ? ` (${esc(D.shortDate(x.arrival, store.today()))})` : '');
        copyBox.innerHTML = (last ? `<button type="button" class="copy-last" data-l="copy">${icon('copy')}<span>Copy from last visit to ${esc(last.port)}${when(last)}</span></button>` : '')
          + (prev && prev !== last ? `<button type="button" class="copy-last" data-l="copycall">${icon('copy')}<span>Copy cargo from last port call: ${esc(prev.port || 'port call')}${when(prev)}</span></button>` : '');
      };
      const showDiff = () => {
        const a = parseFloat(e().densityExpected);
        const b = parseFloat(e().densityObserved);
        diffBox.textContent = !isNaN(a) && !isNaN(b) ? `Observed is ${b === a ? 'the same as' : `${Math.abs(b - a).toFixed(3)} ${b > a ? 'higher' : 'lower'} than`} pre-arrival` : '';
      };
      if (isNew || !e().manifoldConnection) showCopy();
      showDiff();
      el.addEventListener('input', (ev) => {
        const f = ev.target.dataset.lf;
        if (!f) return;
        if (ev.target.tagName === 'TEXTAREA') autosize(ev.target);
        store.updateLog(lid, { [f]: ['arrival', 'departure'].includes(f) ? ev.target.value || null : ev.target.value });
        if (f === 'port') showCopy();
        if (f.startsWith('density')) showDiff();
      });
      const add = () => {
        const inp = el.querySelector('.mf-in');
        const v = inp.value.trim().toUpperCase();
        if (!v) return;
        if (!e().manifolds.includes(v)) store.updateLog(lid, { manifolds: [...e().manifolds, v] });
        sh.refresh(logFormHTML(e()));
      };
      el.querySelector('.mf-in').addEventListener('keydown', (ev) => { if (ev.key === 'Enter') { ev.preventDefault(); add(); } });
      el.addEventListener('click', (ev) => {
        const b = ev.target.closest('[data-seg],[data-yn],[data-mf],[data-l]');
        if (!b) return;
        if (b.dataset.seg) {
          // Tapping the chosen option again clears it.
          const f = b.dataset.seg;
          const v = e()[f] === b.dataset.v && f !== 'rateUnit' && f !== 'cargoUnit' ? '' : b.dataset.v;
          store.updateLog(lid, { [f]: v });
          b.parentElement.querySelectorAll('button').forEach((x) => x.classList.toggle('on', x.dataset.v === v));
        } else if (b.dataset.yn) {
          const f = b.dataset.yn;
          const v = b.dataset.v === 'true';
          const nv = e()[f] === v ? null : v;
          store.updateLog(lid, { [f]: nv });
          b.parentElement.querySelectorAll('button').forEach((x) => x.classList.toggle('on', x.dataset.v === String(nv)));
        } else if (b.dataset.mf) {
          const m = b.dataset.mf;
          const list = e().manifolds.includes(m) ? e().manifolds.filter((x) => x !== m) : [...e().manifolds, m];
          store.updateLog(lid, { manifolds: list });
          b.classList.toggle('on', list.includes(m));
        } else if (b.dataset.l === 'mfadd') add();
        else if (b.dataset.l === 'copy') {
          const last = store.copyLastVisit(lid);
          if (last) { sh.refresh(logFormHTML(e())); toast('Copied from your last visit. Check what changed.'); }
        } else if (b.dataset.l === 'copycall') {
          const last = store.copyLastCall(lid);
          if (last) { sh.refresh(logFormHTML(e())); toast(`Cargo, operation, manifolds and pumps copied from ${last.port || 'the last port call'}. Check what changed.`); }
        } else if (b.dataset.l === 'close') sh.close();
        else if (b.dataset.l === 'menu') {
          actionSheet(e().port || 'Port Log entry', [
            { label: 'Duplicate', icon: 'copy', fn: () => { const { id: _, createdAt, updatedAt, ...rest } = e(); const n = store.addLog({ ...JSON.parse(JSON.stringify(rest)), arrival: store.today(), arrivalTime: '', departure: null, departureTime: '', todoIds: {} }); sh.close(); openLog(n.id); } },
            { label: 'Export this entry', icon: 'share', fn: () => shareFile(logCSV([e()]), `port-log-${(e().port || 'entry').replace(/[^\w-]+/g, '-')}-${e().arrival || ''}.csv`, 'text/csv') },
            { label: 'Delete Entry', icon: 'trash', danger: true, fn: () => confirmSheet('Delete this port call? Its checklist to-dos that you haven\'t started go too.', 'Delete', () => { sh.close(); store.deleteLog(lid); toast('Port call deleted'); if (S.route.view === 'portlog' && S.route.id === lid) go('portlog'); }) },
          ]);
        }
      });
    },
  });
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
  // The project's loose to-dos and each heading are drop zones, so dragging moves to-dos between headings.
  h += tagBar(pc.open) + list(filterT(pc.loose), { hideList: true }, { group: 'project', patch: { headingId: null } });
  for (const g of pc.headings) {
    h += `<div class="heading" data-act="headingMenu" data-pid="${p.id}" data-hid="${g.heading.id}" data-zone-for="z-${g.heading.id}"><span>${esc(g.heading.title) || 'Heading'}</span>${icon('more')}</div>${list(filterT(g.tasks), { hideList: true }, { group: 'project', patch: { headingId: g.heading.id }, id: 'z-' + g.heading.id })}`;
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
    + (ac.projects.length ? projectZone(ac.projects, 'area-projects', {}) : '')
    + list(filterT(ac.tasks), { hideList: true }, { group: 'area-tasks' })
    + (!ac.projects.length && !ac.tasks.length ? empty('area', 'This area is empty', 'Add to-dos with +, or create a project in this area from the ••• menu.') : '');
}

function settingsView() {
  const theme = data().settings.theme;
  const seg = (v, l) => `<button type="button" class="${theme === v ? 'on' : ''}" data-act="theme" data-v="${v}">${l}</button>`;
  const tags = data().tags.slice().sort((a, b) => a.localeCompare(b));
  const d = data();
  return topbar() + `<h1 class="vtitle">${icon('sliders', 'c-muted')}<span>Settings</span></h1>
    <h2 class="section">Appearance</h2>
    <div class="segmented">${seg('system', 'Automatic')}${seg('light', 'Light')}${seg('dark', 'Dark')}${seg('night', 'Night')}</div>
    <p class="hint">Night is dim red on black, for the bridge at night. The moon button on the main screen switches it on and off.</p>
    <h2 class="section">Morning Briefing</h2>
    <div class="card"><button type="button" class="srow" data-act="briefingAuto">${icon('sunrise', 'c-briefing')}<span>Open it first thing each morning</span><span class="f-val muted">${d.settings.briefingOnOpen === false ? 'Off' : 'On'}</span></button></div>
    <p class="hint">The first time you open the app each day, before noon, it starts on the Morning Briefing.</p>
    <h2 class="section">Reminders</h2>
    <div class="card">
      ${notificationRow()}
      <button type="button" class="srow" data-act="calendarAll">${icon('calendar', 'c-upcoming')}<span>Send reminders &amp; deadlines to ${ANDROID ? 'your calendar' : 'Apple Calendar'}</span>${icon('chevron', 'chev')}</button>
    </div>
    <p class="hint">${ANDROID ? 'A web app can show notifications only while it is open. Your calendar' : 'iPhone lets a web app show notifications only while it is open. Apple Calendar'} alerts you any time, so send your reminders there too. Each reminder becomes an event with an alert, and each deadline an all-day event with alerts at 9 am the day before and on the day. Send them again after you change dates. Calendar adds a new copy rather than updating the old one, so delete the old copy in Calendar.</p>
    <h2 class="section">Always capitalise</h2>
    <div class="card">
      ${d.settings.capsWords.map((w, i) => {
        const m = d.settings.capsMeanings[w.toLowerCase()];
        return `<div class="srow">${icon('edit', 'c-muted')}<span><span class="caps-word">${esc(w)}</span>${m ? `<br><span class="caps-meaning">${esc(m)}</span>` : ''}</span><button type="button" class="ci-del" data-act="capsRemove" data-i="${i}" aria-label="Remove ${esc(w)}">${icon('x')}</button></div>`;
      }).join('')}
      <div class="srow caps-add"><span><input type="text" class="caps-in" placeholder="Add a word, e.g. COC" autocomplete="off" autocapitalize="characters" data-nocaps="1"><input type="text" class="caps-in caps-mean" placeholder="What it means (optional)" autocomplete="off" data-nocaps="1"></span><button type="button" class="text-btn strong" data-act="capsAdd">Add</button></div>
    </div>
    <p class="hint">These words are written exactly like this, whatever case you type them in: in to-dos, notes, checklists, tags, and project and area names. Adding a word also fixes what you've already written. Quick Find matches a short form and its meaning, so searching “garbage” finds GRB.</p>
    <h2 class="section">Tags</h2>
    <div class="card">${tags.length ? tags.map((t) => `<button type="button" class="srow" data-act="tagMenu" data-tag="${esc(t)}">${icon('tag', 'c-muted')}<span>${esc(t)}</span>${icon('chevron', 'chev')}</button>`).join('') : '<div class="srow muted">No tags yet.</div>'}</div>
    <h2 class="section">ShipPalm</h2>
    <div class="card">
      <label class="srow">${icon('upload', 'c-muted')}<span>Import jobs (Excel or CSV)</span>${icon('chevron', 'chev')}<input type="file" accept=".xlsx,.csv,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" data-act="importJobs" hidden></label>
    </div>
    <p class="hint">Export the Work Order List from ShipPalm and import it here. Each job keeps its title, description, interval, last done date and due date. Importing a newer list updates the jobs already here instead of adding them again. A repeating job's next due date is counted from the day you close it.</p>
    <h2 class="section">Two phones</h2>
    <div class="card"><button type="button" class="srow" data-act="syncOpen">${icon('repeat', 'c-portlog')}<span>Sync with the other phone<br><span class="muted small">${data().settings.lastSync ? `Last synced ${esc(D.shortDate(new Date(data().settings.lastSync).toISOString().slice(0, 10), store.today()))}` : 'Keep your phone and the ship’s phone the same'}</span></span>${icon('chevron', 'chev')}</button></div>
    <h2 class="section">Backup</h2>
    <div class="card">
      <button type="button" class="srow" data-act="export">${icon('download', 'c-muted')}<span>Export a backup file (all or some)<br><span class="muted small">${data().settings.lastBackup ? `Last full backup ${esc(D.shortDate(data().settings.lastBackup, store.today()))}` : 'No full backup yet'}</span></span></button>
      <label class="srow">${icon('upload', 'c-muted')}<span>Restore from a backup file</span><input type="file" data-act="import" hidden></label>
    </div>
    <p class="hint">Everything is stored only on this ${PHONE}. A reminder shows on the main screen when the last full backup is more than a week old. Save it to ${ANDROID ? 'Google Drive or Files' : 'Files or iCloud Drive'}.</p>
    <h2 class="section">Data</h2>
    <div class="card"><button type="button" class="srow danger" data-act="eraseAll">${icon('trash')}<span>Erase all data</span></button></div>
    <p class="hint">${plural(d.tasks.length, 'to-do')} · ${plural(d.projects.length, 'project')} · ${plural(d.areas.length, 'area')}<br>To-do 2026 · version 1.3 (9 Dec 2026)<br><b>${CREDIT}</b></p>`;
}

function notificationRow() {
  const standalone = BRIDGE || window.navigator.standalone || matchMedia('(display-mode: standalone)').matches;
  if (!('Notification' in window)) {
    return `<div class="srow">${icon('bell', 'c-muted')}<span>Notifications</span><span class="f-val muted">${ANDROID ? 'Not available here' : standalone ? 'Needs iOS 16.4 or later' : 'Install the app first'}</span></div>`;
  }
  const p = Notification.permission;
  if (p === 'granted') return `<div class="srow">${icon('bell', 'c-today')}<span>Notifications and app badge</span><span class="f-val muted">On</span></div>`;
  if (p === 'denied') return `<div class="srow">${icon('bell', 'c-muted')}<span>Notifications</span><span class="f-val muted">Off in ${PHONE} Settings</span></div>`;
  return `<button type="button" class="srow" data-act="allowNotifications">${icon('bell', 'c-today')}<span>Allow notifications and app badge</span>${icon('chevron', 'chev')}</button>`;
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
      case 'checklists': html = checklistsView(); break;
      case 'portlog': html = portLogView(r.id); break;
      case 'briefing': html = briefingView(); break;
      case 'rest': html = restView(r.id); break;
      case 'crew': html = crewView(r.id); break;
      case 'permits': html = permitsView(); break;
      case 'certs': html = certsView(); break;
      case 'workdone': html = workDoneView(); break;
      default: html = homeView();
    }
  } catch (e) {
    console.error(e);
    html = topbar() + `<div class="warn">Something went wrong: ${esc(e.message)}</div>`;
  }
  main.innerHTML = html + selectBar();
  if (main.querySelector('img[data-photo-src]')) showPhotos(main);
  main.dataset.view = r.view;
  main.classList.toggle('selecting', !!S.sel);
  fab.hidden = !!S.sel || ['logbook', 'trash', 'settings', 'crew'].includes(r.view)
    || (r.view === 'project' && !store.project(r.id)) || (r.view === 'area' && !store.area(r.id));
  updateBadge();
}

// The number on the Home Screen icon: to-dos for today (needs notification permission).
function updateBadge() {
  if (!('setAppBadge' in navigator) || !('Notification' in window) || Notification.permission !== 'granted') return;
  const n = V.counts(data(), store.today()).today;
  (n ? navigator.setAppBadge(n) : navigator.clearAppBadge()).catch(() => {});
}

function applyTheme() {
  const t = data().settings.theme;
  if (t === 'light' || t === 'dark' || t === 'night') document.documentElement.dataset.theme = t;
  else delete document.documentElement.dataset.theme;
  // The phone's status bar goes black at night.
  document.querySelectorAll('meta[name="theme-color"]').forEach((m) => {
    if (!m.dataset.day) m.dataset.day = m.content;
    m.content = t === 'night' ? '#000000' : m.dataset.day;
  });
}

store.subscribe(render);

window.addEventListener('hashchange', () => {
  S.route = parseHash();
  S.keep.clear();
  S.sel = null;
  stack.slice().forEach((s) => s.close());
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
    <div class="ed-photos"></div>
    <div class="ed-fields card"></div>`;
}

function checklistHTML(t) {
  return t.checklist.map((c) => `<div class="ci ${c.done ? 'done' : ''}" data-ci="${c.id}"><button type="button" class="ci-check" data-c="toggle" aria-label="Toggle item"></button><textarea class="ci-text" rows="1" placeholder="Item" enterkeyhint="next" autocomplete="off">${esc(c.title)}</textarea><button type="button" class="ci-del" data-c="del" aria-label="Remove item">${icon('x')}</button></div>`).join('')
    + `<div class="ci-adds"><button type="button" class="ci-add" data-c="add">${icon('plus')}<span>Add item</span></button>`
    + `<button type="button" class="ci-add" data-c="tpl">${icon('checklist')}<span>Add a Checklist</span></button>`
    + `<label class="ci-add">${icon('camera')}<span>Add Photo</span><input type="file" accept="image/*" multiple hidden data-photo-add></label></div>`;
}

function fieldsHTML(t) {
  const today = store.today();
  const f = (e, ic, label, val, cls = '') => `<button type="button" class="field" data-e="${e}">${icon(ic, cls)}<span class="f-label">${label}</span><span class="f-val">${val || '<span class="muted">None</span>'}</span>${icon('chevron', 'chev')}</button>`;
  const whenVal = !t.when ? '' : t.when === today && t.evening ? 'This Evening' : D.whenLabel(t.when, today);
  const whenIc = t.when === 'someday' ? 'box' : t.evening ? 'moon' : t.when && t.when <= today ? 'sun' : 'calendar';
  return f('when', whenIc, 'When', esc(whenVal), t.when && t.when !== 'someday' && t.when <= today ? (t.evening ? 'c-evening' : 'c-today') : 'c-muted')
    + f('reminder', 'bell', 'Reminder', t.reminder && D.isDate(t.when) ? esc(D.timeLabel(t.reminder)) : '', t.reminder ? 'c-today' : 'c-muted')
    + f('deadline', 'flag', 'Deadline', t.deadline ? `<span class="${t.deadline <= today ? 'red' : ''}">${esc(D.shortDate(t.deadline, today))}</span>` : '', t.deadline ? 'c-upcoming' : 'c-muted')
    + f('list', 'list', 'List', esc(listLabel(t) || (V.isInbox(t) ? 'Inbox' : '')), 'c-muted')
    + f('tags', 'tag', 'Tags', t.tags.map((x) => `<span class="m-tag">${esc(x)}</span>`).join(' '), 'c-muted')
    + f('repeat', 'repeat', 'Repeat', esc(D.repeatLabel(t.repeat)), 'c-muted');
}

// ---------- photos ----------

function photoStrip(ids, { add = false } = {}) {
  if (!ids.length && !add) return '';
  return `<div class="ph-strip">${ids.map((id) => `<button type="button" class="ph" data-photo="${id}" aria-label="Open photo"><img data-photo-src="${id}" alt=""></button>`).join('')}${add ? `<label class="ph ph-add">${icon('camera')}<span>Add</span><input type="file" accept="image/*" multiple hidden data-photo-add></label>` : ''}</div>`;
}

// Deletes a photo's image once nothing (a duplicated to-do, say) uses it any more.
function dropPhoto(pid) {
  if (!store.photoIds().includes(pid)) deletePhoto(pid).catch(() => {});
}

// Saves the picked images and hands back their ids.
async function savePicked(input) {
  const files = [...input.files];
  input.value = '';
  if (!files.length) return [];
  toast(files.length > 1 ? `Adding ${files.length} photos…` : 'Adding photo…');
  const ids = [];
  for (const f of files) {
    try { ids.push(await addPhoto(f)); } catch { toast('That photo could not be added'); }
  }
  if (ids.length) toast(ids.length > 1 ? `${ids.length} photos added` : 'Photo added');
  return ids;
}

// Full-screen photo with Share and Delete. onDelete removes the id from its owner.
async function viewPhoto(id, onDelete) {
  const url = await photoURL(id, 'full');
  if (!url) return toast('This photo is no longer on this phone');
  const wrap = document.createElement('div');
  wrap.className = 'ph-view';
  wrap.innerHTML = `<img src="${url}" alt=""><div class="ph-bar"><button type="button" class="text-btn" data-v="close">Done</button><div class="spacer"></div><button type="button" class="icon-btn" data-v="share" aria-label="Share">${icon('share')}</button>${onDelete ? `<button type="button" class="icon-btn" data-v="del" aria-label="Delete">${icon('trash')}</button>` : ''}</div>`;
  document.body.append(wrap);
  const close = () => wrap.remove();
  window.addEventListener('hashchange', close, { once: true });
  wrap.addEventListener('click', async (e) => {
    const b = e.target.closest('[data-v]');
    if (!b) return;
    if (b.dataset.v === 'close') close();
    else if (b.dataset.v === 'share') {
      const blob = await (await fetch(url)).blob();
      const file = new File([blob], `photo-${store.today()}.jpg`, { type: 'image/jpeg' });
      if (BRIDGE) shareFile(blob, file.name, 'image/jpeg');
      else if (navigator.canShare?.({ files: [file] })) navigator.share({ files: [file] }).catch(() => {});
      else { const a = document.createElement('a'); a.href = url; a.download = file.name; a.click(); }
    } else if (b.dataset.v === 'del') {
      // Close the photo first: the question sheet would open behind it.
      close();
      confirmSheet('Delete this photo?', 'Delete Photo', () => onDelete());
    }
  });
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
  const photosBox = el.querySelector('.ed-photos');
  const drawPhotos = () => { photosBox.innerHTML = photoStrip(t().photos || []); showPhotos(photosBox); };
  drawPhotos();
  el.addEventListener('change', async (e) => {
    if (!e.target.matches('[data-photo-add]')) return;
    const ids = await savePicked(e.target);
    if (ids.length && t()) { store.updateTask(id, { photos: [...(t().photos || []), ...ids] }); drawPhotos(); }
  });
  photosBox.addEventListener('click', (e) => {
    const b = e.target.closest('[data-photo]');
    if (!b) return;
    const pid = b.dataset.photo;
    viewPhoto(pid, () => { store.updateTask(id, { photos: t().photos.filter((x) => x !== pid) }); dropPhoto(pid); drawPhotos(); });
  });
  requestAnimationFrame(() => { autosize(title); autosize(notes); });
  title.addEventListener('input', () => { autosize(title); store.updateTask(id, { title: title.value.replace(/\n/g, ' ') }); });
  title.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); notes.focus(); } });
  notes.addEventListener('input', () => { autosize(notes); store.updateTask(id, { notes: notes.value }); });

  const renderCL = (focusId) => {
    cl.innerHTML = checklistHTML(t());
    cl.querySelectorAll('.ci-text').forEach(autosize);
    if (focusId) cl.querySelector(`[data-ci="${focusId}"] .ci-text`)?.focus();
  };
  const renderFields = () => { fields.innerHTML = fieldsHTML(t()); };
  renderCL();
  renderFields();

  const setList = (fn) => store.updateTask(id, { checklist: fn(t().checklist.slice()) });
  cl.addEventListener('input', (e) => {
    const row = e.target.closest('[data-ci]');
    if (!row) return;
    autosize(e.target);
    setList((l) => l.map((c) => (c.id === row.dataset.ci ? { ...c, title: e.target.value.replace(/\n/g, ' ') } : c)));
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
    } else if (b.dataset.c === 'tpl') {
      pickTemplate((tplId) => {
        const n = store.applyTemplate(id, tplId);
        renderCL();
        toast(n ? `Added ${plural(n, 'item')}` : 'Those items are already here');
      });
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
    else if (a === 'reminder') {
      pickReminder(t().reminder, (reminder) => {
        // A reminder needs a day; without one it goes off today.
        const when = D.isDate(t().when) ? t().when : store.today();
        store.updateTask(id, reminder ? { reminder, when } : { reminder: null });
        renderFields();
        if (reminder) askForNotifications();
      });
    } else if (a === 'deadline') pickDeadline(t().deadline, (deadline) => { store.updateTask(id, { deadline }); renderFields(); });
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
    (t.deadline || (t.reminder && D.isDate(t.when))) && { label: 'Add to Calendar', icon: 'calendar', fn: () => sendToCalendar([t]) },
    { label: 'Duplicate', icon: 'copy', fn: () => { store.duplicateTask(id); toast('Duplicated'); } },
    t.checklist.length && { label: 'Save as Checklist', icon: 'checklist', fn: () => editTemplate(null, { title: t.title, items: t.checklist.map((c) => c.title).filter(Boolean) }) },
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

// Voice dictation into a text field (Chrome on Android, Safari on iPhone). Speaking adds to
// what is already there; tap again to stop. It needs the internet on most phones: without
// it, the microphone on the keyboard (Gboard, with offline speech downloaded) still works.
// In the Android app (APK) the page runs inside the app, which offers speech, saving and
// sharing through window.AndroidBridge. This makes its speech look like the browser's.
class BridgeSpeech {
  start() {
    window.__speech = (kind, text) => {
      if (kind === 'partial' || kind === 'final') this.onresult?.({ results: [[{ transcript: text }]] });
      else if (kind === 'error') this.onerror?.({ error: text });
      else if (kind === 'end') { window.__speech = null; this.onend?.(); }
    };
    BRIDGE.startSpeech(this.lang || '');
  }
  stop() { BRIDGE.stopSpeech(); }
  abort() { BRIDGE.stopSpeech(); }
}
const SpeechRec = (BRIDGE?.speechAvailable?.() ? BridgeSpeech : null) || window.SpeechRecognition || window.webkitSpeechRecognition;
let dictation = null;
function dictate(field, btn) {
  if (dictation) { dictation.stop(); return; }
  if (!SpeechRec) return toast('Use the microphone on the keyboard to dictate');
  const r = new SpeechRec();
  r.lang = /^en/i.test(navigator.language || '') ? navigator.language : 'en-IN';
  r.interimResults = true;
  r.continuous = false;
  const base = field.value.trim();
  let heard = false;
  r.onresult = (ev) => {
    const text = [...ev.results].map((x) => x[0].transcript).join(' ').trim();
    heard = heard || !!text;
    field.value = base ? `${base} ${text}` : text.charAt(0).toUpperCase() + text.slice(1);
    field.dispatchEvent(new Event('input', { bubbles: true }));
  };
  r.onerror = (ev) => {
    const why = {
      'not-allowed': `Allow the microphone for ${ANDROID ? 'Chrome' : 'Safari'} to dictate`,
      'service-not-allowed': 'Dictation is turned off on this phone',
      network: 'Dictation needs the internet. Use the microphone on the keyboard instead',
      'no-speech': 'Didn’t hear anything. Tap the microphone and speak',
      'audio-capture': 'No microphone found',
    }[ev.error];
    if (why) toast(why);
  };
  r.onend = () => { dictation = null; btn.classList.remove('on'); if (heard) field.focus(); };
  try { r.start(); } catch { return toast('Dictation could not start'); }
  dictation = r;
  btn.classList.add('on');
}
const micBtn = () => (SpeechRec ? `<button type="button" class="icon-btn mic-btn" data-x="mic" aria-label="Dictate">${icon('mic')}</button>` : '');

function newTask(defaults = {}) {
  const today = store.today();
  // One sentence can hold several jobs: "tomorrow complete cargo plan and bwrb" adds two
  // to-dos for tomorrow. The date, deadline and tags apply to each. "Keep as one" turns this off.
  let keepOne = false;
  let useTpl = true; // attach the checklist a title names ("arrival immingham")
  const tplFor = (title) => (useTpl ? matchTemplate(title, data().templates) : null);
  const withChecklist = (title) => {
    const tpl = tplFor(title);
    return tpl ? tpl.items.map((x) => ({ id: uid(), title: x, done: false })) : [];
  };
  const build = (titleText, notesText) => {
    const p = D.parseQuick(titleText, today);
    const f = { ...defaults, notes: notesText.trim() };
    if (p.when) { f.when = p.when; f.evening = p.evening; }
    if (p.deadline) f.deadline = p.deadline;
    if (p.tags.length) f.tags = [...new Set([...(defaults.tags || []), ...p.tags])];
    const jobs = splitJobs(p.title);
    const titles = (keepOne || jobs.length < 2 ? [cleanJob(p.title)] : jobs).map((x) => store.caps(x));
    return { f: { ...f, title: titles[0] || '' }, titles, split: jobs.length > 1, p };
  };
  openSheet({
    cls: 'quick',
    html: `<div class="sheet-bar"><button type="button" class="text-btn" data-x="cancel">Cancel</button><span class="sheet-title">New To-Do</span><button type="button" class="text-btn strong" data-x="add">Add</button></div>
      <div class="qe"><div class="qe-row"><span class="check"></span><input class="qe-title" type="text" placeholder="New To-Do" enterkeyhint="done" autocomplete="off" autocapitalize="sentences">${micBtn()}</div>
      <textarea class="qe-notes" rows="2" placeholder="Notes"></textarea>
      <div class="qe-preview"></div>
      <div class="hint">${SpeechRec ? 'Tap the microphone and say it, or type it. ' : ''}Type dates and tags in the title: “tomorrow”, “friday”, “tonight”, “in 3 days”, “by 15 jan”, “#home”. Several jobs at once: “tomorrow complete cargo plan and BWRB”.</div></div>`,
    mount: (el, sh) => {
      const ti = el.querySelector('.qe-title');
      const no = el.querySelector('.qe-notes');
      const pv = el.querySelector('.qe-preview');
      ti.focus();
      // The microphone dictates into the title, or into the notes when you were in them.
      let target = ti;
      ti.addEventListener('focus', () => { target = ti; });
      no.addEventListener('focus', () => { target = no; });
      const mic = el.querySelector('.mic-btn');
      if (mic) {
        mic.addEventListener('pointerdown', (e) => e.preventDefault());
        mic.addEventListener('click', (e) => { e.stopPropagation(); dictate(target, mic); });
      }
      const preview = () => {
        const { f, p, titles, split } = build(ti.value, no.value);
        const chips = [`<span class="m-list">${icon('list')}${esc(destinationLabel(f))}</span>`];
        if (p.deadline) chips.push(`<span class="m-dl">${icon('flag')}${esc(D.deadlineLabel(p.deadline, today))}</span>`);
        for (const tag of f.tags || []) chips.push(`<span class="m-tag">${esc(tag)}</span>`);
        let jobs = '';
        if (split) {
          jobs = keepOne
            ? `<div class="qe-jobs"><span class="muted">Adding as one to-do.</span> <button type="button" class="text-btn" data-x="split">Split into separate to-dos</button></div>`
            : `<div class="qe-jobs"><div class="qe-jobs-head">Adds ${titles.length} to-dos:<button type="button" class="text-btn" data-x="one">Keep as one</button></div>${titles.map((x) => `<div class="qe-job"><span class="check"></span>${esc(x)}</div>`).join('')}</div>`;
        }
        const matched = titles.map((x) => matchTemplate(x, data().templates)).filter(Boolean);
        const tplLine = !matched.length ? '' : useTpl
          ? `<div class="qe-jobs qe-tpl">${icon('checklist', 'c-checklists')}<span>Adds the ${matched.map((m) => `<b>${esc(m.title)}</b>`).join(', ')} checklist</span><button type="button" class="text-btn" data-x="notpl">No checklist</button></div>`
          : `<div class="qe-jobs qe-tpl"><span class="muted">No checklist.</span><button type="button" class="text-btn" data-x="tpl">Add ${esc(matched[0].title)}</button></div>`;
        pv.innerHTML = `<div class="qe-chips">${chips.join('')}</div>${jobs}${tplLine}`;
      };
      preview();
      ti.addEventListener('input', preview);
      autosize(no);
      no.addEventListener('input', () => autosize(no));
      const add = () => {
        const { f, titles } = build(ti.value, no.value);
        sh.close();
        if (!f.title && !f.notes) return;
        let t;
        const norm = (s) => s.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
        store.batch(() => {
          for (const title of titles) {
            const tpl = tplFor(title);
            t = store.addTask({ ...f, title: tpl && norm(tpl.title) === norm(title) ? tpl.title : title, checklist: withChecklist(title) });
          }
        });
        toast(titles.length > 1 ? `Added ${titles.length} to-dos to ${destinationLabel(t)}` : `Added to ${destinationLabel(t)}`);
      };
      ti.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); add(); } });
      el.addEventListener('click', (e) => {
        const b = e.target.closest('[data-x]');
        if (!b) return;
        const x = b.dataset.x;
        if (x === 'one' || x === 'split') { keepOne = x === 'one'; preview(); ti.focus(); } else if (x === 'tpl' || x === 'notpl') { useTpl = x === 'tpl'; preview(); ti.focus(); } else if (x === 'add') add(); else sh.close();
      });
    },
  });
}

// ---------- search ----------

function openSearch() {
  const viewMatches = (q) => Object.keys(VIEWS).filter((v) => VIEWS[v].title.toLowerCase().startsWith(q));
  openSheet({
    cls: 'search',
    html: `<div class="search-bar">${icon('search')}<input type="search" placeholder="Quick Find" enterkeyhint="search" autocomplete="off"><button type="button" class="text-btn" data-x="1">Cancel</button></div><div class="search-results"><p class="hint pad">Search to-dos, notes, checklists, tags, projects, port calls, Statement of Facts entries and documents.</p></div>`,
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
        h += r.log.map((x) => `<button type="button" class="srow" data-r-log="${x.id}">${icon('anchor', 'c-portlog')}<span>${esc(x.port) || 'Port call'}${x.arrival ? ` · ${esc(D.shortDate(x.arrival, store.today()))}` : ''}</span></button>`).join('');
        const today = store.today();
        if (r.docs.length) {
          h += `<h2 class="section sr-head">Documents · ${r.docs.length}</h2>`;
          h += r.docs.map((x) => `<button type="button" class="srow" data-r-log="${x.callId}">${icon('notes', x.type === 'lop' ? 'red' : 'c-portlog')}<span>${esc(DOC_TYPES[x.type] || 'Document')}${x.subject ? `: ${esc(x.subject)}` : ''}<br><span class="muted small">${esc([x.port, x.date && D.shortDate(x.date, today)].filter(Boolean).join(' · '))}</span></span></button>`).join('');
        }
        if (r.permits.length) {
          h += `<h2 class="section sr-head">Permits · ${r.permits.length}</h2>`;
          h += r.permits.map((p) => `<button type="button" class="srow" data-r-permit="${p.id}">${icon('permit', 'c-permits')}<span>${esc(store.permitTitle(p))}${p.job ? `: ${esc(p.job)}` : ''}<br><span class="muted small">Signed ${esc(stampLabel(p.signedAt))}</span></span></button>`).join('');
        }
        if (r.sof.length) {
          h += `<h2 class="section sr-head">Statement of Facts · ${plural(r.sof.length, 'entry', 'entries')}${new Set(r.sof.map((x) => x.callId)).size > 1 ? ` in ${new Set(r.sof.map((x) => x.callId)).size} port calls` : ''}</h2>`;
          h += r.sof.map((x) => `<button type="button" class="srow" data-r-log="${x.callId}">${icon('anchor', 'c-portlog')}<span>${esc(x.text)}<br><span class="muted small">${esc([x.port, x.date && D.shortDate(x.date, today), x.time].filter(Boolean).join(' · '))}</span></span></button>`).join('');
        }
        if (r.tasks.length && (r.sof.length || r.docs.length)) h += '<h2 class="section sr-head">To-dos</h2>';
        h += r.tasks.map((t) => `<div class="sr-task" data-r-task="${t.id}">${taskRow(t).replace(/data-task="[^"]*"/, '').replace(/data-check="[^"]*"/, 'tabindex="-1"')}</div>`).join('');
        out.innerHTML = h || '<p class="hint pad">No results.</p>';
      });
      el.addEventListener('click', (e) => {
        if (e.target.closest('[data-x]')) return sh.close();
        const g = e.target.closest('[data-r-go]');
        if (g) { sh.close(); go(g.dataset.rGo); return; }
        const pm = e.target.closest('[data-r-permit]');
        if (pm) { sh.close(); const pid = pm.dataset.rPermit; if (S.route.view !== 'permits') { go('permits'); setTimeout(() => openPermit(pid), 120); } else openPermit(pid); return; }
        const lg = e.target.closest('[data-r-log]');
        if (lg) { sh.close(); go(`portlog/${lg.dataset.rLog}`); return; }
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

// Hand a file to the iPhone share sheet (Save to Files, Calendar, ...), or download it.
// Returns false if the person cancelled.
async function shareFile(text, name, type, { save = false } = {}) {
  const blob = text instanceof Blob ? text : new Blob([text], { type });
  if (BRIDGE) {
    const b64 = await new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(String(r.result).split(',')[1] || ''); r.onerror = no; r.readAsDataURL(blob); });
    if (save) return BRIDGE.saveFile(name, type, b64);
    BRIDGE.shareFile(name, type, b64);
    return true;
  }
  if (!save) try {
    const file = new File([blob], name, { type });
    if (navigator.canShare && navigator.canShare({ files: [file] })) {
      await navigator.share({ files: [file], title: name });
      return true;
    }
  } catch (e) {
    if (e.name === 'AbortError') return false;
  }
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = name;
  document.body.append(a);
  a.click();
  setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
  return true;
}

// The backup file holds the photos too, so it can be large.
// Choose what goes in the backup: everything, or only some parts (say, for the ship's phone).
function exportBackup() {
  const d = data();
  const counts = {
    todos: plural(d.tasks.filter((t) => !t.trashed).length, 'to-do'),
    checklists: plural(d.templates.length, 'checklist'),
    portlog: plural(d.portLog.length, 'port call'),
    crew: `${d.crew.filter((c) => c.name).length} named`,
    permits: plural(d.permits.length, 'permit'),
  };
  openSheet({
    cls: 'picker',
    html: `<div class="sheet-bar"><button type="button" class="text-btn" data-x="cancel">Cancel</button><span class="sheet-title">Export</span><button type="button" class="text-btn strong" data-x="go">Export</button></div>
      <p class="hint">Choose what to put in the backup file. Restoring a file with only some parts replaces just those parts on the other phone.</p>
      ${ANDROID ? `<div class="segmented small bk-where"><button type="button" class="on" data-where="save">Save on this phone</button><button type="button" data-where="share">Send (Drive, email…)</button></div>` : ''}
      <div class="card lcard">${Object.entries(BACKUP_PARTS).map(([k, p]) => `<label class="lf"><span class="lf-label">${esc(p.label)}<br><span class="muted small">${esc([p.note, counts[k]].filter(Boolean).join(' · '))}</span></span><input type="checkbox" data-part="${k}" checked></label>`).join('')}</div>`,
    mount: (el, sh) => el.addEventListener('click', async (ev) => {
      const w = ev.target.closest('[data-where]');
      if (w) { el.querySelectorAll('[data-where]').forEach((x) => x.classList.toggle('on', x === w)); return; }
      const b = ev.target.closest('[data-x]');
      if (!b) return;
      if (b.dataset.x === 'cancel') return sh.close();
      const save = el.querySelector('[data-where="save"].on') !== null;
      const parts = [...el.querySelectorAll('[data-part]:checked')].map((x) => x.dataset.part);
      if (!parts.length) return toast('Choose at least one part');
      sh.close();
      const out = store.backupData(parts);
      const ids = [...new Set(store.photoIds(parts))];
      let photos = {};
      if (ids.length) {
        toast(`Preparing backup with ${plural(ids.length, 'photo')}…`);
        photos = await exportPhotos(ids).catch(() => ({}));
      }
      const name = out.parts ? `todo-2026-${out.parts.join('-')}-${store.today()}.json` : `todo-2026-backup-${store.today()}.json`;
      const sent = await shareFile(JSON.stringify({ ...out, photos }), name, 'application/json', { save });
      if (sent && !out.parts) store.setSetting('lastBackup', store.today());
      if (sent && save) toast(`Saved in Downloads: ${name}`);
      else if (sent && !out.parts) toast('Backup saved');
    }),
  });
}

// ---------- reminders: Apple Calendar and in-app notifications ----------

async function sendToCalendar(tasks) {
  const today = store.today();
  const items = tasks
    .filter((t) => !t.trashed && t.status === 'open')
    .map((t) => ({
      // Only send what's still ahead: past deadlines and past reminder days are dropped.
      task: { ...t, deadline: t.deadline && t.deadline >= today ? t.deadline : null, reminder: t.reminder && D.isDate(t.when) && (t.when >= today || t.repeat) ? t.reminder : null },
      listName: listLabel(t),
    }));
  const r = buildICS(items);
  if (!r) return toast('No upcoming reminders or deadlines to send');
  const name = tasks.length === 1 ? `${(tasks[0].title || 'to-do').replace(/[^\w\- ]+/g, '').slice(0, 40) || 'to-do'}.ics` : `todo-2026-reminders-${today}.ics`;
  if (await shareFile(r.ics, name, 'text/calendar')) {
    toast(`${r.count} event${r.count === 1 ? '' : 's'} ready. Choose Calendar to add ${r.count === 1 ? 'it' : 'them'}.`);
  }
}

function askForNotifications() {
  if (!('Notification' in window) || Notification.permission !== 'default') return;
  Notification.requestPermission().then(() => { render(); checkReminders(); }).catch(() => {});
}

const NOTIFIED_KEY = 'todo2026.notified';

// Every so often while the app is open: alert for any reminder whose time has come.
// One missed by more than an hour (the app was closed) is skipped quietly.
async function checkReminders() {
  const today = store.today();
  const now = D.nowHM();
  let seen;
  try { seen = JSON.parse(localStorage.getItem(NOTIFIED_KEY) || '{}'); } catch { seen = {}; }
  if (seen.date !== today) seen = { date: today, ids: [] };
  const due = data().tasks.filter((t) => t.status === 'open' && !t.trashed && t.when === today
    && t.reminder && t.reminder <= now && !seen.ids.includes(t.id));
  if (!due.length) return;
  const [nh, nm] = now.split(':').map(Number);
  for (const t of due) {
    seen.ids.push(t.id);
    const [h, m] = t.reminder.split(':').map(Number);
    if ((nh * 60 + nm) - (h * 60 + m) > 60) continue;
    await notify(t);
  }
  try { localStorage.setItem(NOTIFIED_KEY, JSON.stringify(seen)); } catch { /* ignore */ }
}

async function notify(t) {
  const body = [listLabel(t), t.notes.split('\n')[0]].filter(Boolean).join(' · ') || `Reminder · ${D.timeLabel(t.reminder)}`;
  if ('Notification' in window && Notification.permission === 'granted' && 'serviceWorker' in navigator) {
    try {
      const reg = await navigator.serviceWorker.ready;
      await reg.showNotification(t.title || 'To-do', { body, tag: t.id, icon: 'icons/icon-192.png', data: { id: t.id } });
      return;
    } catch { /* fall back to the in-app message */ }
  }
  toast(`Reminder: ${t.title}`);
}

setInterval(checkReminders, 20000);
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') checkReminders(); });

// A tap on a notification opens that to-do.
navigator.serviceWorker?.addEventListener('message', (e) => {
  if (e.data && e.data.open && store.task(e.data.open)) openEditor(e.data.open);
});

// ---------- select mode ----------

function selectedTasks() { return [...(S.sel || [])].map((id) => store.task(id)).filter(Boolean); }
function endSelect() { S.sel = null; render(); }

function bulkTrash() {
  const ids = [...S.sel];
  store.batch(() => ids.forEach((id) => store.trashTask(id)));
  endSelect();
  toast(`${ids.length} moved to Trash`, () => store.batch(() => ids.forEach((id) => store.restoreTask(id))));
}

// ---------- certificates ----------

const CERT_LABEL = { expired: 'Expired', overdue: 'Survey overdue', due: 'Due', soon: 'Due in 3 months', valid: 'Valid', perm: 'Permanent', none: 'No date yet' };

function certAlerts() {
  const today = store.today();
  const notice = +data().settings.certNotice || 30;
  return data().certificates.filter((c) => ['expired', 'overdue', 'due'].includes(certStatus(c, today, notice))).length;
}

function certLine(c, today, notice) {
  const st = certStatus(c, today, notice);
  const n = nextDue(c, today);
  const day = (s) => D.parse(s).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
  let sub;
  if (st === 'expired') sub = `Expired ${day(c.expiry)}`;
  else if (n) {
    const what = n.kind === 'survey' ? 'Survey / endorsement' : 'Expires';
    sub = `${what} ${day(n.date)}${n.days <= 90 ? ` · ${n.days === 0 ? 'today' : n.days < 0 ? `${-n.days} days ago` : `in ${plural(n.days, 'day')}`}` : ''}`;
  } else sub = st === 'perm' ? 'Permanent' : `No date yet${c.term ? ` · ${termLabel(c.term)}` : ''}`;
  const red = ['expired', 'overdue', 'due'].includes(st);
  return `<button type="button" class="srow cert-row" data-act="certOpen" data-id="${c.id}" data-find="${esc(`${c.ref} ${c.name} ${c.number} ${c.category}`.toLowerCase())}">${icon('cert', red ? 'red' : st === 'soon' ? 'c-amber' : 'c-certs')}<span>${esc(c.name)}<br><span class="small ${red ? 'red' : 'muted'}">${esc(sub)}</span></span>${icon('chevron', 'chev')}</button>`;
}

function certsView() {
  const d = data();
  const today = store.today();
  const notice = +d.settings.certNotice || 30;
  let h = topbar('', d.certificates.length ? '<button type="button" class="text-btn" data-act="certShare">Share list</button>' : '') + viewTitle('certs');
  const importRow = `<label class="srow">${icon('upload', 'c-certs')}<span>${d.certificates.length ? 'Update from Excel' : 'Import the certificate list (Excel)'}<br><span class="muted small">Your company's certificate status sheet, e.g. AD-04</span></span>${icon('chevron', 'chev')}<input type="file" accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" data-act="importCerts" hidden></label>`;
  if (!d.certificates.length) {
    return h + empty('cert', 'No certificates yet', 'Import your certificate list from Excel, or tap + to add one.') + `<div class="card">${importRow}</div>`;
  }
  const list = d.certificates; // in the order of the Excel list
  const attention = list.filter((c) => ['expired', 'overdue', 'due', 'soon'].includes(certStatus(c, today, notice)))
    .sort((a, b) => (nextDue(a, today)?.date || '').localeCompare(nextDue(b, today)?.date || ''));
  const noDate = list.filter((c) => certStatus(c, today, notice) === 'none').length;
  h += `<p class="hint">${plural(list.length, 'certificate')}${noDate ? ` · ${noDate} with no date yet: tap one to fill in its dates` : ''}</p>`;
  h += `<input type="search" class="in-field cert-find" placeholder="Find a certificate" data-nocaps="1">`;
  h += `<div class="cert-groups">`;
  if (attention.length) h += `<h2 class="section">Needs attention</h2><div class="card">${attention.map((c) => certLine(c, today, notice)).join('')}</div>`;
  const cats = [];
  for (const c of list) { const k = c.category || 'Other'; let g = cats.find((x) => x.k === k); if (!g) cats.push(g = { k, list: [] }); g.list.push(c); }
  S.certOpen = S.certOpen || new Set();
  for (const g of cats) {
    const open = S.certOpen.has(g.k);
    h += `<div class="cert-cat"><button type="button" class="section cert-head" data-act="certCat" data-cat="${esc(g.k)}">${icon(open ? 'chevronDown' : 'chevron', 'c-muted')}<span>${esc(g.k)}</span><span class="count">${g.list.length}</span></button>
      <div class="card" ${open ? '' : 'data-closed="1" hidden'}>${g.list.map((c) => certLine(c, today, notice)).join('')}</div></div>`;
  }
  h += `</div><div class="card">${importRow}
    <button type="button" class="srow" data-act="certNotice">${icon('bell', 'c-muted')}<span>To-do starts before the date<br><span class="muted small">${plural(notice, 'day')} before</span></span>${icon('chevron', 'chev')}</button></div>
    <p class="hint">Each certificate with an expiry or survey date puts a to-do on your list (“Renew …”), starting ${plural(notice, 'day')} before, with the date as its deadline. Updating from Excel never wipes dates you filled in here.</p>`;
  return h;
}

function openCert(id) {
  const old = id ? store.cert(id) : null;
  const c = old ? { ...old } : { name: '', number: '', term: '', category: '', issued: null, expiry: null, survey: null, remarks: '', office: '' };
  const val = (k) => esc(c[k] || '');
  const html = () => `<div class="sheet-bar"><button type="button" class="text-btn" data-x="cancel">Cancel</button><span class="sheet-title">${old ? 'Certificate' : 'New Certificate'}</span><button type="button" class="text-btn strong" data-x="save">Save</button></div>
    <textarea class="in-field ce-name" rows="2" placeholder="Certificate, e.g. Cargo Ship Safety Equipment">${val('name')}</textarea>
    <div class="card lcard">
      <label class="lf"><span class="lf-label">Certificate no.</span><input class="ce-number" value="${val('number')}" data-nocaps="1"></label>
      <label class="lf"><span class="lf-label">Issued</span><input type="date" class="ce-issued" value="${val('issued')}"></label>
      <label class="lf"><span class="lf-label">Expires</span><input type="date" class="ce-expiry" value="${val('expiry')}"></label>
      <label class="lf"><span class="lf-label">Survey / endorsement due</span><input type="date" class="ce-survey" value="${val('survey')}"></label>
      <label class="lf"><span class="lf-label">Term</span><input class="ce-term" value="${val('term')}" placeholder="e.g. 5-yr, 1-yr, Permanent" data-nocaps="1"></label>
      <label class="lf"><span class="lf-label">Category</span><input class="ce-category" value="${val('category')}" placeholder="e.g. SOLAS"></label>
    </div>
    <p class="hint ce-hint"></p>
    <textarea class="in-field ce-remarks" rows="2" placeholder="Remarks">${val('remarks')}</textarea>
    ${c.office ? `<p class="hint"><b>Office remarks:</b> ${esc(c.office)}</p>` : ''}
    ${old ? `<div class="card"><button type="button" class="srow danger" data-x="del">${icon('trash')}<span>Delete certificate</span></button></div>` : ''}`;
  const read = (el) => { for (const k of ['name', 'number', 'issued', 'expiry', 'survey', 'term', 'category', 'remarks']) c[k] = el.querySelector(`.ce-${k}`).value.trim() || (['issued', 'expiry', 'survey'].includes(k) ? null : ''); };
  openSheet({
    cls: 'editor',
    html: html(),
    mount: (el, sh) => {
      const hint = () => {
        read(el);
        const guess = expiryFromTerm(c.issued, c.term);
        el.querySelector('.ce-hint').innerHTML = guess && guess !== c.expiry ? `From the term, it would expire on ${esc(D.parse(guess).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }))}. <button type="button" class="text-btn" data-x="useExp" data-d="${guess}">Use this</button>` : '';
      };
      hint();
      el.addEventListener('change', (ev) => { if (ev.target.matches('.ce-issued, .ce-term, .ce-expiry')) hint(); });
      el.addEventListener('click', (ev) => {
        const b = ev.target.closest('[data-x]');
        if (!b) return;
        if (b.dataset.x === 'cancel') return sh.close();
        if (b.dataset.x === 'useExp') { el.querySelector('.ce-expiry').value = b.dataset.d; return hint(); }
        if (b.dataset.x === 'del') return confirmSheet('Delete this certificate? Its open to-dos go too.', 'Delete', () => { sh.close(); store.deleteCert(id); toast('Certificate deleted'); });
        read(el);
        if (!c.name) return toast('Write the certificate name');
        sh.close();
        const patch = { name: store.caps(c.name), number: c.number, issued: c.issued, expiry: c.expiry, survey: c.survey, term: c.term, category: c.category, remarks: c.remarks };
        if (old) store.updateCert(id, patch); else store.addCert(patch);
        toast(old ? 'Certificate saved' : 'Certificate added');
      });
    },
  });
}

function openCertNotice() {
  const cur = +data().settings.certNotice || 30;
  const opts = [14, 30, 60, 90];
  openSheet({
    html: `<div class="sheet-bar"><span class="sheet-title left">Start the to-do</span><button type="button" class="text-btn" data-x="1">Done</button></div>
      <div class="card">${opts.map((n) => `<button type="button" class="srow" data-n="${n}">${icon(n === cur ? 'check' : 'clock', n === cur ? 'c-certs' : 'c-muted')}<span>${plural(n, 'day')} before</span></button>`).join('')}</div>`,
    mount: (el, sh) => el.addEventListener('click', (ev) => {
      const b = ev.target.closest('[data-n]');
      if (!b) return sh.close();
      store.setSetting('certNotice', +b.dataset.n);
      store.syncAllCerts();
      sh.close();
      toast(`To-dos start ${plural(+b.dataset.n, 'day')} before`);
    }),
  });
}

async function importCertsFile(file) {
  let sheets;
  try {
    const buf = await file.arrayBuffer();
    if (!isXlsx(buf)) throw new Error(/\.xls$/i.test(file.name) ? 'old excel' : 'not xlsx');
    sheets = await readXlsxSheets(buf);
  } catch (err) {
    return toast(/old excel/.test(err.message) ? 'Save it from Excel as .xlsx first' : 'Could not read that file');
  }
  const { certs, other } = readCerts(sheets);
  if (!certs.length) return toast('No certificates found in that file');
  const r = store.importCerts(certs, { dryRun: true });
  const dated = certs.filter((c) => c.expiry || c.survey).length;
  openSheet({
    html: `<div class="sheet-bar"><span class="sheet-title left">Import Certificates</span><button type="button" class="text-btn" data-x="1">Cancel</button></div>
      <p class="hint">${esc(file.name)} · ${plural(certs.length, 'certificate')}${other ? ` · ${other} for other ship types left out` : ''}${dated < certs.length ? `<br>${dated} have dates in the file; fill in the rest on the phone.` : ''}</p>
      <div class="card imp-prev">${certs.slice(0, 5).map((c) => `<div class="srow"><span><b>${esc(c.name)}</b><br><span class="muted">${esc([c.category, termLabel(c.term), c.expiry && `expires ${c.expiry}`].filter(Boolean).join(' · '))}</span></span></div>`).join('')}</div>
      <p class="hint">${[r.added && `${r.added} new`, r.updated && `${r.updated} updated`, r.unchanged && `${r.unchanged} already up to date`].filter(Boolean).join(' · ') || 'Nothing to import'}${r.gone ? `<br>${plural(r.gone, 'certificate')} from your last list ${r.gone === 1 ? 'is' : 'are'} not in this one and will be taken off.` : ''}</p>
      <button type="button" class="imp-go" data-imp="1" ${r.added + r.updated + r.gone ? '' : 'disabled'}>Import ${plural(r.added + r.updated, 'certificate')}</button>`,
    mount: (el, sh) => el.addEventListener('click', (ev) => {
      if (ev.target.closest('[data-x]')) return sh.close();
      if (!ev.target.closest('[data-imp]')) return;
      const res = store.importCerts(certs, { drop: true });
      sh.close();
      toast([res.added && `${res.added} certificates added`, res.updated && `${res.updated} updated`, res.gone && `${res.gone} taken off`].filter(Boolean).join(', ') || 'Nothing new');
      go('certs');
    }),
  });
}

function certListText() {
  const today = store.today();
  const notice = +data().settings.certNotice || 30;
  const day = (s) => (s ? D.parse(s).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }) : '');
  const list = data().certificates.filter((c) => ['expired', 'overdue', 'due', 'soon'].includes(certStatus(c, today, notice)))
    .sort((a, b) => (nextDue(a, today)?.date || '').localeCompare(nextDue(b, today)?.date || ''));
  const lines = list.map((c) => { const n = nextDue(c, today); return `- ${c.name}${c.number ? ` (${c.number})` : ''}: ${certStatus(c, today, notice) === 'expired' ? 'EXPIRED' : n.kind === 'survey' ? 'survey / endorsement due' : 'expires'} ${day(n.date)}`; });
  return `Certificates due within 90 days (${day(today)}):\n${lines.join('\n') || 'None'}`;
}

// ---- ShipPalm import ----

async function importJobsFile(file) {
  let rows;
  let excel = false;
  try {
    const buf = await file.arrayBuffer();
    if (isXlsx(buf)) { rows = await readXlsx(buf); excel = true; }
    else if (/\.xls$/i.test(file.name)) throw new Error('old excel');
    else rows = parseCSV(new TextDecoder().decode(buf));
  } catch (err) {
    return toast(/old excel/.test(err.message) ? 'Save it from Excel as .xlsx or CSV first' : 'Could not read that file');
  }
  if (rows.length < 2) return toast('That file has no jobs in it');
  const h = findHeader(rows);
  const header = rows[h];
  const body = rows.slice(h + 1);
  const map = guessColumns(header);
  const PROJECT = 'ShipPalm Jobs';
  const existing = data().projects.find((p) => !p.trashed && p.status === 'open' && p.title === PROJECT);
  let dest = existing ? { projectId: existing.id } : { newProject: true };
  let dayFirst = true;
  let within = 0; // days; 0 = all
  const WITHIN = [[0, 'All'], [31, '1 month'], [92, '3 months'], [366, '1 year']];
  const today = D.todayStr();
  const jobsNow = () => {
    let jobs = buildJobs(body, map, { dayFirst });
    if (within) jobs = jobs.filter((j) => !j.deadline || D.diffDays(today, j.deadline) <= within);
    return jobs;
  };
  const destLabel = () => {
    if (dest.newProject) return `${PROJECT} (new project)`;
    if (dest.projectId) return store.project(dest.projectId)?.title || 'Project';
    if (dest.areaId) return store.area(dest.areaId)?.title || 'Area';
    return 'Inbox';
  };
  const colSelect = (f) => `<label class="imp-col"><span>${esc(f.label)}</span><select data-field="${f.key}">
      <option value="-1">— none —</option>${header.map((c, i) => `<option value="${i}" ${map[f.key] === i ? 'selected' : ''}>${esc(c || `Column ${i + 1}`)}</option>`).join('')}</select></label>`;
  const html = () => {
    const jobs = jobsNow();
    const finished = map.status >= 0 ? body.filter((r) => isClosed(r[map.status])).length : 0;
    const r = store.importJobs(jobs, {}, { dryRun: true });
    const bad = jobs.filter((j) => j.badDate).length;
    const noRepeat = jobs.filter((j) => !j.repeat).length;
    const seg = (on, attr, v, l) => `<button type="button" class="${on ? 'on' : ''}" ${attr}="${v}">${l}</button>`;
    return `<div class="sheet-bar"><span class="sheet-title left">Import Jobs</span><button type="button" class="text-btn" data-x="1">Cancel</button></div>
      <p class="hint">${esc(file.name)} · ${plural(jobs.length, 'job')}${finished > 0 ? ` · ${finished} finished left out` : ''}</p>
      <h2 class="section">Columns</h2>
      <div class="card imp-cols">${FIELDS.filter((f) => !f.hidden).map(colSelect).join('')}</div>
      ${excel ? '' : `<h2 class="section">Dates like 03/04</h2>
      <div class="segmented small">${seg(dayFirst, 'data-df', 1, '3 April')}${seg(!dayFirst, 'data-df', 0, '4 March')}</div>`}
      <h2 class="section">Jobs due within</h2>
      <div class="segmented small">${WITHIN.map(([v, l]) => seg(within === v, 'data-within', v, l)).join('')}</div>
      <h2 class="section">Add to</h2>
      <div class="card"><button type="button" class="srow" data-dest="1">${icon('list', 'c-muted')}<span>${esc(destLabel())}</span>${icon('chevron', 'chev')}</button></div>
      <h2 class="section">Preview</h2>
      <div class="card imp-prev">${jobs.slice(0, 5).map((j) => `<div class="srow"><span><b>${esc(j.title)}</b><br><span class="muted">${j.deadline ? `Due ${esc(D.shortDate(j.deadline, today))}` : 'No due date'}${j.repeat ? ` · ${esc(D.repeatLabel(j.repeat))}` : ''}</span>${j.notes ? `<br><span class="muted imp-notes">${esc(j.notes).replace(/\n/g, '<br>')}</span>` : ''}</span></div>`).join('') || '<div class="srow muted">No jobs found. Check the columns above.</div>'}</div>
      <p class="hint">${[r.added && `${r.added} new`, r.updated && `${r.updated} updated`, r.unchanged && `${r.unchanged} already up to date`, r.done && `${r.done} already closed here`].filter(Boolean).join(' · ') || 'Nothing to import'}${noRepeat ? `<br>${noRepeat} by running hours: these won't repeat by date.` : ''}${bad ? `<br>${bad} with a due date that couldn't be read.` : ''}</p>
      <button type="button" class="imp-go" data-imp="1" ${r.added + r.updated ? '' : 'disabled'}>Import ${plural(r.added + r.updated, 'job')}</button>`;
  };
  openSheet({
    html: html(),
    mount: (el, sh) => {
      el.addEventListener('change', (e) => {
        const sel = e.target.closest('[data-field]');
        if (!sel) return;
        map[sel.dataset.field] = +sel.value;
        sh.refresh(html());
      });
      el.addEventListener('click', (e) => {
        if (e.target.closest('[data-x]')) return sh.close();
        const df = e.target.closest('[data-df]');
        if (df) { dayFirst = df.dataset.df === '1'; return sh.refresh(html()); }
        const w = e.target.closest('[data-within]');
        if (w) { within = +w.dataset.within; return sh.refresh(html()); }
        if (e.target.closest('[data-dest]')) {
          return pickList({ projectId: dest.projectId, areaId: dest.areaId }, (d) => { dest = d; sh.refresh(html()); }, { title: 'Add Jobs To' });
        }
        if (e.target.closest('[data-imp]')) {
          let target = dest;
          if (dest.newProject) target = { projectId: store.addProject({ title: PROJECT }).id };
          const r = store.importJobs(jobsNow(), target);
          sh.close();
          toast([r.added && `${r.added} jobs added`, r.updated && `${r.updated} updated`].filter(Boolean).join(', ') || 'Nothing new to import');
          if (target.projectId) go(`project/${target.projectId}`);
          else if (target.areaId) go(`area/${target.areaId}`);
          else go('inbox');
        }
      });
    },
  });
}

// ---------- two phones ----------

function openSync(note = '') {
  const st = data().settings;
  openSheet({
    cls: 'editor',
    html: `<div class="sheet-bar"><span></span><span class="sheet-title">Sync</span><button type="button" class="text-btn strong" data-x="close">Done</button></div>
      ${note ? `<div class="card sync-note">${note}</div>` : ''}
      <div class="card lcard"><label class="lf"><span class="lf-label">This phone</span><input type="text" class="sy-name" value="${esc(st.phoneName || '')}" placeholder="e.g. My phone, Ship's phone" autocomplete="off"></label></div>
      <div class="card">
        <button type="button" class="srow" data-x="send">${icon('share', 'c-portlog')}<span><b>1. Send to the other phone</b><br><span class="muted small">Choose Quick Share (or WhatsApp, email…)</span></span></button>
        <label class="srow">${icon('download', 'c-portlog')}<span><b>2. Receive from the other phone</b><br><span class="muted small">Choose the sync file it sent (in Downloads)</span></span><input type="file" accept=".json,application/json" class="sy-file" hidden></label>
      </div>
      <label class="sy-ph"><input type="checkbox" class="sy-photos" ${st.syncPhotos === false ? '' : 'checked'}> <span>Send photos too (makes the file bigger)</span></label>
      <p class="hint">Both phones keep everything: what is new on either phone goes onto the other, where the same thing was changed on both the newer change is kept, and what was deleted on one is deleted on the other. To make both the same: send from one phone and receive it on the other, then send back the other way.${st.lastSync ? `<br>Last synced ${esc(new Date(st.lastSync).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }))}.` : ''}</p>`,
    mount: (el, sh) => {
      const nameIn = el.querySelector('.sy-name');
      nameIn.addEventListener('change', () => store.setSetting('phoneName', nameIn.value.trim()));
      el.querySelector('.sy-photos').addEventListener('change', (ev) => store.setSetting('syncPhotos', ev.target.checked));
      el.querySelector('.sy-file').addEventListener('change', async (ev) => {
        const f = ev.target.files[0];
        ev.target.value = '';
        if (!f) return;
        sh.close();
        await receiveSync(f);
      });
      el.addEventListener('click', async (ev) => {
        const b = ev.target.closest('[data-x]');
        if (!b) return;
        if (b.dataset.x === 'close') return sh.close();
        if (b.dataset.x === 'send') {
          store.setSetting('phoneName', nameIn.value.trim());
          await sendSync(el.querySelector('.sy-photos').checked);
        }
      });
    },
  });
}

async function sendSync(withPhotos) {
  const st = data().settings;
  const name = st.phoneName || 'the other phone';
  toast(withPhotos ? 'Making the sync file with photos…' : 'Making the sync file…');
  const photos = withPhotos ? await exportPhotos([...new Set(store.photoIds())]).catch(() => ({})) : {};
  const file = { kind: 'todo2026-sync', version: 1, at: Date.now(), from: name, data: store.syncData(), photos };
  const stamp = nowStamp().replace(/[-:]/g, '').replace('T', '-');
  const slug = (st.phoneName || 'phone').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'phone';
  await shareFile(JSON.stringify(file), `todo2026-sync-from-${slug}-${stamp}.json`, 'application/json');
}

async function receiveSync(file) {
  let obj;
  try { obj = JSON.parse(await file.text()); } catch { return toast('That is not a sync file'); }
  let remote;
  let from = 'the other phone';
  if (obj?.kind === 'todo2026-sync' && obj.data) { remote = obj.data; from = obj.from || from; }
  else if (obj && Array.isArray(obj.tasks)) remote = obj; // a full backup merges too
  else return toast(obj?.parts ? 'That is a backup of some parts: use Restore for it' : 'That is not a sync file');
  const photos = obj.photos || {};
  const missing = {};
  for (const [id, p] of Object.entries(photos)) if (!(await getPhoto(id).catch(() => null))) missing[id] = p;
  if (Object.keys(missing).length) await importPhotos(missing).catch(() => toast('Some photos could not be added'));
  const r = store.syncFrom(remote);
  applyTheme();
  const what = [r.added && `${r.added} new`, r.changed && `${r.changed} changed`, r.removed && `${r.removed} deleted`].filter(Boolean).join(', ') || 'nothing new';
  openSync(`<div class="srow"><span><b>Synced with ${esc(from)}:</b> ${what}${Object.keys(missing).length ? ` · ${plural(Object.keys(missing).length, 'photo')} added` : ''}.<br><span class="muted small">Now tap <b>Send to the other phone</b> and receive it there, so it gets this phone’s changes too.</span></span></div>`);
}

async function importBackup(file) {
  try {
    const obj = JSON.parse(await file.text());
    const partial = obj && Array.isArray(obj.parts) && obj.parts.some((p) => BACKUP_PARTS[p]);
    if (!obj || (!partial && !Array.isArray(obj.tasks))) throw new Error('not a backup');
    const { photos, ...rest } = obj;
    if (partial) {
      const names = obj.parts.filter((p) => BACKUP_PARTS[p]).map((p) => BACKUP_PARTS[p].label);
      confirmSheet(`Replace ${names.join(', ')} on this phone with the ones in this file? Everything else stays as it is.`, 'Restore', async () => {
        if (photos) await importPhotos(photos).catch(() => toast('Some photos could not be restored'));
        store.restoreParts(rest);
        toast('Restored');
      });
      return;
    }
    confirmSheet(`Replace everything on this phone with this backup (${obj.tasks.length} to-dos${photos && Object.keys(photos).length ? `, ${plural(Object.keys(photos).length, 'photo')}` : ''})?`, 'Restore Backup', async () => {
      if (photos) await importPhotos(photos).catch(() => toast('Some photos could not be restored'));
      store.replaceAll(rest);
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
  nightToggle: () => {
    const s = data().settings;
    if (s.theme === 'night') store.setSetting('theme', s.themeBeforeNight || 'system');
    else { store.setSetting('themeBeforeNight', s.theme || 'system'); store.setSetting('theme', 'night'); }
    applyTheme();
  },
  backupLater: () => store.setSetting('backupSnoozed', store.today()),
  installApp: async () => { if (!installPrompt) return; installPrompt.prompt(); await installPrompt.userChoice.catch(() => {}); installPrompt = null; render(); },
  theme: (b) => { store.setSetting('theme', b.dataset.v); applyTheme(); },
  export: () => exportBackup(),
  syncOpen: () => openSync(),
  calendarAll: () => sendToCalendar(data().tasks),
  tplOpen: (b) => templateMenu(b.dataset.id),
  logOpen: (b) => openLog(b.dataset.id),
  logView: (b) => go(`portlog/${b.dataset.id}`),
  sofAdd: (b) => openSOFAdd(b.dataset.log),
  workStart: () => { if (!store.openWork()) { store.addWork({ start: nowStamp(), end: null }); toast('Work started'); } },
  workStop: () => {
    const w = store.openWork();
    if (!w) return;
    let end = nowStamp();
    if (end <= w.start) end = w.start;
    store.updateWork(w.id, { end });
    toast(`Work stopped · ${hm(dayReport([{ start: w.start, end }], w.start.slice(0, 10)).worked + (end.slice(0, 10) > w.start.slice(0, 10) ? dayReport([{ start: w.start, end }], end.slice(0, 10)).worked : 0))}`);
  },
  workEdit: (b) => openWork(b.dataset.id),
  workAdd: (b) => openWork(null, b.dataset.day),
  restExport: () => shareFile(restCSV(), `rest-hours-${store.today()}.csv`, 'text/csv'),
  drillAdd: () => openDrill(D.isDate(S.route.id) ? S.route.id : store.today()),
  permitOpen: (b) => openPermit(b.dataset.id),
  certOpen: (b) => openCert(b.dataset.id),
  certNotice: () => openCertNotice(),
  certShare: async () => {
    const text = certListText();
    if (BRIDGE?.shareText) return BRIDGE.shareText(text);
    try { if (navigator.share) { await navigator.share({ text }); return; } } catch (err) { if (err.name === 'AbortError') return; }
    try { await navigator.clipboard.writeText(text); toast('List copied. Paste it anywhere.'); } catch { shareFile(text, `certificates-${store.today()}.txt`, 'text/plain'); }
  },
  certCat: (b) => {
    const k = b.dataset.cat;
    if (S.certOpen.has(k)) S.certOpen.delete(k); else S.certOpen.add(k);
    const card = b.nextElementSibling;
    card.hidden = !S.certOpen.has(k);
    b.querySelector('svg').outerHTML = icon(S.certOpen.has(k) ? 'chevronDown' : 'chevron', 'c-muted');
  },
  permitStart: () => openPermitStart(),
  wdWeek: (b) => { S.wdDay = D.addDays(wdWeek().start, Number(b.dataset.n)); render(); },
  wdLine: (b) => store.toggleWorkLine(b.dataset.day, b.dataset.key),
  wdAdd: (b) => openWorkJob(null, b.dataset.day),
  wdJob: (b) => openWorkJob(b.dataset.id),
  wdDaily: () => openWorkDaily(),
  wdFormat: () => openWorkFormat(),
  wdMake: () => makeWorkDoneReport().catch((e) => { console.error(e); toast('Could not make the report'); }),
  permitExport: () => shareFile(permitsCSV(), `permits-${store.today()}.csv`, 'text/csv'),
  restWho: (b) => { S.restWho = b.dataset.who; render(); },
  restOf: (b) => { S.restWho = b.dataset.id; go('rest'); },
  slot: (b) => {
    const who = restWho();
    const { marks } = store.crewDay(who, b.dataset.day);
    const slots = store.crewDay(who, b.dataset.day, true).slots;
    const i = Number(b.dataset.i);
    if (marks[i]) { toast(marks[i] === 'D' ? 'This half hour is a drill. Change it under Work periods added.' : 'A permit was signed then. Change it in Permits.'); return; }
    slots[i] = !slots[i];
    store.setCrewDay(who, b.dataset.day, slots);
  },
  slotReset: (b) => confirmSheet('Go back to the usual hours (and stations from the Statement of Facts) for this day? Your changes to it are lost.', 'Reset', () => store.resetCrewDay(restWho(), b.dataset.day)),
  routineSlot: (b) => {
    const c = store.crew(b.dataset.id);
    const slots = routineBits(c[b.dataset.kind]);
    const i = Number(b.dataset.i);
    slots[i] = !slots[i];
    store.setRoutine(c.id, b.dataset.kind, slots);
  },
  sofEdit: (b) => openSOFEdit(b.dataset.log, b.dataset.id),
  docOpen: (b) => openDoc(b.dataset.log, b.dataset.id || null),
  cargoDocs: (b) => openCargoDocs(b.dataset.log),
  docList: async (b) => {
    const text = docListText(store.logEntry(b.dataset.log));
    if (BRIDGE?.shareText) return BRIDGE.shareText(text);
    try { if (navigator.share) { await navigator.share({ text }); return; } } catch (err) { if (err.name === 'AbortError') return; }
    try { await navigator.clipboard.writeText(text); toast('List copied. Paste it anywhere.'); } catch { shareFile(text, `documents-${store.today()}.txt`, 'text/plain'); }
  },
  lopYear: (b) => { S.lopYear = b.dataset.y || null; render(); },
  lopExport: () => {
    const r = lopReport(data().portLog);
    const rows = [['Date', 'Port', 'Subject', 'Notes'], ...r.lops.map((l) => [l.date, l.port, l.subject, l.notes])];
    const cell = (v) => (/[",\n\r]/.test(String(v ?? '')) ? `"${String(v).replace(/"/g, '""')}"` : String(v ?? ''));
    shareFile('\ufeff' + rows.map((x) => x.map(cell).join(',')).join('\r\n') + '\r\n', `letters-of-protest-${store.today()}.csv`, 'text/csv');
  },
  briefingShare: async () => {
    const text = briefingText();
    try {
      if (navigator.share) { await navigator.share({ text }); return; }
    } catch (e) { if (e.name === 'AbortError') return; }
    try { await navigator.clipboard.writeText(text); toast('Briefing copied. Paste it anywhere.'); } catch { shareFile(text, `briefing-${store.today()}.txt`, 'text/plain'); }
  },
  briefingAuto: () => store.setSetting('briefingOnOpen', !data().settings.briefingOnOpen),
  photoLog: (b) => {
    const lid = b.dataset.log;
    const pid = b.dataset.photo;
    viewPhoto(pid, () => { store.updateLog(lid, { photos: (store.logEntry(lid)?.photos || []).filter((x) => x !== pid) }); dropPhoto(pid); });
  },
  pcTodo: (b) => openEditor(b.dataset.id),
  logExport: () => {
    const log = sortedLog(data().portLog);
    if (!log.length) return toast('The Port Log is empty');
    shareFile(logCSV(log), `port-log-${store.today()}.csv`, 'text/csv');
  },
  capsAdd: () => {
    const w = main.querySelector('.caps-in').value.trim();
    const m = main.querySelector('.caps-mean').value.trim();
    if (!w) return;
    store.setCapsWords([...data().settings.capsWords, w], m ? { [w]: m } : {});
    toast(`“${w}” will always be written like this`);
  },
  capsRemove: (b) => {
    const words = data().settings.capsWords.slice();
    words.splice(+b.dataset.i, 1);
    store.setCapsWords(words);
  },
  allowNotifications: () => askForNotifications(),
  selectStart: () => { S.sel = new Set(); render(); },
  selectDone: () => endSelect(),
  bulkWhen: () => pickWhen({ when: null }, (when, evening) => {
    const ts = selectedTasks();
    store.batch(() => ts.forEach((t) => store.updateTask(t.id, { when, evening })));
    endSelect();
    toast(`${ts.length} rescheduled`);
  }),
  bulkMove: () => pickList({}, (dest) => {
    const ts = selectedTasks();
    store.batch(() => ts.forEach((t) => store.updateTask(t.id, dest)));
    endSelect();
    toast(`${ts.length} moved`);
  }),
  bulkTags: () => pickTags([], null, {
    title: 'Add Tags',
    onDone: (tags) => {
      if (!tags.length) return;
      const ts = selectedTasks();
      store.batch(() => ts.forEach((t) => store.updateTask(t.id, { tags: [...t.tags, ...tags] })));
      endSelect();
      toast(`Tagged ${ts.length}`);
    },
  }),
  bulkDone: () => {
    const ts = selectedTasks();
    store.batch(() => ts.forEach((t) => { if (t.status === 'open') { store.setStatus(t.id, 'done'); S.keep.add(t.id); } }));
    endSelect();
    toast(`${ts.length} completed`, () => store.batch(() => ts.forEach((t) => store.setStatus(t.id, 'open'))));
  },
  bulkTrash: () => bulkTrash(),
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
  if (S.sel) {
    // In Select mode a tap on a to-do selects it; the bar's buttons and Done still work.
    const row = e.target.closest('[data-task]');
    if (row) {
      const id = row.dataset.task;
      if (S.sel.has(id)) S.sel.delete(id); else S.sel.add(id);
      render();
      return;
    }
    const b = e.target.closest('[data-act]');
    if (b && !b.disabled && actions[b.dataset.act]) actions[b.dataset.act](b, e);
    return;
  }
  const a = e.target.closest('[data-check],[data-task],[data-go],[data-act]');
  if (!a || a.tagName === 'INPUT') return;
  if (a.dataset.check) {
    const t = store.task(a.dataset.check);
    if (t) setTaskStatus(t.id, t.status === 'open' ? 'done' : 'open');
  } else if (a.dataset.task) openEditor(a.dataset.task);
  else if (a.dataset.go !== undefined) go(a.dataset.go);
  else if (actions[a.dataset.act]) actions[a.dataset.act](a, e);
});

// Always-capitalised words, fixed in any text box as you type: a word is fixed once
// you type a space or punctuation after it, and the last word when you leave the box.
// This runs before the box's own handlers, so they save the fixed text.
const typed = (el) => el && (el.tagName === 'TEXTAREA' || (el.tagName === 'INPUT' && el.type === 'text')) && !el.dataset.nocaps;

function fixField(el, live) {
  const words = data().settings.capsWords;
  const before = el.value;
  const after = fixCaps(before, words, { live });
  if (after === before) return false;
  // Same length, since only letter case changes, so the cursor can stay where it was.
  const { selectionStart: s, selectionEnd: e } = el;
  el.value = after;
  if (document.activeElement === el && after.length === before.length) el.setSelectionRange(s, e);
  return true;
}

document.addEventListener('input', (e) => { if (typed(e.target)) fixField(e.target, true); }, true);
main.addEventListener('input', (e) => {
  if (!e.target.matches('.cert-find')) return;
  const q = e.target.value.trim().toLowerCase();
  for (const cat of main.querySelectorAll('.cert-cat')) {
    let n = 0;
    for (const r of cat.querySelectorAll('.cert-row')) { const hit = !q || r.dataset.find.includes(q); r.hidden = !hit; if (hit) n++; }
    cat.hidden = !!q && !n;
    const card = cat.querySelector('.card');
    card.hidden = q ? !n : !!card.dataset.closed && !S.certOpen.has(cat.querySelector('[data-cat]').dataset.cat);
  }
  const att = main.querySelector('.cert-groups > .card');
  if (att) { att.hidden = !!q; att.previousElementSibling.hidden = !!q; }
});
document.addEventListener('focusout', (e) => {
  if (typed(e.target) && fixField(e.target, false)) e.target.dispatchEvent(new Event('input', { bubbles: true }));
}, true);
document.addEventListener('keydown', (e) => {
  // Enter often saves straight away, so fix the last word first.
  if (e.key === 'Enter' && typed(e.target) && fixField(e.target, false)) e.target.dispatchEvent(new Event('input', { bubbles: true }));
}, true);

main.addEventListener('change', (e) => {
  if (e.target.matches('.crew-name')) store.updateCrew(e.target.dataset.id, { name: e.target.value });
  if (e.target.matches('.pc-auto')) {
    store.setSetting('portChecklists', e.target.checked);
    store.data.portLog.forEach((x) => store.syncPortCall(x.id));
    toast(e.target.checked ? 'Port calls add their checklists again' : 'Port calls no longer add checklists');
  }
  if (e.target.matches('.crew-moor')) store.updateCrew(e.target.dataset.id, { mooring: e.target.checked });
  if (e.target.matches('.crew-st')) store.updateCrew(e.target.dataset.id, { stations: e.target.checked });
  if (e.target.dataset.act === 'importCerts' && e.target.files[0]) {
    importCertsFile(e.target.files[0]);
    e.target.value = '';
  }
  if (e.target.dataset.act === 'importJobs' && e.target.files[0]) {
    importJobsFile(e.target.files[0]);
    e.target.value = '';
  }
  if (e.target.dataset.act === 'import' && e.target.files[0]) {
    importBackup(e.target.files[0]);
    e.target.value = '';
  }
});

fab.addEventListener('click', () => {
  if (S.route.view === 'checklists') editTemplate();
  else if (S.route.view === 'portlog') openLog(null);
  else if (S.route.view === 'permits') openPermit(null);
  else if (S.route.view === 'certs') openCert(null);
  else if (S.route.view === 'workdone') openWorkJob(null, wdDefaultDay());
  else if (S.route.view === 'rest') openWork(null, D.isDate(S.route.id) ? S.route.id : store.today());
  else newTask(defaultsForRoute());
});

setupGestures(main, {
  enabled: () => !S.sel && !stack.length,
  onSwipe: (action, id) => {
    const t = store.task(id);
    if (!t) return;
    if (action === 'complete') setTaskStatus(id, t.status === 'open' ? 'done' : 'open');
    else if (action === 'when') pickWhen(t, (when, evening) => { store.updateTask(id, { when, evening }); toast(`Moved to ${when ? D.whenLabel(when, store.today()) : 'no date'}`); });
    else if (action === 'trash') { store.trashTask(id); toast('Moved to Trash', () => store.restoreTask(id)); }
  },
  onDrop: ({ kind, id, prevId, nextId, patch }) => {
    if (kind === 'task') store.moveTask(id, prevId, nextId, patch);
    else store.moveProject(id, prevId, nextId, patch);
  },
});

// ---------- start ----------

applyTheme();
// The first time the app is opened each day, before noon, it starts on the briefing.
(() => {
  const today = store.today();
  if (data().settings.briefingOnOpen === false || data().settings.lastBriefing === today) return;
  if (new Date().getHours() >= 12 || S.route.view !== 'home') return;
  data().settings.lastBriefing = today;
  store.save();
  history.replaceState(null, '', '#/briefing');
  S.route = parseHash();
})();
store.syncAllCerts();
render();
navigator.storage?.persist?.().catch(() => {});

// ---------- notifications on Android ----------
// The APK sets Android alarms, so these come even with the app closed: each to-do's reminder,
// and each certificate's expiry and survey/endorsement, certNotice days (30) before, at 09:00.
let certDay = store.today();
function alertList() {
  const now = Date.now();
  const at = (day, hm) => { const [h, m] = hm.split(':').map(Number); const d = D.parse(day); d.setHours(h, m, 0, 0); return d.getTime(); };
  const out = [];
  for (const t of data().tasks) {
    if (t.status !== 'open' || t.trashed || !t.when || !t.reminder) continue;
    out.push({ at: at(t.when, t.reminder), title: t.title || 'To-do', body: t.notes.split('\n')[0] || `Reminder · ${D.timeLabel(t.reminder)}`, open: `task:${t.id}` });
  }
  const notice = +data().settings.certNotice || 30;
  const day = (s2) => D.parse(s2).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
  for (const c of data().certificates) {
    const list = [['expiry', c.expiry, 'expires'], ['survey', c.survey !== c.expiry ? c.survey : null, 'survey / endorsement due']];
    for (const [, date, what] of list) {
      if (!D.isDate(date)) continue;
      out.push({ at: at(D.addDays(date, -notice), '09:00'), title: `Certificate ${what} in ${notice} days`, body: `${c.name}${c.number ? ` (${c.number})` : ''}: ${what} ${day(date)}`, open: 'certs' });
      out.push({ at: at(date, '09:00'), title: `Certificate ${what} today`, body: `${c.name}${c.number ? ` (${c.number})` : ''}`, open: 'certs' });
    }
  }
  return out.filter((a) => a.at > now).sort((a, b) => a.at - b.at).slice(0, 400);
}
let alertsSent = '';
function pushAlerts() {
  if (!BRIDGE?.setAlerts) return;
  const json = JSON.stringify(alertList());
  if (json === alertsSent) return;
  alertsSent = json;
  BRIDGE.setAlerts(json);
}
let alertTimer = null;
store.subscribe(() => { clearTimeout(alertTimer); alertTimer = setTimeout(pushAlerts, 1500); });
setTimeout(pushAlerts, 1000);
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState !== 'visible' || store.today() === certDay) return;
  certDay = store.today();
  store.syncAllCerts();
});
window.__open = (what) => {
  if (what === 'certs') return go('certs');
  const id = String(what).replace(/^task:/, '');
  if (store.task(id)) openEditor(id);
};
{ const o = BRIDGE?.takeOpen?.(); if (o) setTimeout(() => window.__open(o), 300); }

if ('serviceWorker' in navigator && !BRIDGE) {
  navigator.serviceWorker.register('./sw.js').catch((e) => console.warn('Offline mode unavailable', e));
  // A new version has been saved on the phone: switch to it now, or, with something open,
  // the next time the app comes back to the screen.
  const hadController = !!navigator.serviceWorker.controller;
  let updatePending = false;
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (!hadController || updatePending) return;
    updatePending = true;
    if (!stack.length) location.reload();
  });
  document.addEventListener('visibilitychange', () => { if (updatePending && document.visibilityState === 'visible') location.reload(); });
}

// For testing in a browser console.
window.__todo = { store, render };

// Photos of deleted to-dos and port calls are removed a little after start-up.
setTimeout(() => { if ('indexedDB' in window) cleanUp(store.photoIds()).catch(() => {}); }, 4000);
