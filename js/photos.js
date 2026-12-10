// Photos for to-dos and port calls. They are kept in the phone's IndexedDB (localStorage
// is too small for pictures); to-dos and port calls hold only their ids.
// Each photo is shrunk to at most 1600 px (about 200-400 KB), with a small thumbnail.

const DB = 'todo2026-photos';
const STORE = 'photos';
let dbp = null;

function db() {
  if (!dbp) {
    dbp = new Promise((resolve, reject) => {
      const req = indexedDB.open(DB, 1);
      req.onupgradeneeded = () => req.result.createObjectStore(STORE);
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
  }
  return dbp;
}

async function tx(mode, fn) {
  const d = await db();
  return new Promise((resolve, reject) => {
    const t = d.transaction(STORE, mode);
    const st = t.objectStore(STORE);
    let out;
    Promise.resolve(fn(st)).then((r) => { out = r; });
    t.oncomplete = () => resolve(out);
    t.onerror = () => reject(t.error);
    t.onabort = () => reject(t.error);
  });
}

const req = (r) => new Promise((resolve, reject) => { r.onsuccess = () => resolve(r.result); r.onerror = () => reject(r.error); });

const newId = () => 'ph' + Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);

async function shrink(file, max, quality) {
  const img = await new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const i = new Image();
    i.onload = () => { URL.revokeObjectURL(url); resolve(i); };
    i.onerror = () => { URL.revokeObjectURL(url); reject(new Error('not an image')); };
    i.src = url;
  });
  const scale = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight));
  const c = document.createElement('canvas');
  c.width = Math.round(img.naturalWidth * scale);
  c.height = Math.round(img.naturalHeight * scale);
  c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
  return new Promise((resolve) => c.toBlob(resolve, 'image/jpeg', quality));
}

// Saves a picked image; returns its id.
export async function addPhoto(file) {
  const [full, thumb] = await Promise.all([shrink(file, 1600, 0.82), shrink(file, 360, 0.7)]);
  const id = newId();
  await tx('readwrite', (st) => st.put({ full, thumb, at: Date.now() }, id));
  return id;
}

export async function getPhoto(id) {
  return tx('readonly', (st) => req(st.get(id)));
}

export async function deletePhoto(id) {
  forget(id);
  return tx('readwrite', (st) => st.delete(id));
}

// Object URLs for showing photos, kept while the app is open.
const urls = new Map();
export async function photoURL(id, size = 'thumb') {
  const key = `${id}:${size}`;
  if (urls.has(key)) return urls.get(key);
  const p = await getPhoto(id);
  if (!p) return null;
  const u = URL.createObjectURL(p[size] || p.full);
  urls.set(key, u);
  return u;
}
function forget(id) {
  for (const size of ['thumb', 'full']) {
    const u = urls.get(`${id}:${size}`);
    if (u) { URL.revokeObjectURL(u); urls.delete(`${id}:${size}`); }
  }
}

// Fills every <img data-photo-src="id"> under root.
export function showPhotos(root) {
  root.querySelectorAll('img[data-photo-src]').forEach(async (img) => {
    const u = await photoURL(img.dataset.photoSrc).catch(() => null);
    if (u) img.src = u;
    else img.closest('.ph')?.classList.add('missing');
  });
}

// Removes photos nothing refers to any more (deleted to-dos and port calls).
export async function cleanUp(used) {
  const keep = new Set(used);
  const ids = await tx('readonly', (st) => req(st.getAllKeys()));
  const gone = ids.filter((id) => !keep.has(id));
  if (gone.length) await tx('readwrite', (st) => gone.forEach((id) => st.delete(id)));
  return gone.length;
}

const toDataURL = (blob) => new Promise((resolve) => { const r = new FileReader(); r.onload = () => resolve(r.result); r.readAsDataURL(blob); });
const fromDataURL = async (s) => (await fetch(s)).blob();

// For backups: { id: { full, thumb } } as data URLs.
export async function exportPhotos(ids) {
  const out = {};
  for (const id of ids) {
    const p = await getPhoto(id).catch(() => null);
    if (p) out[id] = { full: await toDataURL(p.full), thumb: await toDataURL(p.thumb || p.full) };
  }
  return out;
}

export async function importPhotos(map) {
  const entries = Object.entries(map || {});
  for (const [id, p] of entries) {
    const rec = { full: await fromDataURL(p.full), thumb: await fromDataURL(p.thumb || p.full), at: Date.now() };
    await tx('readwrite', (st) => st.put(rec, id));
    forget(id);
  }
  return entries.length;
}

// Files kept on this phone only (the work done report's format), apart from the photos.
const FDB = 'todo2026-files';
let fdbp = null;
function fdb() {
  if (!fdbp) {
    fdbp = new Promise((resolve, reject) => {
      const r = indexedDB.open(FDB, 1);
      r.onupgradeneeded = () => r.result.createObjectStore('files');
      r.onsuccess = () => resolve(r.result);
      r.onerror = () => reject(r.error);
    });
  }
  return fdbp;
}
export async function saveFile(key, value) {
  const d = await fdb();
  return new Promise((resolve, reject) => {
    const t = d.transaction('files', 'readwrite');
    if (value == null) t.objectStore('files').delete(key); else t.objectStore('files').put(value, key);
    t.oncomplete = () => resolve();
    t.onerror = () => reject(t.error);
  });
}
export async function getFile(key) {
  const d = await fdb();
  return new Promise((resolve, reject) => {
    const r = d.transaction('files').objectStore('files').get(key);
    r.onsuccess = () => resolve(r.result || null);
    r.onerror = () => reject(r.error);
  });
}
