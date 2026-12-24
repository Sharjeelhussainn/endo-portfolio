'use strict';
/* Endo Portfolio — root canal case portfolio + appointment tracker.
   All data stays on the device in IndexedDB. */

const APP_VERSION = '1.4.1';
const DEFAULT_STEPS = ['Pre-op', 'Access opening', 'Working length', 'Cleaning & shaping', 'Intracanal dressing', 'Master cone', 'Obturation', 'Post-op', 'Restoration', 'Other'];
const DIAGNOSES = ['Symptomatic irreversible pulpitis', 'Asymptomatic irreversible pulpitis', 'Reversible pulpitis', 'Pulp necrosis', 'Previously treated', 'Previously initiated therapy', 'Normal pulp', 'Symptomatic apical periodontitis', 'Asymptomatic apical periodontitis', 'Acute apical abscess', 'Chronic apical abscess', 'Condensing osteitis'];
const DEFAULT_SETTINGS = {
  key: 'settings', doctor: '', gapDays: 7, steps: DEFAULT_STEPS.slice(),
  waTemplate: 'Assalam o Alaikum {name}, this is a reminder of your root canal appointment on {date}{time}. Please confirm if you can come. - {doctor}',
  lastBackup: null, tipDismissed: false, backupDismissedAt: null, theme: 'system', onboarded: false, clinic: ''
};

/* light / dark theme */
const darkMQ = window.matchMedia ? matchMedia('(prefers-color-scheme: dark)') : null;
function applyTheme(t) {
  t = ['light', 'dark', 'system'].includes(t) ? t : 'system';
  document.documentElement.dataset.theme = t;
  try { localStorage.setItem('endo-theme', t); } catch (_) { }
  const dark = t === 'dark' || (t === 'system' && darkMQ && darkMQ.matches);
  const m = document.querySelector('meta[name=theme-color]'); if (m) m.content = dark ? '#0E192C' : '#14284B';
}
if (darkMQ) (darkMQ.addEventListener ? darkMQ.addEventListener('change', () => applyTheme(S.settings.theme)) : darkMQ.addListener(() => applyTheme(S.settings.theme)));

/* ---------- tiny helpers ---------- */
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const uid = () => (self.crypto && crypto.randomUUID) ? crypto.randomUUID() : Date.now().toString(36) + Math.random().toString(36).slice(2, 10);
const pad = n => String(n).padStart(2, '0');
const dstr = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const today = () => dstr(new Date());
const parseD = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
const addDays = (s, n) => { const d = parseD(s); d.setDate(d.getDate() + n); return dstr(d); };
const fmtDate = (s, opts = {}) => {
  if (!s) return '';
  const d = parseD(s), now = new Date();
  const o = { weekday: 'short', day: 'numeric', month: 'short' };
  if (d.getFullYear() !== now.getFullYear()) o.year = 'numeric';
  return d.toLocaleDateString('en-GB', Object.assign(o, opts));
};
const fmtLong = s => parseD(s).toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
const fmtTime = t => { if (!t) return ''; let [h, m] = t.split(':').map(Number); const ap = h >= 12 ? 'PM' : 'AM'; h = h % 12 || 12; return `${h}:${pad(m)} ${ap}`; };
const relDay = s => { const diff = Math.round((parseD(s) - parseD(today())) / 864e5); if (diff === 0) return 'Today'; if (diff === 1) return 'Tomorrow'; if (diff === -1) return 'Yesterday'; return fmtDate(s); };
const initials = n => (n || '?').trim().split(/\s+/).slice(0, 2).map(w => w[0]).join('').toUpperCase();
const isStandalone = () => window.navigator.standalone === true || matchMedia('(display-mode: standalone)').matches;

const svg = p => `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${p}</svg>`;
const I = {
  cal: svg('<rect x="3" y="4" width="18" height="18" rx="2"/><path d="M16 2v4M8 2v4M3 10h18"/>'),
  users: svg('<path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75"/>'),
  grid: svg('<rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/>'),
  chart: svg('<path d="M18 20V10M12 20V4M6 20v-6"/>'),
  gear: svg('<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06A1.65 1.65 0 0 0 4.6 15a1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06A1.65 1.65 0 0 0 9 4.6a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06A1.65 1.65 0 0 0 19.4 9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/>'),
  phone: svg('<path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72c.13.96.36 1.9.7 2.81a2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45c.91.34 1.85.57 2.81.7A2 2 0 0 1 22 16.92z"/>'),
  wa: svg('<path d="M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5z"/>'),
  plus: svg('<path d="M12 5v14M5 12h14"/>'),
  left: svg('<path d="M15 18l-6-6 6-6"/>'),
  right: svg('<path d="M9 18l6-6-6-6"/>'),
  camera: svg('<path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z"/><circle cx="12" cy="13" r="4"/>'),
  image: svg('<rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="8.5" cy="8.5" r="1.5"/><path d="M21 15l-5-5L5 21"/>'),
  edit: svg('<path d="M12 20h9"/><path d="M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4z"/>'),
  trash: svg('<path d="M3 6h18M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6M10 11v6M14 11v6M9 6V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2"/>'),
  share: svg('<path d="M4 12v8a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-8"/><path d="M16 6l-4-4-4 4M12 2v13"/>'),
  file: svg('<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><path d="M14 2v6h6M16 13H8M16 17H8M10 9H8"/>'),
  calPlus: svg('<rect x="3" y="4" width="18" height="18" rx="2"/><path d="M16 2v4M8 2v4M3 10h18M12 14v4M10 16h4"/>'),
  search: svg('<circle cx="11" cy="11" r="8"/><path d="M21 21l-4.35-4.35"/>'),
  x: svg('<path d="M18 6L6 18M6 6l12 12"/>'),
  check: svg('<path d="M20 6L9 17l-5-5"/>'),
  alert: svg('<circle cx="12" cy="12" r="10"/><path d="M12 8v4M12 16h.01"/>'),
  tooth: svg('<path d="M7 3c-2.5 0-4 2-4 4.5 0 2 .8 3.4 1.5 5 .8 1.8.8 4 1.5 6.5.4 1.5 1 2 1.7 2 1.4 0 1.5-2.5 2-4.5.4-1.5 1-2.3 2.3-2.3s1.9.8 2.3 2.3c.5 2 .6 4.5 2 4.5.7 0 1.3-.5 1.7-2 .7-2.5.7-4.7 1.5-6.5.7-1.6 1.5-3 1.5-5C21 5 19.5 3 17 3c-2 0-3 1-5 1S9 3 7 3z"/>'),
  download: svg('<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4M7 10l5 5 5-5M12 15V3"/>'),
  upload: svg('<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4M17 8l-5-5-5 5M12 3v12"/>')
};

/* ---------- storage (IndexedDB) ---------- */
let DB;
function openDB() {
  return new Promise((res, rej) => {
    const r = indexedDB.open('endo-portfolio', 1);
    r.onupgradeneeded = () => {
      const d = r.result;
      d.createObjectStore('patients', { keyPath: 'id' });
      d.createObjectStore('visits', { keyPath: 'id' }).createIndex('patientId', 'patientId');
      const p = d.createObjectStore('photos', { keyPath: 'id' });
      p.createIndex('patientId', 'patientId'); p.createIndex('visitId', 'visitId');
      d.createObjectStore('images', { keyPath: 'id' });
      d.createObjectStore('settings', { keyPath: 'key' });
    };
    r.onsuccess = () => { DB = r.result; res(); };
    r.onerror = () => rej(r.error);
  });
}
const reqP = r => new Promise((res, rej) => { r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
const dbAll = s => reqP(DB.transaction(s).objectStore(s).getAll());
const dbGet = (s, k) => reqP(DB.transaction(s).objectStore(s).get(k));
function dbWrite(s, fn) {
  return new Promise((res, rej) => {
    const t = DB.transaction(s, 'readwrite');
    fn(t.objectStore(s));
    t.oncomplete = () => res(); t.onerror = () => rej(t.error); t.onabort = () => rej(t.error || new Error('Storage aborted'));
  });
}
const dbPut = (s, v) => dbWrite(s, st => st.put(v));
const dbDel = (s, k) => dbWrite(s, st => st.delete(k));
const dbPutMany = (s, arr) => dbWrite(s, st => arr.forEach(v => st.put(v)));

/* ---------- state ---------- */
const S = {
  patients: [], visits: [], photos: [], settings: { ...DEFAULT_SETTINGS },
  calMonth: null, selDate: today(), patFilter: 'active', patQuery: '', pfFilter: 'all', pfQuery: ''
};
const pById = id => S.patients.find(p => p.id === id);
const vById = id => S.visits.find(v => v.id === id);
const byDate = (a, b) => (a.date || '').localeCompare(b.date || '') || (a.createdAt || 0) - (b.createdAt || 0);
const visitsOf = pid => S.visits.filter(v => v.patientId === pid).sort(byDate);
const visitsOn = d => S.visits.filter(v => v.date === d).sort(byDate);
const photosOfVisit = vid => S.photos.filter(p => p.visitId === vid).sort((a, b) => a.createdAt - b.createdAt);
const stepIndex = s => { const i = S.settings.steps.indexOf(s); return i < 0 ? 999 : i; };
function photosOfPatient(pid) {
  return S.photos.filter(p => p.patientId === pid).sort((a, b) =>
    stepIndex(a.step) - stepIndex(b.step) || (vById(a.visitId)?.date || '').localeCompare(vById(b.visitId)?.date || '') || a.createdAt - b.createdAt);
}
/* before/after: her own pick, else first Pre-op and last Post-op/Restoration/Obturation photo */
function beforeAfter(pid) {
  const p = pById(pid) || {}, ph = photosOfPatient(pid), byId = id => id && ph.find(x => x.id === id);
  let before = byId(p.beforePhoto), after = byId(p.afterPhoto);
  const autoB = !before, autoA = !after;
  if (!before) before = ph.find(x => x.step === 'Pre-op') || null;
  if (!after) for (const st of ['Post-op', 'Restoration', 'Obturation']) { const c = ph.filter(x => x.step === st); if (c.length) { after = c[c.length - 1]; break; } }
  if (before && after && before.id === after.id) { if (autoA) after = null; else before = null; }
  return { before: before || null, after: after || null, autoB, autoA };
}
const isActive = p => p.status !== 'done';
const isOverdue = p => isActive(p) && p.nextVisit && p.nextVisit < today();
const dueOn = d => S.patients.filter(p => isActive(p) && p.nextVisit === d).sort((a, b) => (a.nextTime || '99').localeCompare(b.nextTime || '99') || a.name.localeCompare(b.name));
const overdueList = () => S.patients.filter(isOverdue).sort((a, b) => a.nextVisit.localeCompare(b.nextVisit));

function upsert(arr, obj) { const i = arr.findIndex(x => x.id === obj.id); if (i < 0) arr.push(obj); else arr[i] = obj; }

/* photo URLs */
const thumbCache = new Map();
function thumbUrl(ph) {
  if (!thumbCache.has(ph.id)) thumbCache.set(ph.id, URL.createObjectURL(new Blob([ph.thumb], { type: 'image/jpeg' })));
  return thumbCache.get(ph.id);
}
const fullCache = new Map();
async function fullUrl(id) {
  if (fullCache.has(id)) return fullCache.get(id);
  const rec = await dbGet('images', id);
  if (!rec) return null;
  const u = URL.createObjectURL(new Blob([rec.data], { type: rec.type || 'image/jpeg' }));
  fullCache.set(id, u);
  return u;
}
function clearFullCache() { fullCache.forEach(u => URL.revokeObjectURL(u)); fullCache.clear(); }

/* image processing */
function loadImg(file) {
  return new Promise((res, rej) => {
    const u = URL.createObjectURL(file); const i = new Image();
    const t = setTimeout(() => { URL.revokeObjectURL(u); rej(new Error('timed out')); }, 25000);
    i.onload = () => { clearTimeout(t); res({ src: i, w: i.naturalWidth, h: i.naturalHeight, done: () => URL.revokeObjectURL(u) }); };
    i.onerror = () => { clearTimeout(t); URL.revokeObjectURL(u); rej(new Error('not readable')); };
    i.src = u;
  });
}
async function decodeImage(file) {
  try { const r = await loadImg(file); if (r.w && r.h) return r; r.done(); } catch (_) { }
  if (self.createImageBitmap) {
    try { const b = await createImageBitmap(file); return { src: b, w: b.width, h: b.height, done: () => b.close && b.close() }; } catch (_) { }
  }
  const kind = (file.type || (file.name || '').split('.').pop() || 'unknown').toString();
  throw new Error(`This photo couldn't be opened (${kind}). Try another photo, or a screenshot of it.`);
}
function resizeTo(d, max, q) {
  const s = Math.min(1, max / Math.max(d.w, d.h));
  const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(d.w * s)); c.height = Math.max(1, Math.round(d.h * s));
  const ctx = c.getContext('2d'); ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, c.width, c.height); ctx.drawImage(d.src, 0, 0, c.width, c.height);
  return new Promise((res, rej) => c.toBlob(b => { c.width = c.height = 1; b ? res(b) : rej(new Error('Could not prepare the photo (phone memory full?)')); }, 'image/jpeg', q));
}
async function processImage(file) {
  const d = await decodeImage(file);
  try {
    const full = await resizeTo(d, 1800, 0.84);
    const thumb = await resizeTo(d, 420, 0.75);
    return { full: await full.arrayBuffer(), thumb: await thumb.arrayBuffer() };
  } finally { d.done(); }
}

