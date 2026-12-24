// App state: tapes (one per task), sticky notes, per-day time records, the running timer.
// What is recorded is what happened: there is no plan to compare it with.
// Saved on this device in IndexedDB (localStorage if IndexedDB is unavailable), and synced to
// Google Drive by sync.js. Every record carries createdAt / updatedAt so two devices can merge
// record by record; removed things are kept with a mark instead of being deleted.

const LEGACY = 'miu-techo-v1';
export const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
const pad = n => String(n).padStart(2, '0');
export const dayKey = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const keyToDate = k => { const [y, m, d] = k.split('-').map(Number); return new Date(y, m - 1, d); };
export const shiftKey = (k, n) => { const d = keyToDate(k); d.setDate(d.getDate() + n); return dayKey(d); };
// twenty tape cloths, each a colour with its own pattern in the stylesheet (.c-<key>): ten woven patterns first,
// then five with animals on them (cat paws, a cat's face, dog paws, plovers, bird tracks) and five more motifs
export const COLORS = ['koke', 'wakatake', 'yu', 'sora', 'fuji', 'ume', 'sango', 'kaki', 'kariyasu', 'nezu',
  'momo', 'tamago', 'kinari', 'asagi', 'yanagi', 'hanada', 'kikyo', 'ayame', 'hanami', 'ginnezu'];
// local time with its UTC offset, e.g. 2026-11-09T14:30:00+08:00
export function iso(ms){
  const d = new Date(ms), off = -d.getTimezoneOffset(), a = Math.abs(off);
  return `${dayKey(d)}T${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}${off >= 0 ? '+' : '-'}${pad(Math.floor(a / 60))}:${pad(a % 60)}`;
}
export const tzOf = ms => iso(ms).slice(19);
export const DEVICE = (() => {
  try { let d = localStorage.getItem('miu-device'); if (!d){ d = uid(); localStorage.setItem('miu-device', d); } return d; }
  catch (e){ return 'device'; }
})();

/* ---------- key-value storage: IndexedDB, falling back to localStorage ---------- */
export const kv = (() => {
  let dbp = null;
  const open = () => dbp || (dbp = new Promise((res, rej) => {
    const r = indexedDB.open('miu-techo', 1);
    r.onupgradeneeded = () => r.result.createObjectStore('kv');
    r.onsuccess = () => res(r.result);
    r.onerror = () => rej(r.error);
    r.onblocked = () => rej(new Error('blocked'));
    setTimeout(() => rej(new Error('IndexedDB did not answer')), 2500);   // some embedded browsers never do: fall back to localStorage
  }));
  const run = async (mode, fn) => {
    const db = await open();
    return new Promise((res, rej) => {
      const t = db.transaction('kv', mode), q = fn(t.objectStore('kv'));
      t.oncomplete = () => res(q.result); t.onerror = () => rej(t.error);
    });
  };
  const LS = 'miu-kv:';
  return {
    async get(k){
      try { return await run('readonly', s => s.get(k)); }
      catch (e){ try { return JSON.parse(localStorage.getItem(LS + k)) ?? undefined; } catch (e2){ return undefined; } }
    },
    async set(k, v){
      try { await run('readwrite', s => s.put(v, k)); }
      catch (e){ try { localStorage.setItem(LS + k, JSON.stringify(v)); } catch (e2){} }
    },
  };
})();

