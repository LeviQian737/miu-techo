// Keeps the data in a folder on this computer too — the same files as in Google Drive:
//   library.json · days/YYYY-MM.json · events/YYYY-MM.jsonl · manifest.json
// written a few seconds after each change. The folder is chosen once (the folder button in the header) and Chrome
// remembers it; on an installed app Chrome can also keep the permission ("每次访问都允许"). If Chrome's data is ever
// cleared, choose the same folder again: everything in it is read back and merged, record by record, newest wins.
// Files in the folder that another copy of the app wrote (say, through iCloud) are merged in the same way.

import { getState, subscribe, kv, flush, adopt, keepLocalJournal, pendingLocalEvents, ackLocalEvents, LIB, DEVICE, iso, dayKey } from './store.js';
import { fileOut, fileMerge, isDataFile, canon, eventsAppend, SCHEMA } from './records.js';

export const FOLDER_NAME = 'Miu 手帳';
// status: off (this browser can't) · out (no folder yet) · auth (a tap to allow it again) · busy · ok · err
let status = 'off', onStatus = () => {}, root = null;
const set = s => { if (s !== status){ status = s; onStatus(s, root && root.name); } };
export const localStatus = () => status;

let seen = {};       // path → lastModified of the file as last read or written here
let onDisk = {};     // path → canon(content) of the data file as last read or written here
let running = false, again = false, timer = 0;

export async function initLocal(cb){
  onStatus = cb || onStatus;
  if (!window.showDirectoryPicker){ set('off'); return; }
  root = await kv.get('localDir');
  subscribe(() => later(2500));
  setInterval(() => { if (!document.hidden) later(0); }, 60000);
  document.addEventListener('visibilitychange', () => later(document.hidden ? 0 : 500));
  if (!root){ set('out'); return; }
  if (await root.queryPermission({ mode: 'readwrite' }) === 'granted'){ set('ok'); later(0); }
  else set('auth');
}

// the folder button: choose a folder, allow it again, or write now
export async function localTap(){
  if (status === 'off' || status === 'busy') return;
  if (root && status === 'auth'){
    if (await root.requestPermission({ mode: 'readwrite' }) === 'granted'){ set('ok'); later(0); }
    return;
  }
  if (root && status !== 'out'){ later(0); return; }
  let dir;
  try { dir = await window.showDirectoryPicker({ id: 'miu-techo', mode: 'readwrite', startIn: 'documents' }); }
  catch (e){ return; }                                             // closed the dialog
  await useFolder(dir);
}

// the folder chosen: its own Miu 手帳 data if it has some, else a "Miu 手帳" folder inside it (made if need be)
export async function useFolder(dir){
  let target = dir;
  if (!(await exists(dir, LIB))){
    let inner = null;
    try { inner = await dir.getDirectoryHandle(FOLDER_NAME); } catch (e){}
    target = inner || (dir.name === FOLDER_NAME ? dir : await dir.getDirectoryHandle(FOLDER_NAME, { create: true }));
  }
  root = target; seen = {}; onDisk = {};
  await kv.set('localDir', root);
  keepLocalJournal(true);
  set('ok'); later(0);
}

function later(ms){
  if (!root || status === 'auth' || status === 'out' || status === 'off') return;
  clearTimeout(timer); timer = setTimeout(round, ms);
}

async function round(){
  if (running){ again = true; return; }
  running = true; set('busy');
  try {
    flush();
    // 1. read: merge every data file that changed since it was last read or written here
    const files = await listFiles();
    if (getState().pristine && files.has(LIB)) adopt(S => {     // nothing done here yet: the folder's library replaces the starter tapes
      S.templates = []; S.archive = []; S.rack = {}; S.timerRec = {}; S.settings = { ...S.settings, updatedAt: 0 };
      delete S.pristine;
    });
    for (const [path, file] of files){
      if (!isDataFile(path) || seen[path] === file.lastModified) continue;
      const json = JSON.parse(await file.text());
      if (json.schema > SCHEMA) console.warn('Miu: a newer app version wrote', path);
      adopt(S => fileMerge(S, path, json));
      seen[path] = file.lastModified; onDisk[path] = canon(json);
    }
    // 2. write: every data file whose content differs from what the folder has
    for (const path of allPaths(getState())){
      const out = fileOut(getState(), path), c = canon(out);
      if (onDisk[path] === c) continue;
      const f = await writeFile(path, JSON.stringify(out, null, 1));
      seen[path] = f.lastModified; onDisk[path] = c;
    }
    // 3. the journal: this device's new lines, appended to each month's file
    const evs = pendingLocalEvents(), byMonth = {};
    for (const e of evs) (byMonth[e.at.slice(0, 7)] = byMonth[e.at.slice(0, 7)] || []).push(e);
    for (const [m, list] of Object.entries(byMonth)){
      const path = `events/${m}.jsonl`, have = files.get(path), text = have ? await have.text() : '';
      const next = eventsAppend(text, list);
      if (next !== text) files.set(path, await writeFile(path, next));
      ackLocalEvents(list.map(e => e.id));
    }
    // 4. manifest: what's in the folder and which devices write to it (refreshed once a day per device)
    if (!files.has('manifest.json') || seen['manifest:' + DEVICE] !== dayKey(new Date())){
      let man = {};
      if (files.has('manifest.json')){ try { man = JSON.parse(await files.get('manifest.json').text()); } catch (e){} }
      const paths = new Set([...files.keys(), ...allPaths(getState())]); paths.delete('manifest.json');
      man = {
        schema: SCHEMA, app: 'miu-techo', about: 'Miu 手帳 data. library.json = activities, notes, settings; days/ = recorded time per month; events/ = one line per action.',
        devices: { ...(man.devices || {}), [DEVICE]: { lastSeen: iso(Date.now()), agent: navigator.userAgent.slice(0, 160) } },
        files: [...paths].sort(),
      };
      await writeFile('manifest.json', JSON.stringify(man, null, 1));
      seen['manifest:' + DEVICE] = dayKey(new Date());
    }
    set('ok');
  } catch (e){
    console.warn('Miu local folder:', e);
    if (e.name === 'NotAllowedError' || e.name === 'SecurityError') set('auth');
    else if (e.name === 'NotFoundError'){ seen = {}; onDisk = {}; set('err'); }   // the folder was moved or deleted
    else set('err');
  } finally {
    running = false;
    if (again){ again = false; later(1000); }
  }
}

/* ---------- the folder ---------- */
async function exists(dir, name){ try { await dir.getFileHandle(name); return true; } catch (e){ return false; } }
async function listFiles(){
  const m = new Map();
  for await (const [name, h] of root.entries()) if (h.kind === 'file' && /\.json$/.test(name)) m.set(name, await h.getFile());
  for (const sub of ['days', 'events']){
    let d; try { d = await root.getDirectoryHandle(sub); } catch (e){ continue; }
    for await (const [name, h] of d.entries()) if (h.kind === 'file' && /\.jsonl?$/.test(name)) m.set(`${sub}/${name}`, await h.getFile());
  }
  return m;
}
async function writeFile(path, text){
  const parts = path.split('/'); let d = root;
  for (const p of parts.slice(0, -1)) d = await d.getDirectoryHandle(p, { create: true });
  const fh = await d.getFileHandle(parts[parts.length - 1], { create: true }), w = await fh.createWritable();
  await w.write(text); await w.close();
  return fh.getFile();
}
function allPaths(S){
  const p = new Set([LIB]);
  for (const k of Object.keys(S.days)) p.add(`days/${k.slice(0, 7)}.json`);
  return p;
}