/* contact links */
function intlPhone(raw) {
  let d = String(raw || '').replace(/[^\d+]/g, '');
  if (d.startsWith('+')) return d.slice(1);
  if (d.startsWith('00')) return d.slice(2);
  if (d.startsWith('0')) return '92' + d.slice(1);
  if (d.length === 10 && d.startsWith('3')) return '92' + d;
  return d;
}
function waMessage(p) {
  const s = S.settings;
  return (s.waTemplate || DEFAULT_SETTINGS.waTemplate)
    .replace(/\{name\}/g, p.name || '')
    .replace(/\{date\}/g, p.nextVisit ? fmtLong(p.nextVisit) : 'your next visit')
    .replace(/\{time\}/g, p.nextTime ? ' at ' + fmtTime(p.nextTime) : '')
    .replace(/\{tooth\}/g, p.tooth || '')
    .replace(/\{doctor\}/g, s.doctor ? 'Dr. ' + s.doctor : 'Endodontics Department');
}
const telHref = p => p.phone ? 'tel:' + String(p.phone).replace(/[^\d+]/g, '') : '';
const waHref = p => p.phone ? `https://wa.me/${intlPhone(p.phone)}?text=${encodeURIComponent(waMessage(p))}` : '';
function contactBtns(p) {
  if (!p.phone) return '';
  return `<a class="icon-btn" href="${esc(telHref(p))}" aria-label="Call ${esc(p.name)}">${I.phone}</a>
          <a class="icon-btn" href="${esc(waHref(p))}" target="_blank" rel="noopener" aria-label="WhatsApp ${esc(p.name)}">${I.wa}</a>`;
}

/* calendar file (.ics) */
function icsEsc(s) { return String(s || '').replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n'); }
function icsFor(p) {
  const d = p.nextVisit.replace(/-/g, '');
  const [h, m] = (p.nextTime || '09:00').split(':').map(Number);
  const endMin = h * 60 + m + 45;
  const st = `${d}T${pad(h)}${pad(m)}00`;
  const en = `${d}T${pad(Math.min(23, Math.floor(endMin / 60)))}${pad(endMin >= 1440 ? 59 : endMin % 60)}00`;
  const now = new Date();
  const stamp = `${now.getUTCFullYear()}${pad(now.getUTCMonth() + 1)}${pad(now.getUTCDate())}T${pad(now.getUTCHours())}${pad(now.getUTCMinutes())}${pad(now.getUTCSeconds())}Z`;
  const desc = [p.nextPlan && 'Plan: ' + p.nextPlan, p.tooth && 'Tooth: ' + p.tooth, p.mr && 'MR/OPD: ' + p.mr, p.phone && 'Phone: ' + p.phone, p.diagnosis && 'Diagnosis: ' + p.diagnosis].filter(Boolean).join('\n');
  return ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Endo Portfolio//EN', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH', 'BEGIN:VEVENT',
    `UID:${p.id}-${d}@endo-portfolio`, `DTSTAMP:${stamp}`, `DTSTART:${st}`, `DTEND:${en}`,
    `SUMMARY:${icsEsc('RCT: ' + p.name + (p.tooth ? ' (' + p.tooth + ')' : ''))}`, `DESCRIPTION:${icsEsc(desc)}`,
    'BEGIN:VALARM', 'ACTION:DISPLAY', 'DESCRIPTION:Patient tomorrow', 'TRIGGER:-P1D', 'END:VALARM',
    'BEGIN:VALARM', 'ACTION:DISPLAY', 'DESCRIPTION:Patient in 1 hour', 'TRIGGER:-PT1H', 'END:VALARM',
    'END:VEVENT', 'END:VCALENDAR'].join('\r\n');
}
function addToCalendar(p) {
  if (!p || !p.nextVisit) { toast('Set a next visit date first'); return; }
  const a = document.createElement('a');
  a.href = 'data:text/calendar;charset=utf-8,' + encodeURIComponent(icsFor(p));
  a.target = '_blank'; a.rel = 'noopener';
  if (!/iPhone|iPad|iPod|Macintosh/.test(navigator.userAgent)) a.download = `visit-${p.nextVisit}.ics`;
  document.body.appendChild(a); a.click(); a.remove();
}

/* file save (backup / csv) */
async function saveFile(blob, name, title) {
  const file = new File([blob], name, { type: blob.type || 'application/octet-stream' });
  if (navigator.canShare && navigator.canShare({ files: [file] })) {
    try { await navigator.share({ files: [file], title }); return true; }
    catch (e) { if (e && e.name === 'AbortError') return false; if (e && e.name === 'NotAllowedError') return 'needs-tap'; }
  }
  const u = URL.createObjectURL(blob); const a = document.createElement('a');
  a.href = u; a.download = name; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(u), 30000);
  return true;
}

/* ---------- UI primitives ---------- */
let toastTimer;
function toast(msg, action) {
  const t = $('#toast');
  t.innerHTML = `<span>${esc(msg)}</span>` + (action ? `<button data-act="${esc(action.act)}" data-id="${esc(action.id || '')}">${esc(action.label)}</button>` : '');
  t.hidden = false; clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { t.hidden = true; }, action ? 6000 : 2600);
}
let sheetCleanup = null;
function openSheet(html, mount) {
  const w = $('#sheet-wrap'), s = $('#sheet');
  s.innerHTML = html; w.hidden = false; s.scrollTop = 0;
  document.body.style.overflow = 'hidden';
  sheetCleanup = mount ? mount(s) || null : null;
}
function closeSheet() {
  sheetLocked = false;
  if (typeof sheetCleanup === 'function') sheetCleanup();
  sheetCleanup = null;
  $('#sheet-wrap').hidden = true; $('#sheet').innerHTML = ''; document.body.style.overflow = '';
}
let sheetLocked = false;
$('#sheet-wrap').addEventListener('click', e => { if (e.target.id === 'sheet-wrap' && !sheetLocked) closeSheet(); });

function setHeader(title, back, right = '') {
  $('#hdr-title').textContent = title;
  const b = $('#hdr-back'); b.hidden = !back; b.dataset.to = back || ''; b.innerHTML = I.left;
  $('#hdr-right').innerHTML = right;
}
const TABS = [['calendar', 'Calendar', I.cal], ['patients', 'Patients', I.users], ['portfolio', 'Portfolio', I.grid], ['stats', 'Stats', I.chart], ['settings', 'Settings', I.gear]];
function renderTabs(active) {
  $('#tabs').innerHTML = TABS.map(([k, l, ic]) => `<a href="#/${k}" class="${k === active ? 'on' : ''}">${ic}<span>${l}</span></a>`).join('');
}

/* ---------- router ---------- */
function route() {
  const h = (location.hash || '#/calendar').slice(2);
  const [name, arg] = h.split('/');
  const view = $('#view');
  const tabOf = { patient: 'patients', case: 'portfolio' };
  renderTabs(tabOf[name] || name || 'calendar');
  let html;
  switch (name) {
    case 'patients': html = viewPatients(); break;
    case 'patient': html = viewPatient(arg); break;
    case 'portfolio': html = viewPortfolio(); break;
    case 'case': html = viewCase(arg); break;
    case 'stats': html = viewStats(); break;
    case 'settings': html = viewSettings(); break;
    default: html = viewCalendar();
  }
  view.innerHTML = html;
  afterRender(name);
}
let lastRoute = '';
window.addEventListener('hashchange', () => {
  const r = location.hash; const scrollTop = r !== lastRoute;
  lastRoute = r; route(); if (scrollTop) window.scrollTo(0, 0);
});
function rerender() { const y = window.scrollY; route(); window.scrollTo(0, y); }

function afterRender(name) {
  const q = $('#pat-q');
  if (q) q.addEventListener('input', () => { S.patQuery = q.value; $('#pat-list').innerHTML = patientListHtml(); });
  const pq = $('#pf-q');
  if (pq) pq.addEventListener('input', () => { S.pfQuery = pq.value; $('#pf-list').innerHTML = portfolioGridHtml(); });
  const grid = $('#cal-grid');
  if (grid) {
    let x0 = null;
    grid.addEventListener('touchstart', e => { x0 = e.touches[0].clientX; }, { passive: true });
    grid.addEventListener('touchend', e => {
      if (x0 === null) return; const dx = e.changedTouches[0].clientX - x0; x0 = null;
      if (Math.abs(dx) > 60) shiftMonth(dx < 0 ? 1 : -1);
    });
  }
  if (name === 'settings') mountSettings();
  $$('img[data-full]').forEach(async img => { const u = await fullUrl(img.dataset.full); if (u && img.isConnected) img.src = u; });
}

/* ---------- Calendar view ---------- */
function shiftMonth(n) { const m = S.calMonth; S.calMonth = new Date(m.getFullYear(), m.getMonth() + n, 1); rerender(); }
function viewCalendar() {
  const doc = S.settings.doctor;
  setHeader('Calendar', null, `<button class="hdr-btn" data-act="newPatient" aria-label="New patient">${I.plus}</button>`);
  if (!S.calMonth) { const n = new Date(); S.calMonth = new Date(n.getFullYear(), n.getMonth(), 1); }
  const t = today(), due = dueOn(t).length, od = overdueList().length;
  const hr = new Date().getHours();
  const greet = hr < 12 ? 'Good morning' : hr < 17 ? 'Good afternoon' : 'Good evening';
  let html = `<div class="hello"><div class="grow"><div class="big">${greet}${doc ? ', Dr. ' + esc(doc) : ''}</div><div class="sub">${fmtLong(t)}</div></div>
    <div class="stat" data-act="pickDate" data-d="${t}"><b>${due}</b><span>Today</span></div>
    <div class="stat ${od ? 'alert' : ''}" data-act="showOverdue"><b>${od}</b><span>Overdue</span></div></div>`;
  html += banners();
  html += `<div class="cal-layout"><div class="card">${monthHtml()}</div><div class="card" id="day-panel">${dayPanelHtml(S.selDate)}</div></div>`;
  return html;
}
function banners() {
  let h = '';
  if (!isStandalone() && !S.settings.tipDismissed) {
    h += `<div class="banner">${I.alert}<div><b>Install this app first.</b> In Safari tap <b>Share</b> → <b>Add to Home Screen</b>, then always open it from the Home Screen icon. Data saved here in Safari won't show up in the Home Screen app.</div><button class="x" data-act="dismissTip" aria-label="Dismiss">${I.x}</button></div>`;
  }
  const hasData = S.patients.length > 0;
  const last = S.settings.lastBackup, dis = S.settings.backupDismissedAt;
  const old = ms => !ms || (Date.now() - ms) > 7 * 864e5;
  if (hasData && old(last) && old(dis)) {
    h += `<div class="banner">${I.download}<div><b>Back up your cases.</b> ${last ? 'Last backup was ' + Math.floor((Date.now() - last) / 864e5) + ' days ago.' : 'No backup yet.'} Everything lives only on this device. <a href="#/settings" style="color:var(--ink);font-weight:700">Back up now</a></div><button class="x" data-act="dismissBackup" aria-label="Dismiss">${I.x}</button></div>`;
  }
  return h;
}
function monthHtml() {
  const m = S.calMonth, y = m.getFullYear(), mo = m.getMonth();
  const startOff = (new Date(y, mo, 1).getDay() + 6) % 7;
  const dim = new Date(y, mo + 1, 0).getDate();
  const cells = Math.ceil((startOff + dim) / 7) * 7;
  const dueMap = {}, doneMap = {};
  S.patients.forEach(p => { if (isActive(p) && p.nextVisit) dueMap[p.nextVisit] = (dueMap[p.nextVisit] || 0) + 1; });
  S.visits.forEach(v => { doneMap[v.date] = (doneMap[v.date] || 0) + 1; });
  const t = today();
  let g = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map(d => `<div class="cal-dow">${d.slice(0, 2)}</div>`).join('');
  for (let i = 0; i < cells; i++) {
    const d = new Date(y, mo, 1 - startOff + i), ds = dstr(d);
    const cls = ['cal-day', d.getMonth() !== mo && 'other', ds === t && 'today', ds === S.selDate && 'sel'].filter(Boolean).join(' ');
    const dots = (dueMap[ds] ? `<i class="dot ${ds < t ? 'missed' : 'due'}"></i>` : '') + (doneMap[ds] ? '<i class="dot done"></i>' : '');
    g += `<button class="${cls}" data-act="pickDate" data-d="${ds}" aria-label="${fmtLong(ds)}"><span class="n">${d.getDate()}</span><span class="dots">${dots}</span></button>`;
  }
  return `<div class="cal-head"><button class="icon-btn" data-act="calPrev" aria-label="Previous month">${I.left}</button>
    <div class="m" style="text-align:center">${m.toLocaleDateString('en-GB', { month: 'long', year: 'numeric' })}</div>
    <button class="icon-btn" data-act="calNext" aria-label="Next month">${I.right}</button></div>
    <div class="cal-grid" id="cal-grid">${g}</div>
    <div class="cal-legend"><span><i class="dot due"></i>Appointment</span><span><i class="dot done"></i>Treated</span><span><i class="dot missed"></i>Missed</span></div>
    ${S.selDate !== t ? `<div style="text-align:center;margin-top:8px"><button class="chip navy" data-act="pickDate" data-d="${t}">Go to today</button></div>` : ''}`;
}
function dayPanelHtml(d) {
  const t = today(), past = d < t;
  const due = dueOn(d), done = visitsOn(d);
  let h = `<h3><span class="sp" style="text-transform:none;letter-spacing:0;font-size:16px;color:var(--ink)">${relDay(d) === fmtDate(d) ? fmtLong(d) : relDay(d) + ' · ' + fmtDate(d)}</span></h3>`;
  h += `<div class="lbl" style="margin-top:2px">${past ? 'Missed — did not come' : 'Appointments'} (${due.length})</div>`;
  h += due.length ? due.map(p => apptRow(p, past)).join('') : `<div class="empty">${past ? 'No missed patients.' : 'No appointments booked.'}</div>`;
  h += `<div class="lbl" style="margin-top:14px">Treated (${done.length})</div>`;
  h += done.length ? done.map(treatedRow).join('') : `<div class="empty">No visits logged on this day.</div>`;
  if (d >= t) {
    h += `<div class="btn-row" style="margin-top:14px"><button class="btn soft" data-act="book" data-d="${d}">${I.calPlus} Book patient</button><button class="btn primary" data-act="newPatient" data-d="${d}">${I.plus} New patient</button></div>`;
  } else {
    h += `<div class="btn-row" style="margin-top:14px"><button class="btn soft" data-act="logPast" data-d="${d}">${I.plus} Log a visit on this day</button></div>`;
  }
  return h;
}
function apptRow(p, missed) {
  const sub = [p.tooth && 'Tooth ' + p.tooth, p.nextPlan, p.mr && 'MR ' + p.mr].filter(Boolean).map(esc).join(' · ');
  return `<div class="row" data-go="#/patient/${p.id}"><div class="time ${missed ? 'missed' : ''}">${p.nextTime ? fmtTime(p.nextTime) : '—'}</div>
    <div class="grow"><div class="t">${esc(p.name)}</div><div class="s">${sub || 'No plan noted'}</div></div>${contactBtns(p)}</div>`;
}
function treatedRow(v) {
  const p = pById(v.patientId); if (!p) return '';
  const ph = photosOfVisit(v.id);
  return `<div class="row" data-go="#/patient/${p.id}" style="align-items:flex-start"><div class="avatar">${esc(initials(p.name))}</div><div class="grow">
    <div class="t">${esc(p.name)}${p.tooth ? ` <span class="muted small">· ${esc(p.tooth)}</span>` : ''}</div>
    ${v.steps.length ? `<div class="chips">${v.steps.map(s => `<span class="chip navy">${esc(s)}</span>`).join('')}</div>` : ''}
    ${v.notes ? `<div class="s" style="white-space:normal;margin-top:4px">${esc(v.notes)}</div>` : ''}
    ${ph.length ? `<div class="thumbs">${ph.map(x => thumbHtml(x, 'visit:' + v.id)).join('')}</div>` : ''}</div></div>`;
}
const thumbHtml = (ph, list) => `<button class="thumb" data-act="view" data-id="${ph.id}" data-list="${esc(list)}"><img src="${thumbUrl(ph)}" alt="" loading="lazy"><span>${esc(ph.step)}</span></button>`;

