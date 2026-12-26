// The Google Drive file format, and merging files from another device into this one.
//
//   Miu 手帳/library.json        activities (tapes), rack order, sticky notes, settings, running timer
//   Miu 手帳/days/YYYY-MM.json   that month's recorded sessions and breaks (plus plan blocks written by schema 2)
//   Miu 手帳/events/YYYY-MM.jsonl one line per action (append only)
//   Miu 手帳/manifest.json       schema version, devices, file list
//
// Every record has id / createdAt / updatedAt (ms). Merging keeps the newer copy of each record.
// Removed things stay as records with removedAt / archivedAt / status, so a removal also syncs.
// Fields the app doesn't know (written by a newer version) are carried through untouched.

import { day, iso, keyToDate, tidyTapes } from './store.js';

export const SCHEMA = 3;
const rename = (o, m) => { const r = {}; for (const [k, v] of Object.entries(o)) if (v !== undefined) r[m[k] || k] = v; return r; };
const inv = m => Object.fromEntries(Object.entries(m).map(([a, b]) => [b, a]));
// app field → file field
const ACT = { title: 'name', dur: 'defaultMin' };
const NOTE = { dur: 'minutes' };
const BLOCK = { dur: 'minutes', firstMin: 'firstMinutes', plannedAt: 'plannedStartMin', start: 'pinnedStartMin', noAuto: 'autoStampOff', actual: 'actualMin', tally: 'pomodoros', fromId: 'fromBlockId' };
const LOG = { itemId: 'blockId' };
const BRK = { itemId: 'blockId' };
const byId = (a, b) => a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
const newer = (r, l) => !l || (r.updatedAt || 0) > (l.updatedAt || 0);
const midnight = k => keyToDate(k).getTime();
const r1 = x => Math.round(x * 10) / 10;

// canonical JSON (sorted keys) to tell whether two versions of a file hold the same data
export function canon(x){
  return JSON.stringify(x, (k, v) => v && typeof v === 'object' && !Array.isArray(v)
    ? Object.fromEntries(Object.keys(v).sort().map(key => [key, v[key]])) : v);
}

/* ---------- library.json ---------- */
export function libraryOut(S){
  return {
    schema: SCHEMA, app: 'miu-techo', kind: 'library',
    activities: [...S.templates, ...[...S.archive].sort(byId)].map(a => rename(a, ACT)),
    rack: { order: S.templates.map(x => x.id), updatedAt: (S.rack || {}).updatedAt || 0 },
    notes: [...[...S.inbox].sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0) || byId(a, b)).map(n => ({ ...rename(n, NOTE), status: 'open' })), ...[...S.notesClosed].sort(byId).map(n => rename(n, NOTE))],
    settings: S.settings,
    timer: { value: S.timer, updatedAt: (S.timerRec || {}).updatedAt || 0 },
  };
}
export function mergeLibrary(S, F){
  const acts = new Map([...S.templates, ...S.archive].map(a => [a.id, a]));
  for (const r of F.activities || []) if (newer(r, acts.get(r.id))) acts.set(r.id, rename(r, inv(ACT)));
  let order = S.templates.map(x => x.id);
  if (F.rack && newer(F.rack, S.rack)){ order = F.rack.order || order; S.rack = { updatedAt: F.rack.updatedAt }; }
  // a tape this device hasn't seen goes just before the cushion
  const ci = order.indexOf('cushion');
  const pos = id => { const i = order.indexOf(id); return i >= 0 ? i : ci >= 0 ? ci - 0.5 : 1e9; };
  const all = [...acts.values()];
  S.templates = all.filter(a => !a.archivedAt).sort((a, b) => pos(a.id) - pos(b.id) || byId(a, b));
  S.archive = all.filter(a => a.archivedAt).sort(byId);
  tidyTapes(S);   // a device still on schema 2 may send the old colours or the cushion back

  const notes = new Map([...S.inbox, ...S.notesClosed].map(n => [n.id, n]));
  for (const r of F.notes || []){
    const l = notes.get(r.id), lr = l && { ...l, status: l.status || 'open' };
    if (newer(r, lr)){ const o = rename(r, inv(NOTE)); if (o.status === 'open') delete o.status; notes.set(r.id, o); }
  }
  const ns = [...notes.values()];
  S.inbox = ns.filter(n => !n.status).sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0) || byId(a, b));
  S.notesClosed = ns.filter(n => n.status).sort(byId);

  if (F.settings && newer(F.settings, S.settings)) S.settings = F.settings;
  if (F.timer && newer(F.timer, S.timerRec)){ S.timer = F.timer.value; S.timerRec = { updatedAt: F.timer.updatedAt }; }
}

