// Keeps this device and Google Drive in step.
// One round: list the app's files → download the ones another device changed and merge them in →
// upload the files that changed here → append this device's new journal lines.
// Runs a few seconds after a change, every minute while the page is open, and when you come back to it.

import { getState, subscribe, kv, flush, adopt, dirtyFiles, markDirty, clearDirty, pendingEvents, ackEvents, LIB, DEVICE, iso, dayKey } from './store.js';
import { fileOut, fileMerge, isDataFile, canon, eventsAppend, SCHEMA } from './records.js';
import { driveUsable, hasToken, everSignedIn, preloadSignIn, signIn, folders, forgetFolders, listFiles, download, upload } from './drive.js';

// status: off (not set up / opened as a file) · out (never connected) · auth (sign-in expired) · busy · ok · err
let status = 'off', onStatus = () => {};
const set = s => { if (s !== status){ status = s; onStatus(s); } };
export const syncStatus = () => status;

let known = {};            // path → modifiedTime of the version merged here
let eventsCache = {};      // path → text of an events file as last uploaded
let running = false, again = false, timer = 0;

export async function initSync(cb){
  onStatus = cb || onStatus;
  if (!driveUsable()){ set('off'); return; }
  known = (await kv.get('driveKnown')) || {};
  eventsCache = (await kv.get('driveEvents')) || {};
  preloadSignIn().catch(() => {});
  set(hasToken() ? 'ok' : everSignedIn() ? 'auth' : 'out');
  subscribe(() => later(4000));
  setInterval(() => { if (!document.hidden) later(0); }, 60000);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) later(0); });
  addEventListener('online', () => later(0));
  if (hasToken()) later(0);
}

// the cloud button: connect / reconnect, or sync right now
export function syncTap(){
  if (status === 'off') return;
  if (status === 'busy') return;
  if (!hasToken()){
    signIn().then(() => later(0), () => set(everSignedIn() ? 'auth' : 'out'));
    return;
  }
  later(0);
}

function later(ms){
  if (status === 'off' || !hasToken()){ if (status !== 'off' && !hasToken() && everSignedIn()) set('auth'); return; }
  clearTimeout(timer); timer = setTimeout(round, ms);
}

async function round(retry = true){
  if (running){ again = true; return; }
  running = true; set('busy');
  try {
    flush();
    const F = await folders();
    const remote = await listFiles(F);

    // a brand-new device: the library already in Drive replaces the starter tapes
    if (getState().pristine && remote.has(LIB)) adopt(S => {
      S.templates = []; S.archive = []; S.rack = {}; S.timerRec = {}; S.settings = { ...S.settings, updatedAt: 0 };
      delete S.pristine; delete known[LIB];
    });

    // 1. pull: merge every data file another device changed since we last saw it
    for (const [path, f] of remote){
      if (!isDataFile(path) || known[path] === f.modifiedTime) continue;
      const json = JSON.parse(await download(f.id));
      if (json.schema > SCHEMA) console.warn('Miu: a newer app version wrote', path);
      adopt(S => fileMerge(S, path, json));
      known[path] = f.modifiedTime;
      // this device had something the file didn't: send the merged version back
      if (canon(fileOut(getState(), path)) !== canon(json)) markDirty(path);
    }
    // first round on this device: everything here that the Drive doesn't have yet goes up
    for (const path of allPaths(getState())) if (!remote.has(path)) markDirty(path);

    // 2. push the files that changed here
    for (const path of dirtyFiles()){
      clearDirty(path);
      try {
        const f = await upload(F, path, JSON.stringify(fileOut(getState(), path), null, 1), (remote.get(path) || {}).id);
        known[path] = f.modifiedTime; remote.set(path, f);
      } catch (e){ markDirty(path); throw e; }
    }

    // 3. the journal: append this device's new lines to each month's file
    const evs = pendingEvents(), byMonth = {};
    for (const e of evs) (byMonth[e.at.slice(0, 7)] = byMonth[e.at.slice(0, 7)] || []).push(e);
    for (const [m, list] of Object.entries(byMonth)){
      const path = `events/${m}.jsonl`, f = remote.get(path);
      let text = '';
      if (f) text = known[path] === f.modifiedTime && eventsCache[path] != null ? eventsCache[path] : await download(f.id);
      const next = eventsAppend(text, list);
      if (next !== text){
        const r = await upload(F, path, next, f && f.id);
        known[path] = r.modifiedTime; remote.set(path, r);
      }
      eventsCache[path] = next;
      ackEvents(list.map(e => e.id));
    }

    // 4. manifest: what's in the folder and which devices write to it (refreshed once a day per device)
    if (!remote.has('manifest.json') || known['manifest:' + DEVICE] !== dayKey(new Date())){
      const mf = remote.get('manifest.json');
      let man = {};
      if (mf){ try { man = JSON.parse(await download(mf.id)); } catch (e){} }
      man = {
        schema: SCHEMA, app: 'miu-techo', about: 'Miu 手帳 data. library.json = activities, notes, settings; days/ = plans and recorded time per month; events/ = one line per action.',
        devices: { ...(man.devices || {}), [DEVICE]: { lastSeen: iso(Date.now()), agent: navigator.userAgent.slice(0, 160) } },
        files: [...remote.keys()].filter(p => p !== 'manifest.json').sort(),
      };
      const r = await upload(F, 'manifest.json', JSON.stringify(man, null, 1), mf && mf.id);
      known['manifest.json'] = r.modifiedTime; known['manifest:' + DEVICE] = dayKey(new Date());
    }

    kv.set('driveKnown', known); kv.set('driveEvents', eventsCache);
    set('ok');
  } catch (e){
    console.warn('Miu sync:', e);
    if (e.auth) set('auth');
    else if (e.status === 404 && retry){ forgetFolders(); running = false; return round(false); }   // folder removed in Drive: make it again
    else set('err');
  } finally {
    running = false;
    if (again){ again = false; later(1000); }
  }
}

function allPaths(S){
  const p = new Set([LIB]);
  for (const k of Object.keys(S.days)) p.add(`days/${k.slice(0, 7)}.json`);
  return p;
}