/* ---------- Patients ---------- */
function viewPatients() {
  setHeader('Patients', null, `<button class="hdr-btn" data-act="newPatient" aria-label="New patient">${I.plus}</button>`);
  const cnt = { active: S.patients.filter(isActive).length, overdue: overdueList().length, done: S.patients.filter(p => !isActive(p)).length, all: S.patients.length };
  const segs = [['active', 'In progress'], ['overdue', 'Overdue'], ['done', 'Completed'], ['all', 'All']];
  return `<div class="search">${I.search}<input id="pat-q" type="search" placeholder="Search name, MR no., phone, tooth" value="${esc(S.patQuery)}" autocomplete="off"></div>
    <div class="seg">${segs.map(([k, l]) => `<button class="${S.patFilter === k ? 'on' : ''}" data-act="patFilter" data-f="${k}">${l}<span class="c">${cnt[k]}</span></button>`).join('')}</div>
    <div class="card" id="pat-list">${patientListHtml()}</div>
    <button class="fab" data-act="newPatient" aria-label="New patient">${I.plus}</button>`;
}
function matchQ(p, q) {
  if (!q) return true; q = q.toLowerCase().trim();
  return [p.name, p.mr, p.phone, p.tooth, p.diagnosis, p.supervisor].some(x => String(x || '').toLowerCase().includes(q));
}
function patientListHtml() {
  const f = S.patFilter;
  let list = S.patients.filter(p => matchQ(p, S.patQuery));
  if (f === 'active') list = list.filter(isActive);
  if (f === 'overdue') list = list.filter(isOverdue);
  if (f === 'done') list = list.filter(p => !isActive(p));
  list.sort((a, b) => {
    if (f === 'done' || f === 'all') return (b.updatedAt || 0) - (a.updatedAt || 0);
    return (a.nextVisit || '9999').localeCompare(b.nextVisit || '9999') || a.name.localeCompare(b.name);
  });
  if (!list.length) return `<div class="empty">${S.patients.length ? 'No patients here.' : 'No patients yet. Tap + to add your first case.'}</div>`;
  return list.map(patientRow).join('');
}
function nextBadge(p) {
  if (!isActive(p)) return `<span class="chip">${I.check.replace('width="20" height="20"', 'width="12" height="12"')} Completed</span>`;
  if (isOverdue(p)) return `<span class="chip red">Overdue · was ${esc(fmtDate(p.nextVisit))}</span>`;
  if (p.nextVisit) return `<span class="chip navy">${esc(relDay(p.nextVisit))}${p.nextTime ? ' · ' + fmtTime(p.nextTime) : ''}</span>`;
  return `<span class="chip">No visit booked</span>`;
}
function patientRow(p) {
  const sub = [p.mr && 'MR ' + p.mr, p.tooth && 'Tooth ' + p.tooth, p.diagnosis].filter(Boolean).map(esc).join(' · ');
  return `<div class="row" data-go="#/patient/${p.id}"><div class="avatar">${esc(initials(p.name))}</div>
    <div class="grow"><div class="t">${esc(p.name)}</div><div class="s">${sub || '&nbsp;'}</div><div class="chips">${nextBadge(p)}</div></div><span class="chev">${I.right}</span></div>`;
}

/* ---------- Patient detail ---------- */
function viewPatient(id) {
  const p = pById(id);
  if (!p) { setHeader('Patient', '#/patients'); return `<div class="card empty">Patient not found.</div>`; }
  setHeader(p.name, '#/patients', `<button class="hdr-btn" data-act="editPatient" data-id="${p.id}" aria-label="Edit">${I.edit}</button>`);
  const vs = visitsOf(p.id), nPh = S.photos.filter(x => x.patientId === p.id).length;
  const kv = [['Age', p.age], ['Gender', p.gender], ['MR / OPD', p.mr], ['Tooth', p.tooth], ['Diagnosis', p.diagnosis], ['Supervisor', p.supervisor], ['Started', p.startDate && fmtDate(p.startDate)], ['Phone', p.phone], ['Status', isActive(p) ? 'In progress' : 'Completed']]
    .filter(([, v]) => v).map(([k, v]) => `<div><small>${k}</small><span>${esc(v)}</span></div>`).join('');
  let h = `<div class="two-col"><div>`;
  h += `<div class="card"><div style="display:flex;align-items:center;gap:12px"><div class="avatar" style="width:48px;height:48px;font-size:17px">${esc(initials(p.name))}</div>
      <div class="grow"><p class="p-name">${esc(p.name)}</p><div class="chips" style="margin-top:4px">${nextBadge(p)}</div></div></div>
    <div class="kv">${kv}</div>
    ${p.remarks ? `<div class="remarks">${esc(p.remarks)}</div>` : ''}
    <div class="actions">
      <a class="act ${p.phone ? '' : 'off'}" href="${esc(telHref(p)) || '#'}">${I.phone}Call</a>
      <a class="act ${p.phone ? '' : 'off'}" href="${esc(waHref(p)) || '#'}" target="_blank" rel="noopener">${I.wa}WhatsApp</a>
      <button class="act" data-go="#/case/${p.id}">${I.grid}Portfolio</button>
      <button class="act" data-act="caseSheet" data-id="${p.id}">${I.file}Case PDF</button>
    </div></div>`;
  // next visit
  h += `<div class="card"><h3><span class="sp">Next visit</span></h3>`;
  if (isActive(p) && p.nextVisit) {
    const d = parseD(p.nextVisit);
    h += `<div class="next-card"><div class="next-date ${isOverdue(p) ? 'red' : ''}"><span>${d.toLocaleDateString('en-GB', { month: 'short' })}</span><b>${d.getDate()}</b></div>
      <div class="grow"><div class="t">${esc(relDay(p.nextVisit))}${p.nextTime ? ' · ' + fmtTime(p.nextTime) : ''}</div>
      <div class="s" style="white-space:normal">${isOverdue(p) ? 'Missed — call to rebook. ' : ''}${esc(p.nextPlan || 'No plan noted')}</div></div></div>
      <div class="btn-row" style="margin-top:12px"><button class="btn soft" data-act="ics" data-id="${p.id}">${I.calPlus} Add to Calendar</button><button class="btn ghost" data-act="nextVisit" data-id="${p.id}">Change</button></div>`;
  } else if (isActive(p)) {
    h += `<div class="empty">No next visit booked.</div><div class="btn-row" style="margin-top:8px"><button class="btn soft" data-act="nextVisit" data-id="${p.id}">${I.calPlus} Book next visit</button></div>`;
  } else {
    h += `<div class="empty">Case completed${p.completedAt ? ' on ' + esc(fmtDate(dstr(new Date(p.completedAt)))) : ''}.</div><div class="btn-row" style="margin-top:8px"><button class="btn ghost" data-act="reopen" data-id="${p.id}">Reopen case</button></div>`;
  }
  h += `</div></div><div>`;
  // visits
  h += `<div class="card"><h3><span class="sp">Visits (${vs.length}) · ${nPh} photo${nPh === 1 ? '' : 's'}</span><button class="chip solid" data-act="addVisit" data-id="${p.id}">${I.plus.replace('width="20" height="20"', 'width="14" height="14"')} Add visit</button></h3>`;
  h += vs.length ? vs.map((v, i) => visitItem(v, i)).join('') : `<div class="empty">No visits yet. Add the first visit with pre-op photos.</div>`;
  h += `<button class="btn primary block" data-act="addVisit" data-id="${p.id}" style="margin-top:12px">${I.camera} New visit with photos</button></div>`;
  if (isActive(p)) h += `<button class="btn ghost block" data-act="complete" data-id="${p.id}" style="margin-bottom:12px">${I.check} Mark case completed</button>`;
  h += `<button class="danger-link" data-act="delPatient" data-id="${p.id}">Delete patient</button>`;
  h += `</div></div>`;
  return h;
}
function visitItem(v, i) {
  const ph = photosOfVisit(v.id);
  return `<div class="visit"><div class="vhead"><b>Visit ${i + 1}</b><span class="grow">· ${esc(fmtDate(v.date))}</span>
      <button class="icon-btn sm" data-act="editVisit" data-id="${v.id}" aria-label="Edit visit">${I.edit}</button></div>
    ${v.steps.length ? `<div class="chips">${v.steps.map(s => `<span class="chip navy">${esc(s)}</span>`).join('')}</div>` : ''}
    ${v.notes ? `<p class="notes">${esc(v.notes)}</p>` : ''}
    ${ph.length ? `<div class="thumbs">${ph.map(x => thumbHtml(x, 'visit:' + v.id)).join('')}</div>` : ''}
    <button class="add-ph" data-act="addPhotos" data-id="${v.id}">${I.camera.replace('width="20" height="20"', 'width="16" height="16"')} Add photos</button></div>`;
}

