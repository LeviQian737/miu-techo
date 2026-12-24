// Google sign-in (Google Identity Services token flow) and the few Drive REST calls the app needs.
// Scope drive.file: the app only ever sees the files it created itself.

import { GOOGLE_CLIENT_ID } from './config.js';

const SCOPE = 'https://www.googleapis.com/auth/drive.file';
const API = 'https://www.googleapis.com/drive/v3', UP = 'https://www.googleapis.com/upload/drive/v3';
const FOLDER = 'application/vnd.google-apps.folder';
const TOKEN_KEY = 'miu-gtoken', FOLDERS_KEY = 'miu-gfolders';
export const ROOT_NAME = 'Miu 手帳';

export const driveUsable = () => !!GOOGLE_CLIENT_ID && /^https?:$/.test(location.protocol);

/* ---------- sign-in ---------- */
let token = null;
try { const t = JSON.parse(localStorage.getItem(TOKEN_KEY)); if (t && t.exp > Date.now()) token = t; } catch (e){}
export const hasToken = () => !!token && token.exp > Date.now();
export const everSignedIn = () => { try { return !!localStorage.getItem('miu-gconsent'); } catch (e){ return false; } };
function dropToken(){ token = null; try { localStorage.removeItem(TOKEN_KEY); } catch (e){} }

let gisReady = null, client = null, waiting = null;
// load Google's sign-in script early, so a tap can open the sign-in window right away
export function preloadSignIn(){
  if (!driveUsable()) return Promise.resolve();
  return gisReady || (gisReady = new Promise((res, rej) => {
    const s = document.createElement('script');
    s.src = 'https://accounts.google.com/gsi/client'; s.async = true;
    s.onload = () => {
      client = google.accounts.oauth2.initTokenClient({
        client_id: GOOGLE_CLIENT_ID, scope: SCOPE,
        callback: r => {
          const w = waiting; waiting = null;
          if (r.error || !r.access_token){ if (w) w.rej(r); return; }
          token = { v: r.access_token, exp: Date.now() + (Number(r.expires_in) - 120) * 1000 };
          try { localStorage.setItem(TOKEN_KEY, JSON.stringify(token)); localStorage.setItem('miu-gconsent', '1'); } catch (e){}
          if (w) w.res();
        },
        error_callback: e => { const w = waiting; waiting = null; if (w) w.rej(e); },
      });
      res();
    };
    s.onerror = () => { gisReady = null; rej(new Error('gsi')); };
    document.head.append(s);
  }));
}
// must run straight from a tap (the sign-in window is a popup)
export function signIn(){
  if (!client) return preloadSignIn().then(() => Promise.reject(new Error('not ready')));
  return new Promise((res, rej) => {
    waiting = { res, rej };
    client.requestAccessToken({ prompt: everSignedIn() ? '' : 'consent' });
  });
}

/* ---------- REST ---------- */
async function call(url, opts = {}){
  if (!hasToken()){ const e = new Error('auth'); e.auth = true; throw e; }
  const r = await fetch(url, { ...opts, headers: { Authorization: 'Bearer ' + token.v, ...(opts.headers || {}) } });
  if (r.status === 401){ dropToken(); const e = new Error('auth'); e.auth = true; throw e; }
  if (!r.ok){ const e = new Error('drive ' + r.status + ' ' + (await r.text()).slice(0, 200)); e.status = r.status; throw e; }
  return r;
}
const qs = s => s.replace(/\\/g, '\\\\').replace(/'/g, "\\'");
async function list(q){
  const out = [];
  let page = '';
  do {
    const u = `${API}/files?q=${encodeURIComponent(q)}&fields=${encodeURIComponent('nextPageToken,files(id,name,modifiedTime)')}&pageSize=1000&spaces=drive${page ? '&pageToken=' + page : ''}`;
    const j = await (await call(u)).json();
    out.push(...j.files); page = j.nextPageToken || '';
  } while (page);
  return out;
}
async function folder(name, parent){
  const found = await list(`name='${qs(name)}' and mimeType='${FOLDER}' and trashed=false and '${parent}' in parents`);
  if (found.length) return found[0].id;
  const r = await call(`${API}/files?fields=id`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name, mimeType: FOLDER, parents: [parent] }) });
  return (await r.json()).id;
}
// the app's folders: Miu 手帳/, Miu 手帳/days/, Miu 手帳/events/
export async function folders(){
  try { const f = JSON.parse(localStorage.getItem(FOLDERS_KEY)); if (f && f.root && f.days && f.events) return f; } catch (e){}
  const root = await folder(ROOT_NAME, 'root');
  const f = { root, days: await folder('days', root), events: await folder('events', root) };
  try { localStorage.setItem(FOLDERS_KEY, JSON.stringify(f)); } catch (e){}
  return f;
}
export function forgetFolders(){ try { localStorage.removeItem(FOLDERS_KEY); } catch (e){} }
// every file the app keeps, by path ('library.json', 'days/2026-11.json', 'events/2026-11.jsonl')
export async function listFiles(F){
  const m = new Map();
  for (const [dir, id] of [['', F.root], ['days/', F.days], ['events/', F.events]])
    for (const f of await list(`'${id}' in parents and trashed=false and mimeType!='${FOLDER}'`)) m.set(dir + f.name, f);
  return m;
}
export async function download(id){ return (await call(`${API}/files/${id}?alt=media`)).text(); }
export async function upload(F, path, text, id){
  const mime = path.endsWith('.jsonl') ? 'application/x-ndjson' : 'application/json';
  if (id){
    const r = await call(`${UP}/files/${id}?uploadType=media&fields=id,name,modifiedTime`, { method: 'PATCH', headers: { 'Content-Type': mime }, body: text });
    return r.json();
  }
  const [dir, name] = path.includes('/') ? path.split('/') : ['', path];
  const meta = { name, mimeType: mime, parents: [dir === 'days' ? F.days : dir === 'events' ? F.events : F.root] };
  const b = 'miu' + Math.random().toString(36).slice(2);
  const body = `--${b}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${JSON.stringify(meta)}\r\n--${b}\r\nContent-Type: ${mime}\r\n\r\n${text}\r\n--${b}--`;
  const r = await call(`${UP}/files?uploadType=multipart&fields=id,name,modifiedTime`, { method: 'POST', headers: { 'Content-Type': `multipart/related; boundary=${b}` }, body });
  return r.json();
}
