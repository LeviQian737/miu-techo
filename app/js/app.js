// Miu 手帳: rendering and every interaction.
// What is on the page is what happened — each block is a recorded session. A task is written down after the
// fact (start–end), or started now with a countdown or with open-ended timing that counts up until you end it.
import { getState, getDay, day, update, subscribe, uid, dayKey, keyToDate, shiftKey, emit, DEVICE, ready, kv, COLORS, tapeClass, nextColor, liveLogs, recInfo, tapeById } from './store.js';
import { initSync, syncTap } from './sync.js';
import { initLocal, localTap } from './local.js';
import { renderSummary, recordsForAI } from './summary.js';
import { aiReady, aiLoaded, askMiu } from './ai.js';

import { makeMini } from './mini.js';

/* ---------- helpers ---------- */
const PPM = 1.2, WPPM = .62, DAY_END = 24 * 60;   // day / week view pixels per minute
const $ = s => document.querySelector(s), $$ = s => document.querySelectorAll(s);
const pad = n => String(n).padStart(2, '0');
const fmt = m => { m = Math.max(0, Math.round(m)); return pad(Math.floor(m / 60)) + ':' + pad(m % 60); };
const hm = m => { m = Math.round(m); return Math.floor(m / 60) + ':' + pad(m % 60); };
const r5 = m => Math.round(m / 5) * 5;
const r1 = x => Math.round(x * 10) / 10;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const ico = (id, st = '') => `<svg class="i" style="${st}"><use href="#${id}"/></svg>`;
const sum = a => a.reduce((x, y) => x + y, 0);
const nowMin = () => { const d = new Date(); return d.getHours() * 60 + d.getMinutes() + d.getSeconds() / 60; };
const todayKey = () => dayKey(new Date());
const midnight = k => keyToDate(k).getTime();
const weekStart = k => shiftKey(k, -((keyToDate(k).getDay() + 6) % 7));   // Monday
// how late a record may end on that day: nothing can be recorded in the future
const limitFor = k => k < todayKey() ? DAY_END : k === todayKey() ? Math.floor(nowMin()) : 0;
const nudge = el => { if (!el) return; el.classList.remove('nudge'); void el.offsetWidth; el.classList.add('nudge'); };

const app = $('#app'), lane = $('#lane'), tl = $('#tl'), dayView = $('#dayView'), weekView = $('#weekView'), pop = $('#pop'), win = $('#window');
let view = 'day';            // 'day' · 'week' · 'sum' — the three tags on the page edge
let viewKey = todayKey();    // the day shown (the week view shows the week around it)
let sel = null;              // the selected record
let drag = null, rez = null, lastMin = -1, pendingCheer = false, pendingPeek = false;

/* ---------- Miu's window ---------- */
(function scene(){   // rocks along the bath, and a cedar ridge where three trees have turned
  $('#rocks').innerHTML = [[14, 127, 17, 7.5, '#7C868B'], [42, 125, 12, 6, '#A3ABA9'], [66, 128, 9, 4.5, '#8D9699'], [148, 126, 12, 5.5, '#8D9699'], [176, 128, 19, 8, '#737D83'], [206, 125, 13, 6.5, '#A3ABA9']]
    .map(([cx, cy, rx, ry, f]) => `<ellipse cx="${cx}" cy="${cy}" rx="${rx}" ry="${ry}" fill="${f}"/>`).join('');
  let s = '<path d="M-6 126 C40 112 90 118 120 114 C160 110 190 116 226 110 V130 H-6Z" fill="#6A8978"/>', x = -4, i = 0;
  const hs = [15, 21, 13, 18, 24, 16, 20, 12, 19, 23, 14, 17, 22, 15, 20, 13, 18, 21, 16], turned = { 3: '#C9794B', 8: '#D7A85F', 14: '#B9603F' };
  while (x < 224){ const h = hs[i % hs.length], w = 9 + (i * 5) % 4, base = 122 - (x > 60 && x < 200 ? 4 : 0);
    s += `<path d="M${x} ${base} l${w / 2} ${-h} l${w / 2} ${h}z" fill="${turned[i] || (i % 3 ? '#5E7E6E' : '#6F8E7C')}"/>`; x += w - 1.5; i++; }
  $('#trees').innerHTML = s;
})();
const miuHost = $('#miuHost'), miu = window.MiuPixel ? window.MiuPixel.mount(miuHost) : null;
let miuLook = '', idleSince = Date.now(), lastPush = 0;   // what Miu is doing; since when nothing has been running; when she last pushed the cup off
const RESTING = ['soak', 'soakTub', 'tea'];
// working at the low desk while a session runs, running through a countdown's last minute; when it runs out she catches a fish,
// then rests through the break — soaking in the window's bath, or, in front of your own photo, taking turns between her tub and a cup of tea;
// a stretch when the break is over. Nothing running for twenty minutes: the cup goes off the table.
function syncMiu(){
  const T = getState().timer, own = win.classList.contains('has-photo');
  app.dataset.timer = !T ? 'idle' : T.phase === 'break' ? 'break' : T.kind === 'free' ? 'free' : 'count';
  const now = Date.now(), left = T && T.phase === 'focus' && T.kind === 'count' ? T.focusMin * 60000 - (now - T.phaseStart) : Infinity;
  const want = !T ? 'idle' : T.phase === 'focus' ? (left <= 60000 && T.focusMin >= 2 ? 'run' : 'focus')
             : !own ? 'soak' : Math.floor((now - T.phaseStart) / 75000) % 2 ? 'tea' : 'soakTub';      // with your photo: 75 seconds of each, in turn
  if (!miu) return;
  if (want === miuLook){
    if (want === 'idle' && !document.hidden && now - idleSince >= 20 * 60000 && now - lastPush >= 60 * 60000){ lastPush = now; miu.play('push'); }   // once an hour at most
    return;
  }
  const was = miuLook, working = want === 'focus' || want === 'run', soak = () => { app.classList.remove('reward'); miu.play(want, { loop: true }); };
  miuLook = want; idleSince = now; app.classList.remove('reward');
  miu.show(null); miu.setMode(working ? 'focus' : 'idle');
  if (want === 'run') miu.play('run', { loop: true });
  else if (want === 'idle'){ if (RESTING.includes(was)) miu.play('stretch'); }
  else if (!working){
    // straight from work into the break = the countdown ran out: the fish first (.reward keeps her out of the bath meanwhile)
    const caught = (was === 'focus' || was === 'run') && miu.play('fish', { then: () => { if (miuLook === want) soak(); } });
    if (caught) app.classList.add('reward'); else soak();
  }
}

/* your own photo behind Miu: double-click the scenery, or drop a picture on the window. Kept on this device only.
   A new photo opens in "framing": drag it, zoom it (wheel, pinch, + / −), then ✓. Double-click the photo to frame it again. */