/* ---------- Patient form ---------- */
const datalists = () => {
  const sups = [...new Set(S.patients.map(p => p.supervisor).filter(Boolean))];
  return `<datalist id="dl-dx">${DIAGNOSES.map(d => `<option value="${esc(d)}">`).join('')}</datalist>
    <datalist id="dl-sup">${sups.map(d => `<option value="${esc(d)}">`).join('')}</datalist>
    <datalist id="dl-steps">${S.settings.steps.map(d => `<option value="${esc(d)}">`).join('')}</datalist>`;
};
function toothChartHtml(sel) {
  const on = new Set(String(sel || '').split(/[\s,]+/).filter(Boolean));
  const row = arr => arr.map((n, i) => `<button type="button" class="${on.has(String(n)) ? 'on' : ''} ${i === 7 ? 'mid' : ''}" data-tooth="${n}">${n}</button>`).join('');
  const up = [18, 17, 16, 15, 14, 13, 12, 11, 21, 22, 23, 24, 25, 26, 27, 28];
  const lo = [48, 47, 46, 45, 44, 43, 42, 41, 31, 32, 33, 34, 35, 36, 37, 38];
  return `<div class="tooth-chart" id="tooth-chart" hidden><div class="tc-lbl"><span>Patient's right</span><span>Upper</span><span>Patient's left</span></div>
    <div class="tc-row">${row(up)}</div><div class="tc-row">${row(lo)}</div><div class="tc-lbl" style="justify-content:center;margin:4px 0 0">Lower</div></div>`;
}
function openPatientSheet(id, preset = {}) {
  const p = id ? pById(id) : null;
  const v = Object.assign({ name: '', age: '', gender: '', phone: '', mr: '', tooth: '', diagnosis: '', supervisor: '', startDate: today(), remarks: '', nextVisit: '', nextTime: '', nextPlan: '', status: 'active' }, p || {}, preset);
  openSheet(`<h2>${p ? 'Edit patient' : 'New patient'}</h2>${datalists()}
    <label>Name<input id="f-name" value="${esc(v.name)}" autocomplete="off" placeholder="Patient name"></label>
    <div class="grid3"><label>Age<input id="f-age" type="number" inputmode="numeric" min="0" max="120" value="${esc(v.age)}"></label>
      <label>Gender<select id="f-gender">${['', 'Female', 'Male', 'Other'].map(g => `<option ${g === v.gender ? 'selected' : ''} value="${g}">${g || '—'}</option>`).join('')}</select></label>
      <label>MR / OPD no.<input id="f-mr" value="${esc(v.mr)}" autocomplete="off"></label></div>
    <label>Phone<input id="f-phone" type="tel" inputmode="tel" value="${esc(v.phone)}" placeholder="03xx xxxxxxx"></label>
    <div class="inline"><label>Tooth no.<input id="f-tooth" value="${esc(v.tooth)}" placeholder="e.g. 36" autocomplete="off"></label>
      <button type="button" class="btn ghost" id="f-chart" style="margin-bottom:0;min-height:44px">${I.tooth} Chart</button></div>
    ${toothChartHtml(v.tooth)}
    <label>Diagnosis<input id="f-dx" list="dl-dx" value="${esc(v.diagnosis)}" placeholder="Pulpal / periapical diagnosis" autocomplete="off"></label>
    <div class="grid2"><label>Supervisor<input id="f-sup" list="dl-sup" value="${esc(v.supervisor)}" autocomplete="off"></label>
      <label>Date started<input id="f-start" type="date" value="${esc(v.startDate)}"></label></div>
    <label>Remarks<textarea id="f-rem" rows="3" placeholder="Medical history, allergies, anything to remember">${esc(v.remarks)}</textarea></label>
    ${p ? '' : `<div class="lbl" style="margin-top:18px">First appointment (optional)</div>
      <div class="grid2"><label>Date<input id="f-nv" type="date" value="${esc(v.nextVisit)}"></label><label>Time<input id="f-nt" type="time" value="${esc(v.nextTime)}"></label></div>
      <label>Plan<input id="f-np" list="dl-steps" value="${esc(v.nextPlan)}" placeholder="e.g. Access opening" autocomplete="off"></label>`}
    <div class="sheet-actions"><button class="btn ghost" data-act="closeSheet">Cancel</button><button class="btn primary" id="f-save">${p ? 'Save' : 'Add patient'}</button></div>`,
    s => {
      $('#f-chart', s).onclick = () => { const c = $('#tooth-chart', s); c.hidden = !c.hidden; };
      $('#tooth-chart', s).addEventListener('click', e => {
        const b = e.target.closest('[data-tooth]'); if (!b) return;
        b.classList.toggle('on');
        $('#f-tooth', s).value = $$('[data-tooth].on', s).map(x => x.dataset.tooth).join(', ');
      });
      $('#f-save', s).onclick = async () => {
        const name = $('#f-name', s).value.trim();
        if (!name) { toast('Please enter the patient name'); $('#f-name', s).focus(); return; }
        const rec = Object.assign({}, p || { id: uid(), createdAt: Date.now(), status: 'active', nextVisit: '', nextTime: '', nextPlan: '' }, {
          name, age: $('#f-age', s).value.trim(), gender: $('#f-gender', s).value, mr: $('#f-mr', s).value.trim(), phone: $('#f-phone', s).value.trim(),
          tooth: $('#f-tooth', s).value.trim(), diagnosis: $('#f-dx', s).value.trim(), supervisor: $('#f-sup', s).value.trim(),
          startDate: $('#f-start', s).value || today(), remarks: $('#f-rem', s).value.trim(), updatedAt: Date.now()
        });
        if (!p) { rec.nextVisit = $('#f-nv', s).value; rec.nextTime = $('#f-nt', s).value; rec.nextPlan = $('#f-np', s).value.trim(); }
        try { await dbPut('patients', rec); } catch (e) { toast('Could not save: ' + e.message); return; }
        upsert(S.patients, rec); closeSheet();
        if (!p) { location.hash = '#/patient/' + rec.id; toast('Patient added', rec.nextVisit ? { label: 'Add to Calendar', act: 'ics', id: rec.id } : null); }
        else { rerender(); toast('Saved'); }
      };
      if (!p) setTimeout(() => $('#f-name', s).focus(), 250);
    });
}

/* ---------- Visit form ---------- */
function openVisitSheet(pid, vid = null, presetDate = null) {
  const p = pById(pid); if (!p) return;
  const v = vid ? vById(vid) : null;
  const steps = S.settings.steps;
  const st = {
    steps: new Set(v ? v.steps : []),
    existing: v ? photosOfVisit(v.id).map(x => ({ id: x.id, step: x.step, orig: x.step, remove: false })) : [],
    added: [], nv: 'gap',
    ba: { before: p.beforePhoto || null, after: p.afterPhoto || null }
  };
  const gap = Number(S.settings.gapDays) || 7;
  const gaps = [...new Set([3, 7, 14, gap])].sort((a, b) => a - b);
  const gapLabel = n => n === 7 ? '+1 week' : n === 14 ? '+2 weeks' : `+${n} days`;
  const vDate = v ? v.date : (presetDate || today());
  openSheet(`<h2>${v ? 'Edit visit' : 'New visit'} · ${esc(p.name)}</h2>${datalists()}
    <label>Date of visit<input id="v-date" type="date" value="${esc(vDate)}"></label>
    <div class="lbl">What did you do? (tap all that apply)</div>
    <div class="chips sel" id="v-steps">${steps.map(s => `<button type="button" class="chip ${st.steps.has(s) ? 'on' : ''}" data-step="${esc(s)}">${esc(s)}</button>`).join('')}</div>
    <label>Notes<textarea id="v-notes" rows="3" placeholder="e.g. WL MB 20.5, DB 20, P 21 mm · NaOCl · CaOH dressing">${esc(v?.notes || '')}</textarea></label>
    <div class="lbl">Photos & X-rays</div>
    <div class="photo-btns">
      <div class="btn ghost filebtn">${I.camera} Take photo<input type="file" accept="image/*" capture="environment" id="v-cam" aria-label="Take photo"></div>
      <div class="btn ghost filebtn">${I.image} From gallery<input type="file" accept="image/*" multiple id="v-gal" aria-label="Choose photos from gallery"></div>
    </div>
    <div class="ph-edit" id="v-photos"></div>
    ${v ? '' : `<div class="lbl" style="margin-top:18px">Next visit</div>
      <div class="chips sel" id="nv-opts">${gaps.map(n => `<button type="button" class="chip ${n === gap ? 'on' : ''}" data-nv="${n}">${gapLabel(n)}</button>`).join('')}
        <button type="button" class="chip" data-nv="done">Case completed</button><button type="button" class="chip" data-nv="none">Not decided</button></div>
      <div id="nv-fields"><div class="grid2"><label>Date<input id="nv-date" type="date"></label><label>Time<input id="nv-time" type="time" value="${esc(p.nextTime || '')}"></label></div>
      <label>Plan for next visit<input id="nv-plan" list="dl-steps" placeholder="e.g. Obturation" autocomplete="off"></label></div>`}
    <div class="progress" id="v-prog" hidden></div>
    <div class="sheet-actions"><button class="btn ghost" data-act="closeSheet">Cancel</button><button class="btn primary" id="v-save">Save visit</button></div>
    ${v ? `<button class="danger-link" id="v-del">Delete this visit</button>` : ''}`,
    s => {
      const defaultStep = () => { const sel = steps.filter(x => st.steps.has(x)); return sel.length ? sel[sel.length - 1] : (S.visits.some(x => x.patientId === pid) ? 'Other' : steps[0]); };
      const stepOpts = cur => { const all = steps.includes(cur) ? steps : [...steps, cur]; return all.map(x => `<option ${x === cur ? 'selected' : ''}>${esc(x)}</option>`).join(''); };
      const drawPhotos = () => {
        const tog = key => `<div class="ba-tog"><button type="button" data-ba="before|${key}" class="${st.ba.before === key ? 'on' : ''}">Before</button><button type="button" data-ba="after|${key}" class="${st.ba.after === key ? 'on' : ''}">After</button></div>`;
        const ex = st.existing.filter(x => !x.remove).map(x => {
          const ph = S.photos.find(y => y.id === x.id);
          return `<div class="ph-item"><img src="${thumbUrl(ph)}" alt=""><button type="button" class="rm" data-rm="e:${x.id}" aria-label="Remove">${I.x.replace('width="20" height="20"', 'width="14" height="14"')}</button><select data-k="e:${x.id}">${stepOpts(x.step)}</select>${tog(x.id)}</div>`;
        });
        const ad = st.added.map((x, i) => `<div class="ph-item ${x.status}">${x.status === 'err' ? `<div class="ph-err">${esc(x.err)}</div>` : `<img src="${x.url}" alt="">`}${x.status === 'busy' ? '<div class="ph-busy">Preparing…</div>' : ''}<button type="button" class="rm" data-rm="a:${i}" aria-label="Remove">${I.x.replace('width="20" height="20"', 'width="14" height="14"')}</button><select data-k="a:${i}">${stepOpts(x.step)}</select>${tog('n:' + x.tmp)}</div>`);
        $('#v-photos', s).innerHTML = ex.concat(ad).join('');
      };
      drawPhotos();
      st.queue = Promise.resolve();
      const addFiles = files => {
        const list = Array.from(files || []);
        if (!list.length) { toast('No photo was picked. Please try again.'); return; }
        const ds = defaultStep();
        list.forEach(f => {
          const a = { file: f, url: '', step: ds, tmp: uid(), status: 'busy' };
          st.added.push(a);
          a.proc = st.queue = st.queue.then(() => processImage(f)).then(r => {
            a.data = r; a.status = 'ok'; a.url = URL.createObjectURL(new Blob([r.thumb], { type: 'image/jpeg' })); a.file = null;
          }).catch(e => { a.status = 'err'; a.err = e.message || 'Could not open this photo'; }).then(() => { if (s.isConnected) drawPhotos(); });
        });
        drawPhotos();
        setTimeout(() => $('#v-photos', s)?.scrollIntoView({ behavior: 'smooth', block: 'center' }), 50);
      };
      $('#v-cam', s).addEventListener('change', e => { addFiles(e.target.files); e.target.value = ''; });
      $('#v-gal', s).addEventListener('change', e => { addFiles(e.target.files); e.target.value = ''; });
      $('#v-photos', s).addEventListener('click', e => {
        const t = e.target.closest('[data-ba]');
        if (t) { const [which, key] = t.dataset.ba.split('|'); st.ba[which] = st.ba[which] === key ? null : key; const other = which === 'before' ? 'after' : 'before'; if (st.ba[other] === key) st.ba[other] = null; drawPhotos(); return; }
        const b = e.target.closest('[data-rm]'); if (!b) return;
        const [k, i] = b.dataset.rm.split(':');
        if (k === 'e') { st.existing.find(x => x.id === i).remove = true; ['before', 'after'].forEach(w => { if (st.ba[w] === i) st.ba[w] = null; }); }
        else { const a = st.added[+i]; ['before', 'after'].forEach(w => { if (st.ba[w] === 'n:' + a.tmp) st.ba[w] = null; }); if (a.url) URL.revokeObjectURL(a.url); st.added.splice(+i, 1); }
        drawPhotos();
      });
      $('#v-photos', s).addEventListener('change', e => {
        const sel = e.target.closest('select[data-k]'); if (!sel) return;
        const [k, i] = sel.dataset.k.split(':');
        if (k === 'e') st.existing.find(x => x.id === i).step = sel.value; else st.added[+i].step = sel.value;
      });
      $('#v-steps', s).addEventListener('click', e => {
        const b = e.target.closest('[data-step]'); if (!b) return;
        b.classList.toggle('on'); const k = b.dataset.step;
        st.steps.has(k) ? st.steps.delete(k) : st.steps.add(k);
      });
      // next visit
      const setNv = () => {
        if (v) return;
        const opt = st.nv === 'gap' ? gap : st.nv;
        const fields = $('#nv-fields', s);
        fields.hidden = (opt === 'done' || opt === 'none');
        if (typeof opt === 'number') $('#nv-date', s).value = addDays($('#v-date', s).value || today(), opt);
      };
      if (!v) {
        $('#nv-opts', s).addEventListener('click', e => {
          const b = e.target.closest('[data-nv]'); if (!b) return;
          $$('#nv-opts .chip', s).forEach(x => x.classList.remove('on')); b.classList.add('on');
          const k = b.dataset.nv; st.nv = (k === 'done' || k === 'none') ? k : Number(k); setNv();
        });
        $('#nv-date', s).addEventListener('input', () => { $$('#nv-opts .chip', s).forEach(x => x.classList.remove('on')); st.nv = 'custom'; });
        $('#v-date', s).addEventListener('change', setNv);
        setNv();
      }
      if (v) $('#v-del', s).onclick = async () => {
        if (!confirm('Delete this visit and its ' + st.existing.length + ' photo(s)? This cannot be undone.')) return;
        await deleteVisit(v.id); closeSheet(); rerender(); toast('Visit deleted');
      };
      $('#v-save', s).onclick = async () => {
        const btn = $('#v-save', s); btn.disabled = true;
        const prog = $('#v-prog', s);
        try {
          const date = $('#v-date', s).value || today();
          const visit = Object.assign({}, v || { id: uid(), patientId: pid, createdAt: Date.now() }, {
            date, steps: steps.filter(x => st.steps.has(x)).concat([...st.steps].filter(x => !steps.includes(x))),
            notes: $('#v-notes', s).value.trim(), updatedAt: Date.now()
          });
          await dbPut('visits', visit); upsert(S.visits, visit);
          for (const x of st.existing) {
            if (x.remove) await deletePhoto(x.id);
            else if (x.step !== x.orig) { const ph = Object.assign({}, S.photos.find(y => y.id === x.id), { step: x.step }); await dbPut('photos', ph); upsert(S.photos, ph); }
          }
          if (st.added.some(a => a.status === 'busy')) { prog.hidden = false; prog.textContent = 'Finishing photos…'; await Promise.all(st.added.map(a => a.proc)); }
          const bad = st.added.filter(a => a.status === 'err').length;
          st.added = st.added.filter(a => a.status === 'ok');
          for (let i = 0; i < st.added.length; i++) {
            prog.hidden = false; prog.textContent = `Saving photo ${i + 1} of ${st.added.length}…`;
            const a = st.added[i]; const { full, thumb } = a.data;
            const id = uid();
            await dbPut('images', { id, data: full, type: 'image/jpeg' });
            const ph = { id, patientId: pid, visitId: visit.id, step: a.step, createdAt: Date.now() + i, thumb };
            await dbPut('photos', ph); S.photos.push(ph);
            if (a.url) URL.revokeObjectURL(a.url);
            ['before', 'after'].forEach(w => { if (st.ba[w] === 'n:' + a.tmp) st.ba[w] = id; });
          }
          const baIds = { beforePhoto: st.ba.before && !String(st.ba.before).startsWith('n:') ? st.ba.before : null, afterPhoto: st.ba.after && !String(st.ba.after).startsWith('n:') ? st.ba.after : null };
          st.added = [];
          let msg = bad ? `Visit saved · ${bad} photo${bad > 1 ? 's' : ''} couldn't be added` : 'Visit saved', action = null;
          if (!v) {
            const pp = Object.assign({}, pById(pid), baIds, { updatedAt: Date.now() });
            if (st.nv === 'done') { pp.status = 'done'; pp.completedAt = Date.now(); pp.nextVisit = ''; pp.nextTime = ''; pp.nextPlan = ''; msg = 'Visit saved · case completed'; }
            else if (st.nv === 'none') { pp.nextVisit = ''; pp.nextTime = ''; pp.nextPlan = ''; }
            else {
              pp.status = 'active'; pp.nextVisit = $('#nv-date', s).value; pp.nextTime = $('#nv-time', s).value; pp.nextPlan = $('#nv-plan', s).value.trim();
              if (pp.nextVisit) { msg = 'Saved · next visit ' + relDay(pp.nextVisit); action = { label: 'Add to Calendar', act: 'ics', id: pid }; }
            }
            await dbPut('patients', pp); upsert(S.patients, pp);
          } else {
            const cur = pById(pid);
            if (cur.beforePhoto !== baIds.beforePhoto || cur.afterPhoto !== baIds.afterPhoto) { const pp = Object.assign({}, cur, baIds, { updatedAt: Date.now() }); await dbPut('patients', pp); upsert(S.patients, pp); }
          }
          closeSheet(); rerender(); toast(msg, action);
        } catch (e) {
          console.error(e); btn.disabled = false; prog.hidden = false; prog.textContent = 'Could not save: ' + (e.message || e);
        }
      };
      return () => st.added.forEach(a => { if (a.url) URL.revokeObjectURL(a.url); });
    });
}
async function deletePhoto(id) {
  await dbDel('photos', id); await dbDel('images', id);
  S.photos = S.photos.filter(x => x.id !== id);
  if (thumbCache.has(id)) { URL.revokeObjectURL(thumbCache.get(id)); thumbCache.delete(id); }
  if (fullCache.has(id)) { URL.revokeObjectURL(fullCache.get(id)); fullCache.delete(id); }
}
async function deleteVisit(id) {
  for (const ph of S.photos.filter(x => x.visitId === id)) await deletePhoto(ph.id);
  await dbDel('visits', id); S.visits = S.visits.filter(x => x.id !== id);
}

