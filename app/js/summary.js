// Summary page: the last 7 or 30 days of recorded time for the tapes you pick.
// Everything is computed from the recorded sessions. Every mark wears one ink; a task is told apart by a snip of
// its own tape beside its name, so no chart needs a legend.
import { getState, getDay, dayKey, keyToDate, shiftKey, liveLogs, recInfo, colorKey } from './store.js';

const WD = '日一二三四五六';
const md = d => (d.getMonth() + 1) + '/' + d.getDate();
const pad = n => String(n).padStart(2, '0');
const hm = m => { m = Math.round(m); return Math.floor(m / 60) + ':' + pad(m % 60); };
const clock = m => pad(Math.floor(m / 60)) + ':' + pad(m % 60);
const sum = a => a.reduce((x, y) => x + y, 0);
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const ico = (id, st = '') => `<svg class="i" style="${st}"><use href="#${id}"/></svg>`;

/* ---------------- data ---------------- */
export function metrics(tapes, n){
  const today = dayKey(new Date()), keys = Array.from({ length: n }, (_, i) => shiftKey(today, i - (n - 1)));
  const per = tapes.map(tp => {
    const mins = keys.map(k => sum(liveLogs(getDay(k)).filter(l => l.activityId === tp.id).map(l => l.end - l.start)));
    // days in a row up to today; today not being done yet doesn't break the run
    let run = 0; for (let i = n - 1; i >= 0; i--){ if (mins[i] > 0) run++; else if (i === n - 1) continue; else break; }
    return { tape: tp, title: tp.title, mins, total: sum(mins), run };
  });
  return { n, per, dates: keys.map(keyToDate), perDay: keys.map((_, i) => sum(per.map(p => p.mins[i]))), total: sum(per.map(p => p.total)) };
}

/* ---------------- page ---------------- */
// opts: {tapes, period, table, onPeriod(n), onTable()}
export function renderSummary(host, opts){
  const M = metrics(opts.tapes, opts.period);
  let h = `<div class="sfilters"><div class="seg" role="radiogroup" aria-label="时间范围">
      <button role="radio" data-p="7" aria-checked="${M.n === 7}">7 天</button><button role="radio" data-p="30" aria-checked="${M.n === 30}">30 天</button></div>
    <span class="sp" style="flex:1"></span><button class="hbtn" id="sumTable" aria-pressed="${!!opts.table}" aria-label="表格">${ico('i-table')}</button></div>`;
  if (!M.per.length){
    // nothing picked: an arrow toward the tapes on the left
    h += `<div class="scard sempty" aria-label="在左边选任务">${ico('i-left', '')}<span class="ghost-tape"></span></div>`;
    host.innerHTML = h; host.querySelector('.sempty svg').classList.add('nudge-left');
  } else {
    const best = [...M.per].sort((a, b) => b.run - a.run)[0];
    const dur = m => { m = Math.round(m); const hh = Math.floor(m / 60); return (hh ? `${hh}<small>小时</small>` : '') + `${m % 60}<small>分</small>`; };
    h += `<div class="kpis">
      <div class="kpi" aria-label="记录时长">${ico('i-clock')}<span class="v">${dur(M.total)}</span></div>
      <div class="kpi" aria-label="平均每天"><span class="v">${dur(M.total / M.n)}</span><span class="u">/ 天</span></div>
      <div class="kpi" aria-label="连续天数">${ico('i-flame')}<span class="v">${best.run}<small>天</small></span><span class="u">${best.run ? esc(best.title) : ''}</span></div>
    </div>`;
    const W = Math.max(420, host.clientWidth - 2 * 28 - 36);
    h += opts.table ? `<section class="scard">${tableView(M)}</section>`
      : `<section class="scard" aria-label="哪天做了">${stampGrid(M, W)}</section><section class="scard" aria-label="每天时长">${dailyColumns(M, W)}</section>`;
    host.innerHTML = h;
  }
  host.querySelectorAll('[data-p]').forEach(b => b.onclick = () => opts.onPeriod(+b.dataset.p));
  host.querySelector('#sumTable').onclick = () => opts.onTable();
  return M;
}