const photo = $('#photo'), pick = $('#pick'), stage = $('#stage');
// frame: which point of the picture sits at the centre of the window (cx, cy: 0–1 across the picture) and how far it is zoomed in (1 = just fills the window)
let frame = { cx: .5, cy: .5, s: 1 }, framing = null;   // framing: while placing the photo, the frame to go back to on Escape
const photoSize = () => { const w = photo.naturalWidth, h = photo.naturalHeight, m = Math.min(w, h) || 1; return [frame.s * w / m, frame.s * h / m]; };   // in window widths
function placePhoto(){
  if (!photo.naturalWidth) return;
  frame.s = Math.min(4, Math.max(1, frame.s));
  const [W, H] = photoSize(), keep = (v, size) => Math.min(1 - .5 / size, Math.max(.5 / size, v));   // the picture always covers the window
  frame.cx = keep(frame.cx, W); frame.cy = keep(frame.cy, H);
  Object.assign(photo.style, { width: W * 100 + '%', height: H * 100 + '%', left: (.5 - frame.cx * W) * 100 + '%', top: (.5 - frame.cy * H) * 100 + '%' });
}
photo.addEventListener('load', placePhoto);
function showPhoto(url, fr){
  frame = { cx: .5, cy: .5, s: 1, ...(fr || {}) };
  photo.hidden = !url; if (url) photo.src = url; else photo.removeAttribute('src');
  win.classList.toggle('has-photo', !!url);
  if (!url) endFraming(true);
  syncMiu();
}
function startFraming(){
  if (!win.classList.contains('has-photo')) return;
  framing = { ...frame }; win.classList.add('framing');
}
function endFraming(keep){
  if (!framing) return;
  if (keep) kv.set('bgFrame', win.classList.contains('has-photo') ? { ...frame } : null); else { frame = framing; placePhoto(); }
  framing = null; touches.clear(); win.classList.remove('framing');
}
const zoomBy = k => { frame.s *= k; placePhoto(); };
const touches = new Map(); let pinch = 0;    // fingers (or the mouse) down on the photo; the distance between two of them
stage.addEventListener('pointerdown', e => {
  if (!framing) return;
  e.preventDefault(); stage.setPointerCapture(e.pointerId); touches.set(e.pointerId, [e.clientX, e.clientY]); pinch = 0;
});
stage.addEventListener('pointermove', e => {
  const was = touches.get(e.pointerId); if (!framing || !was) return;
  touches.set(e.pointerId, [e.clientX, e.clientY]);
  if (touches.size === 1){
    const D = stage.getBoundingClientRect().width, [W, H] = photoSize();
    frame.cx -= (e.clientX - was[0]) / D / W; frame.cy -= (e.clientY - was[1]) / D / H;
  } else {
    const [a, b] = [...touches.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]);
    if (pinch) frame.s *= d / pinch; pinch = d;
  }
  placePhoto();
});
for (const up of ['pointerup', 'pointercancel']) stage.addEventListener(up, e => { touches.delete(e.pointerId); pinch = 0; });
stage.addEventListener('wheel', e => { if (framing){ e.preventDefault(); zoomBy(Math.exp(-e.deltaY * .0016)); } }, { passive: false });
$('#zoomIn').onclick = () => zoomBy(1.15);
$('#zoomOut').onclick = () => zoomBy(1 / 1.15);
$('#framePick').onclick = () => pick.click();
$('#frameOk').onclick = () => endFraming(true);
document.addEventListener('pointerdown', e => { if (framing && !win.contains(e.target)) endFraming(true); });
document.addEventListener('keydown', e => { if (framing && (e.key === 'Enter' || e.key === 'Escape')){ e.preventDefault(); endFraming(e.key === 'Enter'); } });
async function usePhoto(file){
  if (!file) return;
  try {   // scaled down so it stays small in storage
    const bmp = await createImageBitmap(file), k = Math.min(1, 720 / Math.min(bmp.width, bmp.height));
    const cv = document.createElement('canvas'); cv.width = Math.round(bmp.width * k); cv.height = Math.round(bmp.height * k);
    cv.getContext('2d').drawImage(bmp, 0, 0, cv.width, cv.height);
    const url = cv.toDataURL('image/jpeg', .86);
    showPhoto(url); kv.set('bgPhoto', url); kv.set('bgFrame', null);
    startFraming();                                   // straight into placing it
  } catch (e){ console.warn('Miu: that picture could not be read', e); nudge(win); }
}
const firstImage = files => [...files].find(f => f.type.startsWith('image/'));
stage.addEventListener('dblclick', e => {            // on the scenery, not on Miu: choose a photo, or place the one that is there
  if (framing || e.target.closest('svg.mp')) return;
  if (win.classList.contains('has-photo')) startFraming(); else pick.click();
});
pick.onchange = () => { usePhoto(firstImage(pick.files)); pick.value = ''; };
win.addEventListener('dragover', e => e.preventDefault());
win.addEventListener('drop', e => { e.preventDefault(); usePhoto(firstImage(e.dataTransfer.files)); });
$('#restore').onclick = () => { showPhoto(''); kv.set('bgPhoto', null); kv.set('bgFrame', null); };

/* ---------- recording ---------- */
// a sticky note leaving the pile is kept as a record of where it went
function closeNote(S, n, status, extra){
  S.inbox.splice(S.inbox.indexOf(n), 1);
  S.notesClosed.push({ ...n, status, closedAt: Date.now(), ...extra });
}
// one finished session. src: {activityId} for a tape, {noteId} for a one-off note (which is then done)
function addRecord(S, key, src, r){
  const D = day(key), log = { id: uid(), activityId: src.activityId, noteId: src.noteId, title: src.title, ...r };
  D.logs.push(log); D.logs.sort((a, b) => a.start - b.start);
  const n = src.noteId && S.inbox.find(x => x.id === src.noteId);
  if (n) closeNote(S, n, 'done', { day: key, sessionId: log.id });
  pendingCheer = true;
  return log;
}
function addManual(src, key, a, b){
  update(S => {
    const base = midnight(key);
    const log = addRecord(S, key, src, { start: a, end: b, t0: base + a * 60000, t1: base + b * 60000, source: 'manual' });
    emit('session.manual', { day: key, session: log.id, title: src.title, start: fmt(a), end: fmt(b) });
  });
}
function endFocus(S, T, endMs, complete){
  const base = midnight(T.day), b = Math.min(endMs, base + DAY_END * 60000);
  if (b - T.phaseStart < 60000) return null;                    // under a minute: not worth a record
  const s = clamp(Math.round((T.phaseStart - base) / 60000), 0, DAY_END - 1), e = clamp(s + Math.round((b - T.phaseStart) / 60000), s + 1, DAY_END);   // a 15-minute countdown is 15 minutes on the page
  return addRecord(S, T.day, T, { start: s, end: e, t0: T.phaseStart, t1: b, source: T.kind === 'free' ? 'free' : 'countdown', plannedMin: T.focusMin || undefined, complete: !!complete });
}
function addBreak(S, T, endMs, full){
  if (endMs - T.phaseStart < 1000) return;
  day(T.day).breaks.push({ id: uid(), activityId: T.activityId, t0: T.phaseStart, t1: endMs, plannedMin: S.settings.breakMin, full });
}
function closeTimer(S, endMs){
  const T = S.timer; if (!T) return;
  if (T.phase === 'focus'){
    if (T.kind === 'count' && endMs - T.phaseStart < T.focusMin * 30000) pendingPeek = true;   // given up before half-way: a sideways look
    const log = endFocus(S, T, endMs, false);
    if (log && view === 'day' && viewKey === T.day) sel = log.id;      // selected, so its note line is open
    emit('session.stop', { day: T.day, session: log && log.id, title: T.title, min: r1((endMs - T.phaseStart) / 60000) });
  } else { addBreak(S, T, endMs, false); emit('break.skip', { day: T.day, min: r1((endMs - T.phaseStart) / 60000) }); }
  S.timer = null;
}
// min: minutes to count down from; 0 = open-ended, counting up until you end it
function startTimer(src, min){
  const k = todayKey();
  viewKey = k; sel = null;
  update(S => {
    if (S.timer) closeTimer(S, Date.now());
    S.timer = { kind: min ? 'count' : 'free', activityId: src.activityId, noteId: src.noteId, title: src.title, day: k, dev: DEVICE, phase: 'focus', phaseStart: Date.now(), focusMin: min || null };
    const tp = min && tapeById(src.activityId); if (tp) tp.dur = min;   // the tape remembers the length you last counted down from
    emit('session.start', { day: k, title: src.title, kind: S.timer.kind, min: min || null });
  });
  if (view === 'sum'){ view = 'day'; render(); }
  scrollToNow();
}
function tick(){
  const S = getState(), T = S.timer;
  if (T){
    const focus = (T.focusMin || 0) * 60000, brk = S.settings.breakMin * 60000, now = Date.now();
    // a session started on another device is finished by that device (unless it has been gone a while)
    const mine = !T.dev || T.dev === DEVICE, grace = mine ? 0 : 120000;
    if (T.phase === 'focus' && T.kind === 'count' && now - T.phaseStart >= focus + grace){
      update(S2 => {     // the countdown ran out: the session is recorded and a break begins
        const t = S2.timer, end = t.phaseStart + focus, log = endFocus(S2, t, end, true);
        if (log && view === 'day' && viewKey === t.day) sel = log.id;
        emit('session.complete', { day: t.day, session: log && log.id, title: t.title, min: r1(focus / 60000) });
        t.phase = 'break'; t.phaseStart = end;
      });
    } else if (T.phase === 'break' && now - T.phaseStart >= brk + grace){
      update(S2 => { const t = S2.timer; addBreak(S2, t, t.phaseStart + brk, true); emit('break.end', { day: t.day, min: r1(brk / 60000) }); S2.timer = null; });
    }
  }
  renderTimer(); syncMiu();     // (Miu: the last minute of a countdown starts on the clock, not on a change)
  const m = Math.floor(nowMin());
  if (m !== lastMin && (view !== 'sum' || floating || app.hidden) && !drag && !rez){ lastMin = m; render(); }
}