/* next visit sheet */
function openNextVisitSheet(pid) {
  const p = pById(pid); if (!p) return;
  const gap = Number(S.settings.gapDays) || 7;
  const lastV = visitsOf(pid).slice(-1)[0];
  const def = p.nextVisit || addDays(lastV ? (lastV.date > today() ? lastV.date : today()) : today(), lastV ? gap : 0);
  openSheet(`<h2>Next visit · ${esc(p.name)}</h2>${datalists()}
    <div class="grid2"><label>Date<input id="n-date" type="date" value="${esc(def)}"></label><label>Time<input id="n-time" type="time" value="${esc(p.nextTime || '')}"></label></div>
    <label>Plan<input id="n-plan" list="dl-steps" value="${esc(p.nextPlan || '')}" placeholder="e.g. Cleaning & shaping" autocomplete="off"></label>
    <div class="sheet-actions"><button class="btn ghost" id="n-clear">${p.nextVisit ? 'Remove' : 'Cancel'}</button><button class="btn primary" id="n-save">Save</button></div>`,
    s => {
      const save = async (clear) => {
        const pp = Object.assign({}, p, { updatedAt: Date.now(), status: 'active' });
        if (clear) { pp.nextVisit = ''; pp.nextTime = ''; pp.nextPlan = ''; }
        else { pp.nextVisit = $('#n-date', s).value; pp.nextTime = $('#n-time', s).value; pp.nextPlan = $('#n-plan', s).value.trim(); if (!pp.nextVisit) { toast('Pick a date'); return; } }
        await dbPut('patients', pp); upsert(S.patients, pp); closeSheet(); rerender();
        toast(clear ? 'Next visit removed' : 'Booked for ' + relDay(pp.nextVisit), clear ? null : { label: 'Add to Calendar', act: 'ics', id: pp.id });
      };
      $('#n-save', s).onclick = () => save(false);
      $('#n-clear', s).onclick = () => p.nextVisit ? save(true) : closeSheet();
    });
}

/* book from calendar */
function openBookSheet(d) {
  const act = S.patients.filter(isActive).sort((a, b) => a.name.localeCompare(b.name));
  let chosen = null;
  openSheet(`<h2>Book for ${esc(relDay(d) === fmtDate(d) ? fmtDate(d) : relDay(d) + ', ' + fmtDate(d))}</h2>${datalists()}
    ${act.length ? `<div class="search" style="margin:0">${I.search}<input id="b-q" type="search" placeholder="Find patient" autocomplete="off"></div>
    <div class="pick-list" id="b-list"></div>` : `<div class="empty">No patients in progress yet.</div>`}
    <div class="grid2"><label>Date<input id="b-date" type="date" value="${esc(d)}"></label><label>Time<input id="b-time" type="time"></label></div>
    <label>Plan<input id="b-plan" list="dl-steps" placeholder="e.g. Obturation" autocomplete="off"></label>
    <div class="sheet-actions"><button class="btn ghost" data-act="newPatient" data-d="${d}">New patient</button><button class="btn primary" id="b-save">Book</button></div>`,
    s => {
      const draw = () => {
        const q = ($('#b-q', s)?.value || '');
        const l = $('#b-list', s); if (!l) return;
        const rows = act.filter(p => matchQ(p, q));
        l.innerHTML = rows.length ? rows.map(p => `<div class="row ${chosen === p.id ? 'on' : ''}" data-pick="${p.id}"><div class="avatar">${esc(initials(p.name))}</div><div class="grow"><div class="t">${esc(p.name)}</div><div class="s">${[p.tooth && 'Tooth ' + p.tooth, p.nextVisit && 'Booked ' + fmtDate(p.nextVisit)].filter(Boolean).map(esc).join(' · ') || '&nbsp;'}</div></div>${chosen === p.id ? I.check : ''}</div>`).join('') : '<div class="empty">No match.</div>';
      };
      draw();
      $('#b-q', s)?.addEventListener('input', draw);
      $('#b-list', s)?.addEventListener('click', e => {
        const r = e.target.closest('[data-pick]'); if (!r) return; chosen = r.dataset.pick;
        const p = pById(chosen); if (p.nextTime) $('#b-time', s).value = p.nextTime; if (p.nextPlan) $('#b-plan', s).value = p.nextPlan; draw();
      });
      $('#b-save', s).onclick = async () => {
        if (!chosen) { toast('Choose a patient first'); return; }
        const pp = Object.assign({}, pById(chosen), { nextVisit: $('#b-date', s).value || d, nextTime: $('#b-time', s).value, nextPlan: $('#b-plan', s).value.trim(), status: 'active', updatedAt: Date.now() });
        await dbPut('patients', pp); upsert(S.patients, pp); closeSheet(); rerender();
        toast('Booked ' + pp.name, { label: 'Add to Calendar', act: 'ics', id: pp.id });
      };
    });
}
function openPickPatientForVisit(d) {
  const all = S.patients.slice().sort((a, b) => (isActive(b) - isActive(a)) || a.name.localeCompare(b.name));
  openSheet(`<h2>Log a visit on ${esc(fmtDate(d))}</h2>
    <div class="search" style="margin:0">${I.search}<input id="lp-q" type="search" placeholder="Find patient" autocomplete="off"></div>
    <div class="pick-list" id="lp-list"></div>
    <div class="sheet-actions"><button class="btn ghost" data-act="closeSheet">Cancel</button><button class="btn primary" data-act="newPatient" data-d="">New patient</button></div>`,
    s => {
      const draw = () => {
        const rows = all.filter(p => matchQ(p, $('#lp-q', s).value));
        $('#lp-list', s).innerHTML = rows.length ? rows.map(p => `<div class="row" data-pick="${p.id}"><div class="avatar">${esc(initials(p.name))}</div><div class="grow"><div class="t">${esc(p.name)}</div><div class="s">${esc([p.tooth && 'Tooth ' + p.tooth, p.mr && 'MR ' + p.mr].filter(Boolean).join(' · ')) || '&nbsp;'}</div></div></div>`).join('') : '<div class="empty">No patients yet.</div>';
      };
      draw(); $('#lp-q', s).addEventListener('input', draw);
      $('#lp-list', s).addEventListener('click', e => { const r = e.target.closest('[data-pick]'); if (!r) return; closeSheet(); openVisitSheet(r.dataset.pick, null, d); });
    });
}