/* ---------- shape ---------- */
const now = () => Date.now();
const newDay = key => ({ flowStart: 8 * 60, tz: tzOf(keyToDate(key).getTime() + 12 * 3600e3), mood: null, energy: null, note: null, top: null, topDoneAt: null, items: [], logs: [], breaks: [], gone: [] });
// the starter tapes are the same records on every device (fixed ids and stamps), so they never double up
const T0 = Date.UTC(2026, 10, 1);
function fresh(){
  const t = (id, title, dur, color, extra) => ({ id, title, dur, color, tags: [], goal: null, ...extra, createdAt: T0, updatedAt: T0 });
  return {
    version: 3,
    pristine: true,    // nothing done here yet: on first sync the Drive's library replaces these defaults
    templates: [
      t('d-stretch', '晨间拉伸', 20, 'wakatake'), t('d-deep', '深度工作', 90, 'yu'), t('d-read', '看书', 30, 'koke'), t('d-gym', '健身', 45, 'sango'),
      t('d-jp', '学日语', 45, 'fuji'), t('d-review', '复盘', 15, 'kariyasu'), t('d-miu', '陪 Miu 玩', 20, 'ume'),
    ],
    rack: { updatedAt: T0 },
    timerRec: { updatedAt: T0 },
    archive: [],       // tapes taken off the rack: kept so old records still know their activity
    inbox: [],         // open sticky notes, newest first
    notesClosed: [],   // notes that were done or thrown away
    days: {},
    timer: null,       // {kind:'count'|'free', activityId | noteId, title, day, dev, phase:'focus'|'break', phaseStart:ms, focusMin (count only)}
    settings: { focusMin: 25, breakMin: 5, createdAt: T0, updatedAt: T0 },
  };
}
let migrated = false;   // the library changed shape on load: send it up on the next sync
function migrate(s){
  if (s.version === 3) return s;
  if (s.version === 2) return toV3(s);
  // v1 (localStorage only) → v2
  s.version = 2;
  s.archive = s.archive || []; s.notesClosed = s.notesClosed || [];
  for (const t of s.templates){ t.tags = t.tags || []; if (t.goal === undefined) t.goal = null; }
  for (const [k, D] of Object.entries(s.days)){
    Object.assign(D, { ...newDay(k), ...D });
    for (const it of D.items) if (it.firstMin == null) it.firstMin = it.dur;
    for (const l of D.logs) l.source = l.source || 'unknown';
  }
  if (s.settings) delete s.settings.timerMode;
  if (s.timer && s.timer.mode !== 'pomodoro') s.timer = null;
  return toV3(s);
}
// v2 → v3: the plan is gone. Recorded sessions stay exactly as they were; plan blocks stay in the data
// (old sessions still point at them) but are no longer shown. A pomodoro caught mid-round is dropped.
function toV3(s){
  s.version = 3;
  if (s.timer && !s.timer.kind) s.timer = null;
  if (s.settings){
    const pk = s.settings.sumPicked;   // was [[title, colour slot]], now a list of tape ids
    if (Array.isArray(pk) && pk.some(Array.isArray)) s.settings.sumPicked = pk.map(p => (s.templates.find(t => t.title === p[0]) || {}).id).filter(Boolean);
  }
  tidyTapes(s);
  migrated = true;
  return s;
}

/* ---------- tapes: one colour each ---------- */
const OLD_COLOR = { matcha: 'koke', yamabuki: 'kariyasu', sakura: 'ume' };
// Also run after merging another device's library, which may still carry the old five colours and the cushion.
// A tape changed here gets a fresh updatedAt, so this device's version wins the next merge.
export function tidyTapes(S){
  let changed = false;
  for (const c of S.templates.filter(t => t.cushion)){
    S.templates.splice(S.templates.indexOf(c), 1);
    Object.assign(c, { archivedAt: c.archivedAt || now(), updatedAt: now() }); S.archive.push(c); changed = true;
  }
  const want = t => OLD_COLOR[t.color] || t.color, done = [];
  for (const t of S.templates){
    let c = want(t), alt = !!t.alt;
    if (!COLORS.includes(c) || (!alt && done.some(k => k.color === c))){
      const n = nextColor(S.templates.filter(x => x !== t).map(x => ({ color: done.includes(x) ? x.color : want(x) })));
      c = n.color; alt = n.alt;
    }
    if (c !== t.color || alt !== !!t.alt){ t.color = c; if (alt) t.alt = true; else delete t.alt; t.updatedAt = now(); changed = true; }
    done.push(t);
  }
  return changed;
}
// the first cloth no tape is using; once all twenty are taken, the least used one again, marked with a second thread (alt)
export function nextColor(tapes){
  const n = Object.fromEntries(COLORS.map(c => [c, 0]));
  for (const t of tapes) if (n[t.color] != null) n[t.color]++;
  const free = COLORS.find(c => !n[c]);
  return free ? { color: free, alt: false } : { color: [...COLORS].sort((a, b) => n[a] - n[b])[0], alt: true };
}
export const colorKey = t => t && COLORS.includes(t.color) ? t.color : 'nezu';
export const tapeClass = t => 'c-' + colorKey(t) + (t && t.alt ? ' alt' : '');

/* ---------- records ---------- */
// a removed record keeps its place in the data with removedAt, so the removal syncs too
export const liveLogs = D => D.logs.filter(l => !l.removedAt);
export const tapeById = id => id ? state.templates.find(t => t.id === id) || state.archive.find(t => t.id === id) : null;
// what a record is called and which tape it wears: its task's tape, or plain note paper for a one-off
export function recInfo(D, l){
  const tp = tapeById(l.activityId);
  if (tp && !tp.cushion) return { title: tp.title, cls: tapeClass(tp), tape: tp };
  const it = !l.title && l.itemId && [...D.items, ...D.gone].find(x => x.id === l.itemId);
  return { title: l.title || (it && it.title) || '', cls: 'c-note', tape: null };
}

/* ---------- change tracking ----------
   After every change each record is compared with how it looked last time; a changed record
   gets a new updatedAt and its file (library.json or days/YYYY-MM.json) is marked for upload. */