/* ---------- render ---------- */
function render(){
  app.dataset.view = view;
  $$('.tab').forEach(t => t.setAttribute('aria-selected', t.dataset.view === view));
  renderHeader();
  if (view === 'sum') renderSumView();
  else { renderRack(); renderPile(); if (view === 'day') renderDay(); else renderWeek(); }
  renderSide(); renderMini(); renderTimer(); syncMiu();
  if (pendingPeek){     // a record taken off, or a countdown dropped early: she noticed (and there is no cheer for it)
    pendingPeek = pendingCheer = false;
    if (miu && (miuLook === 'idle' || miuLook === 'focus')) setTimeout(() => miu.play('sideeye'), 0);
  }
  if (pendingCheer){ pendingCheer = false; if (miu) setTimeout(() => miu.cheer(), 0); }
}
function renderHeader(){
  const k = view === 'sum' ? todayKey() : viewKey, d = keyToDate(k), mon = keyToDate(weekStart(k)), sun = keyToDate(shiftKey(weekStart(k), 6));
  const head = view === 'week' ? mon : d;
  $('.noren .m').textContent = ['一', '二', '三', '四', '五', '六', '七', '八', '九', '十', '十一', '十二'][head.getMonth()] + '月';
  $('.noren .d').textContent = view === 'week' ? `${mon.getDate()}–${sun.getDate()}` : d.getDate();
  $('.noren .w').textContent = '日月火水木金土'[d.getDay()] + '曜';
  const away = view === 'week' ? weekStart(viewKey) !== weekStart(todayKey()) : viewKey !== todayKey();
  $('#todayBtn').classList.toggle('show', view !== 'sum' && away);
}
function renderRack(){
  $('#rack').innerHTML = getState().templates.map(tp => `<button class="roll" data-drag="tpl" data-id="${tp.id}"><span class="strip ${tapeClass(tp)}">${esc(tp.title)}</span></button>`).join('')
    + `<button class="roll add" id="addTpl" aria-label="新任务"><span class="strip">${ico('i-plus', 'width:14px;height:14px')}</span></button>`;
}
function renderPile(){
  $('#pile').innerHTML = `<div class="note add" id="addNote" tabindex="0" role="button" aria-label="新便利贴">${ico('i-plus', 'width:20px;height:20px')}</div>`
    + getState().inbox.map(n => `<button class="note" data-drag="note" data-id="${n.id}">${esc(n.title)}</button>`).join('');
}

// the sessions of one day, ready to draw: recorded ones, plus the one running now
function sessions(key){
  const D = getDay(key), T = getState().timer;
  const out = liveLogs(D).map(l => ({ id: l.id, s: l.start, e: l.end, note: l.note, ...recInfo(D, l) }));
  if (T && T.phase === 'focus' && T.day === key){
    const s = (T.phaseStart - midnight(key)) / 60000, tp = tapeById(T.activityId);
    out.push({ id: 'live', live: true, s, e: clamp(key === todayKey() ? nowMin() : DAY_END, s + 1, DAY_END), title: tp ? tp.title : T.title, cls: tp ? tapeClass(tp) : 'c-note',
      planEnd: T.kind === 'count' ? Math.min(DAY_END, s + T.focusMin) : null });
  }
  out.sort((a, b) => a.s - b.s || a.e - b.e);
  // sessions that overlap sit side by side
  let group = [], end = -1;
  const close = () => { const n = Math.max(...group.map(r => r.col)) + 1; group.forEach(r => { r.cols = n; }); group = []; };
  for (const r of out){
    if (group.length && r.s >= end){ close(); end = -1; }
    const used = new Set(group.filter(x => x.e > r.s).map(x => x.col)); let c = 0; while (used.has(c)) c++;
    r.col = c; group.push(r); end = Math.max(end, r.e);
  }
  if (group.length) close();
  return out;
}
const across = r => r.cols > 1 ? `left:${r.col / r.cols * 100}%;right:auto;width:calc(${100 / r.cols}% - 2px);` : '';
function renderDay(){
  const now = viewKey === todayKey() ? nowMin() : null;
  tl.style.height = (DAY_END * PPM + 30) + 'px';
  let h = '';
  for (let hr = 0; hr <= 24; hr++) h += `<div class="hr" style="top:${hr * 60 * PPM}px"><span>${hr}</span></div>`;
  for (const r of sessions(viewKey)){
    const ht = Math.max(6, (r.e - r.s) * PPM - 1.5), picked = sel === r.id && !r.live;
    h += `<div class="rec ${r.cls} ${ht < 16 ? 'tiny' : ht < 30 ? 'short' : ''} ${r.live ? 'live' : ''} ${picked ? 'sel' : ''}" data-id="${r.id}" style="top:${r.s * PPM}px;height:${ht}px;${across(r)}">
      <span class="ti">${esc(r.title)}</span><span class="tm">${fmt(r.s)}–${r.live ? '' : fmt(r.e)}</span>${r.note ? `<span class="nt">${esc(r.note)}</span>` : ''}
      ${picked ? `<i class="h top" data-h="s"></i><i class="h bot" data-h="e"></i><button class="x" data-act="del" aria-label="删除这条记录">${ico('i-x')}</button>` : ''}</div>`;
    if (r.planEnd > r.e) h += `<div class="ghost ${r.cls}" style="top:${r.e * PPM}px;height:${(r.planEnd - r.e) * PPM}px;${across(r)}"></div>`;
  }
  if (now != null) h += `<div class="now" style="top:${now * PPM}px"><span class="t">${fmt(Math.floor(now))}</span></div>`;
  lane.innerHTML = h;
  placeMemo(); renderTop();
}

