// Touch gestures on list rows:
//   - hold, then drag: reorder (and move between headings, days, areas...)
//   - swipe right: complete            - swipe left: schedule (long swipe: delete)
//
// Draggable rows carry data-drag="task|project" and data-id. They sit inside a drop
// zone: an element with class "dz", data-kind (what it accepts), data-group (zones
// sharing a group accept each other's items) and data-patch (JSON of fields to set
// on an item dropped there).

const HOLD_MS = 380;
const MOVE_SLOP = 8;

export function setupGestures(root, { onSwipe, onDrop, enabled = () => true }) {
  let g = null; // current gesture
  let suppressClick = false;

  document.addEventListener('touchmove', (e) => {
    if (g && (g.mode === 'drag' || g.mode === 'swipe')) e.preventDefault();
  }, { passive: false });

  root.addEventListener('click', (e) => {
    if (suppressClick) { e.stopPropagation(); e.preventDefault(); suppressClick = false; }
  }, true);

  root.addEventListener('contextmenu', (e) => { if (e.target.closest('[data-drag]')) e.preventDefault(); });

  root.addEventListener('pointerdown', (e) => {
    if (!enabled() || e.button > 0 || g) return;
    const row = e.target.closest('[data-drag]');
    if (!row || e.target.closest('input,textarea,select')) return;
    const wrap = row.closest('.rw') || row;
    g = { row, wrap, id: row.dataset.id, kind: row.dataset.drag, x0: e.clientX, y0: e.clientY, x: e.clientX, y: e.clientY, mode: 'pending', pid: e.pointerId };
    g.timer = setTimeout(() => startDrag(), HOLD_MS);
  });

  window.addEventListener('pointermove', (e) => {
    if (!g || e.pointerId !== g.pid) return;
    g.x = e.clientX; g.y = e.clientY;
    const dx = g.x - g.x0;
    const dy = g.y - g.y0;
    if (g.mode === 'pending') {
      if (Math.abs(dx) > MOVE_SLOP && Math.abs(dx) > Math.abs(dy) * 1.3 && g.kind === 'task' && g.wrap.classList.contains('rw')) {
        clearTimeout(g.timer);
        g.mode = 'swipe';
        g.wrap.classList.add('swiping');
      } else if (Math.hypot(dx, dy) > MOVE_SLOP) {
        cancel(); // it's a scroll
        return;
      }
    }
    if (g.mode === 'swipe') moveSwipe(dx);
    else if (g.mode === 'drag') moveDrag();
  });

  window.addEventListener('pointerup', (e) => { if (g && e.pointerId === g.pid) finish(); });
  window.addEventListener('pointercancel', (e) => {
    if (!g || e.pointerId !== g.pid) return;
    if (g.mode === 'drag') finish(); else cancel();
  });

  function cancel() {
    if (!g) return;
    clearTimeout(g.timer);
    if (g.mode === 'swipe') resetSwipe(g);
    g = null;
  }

  // ---- swipe ----

  function moveSwipe(dx) {
    const w = g.wrap.offsetWidth;
    const x = Math.max(-w * 0.85, Math.min(w * 0.5, dx));
    g.dx = x;
    g.row.style.transform = `translateX(${x}px)`;
    const action = x > 70 ? 'complete' : x < -w * 0.55 ? 'trash' : x < -70 ? 'when' : null;
    g.wrap.dataset.swipe = action || (x > 0 ? 'right' : 'left');
    g.wrap.classList.toggle('armed', !!action);
  }

  function resetSwipe(s) {
    s.row.style.transition = 'transform .2s';
    s.row.style.transform = '';
    setTimeout(() => {
      s.row.style.transition = '';
      s.wrap.classList.remove('swiping', 'armed');
      delete s.wrap.dataset.swipe;
    }, 200);
  }

  // ---- drag ----

  function startDrag() {
    if (!g || g.mode !== 'pending') return;
    g.mode = 'drag';
    suppressClick = true;
    const r = g.wrap.getBoundingClientRect();
    g.offY = g.y - r.top;
    g.ghost = g.wrap.cloneNode(true);
    g.ghost.classList.add('drag-ghost');
    Object.assign(g.ghost.style, { width: r.width + 'px', left: r.left + 'px', top: r.top + 'px' });
    document.body.append(g.ghost);
    g.wrap.classList.add('drag-src');
    g.home = { parent: g.wrap.parentNode, next: g.wrap.nextSibling };
    document.body.classList.add('dragging');
    g.zone = g.wrap.closest('.dz');
    g.group = g.zone?.dataset.group;
    autoScroll();
  }

  function zoneAt(x, y) {
    const el = document.elementFromPoint(x, y);
    let zone = el && el.closest('.dz');
    if (!zone) {
      // over a section header just above a zone: use the zone that follows it
      const head = el && el.closest('[data-zone-for]');
      if (head) zone = document.getElementById(head.dataset.zoneFor);
    }
    if (!zone || zone.dataset.kind !== g.kind) return null;
    if (zone !== g.zone && (!g.group || zone.dataset.group !== g.group)) return null;
    return zone;
  }

  function moveDrag() {
    g.ghost.style.top = (g.y - g.offY) + 'px';
    const zone = zoneAt(g.x, g.y);
    if (!zone) return;
    const items = [...zone.children].filter((c) => c !== g.wrap && idOf(c));
    let before = null;
    for (const it of items) {
      const r = it.getBoundingClientRect();
      if (g.y < r.top + r.height / 2) { before = it; break; }
    }
    if (before) { if (before !== g.wrap.nextSibling) zone.insertBefore(g.wrap, before); }
    else if (zone.lastElementChild !== g.wrap) zone.append(g.wrap);
    g.dropZone = zone;
  }

  function autoScroll() {
    if (!g || g.mode !== 'drag') return;
    const edge = 70;
    const h = window.innerHeight;
    if (g.y < edge) window.scrollBy(0, -Math.ceil((edge - g.y) / 6));
    else if (g.y > h - edge) window.scrollBy(0, Math.ceil((g.y - (h - edge)) / 6));
    if (g.y < edge || g.y > h - edge) moveDrag();
    requestAnimationFrame(autoScroll);
  }

  const idOf = (el) => el && (el.matches('[data-drag]') ? el : el.querySelector('[data-drag]'))?.dataset.id;

  function finish() {
    const s = g;
    g = null;
    if (!s) return;
    clearTimeout(s.timer);
    if (s.mode === 'swipe') {
      suppressClick = true;
      setTimeout(() => { suppressClick = false; }, 50);
      const action = s.wrap.dataset.swipe;
      resetSwipe(s);
      if (['complete', 'when', 'trash'].includes(action)) onSwipe(action, s.id);
      return;
    }
    if (s.mode !== 'drag') return;
    setTimeout(() => { suppressClick = false; }, 50);
    s.ghost.remove();
    s.wrap.classList.remove('drag-src');
    document.body.classList.remove('dragging');
    const zone = s.wrap.closest('.dz');
    const moved = s.wrap.parentNode !== s.home.parent || s.wrap.nextSibling !== s.home.next;
    if (!zone || !moved) return;
    let prev = s.wrap.previousElementSibling;
    while (prev && !idOf(prev)) prev = prev.previousElementSibling;
    let next = s.wrap.nextElementSibling;
    while (next && !idOf(next)) next = next.nextElementSibling;
    let patch = {};
    try { patch = JSON.parse(zone.dataset.patch || '{}'); } catch { /* none */ }
    onDrop({ kind: s.kind, id: s.id, prevId: idOf(prev) || null, nextId: idOf(next) || null, patch });
  }
}
