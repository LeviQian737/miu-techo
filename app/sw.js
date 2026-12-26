// Lets the installed app (Chrome → 安装 Miu 手帳) open without the local server running.
// Every file the page loads from this computer is fetched fresh while app/serve.py is running, and a copy is kept;
// when the server isn't running, the kept copy is used. The fonts are kept the first time they load.
// Nothing else is touched: Google sign-in, Drive and DeepSeek go straight to the network as before.
const CACHE = 'miu-techo-v2';
const FILES = ['./', 'index.html', 'css/app.css', 'css/mini.css', 'manifest.webmanifest', 'icons/icon-192.png', 'icons/icon-512.png',
  ...['app', 'mini', 'store', 'records', 'drive', 'sync', 'local', 'summary', 'ai', 'config', 'miu-pixel', 'secret'].map(n => `js/${n}.js`)];
const FONTS = /^https:\/\/(fonts\.googleapis\.com|fonts\.gstatic\.com|cdn\.jsdelivr\.net)\//;

self.addEventListener('install', e => {
  // one by one, so a file that isn't there (js/secret.js on a computer without the key) doesn't stop the rest
  e.waitUntil(caches.open(CACHE).then(c => Promise.all(FILES.map(f => c.add(f).catch(() => {})))).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  if (new URL(req.url).origin === location.origin) e.respondWith(fresh(req));
  else if (FONTS.test(req.url)) e.respondWith(kept(req));
});
// this computer's files: the server's copy if it answers, else the kept one
async function fresh(req){
  const c = await caches.open(CACHE);
  try {
    const res = await fetch(req);
    if (res.ok) c.put(req, res.clone());
    return res;
  } catch (err){
    const hit = await c.match(req, { ignoreSearch: true });
    if (hit) return hit;
    throw err;
  }
}
// fonts: the kept copy if there is one, else from the network (and keep it)
async function kept(req){
  const c = await caches.open(CACHE), hit = await c.match(req);
  if (hit) return hit;
  const res = await fetch(req);
  if (res.ok || res.type === 'opaque') c.put(req, res.clone());
  return res;
}