/* a record's one-line note: the line under the selected record. Written when you leave it (Enter, a click elsewhere); Escape puts it back. */
const memo = $('#memo'), memoText = $('#memoText');
let memoFor = null;          // {id, day}: the record the line is open for
function saveMemo(m, text){
  const v = text.trim().slice(0, 60), l = getDay(m.day).logs.find(x => x.id === m.id);
  if (!l || (l.note || '') === v) return;
  update(() => { const L = day(m.day).logs.find(x => x.id === m.id); if (v) L.note = v; else delete L.note; emit('session.note', { day: m.day, session: m.id, note: v }); });
}
function placeMemo(){
  const l = view === 'day' && sel ? logOf(sel) : null, show = !!l && !l.removedAt;
  if (memoFor && (!show || memoFor.id !== l.id)){ const m = memoFor, t = memoText.value; memoFor = null; setTimeout(() => saveMemo(m, t), 0); }   // leaving a record keeps what was written
  memo.hidden = !show; if (!show) return;
  if (!memoFor){ memoFor = { id: l.id, day: viewKey }; memoText.value = l.note || ''; }
  memo.style.top = (l.end * PPM + 7) + 'px';
}
memoText.addEventListener('change', () => { if (memoFor) saveMemo(memoFor, memoText.value); });
memoText.addEventListener('keydown', e => {
  if (e.key === 'Enter') memoText.blur();
  else if (e.key === 'Escape'){ const l = memoFor && logOf(memoFor.id); memoText.value = (l && l.note) || ''; memoText.blur(); }
});

/* the day's one most important thing: the line at the head of the day. ◎ stamps it done (and takes the stamp off again). */
const top1 = $('#top1'), topText = $('#top1Text'), topDone = $('#top1Done');
function renderTop(){
  const D = getDay(viewKey), done = !!(D.top && D.topDoneAt);
  if (document.activeElement !== topText) topText.value = D.top || '';
  top1.classList.toggle('done', done); topDone.setAttribute('aria-pressed', done);
  topDone.innerHTML = ico(done ? 'i-stamp' : 'i-maru');
}
function saveTop(){
  const k = viewKey, v = topText.value.trim().slice(0, 40); if ((getDay(k).top || '') === v) return;
  update(() => { const d = day(k); d.top = v || null; if (!v) d.topDoneAt = null; emit('day.top', { day: k, text: v }); });
}
topText.addEventListener('change', saveTop);
topText.addEventListener('keydown', e => {
  if (e.key === 'Enter') topText.blur();
  else if (e.key === 'Escape'){ topText.value = getDay(viewKey).top || ''; topText.blur(); }
});
topDone.onclick = () => {
  const k = viewKey; if (!getDay(k).top){ topText.focus(); return; }
  update(() => { const d = day(k); d.topDoneAt = d.topDoneAt ? null : Date.now(); emit('day.top.done', { day: k, done: !!d.topDoneAt }); });
};
function renderWeek(){
  const mon = weekStart(viewKey), today = todayKey();
  let head = '<span></span>', cols = '', lines = '';
  for (let i = 0; i < 7; i++){
    const k = shiftKey(mon, i), d = keyToDate(k), rs = sessions(k), tot = sum(rs.map(r => r.e - r.s)), is = k === today ? 'is-today' : '';
    const D0 = getDay(k);     // ◎ under a day that has its one thing written (in 朱 once it's done); the words on hover
    head += `<button class="wd ${is}" data-day="${k}" aria-label="${d.getMonth() + 1}月${d.getDate()}日"${D0.top ? ` data-tip="◎|${esc(D0.top)}"` : ''}><i>${'一二三四五六日'[i]}</i><b>${d.getDate()}</b><em>${tot >= 1 ? hm(tot) : ''}</em><s class="${D0.topDoneAt ? 'done' : ''}">${D0.top ? '◎' : ''}</s></button>`;
    cols += `<div class="wk-col ${is}" style="grid-column:${i + 2}">` + rs.map(r => { const ht = Math.max(4, (r.e - r.s) * WPPM - 1);
      return `<div class="wrec ${r.cls}" data-day="${k}" data-id="${r.id}" style="top:${r.s * WPPM}px;height:${ht}px;${r.cols > 1 ? `left:calc(${r.col / r.cols * 100}% + 2px);right:auto;width:calc(${100 / r.cols}% - 4px);` : ''}" data-tip="${hm(r.e - r.s)}|${esc(r.title)}，${fmt(r.s)}–${fmt(r.e)}${r.note ? ' · ' + esc(r.note) : ''}">${ht >= 15 ? esc(r.title) : ''}</div>`; }).join('')
      + (k === today ? `<div class="now" style="top:${nowMin() * WPPM}px"></div>` : '') + '</div>';
  }
  for (let hr = 0; hr <= 24; hr++) lines += `<div class="wk-hr" style="top:${hr * 60 * WPPM}px"><span>${hr}</span></div>`;
  const top = weekView.scrollTop;
  weekView.innerHTML = `<div class="wk-head">${head}</div><div class="wk-body" style="height:${DAY_END * WPPM + 30}px">${lines}${cols}</div>`;
  weekView.scrollTop = top;
}
function renderSide(){
  const logs = liveLogs(getDay(view === 'day' ? viewKey : todayKey()));
  $('#todaySum').textContent = hm(sum(logs.map(l => l.end - l.start)));
  $('#stamps').innerHTML = logs.slice(0, 30).map(() => '<svg><use href="#i-stamp"/></svg>').join('');   // one paw for each finished session
}
const prog = $('#prog'), CIRC = 2 * Math.PI * 124;
prog.style.strokeDasharray = CIRC;
function renderTimer(){
  const S = getState(), T = S.timer;
  if (!T){ prog.style.strokeDashoffset = CIRC; return; }
  const secs = (Date.now() - T.phaseStart) / 1000, brk = T.phase === 'break';
  const len = brk ? S.settings.breakMin * 60 : T.kind === 'count' ? T.focusMin * 60 : 0;
  // a countdown and a break show what is left and the ring empties; open-ended timing counts up and the ring goes round once an hour
  const show = len ? Math.max(0, Math.ceil(len - secs)) : Math.floor(secs), frac = len ? Math.max(0, 1 - secs / len) : (secs % 3600) / 3600;
  $('#timer').textContent = (show >= 3600 ? Math.floor(show / 3600) + ':' + pad(Math.floor(show / 60) % 60) : pad(Math.floor(show / 60))) + ':' + pad(show % 60);
  mini?.clock($('#timer').textContent);
  prog.style.stroke = brk ? 'var(--onsen)' : 'var(--ai)';
  prog.style.strokeDashoffset = CIRC * (1 - frac);
  $('#stop').setAttribute('aria-label', brk ? '跳过休息' : '结束');
  const tp = tapeById(T.activityId), tg = $('#target'), cls = 'strip ' + (tp ? tapeClass(tp) : 'c-note'), name = tp ? tp.title : T.title;
  if (tg.className !== cls) tg.className = cls;
  if (tg.textContent !== name) tg.textContent = name;
}
function scrollToNow(){
  const m = viewKey === todayKey() ? nowMin() - 150 : 6.5 * 60;
  dayView.scrollTop = Math.max(0, m * PPM);
  weekView.scrollTop = 6 * 60 * WPPM;
}