const dlab = (d, room) => room < 52 ? md(d) : `${md(d)} ${WD[d.getDay()]}`;   // the weekday goes when columns get narrow
const every = n => n <= 7 ? 1 : 5;
// 1. a paw for each day the task was done; the row ends with its time
function stampGrid(M, w){
  const LAB = 104, END = 56, n = M.n, cell = Math.min(76, (w - LAB - END) / n), rowH = n <= 7 ? 38 : 28, h = 22 + M.per.length * rowH + 4, rr = Math.min(15, cell / 2 - 1, rowH / 2 - 2);
  let s = `<svg class="chart" viewBox="0 0 ${w} ${h}" role="img" aria-label="哪天做了">`;
  M.dates.forEach((d, i) => { if (i % every(n) === 0 || i === n - 1) s += `<text class="ax" x="${LAB + i * cell + cell / 2}" y="13" text-anchor="middle">${dlab(d, n <= 7 ? cell : 0)}</text>`; });
  M.per.forEach((p, r) => {
    const y = 22 + r * rowH, cy = y + rowH / 2, name = [...p.title];
    s += `<rect x="0" y="${cy - 6}" width="16" height="12" fill="var(--${colorKey(p.tape)})"/><text class="rowlab" x="24" y="${cy + 5}">${esc(name.length > 5 ? name.slice(0, 5).join('') + '…' : p.title)}</text>`;   // a snip of the task's own tape
    p.mins.forEach((m, i) => {
      const cx = LAB + i * cell + cell / 2, d = M.dates[i];
      s += m > 0 ? `<use class="st" href="#i-stamp" x="${cx - rr}" y="${cy - rr}" width="${rr * 2}" height="${rr * 2}"/>` : `<circle cx="${cx}" cy="${cy}" r="1.5" fill="var(--ink-faint)"/>`;
      s += `<rect class="hit" x="${cx - cell / 2}" y="${y}" width="${cell}" height="${rowH}" data-tip="${m > 0 ? hm(m) : '—'}|${esc(p.title)}，${md(d)} 周${WD[d.getDay()]}"/>`;
    });
    s += `<text class="rowend" x="${LAB + n * cell + 12}" y="${cy + 4}">${hm(p.total)}</text>`;
  });
  return s + '</svg>';
}
// 2. one bar per day: everything picked, added up
function dailyColumns(M, w){
  const h = 200, L = 40, B = 24, T = 10, n = M.n;
  const max = Math.max(60, ...M.perDay), step = max > 480 ? 240 : max > 240 ? 120 : 60, top = Math.ceil(max / step) * step;
  const y = v => T + (h - T - B) * (1 - v / top), band = (w - L) / n, bw = Math.min(26, band - 4);
  let s = `<svg class="chart" viewBox="0 0 ${w} ${h}" role="img" aria-label="每天花了多少时间">`;
  for (let v = 0; v <= top; v += step) s += `<line x1="${L}" x2="${w}" y1="${y(v)}" y2="${y(v)}" stroke="${v ? 'var(--hair)' : 'var(--hair-2)'}"/><text class="ax" x="${L - 6}" y="${y(v) + 4}" text-anchor="end">${hm(v)}</text>`;
  M.dates.forEach((d, i) => {
    const x = L + i * band + (band - bw) / 2, v = M.perDay[i];
    if (v > 0){ const y1 = y(v), r = Math.min(4, (y(0) - y1) / 2, bw / 2);
      s += `<path d="M${x} ${y(0)}V${y1 + r}Q${x} ${y1} ${x + r} ${y1}H${x + bw - r}Q${x + bw} ${y1} ${x + bw} ${y1 + r}V${y(0)}Z" fill="var(--ai)"/>`; }
    if (i % every(n) === 0 || i === n - 1) s += `<text class="ax" x="${x + bw / 2}" y="${h - 6}" text-anchor="middle">${dlab(d, n <= 7 ? band : 0)}</text>`;
    const detail = M.per.filter(p => p.mins[i] > 0).map(p => `${p.title} ${hm(p.mins[i])}`).join('；');
    s += `<rect class="hit" x="${L + i * band}" y="${T}" width="${band}" height="${h - T - B}" data-tip="${hm(v)}|${md(d)} 周${WD[d.getDay()]}${detail ? '|' + esc(detail) : ''}"/>`;
  });
  return s + '</svg>';
}
// table view: every value without the charts
function tableView(M){
  let s = `<table class="sview"><tr><th aria-label="日期"></th>${M.per.map(p => `<th>${esc(p.title)}</th>`).join('')}<th aria-label="合计">${ico('i-clock', 'width:16px;height:16px')}</th></tr>`;
  for (let i = M.n - 1; i >= 0; i--){
    const d = M.dates[i];
    s += `<tr><th>${md(d)} 周${WD[d.getDay()]}</th>${M.per.map(p => `<td>${p.mins[i] > 0 ? hm(p.mins[i]) : ''}</td>`).join('')}<td>${M.perDay[i] > 0 ? hm(M.perDay[i]) : ''}</td></tr>`;
  }
  return s + '</table>';
}

/* ---------------- what Miu's AI is given ----------------
   Only this: every session recorded in the period (name, date, start, end, minutes, and your note and the task's tags
   where there are any), the totals that follow from them, and each day's one most important thing with whether it was
   stamped done. Nothing else about you or the device goes into the request (see ai.js). */
export function recordsForAI(n){
  const today = dayKey(new Date()), sessions = [], totals = {}, days = [];
  for (let i = n - 1; i >= 0; i--){
    const k = shiftKey(today, -i), D = getDay(k);
    for (const l of liveLogs(D)){
      const info = recInfo(D, l), name = info.title || '（未命名）', minutes = l.end - l.start, tags = info.tape && info.tape.tags && info.tape.tags.length ? info.tape.tags : undefined;
      sessions.push({ date: k, weekday: '周' + WD[keyToDate(k).getDay()], task: name, tags, start: clock(l.start), end: clock(l.end), minutes, note: l.note || undefined });
      totals[name] = (totals[name] || 0) + minutes;
    }
    if (D.top) days.push({ date: k, mostImportantThing: D.top, done: !!D.topDoneAt });
  }
  return { period: { days: n, from: shiftKey(today, -(n - 1)), to: today }, totalMinutes: sum(Object.values(totals)), minutesByTask: totals, mostImportantThingByDay: days, sessions };
}