/* ---------- Portfolio ---------- */
function viewPortfolio() {
  setHeader('Portfolio');
  const segs = [['all', 'All cases'], ['done', 'Completed'], ['active', 'In progress']];
  return `<div class="search">${I.search}<input id="pf-q" type="search" placeholder="Search name, tooth, diagnosis" value="${esc(S.pfQuery)}" autocomplete="off"></div>
    <div class="seg">${segs.map(([k, l]) => `<button class="${S.pfFilter === k ? 'on' : ''}" data-act="pfFilter" data-f="${k}">${l}</button>`).join('')}</div>
    <div id="pf-list">${portfolioGridHtml()}</div>`;
}
function portfolioGridHtml() {
  let list = S.patients.filter(p => S.photos.some(x => x.patientId === p.id) && matchQ(p, S.pfQuery));
  if (S.pfFilter === 'done') list = list.filter(p => !isActive(p));
  if (S.pfFilter === 'active') list = list.filter(isActive);
  list.sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
  if (!list.length) return `<div class="card empty">${S.photos.length ? 'No cases match.' : 'Cases with photos show up here. Add a visit with photos to start your portfolio.'}</div>`;
  return `<div class="pf-grid">${list.map(p => {
    const ph = photosOfPatient(p.id), ba = beforeAfter(p.id); const cover = ba.after || ph.find(x => x.step === 'Post-op') || ph.find(x => x.step === 'Obturation') || ph[0];
    const coverHtml = ba.before && ba.after
      ? `<div class="pf-cover split"><img src="${thumbUrl(ba.before)}" alt="" loading="lazy"><img src="${thumbUrl(ba.after)}" alt="" loading="lazy"><span class="n">${ph.length}</span><span class="ba-mini">Before · After</span></div>`
      : `<div class="pf-cover">${cover ? `<img src="${thumbUrl(cover)}" alt="" loading="lazy">` : I.tooth}<span class="n">${ph.length}</span></div>`;
    return `<div class="pf-card" data-go="#/case/${p.id}">${coverHtml}
      <div class="pf-meta"><div class="t" style="white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${esc(p.name)}</div><div class="s">${esc([p.tooth && 'Tooth ' + p.tooth, isActive(p) ? 'In progress' : 'Completed'].filter(Boolean).join(' · '))}</div></div></div>`;
  }).join('')}</div>`;
}
function viewCase(id) {
  const p = pById(id);
  if (!p) { setHeader('Case', '#/portfolio'); return `<div class="card empty">Case not found.</div>`; }
  setHeader(p.name, '#/portfolio', `<button class="hdr-btn" data-act="caseSheet" data-id="${p.id}" aria-label="Case PDF">${I.file}</button>`);
  const ph = photosOfPatient(p.id);
  const groups = [];
  ph.forEach(x => { let g = groups.find(y => y.step === x.step); if (!g) { g = { step: x.step, items: [] }; groups.push(g); } g.items.push(x); });
  let h = `<div class="card"><div class="t" style="font-size:18px">${esc(p.name)}</div>
    <div class="s" style="white-space:normal">${esc([p.tooth && 'Tooth ' + p.tooth, p.diagnosis, p.supervisor && 'Supervisor: ' + p.supervisor].filter(Boolean).join(' · '))}</div>
    <div class="btn-row" style="margin-top:10px"><button class="btn soft" data-go="#/patient/${p.id}">Open patient</button><button class="btn ghost" data-act="caseSheet" data-id="${p.id}">${I.file} Case PDF</button></div></div>`;
  if (!groups.length) h += `<div class="card empty">No photos yet.</div>`;
  else h += baCardHtml(p.id);
  h += `<div class="card">` + groups.map((g, i) => `<div class="step-sec"><h4><i>${i + 1}</i>${esc(g.step)} <span class="muted small">(${g.items.length})</span></h4>
    <div class="ph-grid">${g.items.map(x => thumbHtml(x, 'case:' + p.id)).join('')}</div></div>`).join('') + `</div>`;
  return h;
}

function baCardHtml(pid) {
  const { before, after, autoB, autoA } = beforeAfter(pid);
  const fig = (ph, label, auto) => ph
    ? `<figure data-act="view" data-id="${ph.id}" data-list="case:${pid}"><img src="${thumbUrl(ph)}" data-full="${ph.id}" alt=""><span class="tag">${label}</span><figcaption>${esc(ph.step)} · ${esc(fmtDate(vById(ph.visitId)?.date || ''))}${auto ? ' · auto' : ''}</figcaption></figure>`
    : `<figure class="none"><span class="tag">${label}</span><div class="empty-ba">No ${label.toLowerCase()} photo yet</div></figure>`;
  return `<div class="card"><h3><span class="sp">Before &amp; After</span>${before && after ? `<button class="chip solid" data-act="shareBA" data-id="${pid}">${I.share.replace('width="20" height="20"', 'width="14" height="14"')} Share image</button>` : ''}</h3>
    <div class="ba">${fig(before, 'BEFORE', autoB)}${fig(after, 'AFTER', autoA)}</div>
    <div class="muted small" style="margin-top:8px">Choose them while logging a visit (tap Before / After under a photo), or open any photo here and tap Before or After.</div></div>`;
}
async function composeBA(pid) {
  const p = pById(pid), { before, after } = beforeAfter(pid);
  const load = async ph => { const u = (await fullUrl(ph.id)) || thumbUrl(ph); return new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = () => rej(new Error('photo not readable')); i.src = u; }); };
  const [a, b] = await Promise.all([load(before), load(after)]);
  const H = 1200, pad = 40, gap = 24, foot = 110;
  const wa = Math.round(a.naturalWidth * H / a.naturalHeight), wb = Math.round(b.naturalWidth * H / b.naturalHeight);
  const W = pad * 2 + wa + gap + wb, c = document.createElement('canvas'); c.width = W; c.height = pad * 2 + H + foot;
  const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height);
  x.drawImage(a, pad, pad, wa, H); x.drawImage(b, pad + wa + gap, pad, wb, H);
  const font = w => `${w} 44px -apple-system, "Helvetica Neue", Helvetica, Arial, sans-serif`;
  const tag = (t, X) => { x.font = font('700'); const tw = x.measureText(t).width; x.fillStyle = 'rgba(20,40,75,.9)'; x.beginPath(); if (x.roundRect) x.roundRect(X + 20, pad + 20, tw + 40, 70, 14); else x.rect(X + 20, pad + 20, tw + 40, 70); x.fill(); x.fillStyle = '#fff'; x.fillText(t, X + 40, pad + 70); };
  tag('BEFORE', pad); tag('AFTER', pad + wa + gap);
  x.font = font('600'); x.fillStyle = '#14284B';
  x.fillText([p.tooth && 'Tooth ' + p.tooth, p.diagnosis].filter(Boolean).join(' · ') || 'Root canal treatment', pad, pad + H + 72);
  if (S.settings.doctor) { x.textAlign = 'right'; x.fillStyle = '#5F6B7D'; x.fillText('Dr. ' + S.settings.doctor, W - pad, pad + H + 72); }
  return new Promise((res, rej) => c.toBlob(bl => bl ? res(bl) : rej(new Error('could not make image')), 'image/jpeg', 0.9));
}
function openShareBA(pid) {
  const p = pById(pid);
  openSheet(`<h2>Before &amp; After</h2><div class="progress" id="sb-prog">Preparing image…</div><div id="sb-prev"></div>
    <p class="muted small" style="margin:8px 0 0">Shows the tooth and diagnosis only, not the patient's name.</p>
    <div class="sheet-actions"><button class="btn ghost" data-act="closeSheet">Close</button><button class="btn primary" id="sb-go" disabled>${I.share} Share / Save</button></div>`, sh => {
    let url = null;
    composeBA(pid).then(blob => {
      url = URL.createObjectURL(blob); $('#sb-prog', sh).hidden = true;
      $('#sb-prev', sh).innerHTML = `<img src="${url}" alt="" style="width:100%;border-radius:12px;display:block;border:1px solid var(--g200)">`;
      const b = $('#sb-go', sh); b.disabled = false;
      b.onclick = () => saveFile(blob, `before-after${p.tooth ? '-tooth-' + String(p.tooth).replace(/[^\d]+/g, '-') : ''}.jpg`, 'Before & After');
    }).catch(e => { $('#sb-prog', sh).textContent = 'Could not make the image: ' + e.message; });
    return () => { if (url) URL.revokeObjectURL(url); };
  });
}

/* ---------- Viewer ---------- */
const VW = { list: [], idx: 0 };
function listFor(key) {
  const [k, id] = key.split(':');
  if (k === 'visit') return photosOfVisit(id);
  if (k === 'case' || k === 'patient') return photosOfPatient(id);
  return [];
}
function openViewer(key, photoId) {
  VW.list = listFor(key); VW.idx = Math.max(0, VW.list.findIndex(x => x.id === photoId));
  if (!VW.list.length) return;
  const v = $('#viewer'); v.hidden = false; $('#toast').hidden = true; document.body.style.overflow = 'hidden';
  $('[data-act="vw-close"]', v).innerHTML = I.x; $('[data-act="vw-share"]', v).innerHTML = I.share; $('[data-act="vw-del"]', v).innerHTML = I.trash;
  $('[data-act="vw-prev"]', v).innerHTML = I.left; $('[data-act="vw-next"]', v).innerHTML = I.right;
  showViewer();
}
async function showViewer() {
  const ph = VW.list[VW.idx]; if (!ph) { closeViewer(); return; }
  const img = $('#vw-img'); img.src = thumbUrl(ph);
  const p = pById(ph.patientId), v = vById(ph.visitId);
  $('#vw-count').textContent = `${VW.idx + 1} / ${VW.list.length}`;
  $('#vw-cap').innerHTML = `<b>${esc(ph.step)}</b> · ${esc(p ? p.name : '')}${p && p.tooth ? ' · ' + esc(p.tooth) : ''}<br><span style="opacity:.7">${v ? esc(fmtLong(v.date)) : ''}</span>`;
  const sel = $('#vw-step'); const steps = S.settings.steps.includes(ph.step) ? S.settings.steps : [...S.settings.steps, ph.step];
  sel.innerHTML = steps.map(x => `<option ${x === ph.step ? 'selected' : ''}>${esc(x)}</option>`).join('');
  const ba = beforeAfter(ph.patientId);
  $$('#viewer [data-act="vw-ba"]').forEach(b => b.classList.toggle('on', (b.dataset.k === 'before' ? ba.before : ba.after)?.id === ph.id));
  $('[data-act="vw-prev"]').style.visibility = VW.idx > 0 ? 'visible' : 'hidden';
  $('[data-act="vw-next"]').style.visibility = VW.idx < VW.list.length - 1 ? 'visible' : 'hidden';
  const u = await fullUrl(ph.id);
  if (u && VW.list[VW.idx] === ph) img.src = u;
}
function closeViewer() { $('#viewer').hidden = true; document.body.style.overflow = ''; $('#vw-img').removeAttribute('src'); clearFullCache(); rerender(); }
$('#vw-step').addEventListener('change', async e => {
  const ph = VW.list[VW.idx]; if (!ph) return;
  const n = Object.assign({}, ph, { step: e.target.value }); await dbPut('photos', n); upsert(S.photos, n); VW.list[VW.idx] = n; showViewer(); toast('Step updated');
});
(() => {
  const st = $('#vw-stage'); let x0 = null;
  st.addEventListener('touchstart', e => { x0 = e.touches[0].clientX; }, { passive: true });
  st.addEventListener('touchend', e => {
    if (x0 === null) return; const dx = e.changedTouches[0].clientX - x0; x0 = null;
    if (dx < -50 && VW.idx < VW.list.length - 1) { VW.idx++; showViewer(); }
    else if (dx > 50 && VW.idx > 0) { VW.idx--; showViewer(); }
  });
})();

/* ---------- Stats ---------- */
function bars(entries) {
  const max = Math.max(1, ...entries.map(e => e[1]));
  return entries.length ? entries.map(([l, n]) => `<div class="bar"><span class="bl">${esc(l)}</span><span class="bt"><i style="width:${Math.round(n / max * 100)}%"></i></span><span class="bv">${n}</span></div>`).join('') : '<div class="empty">Nothing yet.</div>';
}
function countBy(arr, fn) { const m = {}; arr.forEach(x => { const k = fn(x); if (k) m[k] = (m[k] || 0) + 1; }); return Object.entries(m).sort((a, b) => b[1] - a[1]); }
function toothType(t) {
  const n = String(t || '').match(/\d{2}/); if (!n) return null;
  const d = Number(n[0][1]); const q = Number(n[0][0]); const arch = (q === 1 || q === 2) ? 'Upper' : (q === 3 || q === 4) ? 'Lower' : '';
  const ty = d <= 3 ? 'anterior' : d <= 5 ? 'premolar' : 'molar';
  return arch ? `${arch} ${ty}` : null;
}
function viewStats() {
  setHeader('Stats');
  const P = S.patients, done = P.filter(p => !isActive(p)).length;
  const ym = dstr(new Date()).slice(0, 7);
  const months = []; for (let i = 5; i >= 0; i--) { const d = new Date(); d.setDate(1); d.setMonth(d.getMonth() - i); months.push(dstr(d).slice(0, 7)); }
  const started = months.map(m => [m, P.filter(p => (p.startDate || '').startsWith(m)).length]);
  const completedM = months.map(m => P.filter(p => p.completedAt && dstr(new Date(p.completedAt)).startsWith(m)).length);
  const maxS = Math.max(1, ...started.map(x => x[1]), ...completedM);
  const mlabel = m => parseD(m + '-01').toLocaleDateString('en-GB', { month: 'short' });
  return `<div class="tiles">
      <div class="tile"><b>${P.length}</b><span>Total cases</span></div>
      <div class="tile"><b>${P.length - done}</b><span>In progress</span></div>
      <div class="tile"><b>${done}</b><span>Completed</span></div>
      <div class="tile"><b>${S.visits.length}</b><span>Visits</span></div>
      <div class="tile"><b>${S.photos.length}</b><span>Photos</span></div>
      <div class="tile"><b>${S.visits.filter(v => v.date.startsWith(ym)).length}</b><span>Visits this month</span></div></div>
    <div class="two-col"><div>
    <div class="card"><h3>Last 6 months</h3>
      <div class="cols">${started.map(([m, n], i) => `<div><b>${n}</b><i style="height:${Math.round(n / maxS * 80)}%"></i><span>${mlabel(m)}</span></div>`).join('')}</div>
      <div class="muted small" style="margin-top:6px;text-align:center">New cases started per month · ${completedM.reduce((a, b) => a + b, 0)} completed in this period</div></div>
    <div class="card"><h3>By tooth type</h3>${bars(countBy(P, p => toothType(p.tooth)))}</div></div><div>
    <div class="card"><h3>By diagnosis</h3>${bars(countBy(P, p => p.diagnosis))}</div>
    <div class="card"><h3>By supervisor</h3>${bars(countBy(P, p => p.supervisor))}</div>
    <div class="card"><h3>Steps photographed</h3>${bars(countBy(S.photos, x => x.step))}</div></div></div>`;
}

/* ---------- Settings ---------- */
function viewSettings() {
  setHeader('Settings');
  const s = S.settings;
  const th = s.theme || 'system';
  const sun = svg('<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>');
  const moon = svg('<path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z"/>');
  const auto = svg('<rect x="2" y="4" width="20" height="13" rx="2"/><path d="M8 21h8M12 17v4"/>');
  return `<div class="two-col"><div>
    <div class="card"><h3>Appearance</h3>
      <div class="theme-seg">${[['system', 'System', auto], ['light', 'Light', sun], ['dark', 'Dark', moon]].map(([k, l, ic]) => `<button class="${th === k ? 'on' : ''}" data-act="setTheme" data-t="${k}">${ic}${l}</button>`).join('')}</div>
      <div class="muted small" style="margin-top:8px">System follows your iPhone's Light/Dark setting automatically.</div></div>
    <div class="card"><h3>You</h3>
      <label>Your name (shown as Dr. …)<input id="s-doc" value="${esc(s.doctor)}" placeholder="e.g. Dr. Soleha Hayat" autocomplete="off"></label>
      <label>Hospital / department (printed on case sheets)<input id="s-clinic" value="${esc(s.clinic || '')}" placeholder="e.g. Operative Dentistry, PIMS" autocomplete="off"></label>
      <label>Default gap to next visit (days)<input id="s-gap" type="number" inputmode="numeric" min="1" max="90" value="${esc(s.gapDays)}"></label></div>
    <div class="card"><h3>Treatment steps</h3>
      <div class="muted small">One per line. Used for visit chips and photo labels.</div>
      <label style="margin-top:6px"><textarea id="s-steps" rows="9">${esc(s.steps.join('\n'))}</textarea></label></div>
    <div class="card"><h3>WhatsApp reminder message</h3>
      <div class="muted small">Opens WhatsApp with this text ready; you press send. Fill-ins: {name} {date} {time} {tooth} {doctor}</div>
      <label style="margin-top:6px"><textarea id="s-wa" rows="4">${esc(s.waTemplate)}</textarea></label>
      <button class="btn primary block" id="s-save" style="margin-top:12px">Save settings</button></div>
    </div><div>
    <div class="card"><h3>Backup</h3>
      <div class="muted small">All patients and photos live only on this device. Save a backup file to iCloud Drive / Files regularly, and use it to move to a new phone.</div>
      <div class="s" style="margin:8px 0;white-space:normal">Last backup: <b>${s.lastBackup ? esc(fmtLong(dstr(new Date(s.lastBackup)))) : 'never'}</b></div>
      <div class="btn-row"><button class="btn primary" id="s-backup">${I.download} Save backup</button><div class="btn ghost filebtn">${I.upload} Restore<input type="file" accept=".json,application/json" id="s-restore" aria-label="Restore from backup"></div></div>
      <div class="progress" id="s-prog" hidden></div></div>
    <div class="card"><h3>Export</h3>
      <div class="muted small">Patient table as a spreadsheet file (opens in Numbers, Excel, or import into Notion).</div>
      <button class="btn ghost block" data-act="csv" style="margin-top:10px">${I.file} Export patient table (CSV)</button></div>
    <div class="card"><h3>Storage</h3><div class="s" id="s-storage" style="white-space:normal">Checking…</div></div>
    <div class="card"><h3>Install on iPhone / iPad</h3>
      <div class="small" style="line-height:1.5">1. Open this page in <b>Safari</b>.<br>2. Tap <b>Share</b> → <b>Add to Home Screen</b> (you can rename it).<br>3. Always open it from the Home Screen icon — that copy keeps its own data.<br>Status: <b>${isStandalone() ? 'running as installed app ✓' : 'running in browser'}</b></div></div>
    <div class="muted small" style="text-align:center;margin:8px 0 4px">Endo Portfolio v${APP_VERSION}</div></div></div>`;
}
function mountSettings() {
  const saveAll = async (quiet) => {
    const steps = $('#s-steps').value.split('\n').map(x => x.trim()).filter(Boolean);
    S.settings = Object.assign({}, S.settings, {
      doctor: $('#s-doc').value.trim().replace(/^dr\.?\s*/i, ''), clinic: $('#s-clinic').value.trim(), gapDays: Math.max(1, Math.min(90, Number($('#s-gap').value) || 7)),
      steps: steps.length ? [...new Set(steps)] : DEFAULT_STEPS.slice(), waTemplate: $('#s-wa').value.trim() || DEFAULT_SETTINGS.waTemplate
    });
    await saveSettings(); toast('Saved');
  };
  // save automatically when a field is changed (no need to press the button)
  ['#s-doc', '#s-clinic', '#s-gap', '#s-steps', '#s-wa'].forEach(sel => $(sel).addEventListener('change', () => saveAll(true)));
  $('#s-doc').addEventListener('input', () => { clearTimeout(mountSettings._t); mountSettings._t = setTimeout(() => saveAll(true), 800); });
  $('#s-save').onclick = async () => { await saveAll(); rerender(); };
  $('#s-backup').onclick = () => runBackup($('#s-prog'), $('#s-backup'), null);
  $('#s-restore').addEventListener('change', e => { const f = e.target.files[0]; e.target.value = ''; if (f) restoreBackup(f); });
  (async () => {
    const el = $('#s-storage'); if (!el) return;
    let txt = `${S.patients.length} patients · ${S.visits.length} visits · ${S.photos.length} photos.`;
    try {
      if (navigator.storage && navigator.storage.estimate) {
        const e = await navigator.storage.estimate();
        txt += ` Using about ${(e.usage / 1048576).toFixed(1)} MB${e.quota ? ' of ' + (e.quota / 1073741824).toFixed(1) + ' GB available' : ''}.`;
      }
      if (navigator.storage && navigator.storage.persisted) txt += (await navigator.storage.persisted()) ? ' Storage is protected from automatic clean-up.' : '';
    } catch (_) { }
    el.textContent = txt;
  })();
}
const saveSettings = () => dbPut('settings', S.settings);

/* backup / restore / csv */
const abToB64 = ab => new Promise(res => { const r = new FileReader(); r.onload = () => res(String(r.result).split(',')[1] || ''); r.readAsDataURL(new Blob([ab])); });
async function b64ToAb(b64) { const r = await fetch('data:application/octet-stream;base64,' + b64); return r.arrayBuffer(); }
async function buildBackup(prog) {
  const say = t => { if (prog) { prog.hidden = false; prog.textContent = t; } };
  say('Preparing backup…');
  const parts = [];
  const { lastBackup, backupDismissedAt, tipDismissed, theme, onboarded, backupSnoozeUntil, ...settings } = S.settings;
  parts.push(`{"app":"endo-portfolio","format":1,"exportedAt":${JSON.stringify(new Date().toISOString())},"settings":${JSON.stringify(settings)},"patients":${JSON.stringify(S.patients)},"visits":${JSON.stringify(S.visits)},"photos":[`);
  for (let i = 0; i < S.photos.length; i++) {
    say(`Packing photo ${i + 1} of ${S.photos.length}…`);
    const ph = S.photos[i]; const img = await dbGet('images', ph.id);
    const { thumb, ...meta } = ph;
    parts.push((i ? ',' : '') + JSON.stringify(Object.assign(meta, { thumb: await abToB64(thumb), full: img ? await abToB64(img.data) : null })));
  }
  parts.push(']}');
  return new Blob(parts, { type: 'application/json' });
}
/* builds the backup, opens the Share sheet (Save to Files). If iPhone wants a fresh tap
   after the packing time, the button turns into "Save file" for one more tap. */
async function runBackup(prog, btn, onDone) {
  const say = t => { if (prog) { prog.hidden = false; prog.textContent = t; } };
  const label = btn.innerHTML; btn.disabled = true;
  try {
    const blob = await buildBackup(prog);
    const name = `endo-backup-${today()}.json`, mb = (blob.size / 1048576).toFixed(1);
    const finish = async () => {
      S.settings.lastBackup = Date.now(); S.settings.backupSnoozeUntil = null; await saveSettings();
      toast('Backup saved'); if (onDone) onDone(); rerender();
    };
    say(`Backup ready (${mb} MB)`);
    const r = await saveFile(blob, name, 'Endo Portfolio backup');
    if (r === true) return finish();
    btn.disabled = false;
    if (r === 'needs-tap') {
      say(`Backup ready (${mb} MB) — tap Save file, then Save to Files`);
      btn.innerHTML = `${I.download} Save file`;
      btn.onclick = async () => { const r2 = await saveFile(blob, name, 'Endo Portfolio backup'); if (r2 === true) finish(); };
    } else { say('Backup not saved — tap the button to try again.'); btn.innerHTML = label; }
  } catch (e) { console.error(e); btn.disabled = false; btn.innerHTML = label; say('Backup failed: ' + (e.message || e)); }
}
const changedSince = ms => { ms = ms || 0; return S.patients.some(p => (p.updatedAt || p.createdAt || 0) > ms) || S.visits.some(v => (v.updatedAt || v.createdAt || 0) > ms) || S.photos.some(x => (x.createdAt || 0) > ms); };
function backupDue() {
  const st = S.settings;
  if (!st.onboarded || !S.patients.length || !changedSince(st.lastBackup)) return false;
  if (st.lastBackup && Date.now() - st.lastBackup < 7 * 864e5) return false;
  if (st.backupSnoozeUntil && Date.now() < st.backupSnoozeUntil) return false;
  return true;
}
function maybeBackupPrompt() { if (backupDue() && $('#sheet-wrap').hidden && $('#viewer').hidden) openBackupPrompt(); }
function openBackupPrompt() {
  const st = S.settings, days = st.lastBackup ? Math.floor((Date.now() - st.lastBackup) / 864e5) : null;
  openSheet(`<div class="ob-icon">${I.download}</div>
    <h2 style="text-align:center">Time to back up</h2>
    <p class="muted" style="text-align:center;margin:-4px 0 10px">${st.lastBackup ? `Last backup was ${days} days ago.` : `You haven't saved a backup yet.`} ${S.patients.length} patient${S.patients.length === 1 ? '' : 's'} and ${S.photos.length} photo${S.photos.length === 1 ? '' : 's'} are only on this phone.</p>
    <p class="small" style="margin:0">Tap <b>Save backup</b>, then choose <b>Save to Files</b> → <b>iCloud Drive</b>. It only takes a few seconds.</p>
    <div class="progress" id="bk-prog" hidden></div>
    <div class="sheet-actions"><button class="btn ghost" id="bk-later">Later</button><button class="btn primary" id="bk-go">${I.download} Save backup</button></div>`,
    sh => {
      $('#bk-later', sh).onclick = async () => { S.settings.backupSnoozeUntil = Date.now() + 864e5; await saveSettings(); closeSheet(); toast("OK, I'll ask again tomorrow"); };
      $('#bk-go', sh).onclick = () => runBackup($('#bk-prog', sh), $('#bk-go', sh), closeSheet);
    });
}
async function restoreBackup(file) {
  const prog = $('#s-prog'); if (prog) { prog.hidden = false; prog.textContent = 'Reading backup…'; }
  try {
    const data = JSON.parse(await file.text());
    if (data.app !== 'endo-portfolio') throw new Error('This is not an Endo Portfolio backup file');
    if (!confirm(`Restore ${data.patients.length} patients, ${data.visits.length} visits and ${data.photos.length} photos? Existing cases are kept; matching ones are replaced by the backup copy.`)) { if (prog) prog.hidden = true; return; }
    await dbPutMany('patients', data.patients); await dbPutMany('visits', data.visits);
    for (let i = 0; i < data.photos.length; i++) {
      if (prog) prog.textContent = `Restoring photo ${i + 1} of ${data.photos.length}…`;
      const { full, thumb, ...meta } = data.photos[i];
      if (full) await dbPut('images', { id: meta.id, data: await b64ToAb(full), type: 'image/jpeg' });
      await dbPut('photos', Object.assign(meta, { thumb: await b64ToAb(thumb) }));
    }
    if (data.settings) { S.settings = Object.assign({}, S.settings, data.settings, { key: 'settings' }); await saveSettings(); }
    await loadAll(); toast('Backup restored'); rerender();
  } catch (e) { console.error(e); toast('Restore failed: ' + e.message); if (prog) prog.textContent = 'Restore failed: ' + e.message; }
}
function doCsv() {
  const cols = ['Date started', 'Name', 'Age', 'Gender', 'Phone', 'MR/OPD no.', 'Tooth', 'Diagnosis', 'Supervisor', 'Status', 'Visits', 'Last visit', 'Next visit', 'Next time', 'Next plan', 'Remarks'];
  const q = x => { const s = String(x ?? ''); return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };
  const rows = S.patients.slice().sort((a, b) => (a.startDate || '').localeCompare(b.startDate || '')).map(p => {
    const vs = visitsOf(p.id);
    return [p.startDate, p.name, p.age, p.gender, p.phone, p.mr, p.tooth, p.diagnosis, p.supervisor, isActive(p) ? 'In progress' : 'Completed', vs.length, vs.length ? vs[vs.length - 1].date : '', p.nextVisit, p.nextTime, p.nextPlan, p.remarks].map(q).join(',');
  });
  const blob = new Blob(['\ufeff' + [cols.join(','), ...rows].join('\r\n')], { type: 'text/csv' });
  saveFile(blob, `endo-patients-${today()}.csv`, 'Patient table');
}

/* case sheet (print → PDF) */
async function caseSheet(pid) {
  const p = pById(pid); if (!p) return;
  toast('Preparing case sheet…');
  const vs = visitsOf(pid);
  const rows = [['Patient', p.name], ['Age / Gender', [p.age, p.gender].filter(Boolean).join(' / ')], ['MR / OPD no.', p.mr], ['Phone', p.phone], ['Tooth', p.tooth], ['Diagnosis', p.diagnosis], ['Supervisor', p.supervisor], ['Date started', p.startDate && fmtLong(p.startDate)], ['Status', isActive(p) ? 'In progress' : 'Completed'], ['Remarks', p.remarks]].filter(r => r[1]);
  const urls = {};
  for (const ph of S.photos.filter(x => x.patientId === pid)) urls[ph.id] = await fullUrl(ph.id) || thumbUrl(ph);
  const html = `<h1>Root Canal Case Sheet</h1><div class="ph">${S.settings.doctor ? 'Dr. ' + esc(S.settings.doctor) + ' · ' : ''}${S.settings.clinic ? esc(S.settings.clinic) + ' · ' : ''}Printed ${esc(fmtLong(today()))}</div>
    <table>${rows.map(([k, v]) => `<tr><td>${esc(k)}</td><td>${esc(v)}</td></tr>`).join('')}</table>
    ${(() => { const ba = beforeAfter(pid); return ba.before || ba.after ? `<h2>Before &amp; After</h2><div class="pimgs">${[['Before', ba.before], ['After', ba.after]].filter(x => x[1]).map(([l, x]) => `<figure class="pba"><img src="${urls[x.id]}" alt=""><figcaption>${l} · ${esc(x.step)}</figcaption></figure>`).join('')}</div>` : ''; })()}
    <h2>Treatment record</h2>
    ${vs.map((v, i) => { const ph = photosOfVisit(v.id).sort((a, b) => stepIndex(a.step) - stepIndex(b.step)); return `<div class="pv"><b>Visit ${i + 1} — ${esc(fmtLong(v.date))}</b>${v.steps.length ? ' · ' + esc(v.steps.join(', ')) : ''}${v.notes ? `<div>${esc(v.notes)}</div>` : ''}
      ${ph.length ? `<div class="pimgs">${ph.map(x => `<figure><img src="${urls[x.id]}" alt=""><figcaption>${esc(x.step)}</figcaption></figure>`).join('')}</div>` : ''}</div>`; }).join('') || '<div>No visits recorded.</div>'}`;
  const box = $('#print'); box.innerHTML = html;
  await Promise.all($$('img', box).map(img => img.decode ? img.decode().catch(() => { }) : Promise.resolve()));
  const prevTitle = document.title; document.title = `Case - ${p.name}${p.tooth ? ' - ' + p.tooth : ''}`;
  setTimeout(() => {
    window.print();
    setTimeout(() => { document.title = prevTitle; }, 1000);
  }, 100);
}
window.addEventListener('afterprint', () => { $('#print').innerHTML = ''; clearFullCache(); });

/* ---------- first-run welcome ---------- */
function openOnboarding() {
  const st = S.settings;
  let theme = st.theme || 'system';
  const sun = svg('<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>');
  const moon = svg('<path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z"/>');
  const auto = svg('<rect x="2" y="4" width="20" height="13" rx="2"/><path d="M8 21h8M12 17v4"/>');
  const step1 = () => `<div class="ob-icon">${I.tooth}</div>
    <h2 style="text-align:center">Welcome to Endo Portfolio</h2>
    <p class="muted" style="text-align:center;margin:-4px 0 6px">Your root canal cases, step photos and appointments in one place. Let's set it up.</p>
    <label>Your name<input id="ob-name" value="${esc(st.doctor)}" placeholder="e.g. Dr. Soleha Hayat" autocomplete="off"></label>
    <label>Hospital / department (optional)<input id="ob-clinic" value="${esc(st.clinic || '')}" placeholder="e.g. Operative Dentistry, PIMS" autocomplete="off"></label>
    <label>Usual gap between visits (days)<input id="ob-gap" type="number" inputmode="numeric" min="1" max="90" value="${esc(st.gapDays)}"></label>
    <div class="lbl">Appearance</div>
    <div class="theme-seg" id="ob-theme">${[['system', 'System', auto], ['light', 'Light', sun], ['dark', 'Dark', moon]].map(([k, l, ic]) => `<button type="button" class="${theme === k ? 'on' : ''}" data-t="${k}">${ic}${l}</button>`).join('')}</div>
    <div class="ob-dots"><i class="on"></i><i></i></div>
    <div class="sheet-actions"><button class="btn primary" id="ob-next">Next</button></div>`;
  const step2 = () => `<div class="ob-icon">${I.download}</div>
    <h2 style="text-align:center">Keep your cases safe</h2>
    <p style="margin:0 0 10px">Your patients and photos are saved <b>only on this ${/iPad/.test(navigator.userAgent) ? 'iPad' : 'phone'}</b>. Nothing is uploaded anywhere.</p>
    <div class="banner" style="margin:0 0 10px">${I.alert}<div>If the phone is lost, reset, or this app's icon is deleted, the data goes with it — unless you have a backup.</div></div>
    <p style="margin:0 0 6px"><b>How to back up:</b> Settings → <b>Save backup</b> → <b>Save to Files</b> → iCloud Drive. Once a week the app will pop up and ask you to save a backup — it takes a few taps.</p>
    <p class="muted small" style="margin:0">On a new phone: install the app, then Settings → Restore and pick the backup file.</p>
    <div class="ob-dots"><i></i><i class="on"></i></div>
    <div class="sheet-actions"><button class="btn ghost" id="ob-back">Back</button><button class="btn primary" id="ob-done">Start using the app</button></div>`;
  const mount1 = sh => {
    $('#ob-theme', sh).addEventListener('click', e => {
      const b = e.target.closest('[data-t]'); if (!b) return;
      theme = b.dataset.t; applyTheme(theme);
      $$('#ob-theme button', sh).forEach(x => x.classList.toggle('on', x === b));
    });
    $('#ob-next', sh).onclick = async () => {
      S.settings = Object.assign({}, S.settings, {
        doctor: $('#ob-name', sh).value.trim().replace(/^dr\.?\s*/i, ''), clinic: $('#ob-clinic', sh).value.trim(),
        gapDays: Math.max(1, Math.min(90, Number($('#ob-gap', sh).value) || 7)), theme
      });
      await saveSettings();
      sh.innerHTML = step2(); sh.scrollTop = 0; mount2(sh);
    };
  };
  const mount2 = sh => {
    $('#ob-back', sh).onclick = () => { sh.innerHTML = step1(); mount1(sh); };
    $('#ob-done', sh).onclick = async () => {
      S.settings.onboarded = true; S.settings.tipDismissed = S.settings.tipDismissed || isStandalone();
      await saveSettings(); closeSheet(); rerender();
      toast(S.settings.doctor ? `All set, Dr. ${S.settings.doctor}` : 'All set');
    };
  };
  openSheet(step1(), sh => { sheetLocked = true; mount1(sh); });
}

/* ---------- global events ---------- */
document.addEventListener('click', async e => {
  if (e.target.closest('a[href]') && !e.target.closest('[data-act]')) return; // real links (tel:, wa.me, tabs)
  const a = e.target.closest('[data-act]');
  if (a) {
    const act = a.dataset.act, id = a.dataset.id, d = a.dataset.d;
    switch (act) {
      case 'back': location.hash = a.dataset.to || '#/calendar'; break;
      case 'closeSheet': closeSheet(); break;
      case 'calPrev': shiftMonth(-1); break;
      case 'calNext': shiftMonth(1); break;
      case 'pickDate': {
        S.selDate = d; const dt = parseD(d); S.calMonth = new Date(dt.getFullYear(), dt.getMonth(), 1);
        if (!location.hash.startsWith('#/calendar') && location.hash) location.hash = '#/calendar'; else rerender();
        if (window.innerWidth < 768) setTimeout(() => $('#day-panel')?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 30);
        break;
      }
      case 'showOverdue': S.patFilter = 'overdue'; location.hash = '#/patients'; break;
      case 'dismissTip': S.settings.tipDismissed = true; await saveSettings(); rerender(); break;
      case 'dismissBackup': S.settings.backupDismissedAt = Date.now(); await saveSettings(); rerender(); break;
      case 'newPatient': closeSheet(); openPatientSheet(null, d ? { nextVisit: d } : {}); break;
      case 'editPatient': openPatientSheet(id); break;
      case 'addVisit': openVisitSheet(id); break;
      case 'editVisit': { const v = vById(id); if (v) openVisitSheet(v.patientId, id); break; }
      case 'addPhotos': { const v = vById(id); if (!v) break; openVisitSheet(v.patientId, id); setTimeout(() => $('#sheet .photo-btns')?.scrollIntoView({ block: 'center' }), 60); break; }
      case 'nextVisit': openNextVisitSheet(id); break;
      case 'book': openBookSheet(d); break;
      case 'logPast': openPickPatientForVisit(d); break;
      case 'ics': $('#toast').hidden = true; addToCalendar(pById(id)); break;
      case 'complete': {
        const p = pById(id); if (!p || !confirm(`Mark ${p.name}'s case as completed?`)) break;
        const pp = Object.assign({}, p, { status: 'done', completedAt: Date.now(), nextVisit: '', nextTime: '', nextPlan: '', updatedAt: Date.now() });
        await dbPut('patients', pp); upsert(S.patients, pp); rerender(); toast('Case completed'); break;
      }
      case 'reopen': {
        const pp = Object.assign({}, pById(id), { status: 'active', completedAt: null, updatedAt: Date.now() });
        await dbPut('patients', pp); upsert(S.patients, pp); rerender(); break;
      }
      case 'delPatient': {
        const p = pById(id); if (!p) break;
        const n = S.photos.filter(x => x.patientId === id).length;
        if (!confirm(`Delete ${p.name}, all their visits and ${n} photo(s)? This cannot be undone.`)) break;
        for (const v of visitsOf(id)) await deleteVisit(v.id);
        for (const ph of S.photos.filter(x => x.patientId === id)) await deletePhoto(ph.id);
        await dbDel('patients', id); S.patients = S.patients.filter(x => x.id !== id);
        location.hash = '#/patients'; toast('Patient deleted'); break;
      }
      case 'patFilter': S.patFilter = a.dataset.f; rerender(); break;
      case 'pfFilter': S.pfFilter = a.dataset.f; rerender(); break;
      case 'view': openViewer(a.dataset.list, id); break;
      case 'vw-close': closeViewer(); break;
      case 'vw-ba': {
        const ph = VW.list[VW.idx]; if (!ph) break;
        const k = a.dataset.k === 'before' ? 'beforePhoto' : 'afterPhoto', o = k === 'beforePhoto' ? 'afterPhoto' : 'beforePhoto';
        const cur = pById(ph.patientId), ba = beforeAfter(ph.patientId), isNow = (k === 'beforePhoto' ? ba.before : ba.after)?.id === ph.id;
        const pp = Object.assign({}, cur, { [k]: isNow ? null : ph.id, updatedAt: Date.now() }); if (!isNow && pp[o] === ph.id) pp[o] = null;
        await dbPut('patients', pp); upsert(S.patients, pp); showViewer();
        toast(isNow ? `Removed as ${a.dataset.k}` : `Set as ${a.dataset.k} photo`); break;
      }
      case 'shareBA': openShareBA(id); break;
      case 'vw-prev': if (VW.idx > 0) { VW.idx--; showViewer(); } break;
      case 'vw-next': if (VW.idx < VW.list.length - 1) { VW.idx++; showViewer(); } break;
      case 'vw-share': {
        const ph = VW.list[VW.idx]; const rec = await dbGet('images', ph.id); if (!rec) break;
        const f = new File([rec.data], `${(pById(ph.patientId)?.name || 'case').replace(/[^\w ]+/g, '')} - ${ph.step}.jpg`, { type: 'image/jpeg' });
        if (navigator.canShare && navigator.canShare({ files: [f] })) { try { await navigator.share({ files: [f] }); } catch (_) { } }
        else saveFile(f, f.name, ph.step);
        break;
      }
      case 'vw-del': {
        const ph = VW.list[VW.idx]; if (!ph || !confirm('Delete this photo?')) break;
        await deletePhoto(ph.id); VW.list.splice(VW.idx, 1);
        if (!VW.list.length) closeViewer(); else { VW.idx = Math.min(VW.idx, VW.list.length - 1); showViewer(); }
        toast('Photo deleted'); break;
      }
      case 'caseSheet': caseSheet(id); break;
      case 'csv': doCsv(); break;
      case 'setTheme': S.settings.theme = a.dataset.t; applyTheme(S.settings.theme); await saveSettings(); rerender(); break;
    }
    return;
  }
  const g = e.target.closest('[data-go]');
  if (g && g.dataset.go) location.hash = g.dataset.go;
});
document.addEventListener('keydown', e => {
  if (!$('#viewer').hidden) {
    if (e.key === 'Escape') closeViewer();
    if (e.key === 'ArrowRight' && VW.idx < VW.list.length - 1) { VW.idx++; showViewer(); }
    if (e.key === 'ArrowLeft' && VW.idx > 0) { VW.idx--; showViewer(); }
  } else if (e.key === 'Escape' && !$('#sheet-wrap').hidden) closeSheet();
});