/* ---------- summary page ---------- */
// which tapes the summary shows: all of them until you pick, then exactly the ones you picked
function pickedTapes(S){
  const pk = S.settings.sumPicked;
  return S.templates.filter(t => !Array.isArray(pk) || pk.includes(t.id));
}
function renderSumView(){
  const S = getState(), on = pickedTapes(S);
  $('#picker').innerHTML = S.templates.map(tp => `<button class="roll" data-pick="${tp.id}" aria-pressed="${on.includes(tp)}"><span class="strip ${tapeClass(tp)}">${esc(tp.title)}</span></button>`).join('');
  renderSummary($('#sumPage'), {
    tapes: on, period: S.settings.sumPeriod || 7, table: !!S.settings.sumTable,
    onPeriod: n => update(S2 => { S2.settings.sumPeriod = n; }),
    onTable: () => update(S2 => { S2.settings.sumTable = !S2.settings.sumTable; }),
  });
  renderAI();
}
// Miu answers from the recorded sessions of the chosen period, and from nothing else (see ai.js)
function renderAI(){
  const ok = aiReady(), go = $('#aiGo');
  $('#aiAsk').disabled = !ok; go.disabled = !ok || go.classList.contains('thinking');
  go.setAttribute('aria-label', ok ? '让 Miu 回答' : 'AI 还没接入');
  const lock = go.querySelector('.lock');
  if (ok && lock) lock.remove();
  if (!ok && !lock) go.insertAdjacentHTML('beforeend', '<svg class="i lock"><use href="#i-lock"/></svg>');
}
aiLoaded.then(renderAI);
$('#aiForm').onsubmit = async e => {
  e.preventDefault();
  const go = $('#aiGo'), say = $('#aiSay');
  if (!aiReady() || go.classList.contains('thinking')) return;
  go.classList.add('thinking'); go.disabled = true;
  try { say.textContent = await askMiu($('#aiAsk').value.trim(), recordsForAI(getState().settings.sumPeriod || 7)); }
  catch (err){ console.warn('Miu AI:', err); say.textContent = err.say || '没连上，稍后再试。'; }
  say.hidden = false; go.classList.remove('thinking'); go.disabled = false;
};

/* ---------- a new task: one slip, two choices ---------- */
// src.kind: 'tape' · 'note' · 'new' (a task that doesn't exist yet: naming it makes its tape)
function openPop(anchor, src){
  const S = getState(), tp = src.kind === 'tape' && S.templates.find(t => t.id === src.id), nt = src.kind === 'note' && S.inbox.find(n => n.id === src.id);
  if (src.kind !== 'new' && !tp && !nt) return;
  const title = tp ? tp.title : nt ? nt.title : '', dur = tp ? tp.dur : nt ? nt.dur || 25 : 25;
  const cls = tp ? tapeClass(tp) : nt ? 'c-note' : tapeClass(nextColor(S.templates));
  // written down on the day you are looking at (today, if that day hasn't come yet)
  const key = viewKey <= todayKey() && view !== 'sum' ? viewKey : todayKey(), lim = limitFor(key);
  const e0 = key === todayKey() ? lim : Math.min(DAY_END, 9 * 60 + dur), s0 = Math.max(0, e0 - dur);
  const mins = [...new Set([15, 25, 45, 60, 90, dur])].sort((a, b) => a - b);
  const wide = t => `width:${Math.max(5, [...t].length + 1.5)}em`;
  // the head of the slip: the name on its tape, and a bin for a tape or note that should go
  // (a first press arms the bin, a second one removes). Under it, for a tape: the twenty cloths to choose from.
  const now0 = tp || nextColor(S.templates);
  pop.innerHTML = `<div class="pop-h"><span class="strip ${cls}"><input class="name" aria-label="名字" maxlength="24" value="${esc(title)}" style="${wide(title)}"></span>
      ${src.kind === 'new' ? '' : `<button type="button" class="del" aria-label="${tp ? '删掉这卷胶带' : '删掉这张便利贴'}">${ico('i-trash')}</button>`}</div>
    ${tp ? '<div class="tags" aria-label="标签"></div>' : ''}
    ${nt ? '' : `<div class="swatches" role="radiogroup" aria-label="胶带颜色">${COLORS.map(c => `<button type="button" role="radio" class="sw c-${c}" data-c="${c}" aria-checked="${c === now0.color}" aria-label="${c}"></button>`).join('')}</div>`}
    <form class="row" aria-label="记下已经做完的">${ico('i-pen')}<input type="time" name="s" value="${fmt(s0)}" aria-label="开始" required><span class="dash">–</span><input type="time" name="e" value="${fmt(e0)}" aria-label="结束" required>
      <button class="act ok" aria-label="记下这段时间">${ico('i-check')}</button></form>
    <div class="row" aria-label="现在开始">${ico('i-clock')}<div class="chips" role="radiogroup" aria-label="时长">${mins.map(m => `<button type="button" role="radio" aria-checked="${m === dur}" data-min="${m}">${m}′</button>`).join('')}<button type="button" role="radio" aria-checked="false" data-min="0" aria-label="不限时长，从零计时">∞</button></div>
      <button type="button" class="act go" aria-label="开始计时">${ico('i-play')}</button></div>`;
  // a tape's tags: every tag any tape wears is a chip here, pressed if this one wears it; + writes a new one.
  // (There is no list of tags to keep: a tag exists while a tape wears it. One that no tape wears any more stays on this
  // slip until it closes, so a chip pressed off by mistake can be pressed on again.)
  const tagBox = pop.querySelector('.tags'), shown = new Set(getState().templates.flatMap(t => t.tags || []));
  const drawTags = () => {
    getState().templates.forEach(t => (t.tags || []).forEach(x => shown.add(x)));
    const all = [...shown], mine = tp.tags || [];
    tagBox.innerHTML = ico('i-tag') + all.map(t => `<button type="button" aria-pressed="${mine.includes(t)}" data-tag="${esc(t)}">${esc(t)}</button>`).join('')
      + `<button type="button" class="add" aria-label="新标签">${ico('i-plus', 'width:12px;height:12px')}</button>`;
  };
  const setTags = tags => update(() => { tp.tags = tags; emit('tape.tags', { tape: tp.id, title: tp.title, tags }); });
  if (tagBox){
    drawTags();
    tagBox.onclick = e => {
      const chip = e.target.closest('[data-tag]'), mine = tp.tags || [];
      if (chip){ const t = chip.dataset.tag; setTags(mine.includes(t) ? mine.filter(x => x !== t) : [...mine, t]); drawTags(); return; }
      const add = e.target.closest('.add'); if (!add) return;
      add.outerHTML = '<input maxlength="8" aria-label="新标签">';
      const inp = tagBox.querySelector('input'); inp.focus();
      const done = () => { const v = inp.value.trim(), now = tp.tags || []; if (v && !now.includes(v)) setTags([...now, v]); drawTags(); };
      inp.onkeydown = ev => { if (ev.key === 'Enter'){ ev.preventDefault(); inp.blur(); } };
      inp.onblur = done;
    };
  }
  pop.hidden = false;
  const r = anchor.getBoundingClientRect(), w = pop.offsetWidth, h = pop.offsetHeight;
  pop.style.left = clamp(r.right + 14, 8, innerWidth - w - 8) + 'px';
  pop.style.top = clamp(r.top - 14, 8, innerHeight - h - 8) + 'px';

  const name = pop.querySelector('.name'), form = pop.querySelector('form'), del = pop.querySelector('.del');
  name.oninput = () => { name.style.cssText = wide(name.value); };
  if (del) del.onclick = () => {
    if (!del.classList.contains('armed')){ del.classList.add('armed'); return; }
    closePop();
    update(S2 => { if (tp) archiveTape(S2, tp); else { closeNote(S2, nt, 'deleted'); emit('note.remove', { note: nt.id, title: nt.title }); } });
  };
  // a new cloth for this tape. If another task is wearing it, the two trade, so no two tasks ever share one.
  let wish = null;   // for a task that doesn't exist yet: the cloth it will be made with
  pop.querySelectorAll('.sw').forEach(b => b.onclick = () => {
    if (tp) update(S2 => recolor(S2, tp, b.dataset.c)); else wish = b.dataset.c;
    pop.querySelectorAll('.sw').forEach(x => x.setAttribute('aria-checked', x === b));
    pop.querySelector('.strip').className = 'strip c-' + b.dataset.c;
  });
  // the task this slip is about, as a record source; a renamed tape or note is renamed, a new name becomes a new tape
  const resolve = () => {
    const v = name.value.trim().slice(0, 24);
    if (src.kind === 'new'){
      if (!v){ name.focus(); nudge(pop.querySelector('.go')); return null; }
      let made;
      update(S2 => { made = addTape(S2, { title: v, dur: 25 }); if (wish) recolor(S2, made, wish); });
      src = { kind: 'tape', id: made.id };
      return { activityId: made.id, title: v };
    }
    if (tp){
      if (v && v !== tp.title) update(() => { emit('tape.edit', { tape: tp.id, from: tp.title, to: v }); tp.title = v; });
      return { activityId: tp.id, title: tp.title };
    }
    if (v && v !== nt.title) update(() => { nt.title = v; });
    return { noteId: nt.id, title: nt.title };
  };
  name.onkeydown = e => { if (e.key === 'Enter'){ e.preventDefault(); if (resolve()){ if (!tp && !nt) closePop(); else name.blur(); } } };
  name.onchange = () => { if (src.kind !== 'new') resolve(); };
  pop.querySelectorAll('.chips button').forEach(b => b.onclick = () => pop.querySelectorAll('.chips button').forEach(x => x.setAttribute('aria-checked', x === b)));
  const toMin = v => { const [hh, mm] = v.split(':').map(Number); return hh * 60 + mm; };
  form.onsubmit = e => {
    e.preventDefault();
    const a = toMin(form.s.value), b = toMin(form.e.value);
    if (!(b > a) || b > Math.max(lim, 1)){ form.e.focus(); nudge(form.querySelector('.ok')); return; }   // it has to end after it starts, and not in the future
    const who = resolve(); if (!who) return;
    closePop(); addManual(who, key, a, b);
    if (view === 'day' && viewKey === key) dayView.scrollTop = Math.max(0, (a - 120) * PPM);
  };
  pop.querySelector('.go').onclick = () => {
    const who = resolve(); if (!who) return;
    const min = +pop.querySelector('.chips [aria-checked=true]').dataset.min;
    closePop(); startTimer(who, min);
  };
  if (src.kind === 'new') name.focus();
}
function closePop(){ pop.hidden = true; pop.innerHTML = ''; }
function recolor(S, tp, key){
  if (tp.color === key && !tp.alt) return;
  const other = S.templates.find(t => t !== tp && t.color === key && !t.alt);
  if (other){ other.color = tp.color; if (tp.alt) other.alt = true; }
  tp.color = key; delete tp.alt;
  emit('tape.color', { tape: tp.id, title: tp.title, color: key, swappedWith: other ? other.id : null });
}
// off the rack, but kept so its old records still know their name and colour
function archiveTape(S, tp){
  S.templates.splice(S.templates.indexOf(tp), 1); S.archive.push({ ...tp, archivedAt: Date.now() });
  emit('tape.archive', { tape: tp.id, title: tp.title });
}
function addTape(S, o){
  const tp = { id: uid(), tags: [], goal: null, ...nextColor(S.templates), ...o };
  if (!tp.alt) delete tp.alt;
  S.templates.push(tp);
  emit('tape.add', { tape: tp.id, title: tp.title });
  return tp;
}