export const LIB = 'library.json';
export const monthFile = key => `days/${key.slice(0, 7)}.json`;
const sigs = new Map();
const dirty = new Set();
const sigOf = o => JSON.stringify(o, (k, v) => k === 'updatedAt' || k === 'createdAt' ? undefined : v);
const dayMeta = D => JSON.stringify([D.flowStart, D.tz, D.mood, D.energy, D.note, D.items.map(x => x.id), D.top || null, D.topDoneAt || null]);
// mode: 'change' = stamp what changed, 'load' = trust stored stamps, 'adopt' = remote data, sign only
function stamp(S, mode){
  const t = now();
  const visit = (o, key, file, sig, setStamp) => {
    if (sigs.get(key) === sig) return;
    const known = sigs.has(key);
    sigs.set(key, sig);
    if (mode === 'adopt' || (mode === 'load' && !known && (o.updatedAt || o.at))) return;
    setStamp(t); dirty.add(file);
  };
  const rec = (o, key, file) => visit(o, key, file, sigOf(o), t => { o.updatedAt = t; if (!o.createdAt) o.createdAt = t; });
  for (const o of [...S.templates, ...S.archive]) rec(o, 'a:' + o.id, LIB);
  for (const o of [...S.inbox, ...S.notesClosed]) rec(o, 'n:' + o.id, LIB);
  rec(S.settings, 'settings', LIB);
  S.rack = S.rack || {};
  visit(S.rack, 'rack', LIB, JSON.stringify(S.templates.map(x => x.id)), t => { S.rack.updatedAt = t; });
  S.timerRec = S.timerRec || {};
  visit(S.timerRec, 'timer', LIB, JSON.stringify(S.timer), t => { S.timerRec.updatedAt = t; });
  for (const [k, D] of Object.entries(S.days)){
    const f = monthFile(k);
    visit(D, 'd:' + k, f, dayMeta(D), t => { D.updatedAt = t; });
    for (const o of [...D.items, ...D.gone]) rec(o, 'b:' + o.id, f);
    for (const o of D.logs) rec(o, 'l:' + o.id, f);
    for (const o of D.breaks) rec(o, 'k:' + o.id, f);
  }
}

/* ---------- the action journal: one line per thing you did ---------- */
let pending = [];
let pendingLocal = [], journalLocal = false;    // the same lines, kept for the local folder (local.js) once one is chosen
export function emit(type, data){
  const e = { ...data, id: uid(), at: iso(now()), dev: DEVICE, type };   // envelope fields always win
  pending.push(e); if (journalLocal) pendingLocal.push(e);
  schedule();
}
export function keepLocalJournal(on){ journalLocal = on; kv.set('localJournal', on); }
export const pendingLocalEvents = () => pendingLocal.slice();
export function ackLocalEvents(ids){ const s = new Set(ids); pendingLocal = pendingLocal.filter(e => !s.has(e.id)); schedule(); }
export const pendingEvents = () => pending.slice();
export function ackEvents(ids){ const s = new Set(ids); pending = pending.filter(e => !s.has(e.id)); schedule(); }

/* ---------- load / save ---------- */
let state = null;
const subs = new Set();
let saveTimer = 0;

async function load(){
  let s = await kv.get('state');
  if (!s){ try { const old = JSON.parse(localStorage.getItem(LEGACY)); if (old && old.version === 1) s = old; } catch (e){} }
  s = migrate(s || fresh());
  pending = (await kv.get('events')) || [];
  pendingLocal = (await kv.get('eventsLocal')) || []; journalLocal = !!(await kv.get('localJournal'));
  ((await kv.get('dirty')) || []).forEach(f => dirty.add(f));
  stamp(s, 'load');
  if (migrated) dirty.add(LIB);
  return s;
}
export const ready = load().then(s => { state = s; save(); emit('app.open', {}); });

export const getState = () => state;
export function getDay(key){ return state.days[key] || newDay(key); }
// day() creates the day record on first write
export function day(key){ return state.days[key] || (state.days[key] = newDay(key)); }
export function subscribe(fn){ subs.add(fn); return () => subs.delete(fn); }
function save(){
  clearTimeout(saveTimer); saveTimer = 0;
  if (!state) return;
  stamp(state, 'change');
  kv.set('state', state); kv.set('events', pending); kv.set('dirty', [...dirty]);
  if (journalLocal) kv.set('eventsLocal', pendingLocal);
}
function schedule(){ clearTimeout(saveTimer); saveTimer = setTimeout(save, 150); }
export function update(fn){
  fn(state);
  delete state.pristine;
  schedule();
  subs.forEach(f => f());
}
// closing or reloading the page right after a change still saves it
addEventListener('pagehide', () => { if (saveTimer) save(); });

/* ---------- for sync.js ---------- */
export function flush(){ if (saveTimer) save(); }
export const dirtyFiles = () => [...dirty];
export function markDirty(f){ dirty.add(f); schedule(); }
export function clearDirty(f){ dirty.delete(f); }
// merge data that came from another device: local edits are stamped first, the merged result is not re-stamped
export function adopt(fn){
  stamp(state, 'change');
  fn(state);
  stamp(state, 'adopt');
  kv.set('state', state); kv.set('dirty', [...dirty]);
  subs.forEach(f => f());
}