/* ---------- boot ---------- */
async function loadAll() {
  const [pts, vis, phs, set] = await Promise.all([dbAll('patients'), dbAll('visits'), dbAll('photos'), dbGet('settings', 'settings')]);
  S.patients = pts; S.visits = vis; S.photos = phs;
  S.settings = Object.assign({}, DEFAULT_SETTINGS, set || {});
  if (!Array.isArray(S.settings.steps) || !S.settings.steps.length) S.settings.steps = DEFAULT_STEPS.slice();
  applyTheme(S.settings.theme);
  thumbCache.forEach(u => URL.revokeObjectURL(u)); thumbCache.clear();
}
(async function boot() {
  try {
    await openDB(); await loadAll();
  } catch (e) {
    $('#view').innerHTML = `<div class="card"><b>Storage is not available.</b><p class="small">${esc(e.message || e)}. If you are in Private Browsing, switch to a normal Safari tab or open the Home Screen app.</p></div>`;
    return;
  }
  if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => { });
  lastRoute = location.hash; route();
  if (!S.settings.onboarded) setTimeout(openOnboarding, 300); else setTimeout(maybeBackupPrompt, 800);
  if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => { });
  // refresh "today" when the app comes back to the foreground on a new day
  let lastDay = today();
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) return;
    if (today() !== lastDay) { lastDay = today(); S.selDate = lastDay; S.calMonth = null; rerender(); }
    setTimeout(maybeBackupPrompt, 500);
  });
})();