/* ---------- clicks ---------- */
let swallowClick = false;   // the click that ends a drag shouldn't also act
function goView(v){
  if (view === v) return;
  view = v; sel = null; closePop(); render();
  if (v !== 'sum') scrollToNow();
}
document.addEventListener('click', e => {
  if (swallowClick){ swallowClick = false; return; }
  const t = e.target;
  if (!pop.hidden && !e.composedPath().includes(pop)) closePop();   // (the path, not t.closest: the slip redraws parts of itself on a click)
  if (t.closest('[data-act=del]')) return removeRecord(t.closest('.rec').dataset.id);
  const tab = t.closest('.tab'); if (tab) return goView(tab.dataset.view);
  const roll = t.closest('#rack .roll'); if (roll) return openPop(roll, roll.dataset.id ? { kind: 'tape', id: roll.dataset.id } : { kind: 'new' });
  const note = t.closest('#pile .note[data-id]'); if (note) return openPop(note, { kind: 'note', id: note.dataset.id });
  const pk = t.closest('#picker .roll');
  if (pk) return update(S => { const on = pickedTapes(S).map(x => x.id); S.settings.sumPicked = on.includes(pk.dataset.pick) ? on.filter(x => x !== pk.dataset.pick) : [...on, pk.dataset.pick]; });
  const wd = t.closest('.wd'), wr = t.closest('.wrec');
  if (wd || wr){ viewKey = (wd || wr).dataset.day; view = 'day'; sel = wr && wr.dataset.id !== 'live' ? wr.dataset.id : null; render(); scrollToNow(); return; }
  if (t.closest('#toTapes')) return goView('day');
});
function removeRecord(id){
  update(S => {
    const D = day(viewKey), l = D.logs.find(x => x.id === id); if (!l) return;
    l.removedAt = Date.now();
    emit('session.remove', { day: viewKey, session: id, title: recInfo(D, l).title }); pendingPeek = true;
  });
  sel = null; render();
}
const step = n => { viewKey = shiftKey(viewKey, n * (view === 'week' ? 7 : 1)); sel = null; closePop(); render(); if (view === 'day') scrollToNow(); const nr = $('#noren'); nr.classList.remove('flutter'); void nr.offsetWidth; nr.classList.add('flutter'); };
$('#prevDay').onclick = () => step(-1);
$('#nextDay').onclick = () => step(1);
$('#todayBtn').onclick = () => { viewKey = todayKey(); sel = null; render(); scrollToNow(); };
$('#stop').onclick = () => update(S => closeTimer(S, Date.now()));