/* ---------- days/YYYY-MM.json ---------- */
function logOut(l, k){
  const { t0, t1, ...rest } = l;
  const r = rename(rest, LOG);
  r.start = iso(t0 ?? midnight(k) + l.start * 60000);
  r.end = iso(t1 ?? midnight(k) + l.end * 60000);
  return { date: k, ...r, minutes: r1(l.end - l.start) };
}
function logIn(r){
  const o = rename(r, inv(LOG)), m = midnight(r.date);
  delete o.date; delete o.minutes;
  o.t0 = Date.parse(r.start); o.t1 = Date.parse(r.end);
  o.start = Math.round((o.t0 - m) / 60000); o.end = Math.round((o.t1 - m) / 60000);
  return o;
}
function breakOut(b, k){
  const { t0, t1, ...rest } = b;
  return { date: k, ...rename(rest, BRK), start: iso(t0), end: iso(t1) };
}
function breakIn(r){
  const o = rename(r, inv(BRK));
  delete o.date; o.t0 = Date.parse(r.start); o.t1 = Date.parse(r.end); delete o.start; delete o.end;
  return o;
}
const byTime = (a, b) => Date.parse(a.start) - Date.parse(b.start) || byId(a, b);

export function monthOut(S, month){
  const days = [], blocks = [], sessions = [], breaks = [];
  for (const k of Object.keys(S.days).filter(k => k.startsWith(month)).sort()){
    const D = S.days[k];
    days.push({ date: k, tz: D.tz, flowStartMin: D.flowStart, order: D.items.map(x => x.id), mood: D.mood, energy: D.energy, note: D.note, top: D.top || null, topDoneAt: D.topDoneAt || null, updatedAt: D.updatedAt || 0 });
    for (const it of [...D.items, ...[...D.gone].sort(byId)]) blocks.push({ date: k, ...rename(it, BLOCK) });
    for (const l of D.logs) sessions.push(logOut(l, k));
    for (const b of D.breaks) breaks.push(breakOut(b, k));
  }
  return { schema: SCHEMA, app: 'miu-techo', kind: 'month', month, days, blocks, sessions: sessions.sort(byTime), breaks: breaks.sort(byTime) };
}
export function mergeMonth(S, F){
  const dates = new Set([...(F.days || []), ...(F.blocks || []), ...(F.sessions || []), ...(F.breaks || [])].map(r => r.date));
  for (const k of dates){
    const D = day(k), rd = (F.days || []).find(d => d.date === k);
    let order = D.items.map(x => x.id);
    if (rd && newer(rd, D)){
      Object.assign(D, { flowStart: rd.flowStartMin, tz: rd.tz, mood: rd.mood, energy: rd.energy, note: rd.note, top: rd.top || null, topDoneAt: rd.topDoneAt || null, updatedAt: rd.updatedAt });
      order = rd.order || order;
    }
    const blocks = new Map([...D.items, ...D.gone].map(x => [x.id, x]));
    for (const r of (F.blocks || []).filter(b => b.date === k))
      if (newer(r, blocks.get(r.id))){ const o = rename(r, inv(BLOCK)); delete o.date; blocks.set(r.id, o); }
    const pos = id => { const i = order.indexOf(id); return i >= 0 ? i : 1e9; };
    const bs = [...blocks.values()];
    D.items = bs.filter(x => !x.removedAt).sort((a, b) => pos(a.id) - pos(b.id) || byId(a, b));
    D.gone = bs.filter(x => x.removedAt).sort(byId);

    const logs = new Map(D.logs.map(x => [x.id, x]));
    for (const r of (F.sessions || []).filter(s => s.date === k)) if (newer(r, logs.get(r.id))) logs.set(r.id, logIn(r));
    D.logs = [...logs.values()].sort((a, b) => a.start - b.start || byId(a, b));

    const brs = new Map(D.breaks.map(x => [x.id, x]));
    for (const r of (F.breaks || []).filter(s => s.date === k)) if (newer(r, brs.get(r.id))) brs.set(r.id, breakIn(r));
    D.breaks = [...brs.values()].sort((a, b) => a.t0 - b.t0 || byId(a, b));
  }
}

/* ---------- events/YYYY-MM.jsonl ---------- */
// add this device's new lines to the file's text; lines already there (same id) are skipped
export function eventsAppend(text, events){
  const have = new Set();
  for (const line of (text || '').split('\n')) { try { const e = JSON.parse(line); if (e && e.id) have.add(e.id); } catch (err){} }
  const add = events.filter(e => !have.has(e.id)).map(e => JSON.stringify(e));
  if (!add.length) return text || '';
  return (text && !text.endsWith('\n') ? text + '\n' : text || '') + add.join('\n') + '\n';
}

/* ---------- which file / which merge ---------- */
export const fileOut = (S, name) => name === 'library.json' ? libraryOut(S) : monthOut(S, name.slice(5, 12));
export const fileMerge = (S, name, F) => name === 'library.json' ? mergeLibrary(S, F) : mergeMonth(S, F);
export const isDataFile = name => name === 'library.json' || /^days\/\d{4}-\d{2}\.json$/.test(name);