// a new sticky note: write straight onto the empty one
$('#pile').addEventListener('click', e => {
  const add = e.target.closest('#addNote'); if (!add || add.querySelector('input')) return;
  add.innerHTML = '<input maxlength="24" aria-label="名字">';
  const inp = add.querySelector('input'); inp.focus();
  let done = false;
  const commit = ok => { if (done) return; done = true; const v = inp.value.trim();
    if (ok && v) update(S => { const n = { id: uid(), title: v, dur: 25 }; S.inbox.unshift(n); emit('note.add', { note: n.id, title: v }); }); else render(); };
  inp.addEventListener('keydown', ev => { if (ev.key === 'Enter') commit(true); if (ev.key === 'Escape') commit(false); });
  inp.addEventListener('blur', () => commit(true));
});
$('#pile').addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.id === 'addNote') e.target.click(); });

document.addEventListener('keydown', e => {
  if (app.hidden) return;
  const field = e.target.closest && e.target.closest('input,[contenteditable=true]');
  if (field){ if (e.key === 'Escape' && field.closest('#pop')) closePop(); return; }
  if (e.key === 'Escape'){ closePop(); if (sel){ sel = null; render(); } }
  if ((e.key === 'Delete' || e.key === 'Backspace') && sel && view === 'day') removeRecord(sel);
});

// one hover tooltip for the week's blocks and the charts
const tipEl = $('#tip');
document.addEventListener('pointermove', e => {
  const h = !drag && !rez && e.target.closest && e.target.closest('[data-tip]');
  if (!h){ tipEl.style.display = 'none'; return; }
  const [v, a, b] = h.dataset.tip.split('|');
  tipEl.innerHTML = '<b></b><span></span>' + (b ? '<div></div>' : '');
  tipEl.querySelector('b').textContent = v; tipEl.querySelector('span').textContent = a;
  if (b) tipEl.querySelector('div').textContent = b;
  tipEl.style.display = 'block';
  const r = tipEl.getBoundingClientRect();
  tipEl.style.left = Math.min(innerWidth - r.width - 8, e.clientX + 14) + 'px';
  tipEl.style.top = Math.max(8, e.clientY - r.height - 12) + 'px';
});
let resizeT = 0;
addEventListener('resize', () => { clearTimeout(resizeT); resizeT = setTimeout(() => { if (view === 'sum') render(); }, 150); });

/* ---------- dragging ----------
   a record: move it, or pull its top / bottom edge.   a tape or a note: onto the day = written down there, onto the bin = removed */
const ins = $('#ins');
const timeAtY = y => (y - tl.getBoundingClientRect().top) / PPM;
const logOf = id => getDay(viewKey).logs.find(x => x.id === id);
function preview(el, s, e){
  el.style.top = s * PPM + 'px'; el.style.height = Math.max(6, (e - s) * PPM - 1.5) + 'px';
  const tm = el.querySelector('.tm'); if (tm) tm.textContent = `${fmt(s)}–${fmt(e)}`;
}
document.addEventListener('pointerdown', e => {
  if (e.button !== 0 || e.target.closest('#pop') || e.target.closest('[data-act]')) return;
  const hd = e.target.closest('.rec .h');
  if (hd){
    const el = hd.closest('.rec'), l = logOf(el.dataset.id); if (!l) return;
    rez = { el, id: l.id, edge: hd.dataset.h, y0: e.clientY, s0: l.start, e0: l.end, s: l.start, e: l.end }; e.preventDefault(); return;
  }
  const rec = e.target.closest('#lane .rec');
  if (rec){
    if (rec.classList.contains('live')) return;
    const l = logOf(rec.dataset.id); if (!l) return;
    drag = { type: 'rec', el: rec, id: l.id, x0: e.clientX, y0: e.clientY, s0: l.start, e0: l.end, s: l.start, e: l.end, started: false }; return;
  }
  if (sel && e.target.closest('#dayView') && !e.target.closest('#memo')){ sel = null; render(); }   // a press on the empty page lets go of the selection
  const src = e.target.closest('[data-drag]');
  if (!src || e.target.closest('input')) return;
  const rc = src.getBoundingClientRect();
  drag = { type: src.dataset.drag, src, id: src.dataset.id, x0: e.clientX, y0: e.clientY, ox: e.clientX - rc.left, oy: e.clientY - rc.top, w: rc.width, h: rc.height, started: false };
});
// where a tape of that length would land if dropped at minute T
function landing(T, dur){
  const lim = limitFor(viewKey); if (lim < 1) return null;
  let s = clamp(r5(T), 0, DAY_END - 5), e = Math.min(DAY_END, s + dur);
  if (e > lim){ e = lim; s = Math.max(0, e - dur); }
  return e - s >= 1 ? { s, e } : null;
}
const durOf = d => { const S = getState(), o = d.type === 'tpl' ? S.templates.find(x => x.id === d.id) : S.inbox.find(x => x.id === d.id); return o ? o.dur || 25 : 25; };
function zoneAt(x, y){
  const el = document.elementFromPoint(x, y), z = el && el.closest('[data-zone]');
  return z ? { el: z, name: z.dataset.zone } : {};
}
document.addEventListener('pointermove', e => {
  if (rez){
    const d = r5((e.clientY - rez.y0) / PPM), lim = limitFor(viewKey);
    if (rez.edge === 's') rez.s = clamp(rez.s0 + d, 0, rez.e0 - 5); else rez.e = clamp(rez.e0 + d, rez.s0 + 5, Math.max(lim, rez.e0));
    preview(rez.el, rez.s, rez.e); return;
  }
  if (!drag) return;
  if (!drag.started){
    if (Math.hypot(e.clientX - drag.x0, e.clientY - drag.y0) < 5) return;
    drag.started = true; closePop();
    document.body.classList.add('dragging');
    if (drag.type !== 'rec'){
      const g = drag.src.cloneNode(true);
      g.classList.add('drag-ghost'); Object.assign(g.style, { width: drag.w + 'px', height: drag.h + 'px' });
      document.body.appendChild(g); drag.ghost = g;
      if (drag.type === 'note') drag.src.classList.add('lifted');
    }
  }
  if (drag.type === 'rec'){
    const len = drag.e0 - drag.s0, lim = Math.max(limitFor(viewKey), drag.e0);
    drag.s = clamp(drag.s0 + r5((e.clientY - drag.y0) / PPM), 0, lim - len); drag.e = drag.s + len;
    preview(drag.el, drag.s, drag.e);
    const cr = dayView.getBoundingClientRect();
    if (e.clientY < cr.top + 50) dayView.scrollTop -= 12; else if (e.clientY > cr.bottom - 50) dayView.scrollTop += 12;
    return;
  }
  drag.ghost.style.transform = `translate(${e.clientX - drag.ox}px,${e.clientY - drag.oy}px) rotate(2deg)`;
  const z = zoneAt(e.clientX, e.clientY);
  $$('.zone.hot').forEach(n => n.classList.remove('hot'));
  if (z.el) z.el.classList.add('hot');
  const at = z.name === 'tl' && landing(timeAtY(e.clientY), durOf(drag));
  ins.style.display = at ? 'block' : 'none';
  if (at){ ins.style.top = at.s * PPM + 'px'; ins.querySelector('span').textContent = fmt(at.s); }
});
document.addEventListener('pointerup', e => {
  if (rez){
    const r = rez; rez = null;
    if (r.s !== r.s0 || r.e !== r.e0) retime(r.id, r.s, r.e); else render();
    return;
  }
  if (!drag) return;
  const d = drag; drag = null;
  if (!d.started){
    if (d.type === 'rec'){ sel = sel === d.id ? null : d.id; render(); }
    return;   // a plain click on a tape or note: the click handler opens its slip
  }
  swallowClick = true; setTimeout(() => { swallowClick = false; }, 0);
  const zone = zoneAt(e.clientX, e.clientY).name;   // read it while the bin is still on screen
  document.body.classList.remove('dragging');
  $$('.zone.hot').forEach(n => n.classList.remove('hot'));
  if (d.type === 'rec'){ if (d.s !== d.s0) retime(d.id, d.s, d.e); else render(); return; }
  d.ghost.remove(); ins.style.display = 'none';
  drop(d, zone, timeAtY(e.clientY));
  render();
});
function retime(id, s, e){
  update(() => {
    const l = day(viewKey).logs.find(x => x.id === id), base = midnight(viewKey); if (!l) return;
    emit('session.edit', { day: viewKey, session: id, from: [fmt(l.start), fmt(l.end)], to: [fmt(s), fmt(e)] });
    Object.assign(l, { start: s, end: e, t0: base + s * 60000, t1: base + e * 60000, edited: true });
    day(viewKey).logs.sort((a, b) => a.start - b.start);
  });
}
function drop(d, zone, T){
  const S = getState(), tp = d.type === 'tpl' && S.templates.find(x => x.id === d.id), nt = d.type === 'note' && S.inbox.find(x => x.id === d.id);
  if (!tp && !nt) return;
  if (zone === 'tl'){
    const at = landing(T, (tp || nt).dur || 25); if (!at) return;
    addManual(tp ? { activityId: tp.id, title: tp.title } : { noteId: nt.id, title: nt.title }, viewKey, at.s, at.e);
  } else if (zone === 'trash') update(S2 => {
    if (tp) archiveTape(S2, tp);
    else { closeNote(S2, nt, 'deleted'); emit('note.remove', { note: nt.id, title: nt.title }); }
  });
}

/* ---------- Google Drive sync: the cloud in the header ---------- */
const CLOUD = { out: '连接 Google Drive', auth: '重新登录 Google Drive', busy: '正在同步', ok: '已同步', err: '同步失败，点一下重试' };
function renderCloud(s){
  const b = $('#cloud');
  b.hidden = s === 'off'; b.dataset.s = s; b.setAttribute('aria-label', CLOUD[s] || '');
}
$('#cloud').onclick = () => syncTap();
// the folder: the same files, kept on this computer (local.js)
const DISK = { out: '把数据存进本机的一个文件夹', auth: '点一下，继续存进本机文件夹', busy: '正在写入本机文件夹', ok: '已存进本机文件夹', err: '写入本机文件夹失败，点一下重试' };
function renderDisk(s, name){
  const b = $('#disk');
  b.hidden = s === 'off'; b.dataset.s = s; b.setAttribute('aria-label', (DISK[s] || '') + (name && s === 'ok' ? '：' + name : ''));
}
$('#disk').onclick = () => localTap();

/* ---------- small companion, in the journal or an always-on-top window ---------- */
const narrow = matchMedia('(max-width:700px)');
const miniHost = $('#miniHost'), card = $('#miniCard'), miniButton = $('#miniSwitch');
let mini, floating;
let stationery = 'inn';
function choosePaper(){
  const match = /^#mini-(inn|shop|paper)$/.exec(location.hash);
  if (match) stationery = match[1];
  mini?.setTheme(stationery);
}
function showMini(on){
  closePop();
  if (on && framing) endFraming(true);
  app.hidden = on; miniHost.hidden = !on;
  if (on){
    if (!mini) mini = makeMini(card, miniActions, stationery);
    renderMini(); renderTimer(); syncMiu();
  } else {
    render();
    if (view !== 'sum') scrollToNow();
  }
}
function mode(on){
  const hash = on ? '#mini-'+stationery : '#journal';
  history.replaceState(null, '', hash);
  showMini(on);
}
function autoMode(){
  choosePaper();
  showMini(location.hash.startsWith('#mini') || (location.hash!=='#journal' && narrow.matches));
}
function renderMini(){
  if (!mini || (miniHost.hidden && !floating)) return;
  const S = getState(), d = new Date(), T = S.timer, tp = tapeById(T?.activityId);
  const items = [
    ...S.templates.map(x=>({id:x.id,title:x.title,dur:x.dur,activityId:x.id,cls:tapeClass(x)})),
    ...S.inbox.map(x=>({id:x.id,title:x.title,dur:x.dur,noteId:x.id,cls:'c-note'})),
  ];
  mini.update({
    date: (d.getMonth()+1)+' 月 '+d.getDate()+' 日　周'+'日一二三四五六'[d.getDay()],
    total: sum(liveLogs(getDay(todayKey())).map(x=>x.end-x.start)),
    timer: T && {...T,title:tp?.title || T.title,cls:tp?tapeClass(tp):'c-note'}, items,
  });
}
function miniSource(item){
  if (item.id) return item;
  let t;
  update(S=>{ t = addTape(S,{title:item.title,dur:25}); });
  return {id:t.id,activityId:t.id,title:t.title};
}
async function floatMini(failure){
  const opened = Date.now();
  const w = await window.documentPictureInPicture.requestWindow({width:354,height:540});
  floating = w;
  w.addEventListener('pagehide',()=>{
    floating = null; miniHost.append(card);
    miniButton.textContent = '小窗';
    autoMode();
    if (Date.now() - opened < 600) failure();
  },{once:true});
  const doc = w.document;
  doc.title = 'Miu 手帳';
  // Include the sprite's injected stylesheet and support the inlined dist file.
  for (const node of document.querySelectorAll('style,link[rel="stylesheet"]')){
    const copy = node.cloneNode(true);
    if (node.href) copy.href = node.href;
    doc.head.append(copy);
  }
  doc.body.className = 'mini-host floating';
  doc.body.append(card);
  miniButton.textContent = '收回小窗';
  showMini(false);
}
const miniActions = {
  start(item,min){
    const src = miniSource(item);
    startTimer(src,min);
    return src.id;
  },
  record(item,a,b){
    const src = miniSource(item);
    addManual(src,todayKey(),a,b);
    return src.id;
  },
  stop(){
    const T = getState().timer;
    const message = T.phase==='break'?'休息结束':Date.now()-T.phaseStart<60000?'不足 1 分钟，未写入手帳':'已记入手帳';
    $('#stop').click();
    return message;
  },
  expand(){
    if (floating){ window.focus(); floating.close(); }
    mode(false);
  },
  float: window.documentPictureInPicture && window.top===window ? floatMini : null,
};
miniButton.onclick = ()=>{ if (floating) floating.close(); else mode(true); };

/* ---------- boot ---------- */
ready.then(async () => {
  subscribe(() => { if (!drag && !rez) render(); });
  autoMode();
  narrow.addEventListener('change',()=>{ if (!floating) autoMode(); });
  addEventListener('hashchange',()=>{ if (!floating) autoMode(); });
  setInterval(tick, 500);   // real-time deltas, so the timer stays right in background tabs too
  initSync(renderCloud);
  initLocal(renderDisk);
  const url = await kv.get('bgPhoto'); if (url) showPhoto(url, await kv.get('bgFrame'));
});

// keeps a copy of the app's files, so the app installed from Chrome opens without the local server (see sw.js)
if ('serviceWorker' in navigator && /^https?:$/.test(location.protocol)) navigator.serviceWorker.register('sw.js').catch(() => {});
