// The companion is one view of the open journal. Moving it to Picture-in-Picture
// keeps the same event handlers and timer, with no second database writer.
const paths = {
  expand:'M4 10V4h6m4 0h6v6m0 4v6h-6M4 14v6h6',
  float:'M3 17V5h18v5M11 12h10v8H11z',
  play:'M7 5l11 7-11 7z', stop:'M6 6h12v12H6z',
  pen:'M4 20l1-5L16 4q1-1 2 0l2 2q1 1 0 2L9 19zM14 6l4 4',
  check:'M4 12l5 5L20 6', down:'M6 9l6 6 6-6',
  paw:'M6 15Q12 6 18 15C23 23 14 20 12 20S1 23 6 15M4 8a1.7 2.5 0 1 0 .1 0M9 3a1.7 2.6 0 1 0 .1 0M15 3a1.7 2.6 0 1 0 .1 0M20 8a1.7 2.5 0 1 0 .1 0',
};
const icon = name => `<svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="${['play','stop','paw'].includes(name)?'currentColor':'none'}" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="${paths[name]}"/></svg>`;

// Mountain print on the upper half of the stationery. Each plane has its own
// cedar line, fading into the mist. No network requests are needed for the art.
export function landscape(kind = 'inn'){
  const cedar = (x,y,h) => `<path transform="translate(${x} ${y}) scale(${h/100})" d="M-2 0v-14l-21 3 9-12-6 1 11-17-8 4 9-19-5 3 8-17-4 2 9-34 8 32-4-1 9 19-6-3 10 18-7-2 11 16-7-2 10 13-22-4V0z"/>`;
  const forest = (fill, n, y, h, step) => `<g fill="${fill}">${Array.from({length:n},(_,i)=>cedar(i*step, y+Math.sin(i*.4)*4,h*(.65+Math.sin(i*27)*.27+Math.cos(i*.3)*.16))).join('')}</g>`;
  const twig = `<path d="M0 0q50 13 78 64M28 13l4 35M44 25l32 5" fill="none" stroke="currentColor" stroke-width="1.6"/>`+
    [[12,5,20],[21,11,90],[26,12,-40],[31,25,62],[33,35,20],[32,42,95],[48,26,-45],[58,28,35],[69,29,-12],[58,41,68],[69,48,5],[73,57,42]].map(([x,y,a])=>`<path transform="translate(${x} ${y}) rotate(${a})" fill="currentColor" d="M0 0Q9 -10 20 -3Q9 5 0 0"/>`).join('');
  const far = `<circle cx="269" cy="65" r="19" fill="var(--sun)"/>
    <path fill="var(--far)" d="M0 79L46 57 70 64 105 47 134 63 156 56 211 84 235 75 249 77 311 50 332 58 370 40V156H0Z"/>
    <path fill="var(--mist)" d="M0 68Q49 65 120 89T238 83Q311 62 360 67V160H0Z"/>
    <path fill="var(--hills)" d="M0 73Q52 61 92 85T184 96Q251 76 292 83T360 70V160H0Z"/>
    <path d="M66 56q5-2 8 3 2-6 8-6m7-10q3-1 6 2 1-4 5-4" stroke="var(--ridge)" fill="none" stroke-linecap="round" stroke-width="1.3"/>`;
  const ridge = `${forest('var(--ridge)',58,122,36,6.4)}
    <path fill="var(--water)" d="M0 119H360V182H0Z"/>
    <path stroke="#fff" stroke-opacity=".65" stroke-width="1.2" d="M0 122h102m-65 9h61m-24 7h50m130-12h77m-65 8h89m-52 8h23M6 151h53"/>
    <g fill="var(--pine)">${[[-2,142,103],[18,135,80],[33,136,56],[46,131,49],[62,129,27],[292,130,31],[307,134,52],[328,135,65],[347,137,92],[362,140,75]].map(p=>cedar(...p)).join('')}
    <path d="M0 123q48 5 84 9L0 144m360-19q-28 0-91 8l91 9"/></g>`;
  const shop = `<g fill="#A67D55"><path d="M25 0h8v159h-8zM327 0h8v159h-8zM0 55h360v5H0zM90 0h4v152h-4zM266 0h4v152h-4z"/></g>
    <g color="#536b41" transform="translate(358 27) scale(-1.15 1.3)">${twig}</g>
    <g color="#778246" transform="translate(0 12) rotate(15)">${twig}</g>
    <g transform="translate(53 159)"><path fill="#9F573C" d="M-16-26H16L11 0H-11Z"/><path stroke="#F0BC81" stroke-width="4" d="M-16-21H16"/>
    <g fill="#4A6B48"><path d="M0-26Q-31-36-26-59Q-5-57 0-26M0-26Q-10-54 6-69Q19-51 0-26M0-26Q8-49 26-46Q22-28 0-26"/></g></g>`;
  return `<svg viewBox="0 0 360 184" class="mini-print" aria-hidden="true" preserveAspectRatio="xMidYMax slice">
    ${kind==='paper'?`<circle fill="var(--sun)" cx="180" cy="125" r="80"/><g color="#8c9c82" transform="translate(364 103) scale(-1 1) rotate(-12)">${twig}</g><path fill="#e5e8d9" d="M0 143q44-41 113-13l97 26 64-21 86 10v45H0Z"/>`:far+ridge}
    <path fill="var(--wood)" d="M0 152H360V184H0Z"/><path stroke="var(--edge)" opacity=".6" d="M0 153H360M0 179H360M33 153l-16 26m70-26-10 26m190-26 12 26m45-26 19 26"/>
    ${kind==='shop'?shop:''}
    <ellipse cx="182" cy="164" rx="55" ry="5" fill="#49342b" opacity=".14"/>
    <g transform="translate(243 160)"><ellipse rx="15" ry="2.5" fill="#704e34" opacity=".4"/><path d="M6-13q13-2 6 7l-6 1" stroke="#fbf7e9" stroke-width="3" fill="none"/><path fill="#fffdf0" d="M-9-16H9Q9 1 3 0H-3Q-9-1-9-16"/><ellipse cy="-15" rx="7" ry="1.5" fill="#895d41"/><path d="M-3-20q-4-5 0-10t0-10M3-19q-2-4 1-9" stroke="#fff" stroke-linecap="round" stroke-width="1.8" fill="none"/></g>
    </svg>`;
}

export function makeMini(root, actions, theme = 'inn'){
  root.className = 'mini-card theme-' + theme;
  const find = s => root.querySelector(s);
  root.innerHTML = `<div class="mini-art">${landscape(theme)}
    <div class="mini-cat"></div>
    <div class="mini-bar"><div class="mini-brand">Miu <span>手帳</span></div>
      <button class="mini-float" title="悬浮在其他窗口上方" aria-label="悬浮置顶">${icon('float')}</button>
      <button class="mini-open" title="展开手帳" aria-label="展开手帳">${icon('expand')}</button>
    </div></div>
    <div class="mini-body">
      <div class="mini-date"></div>
      <label class="mini-task"><span class="sample"></span><strong></strong>${icon('down')}<select aria-label="选择任务"></select></label>
      <input class="mini-name" placeholder="写下新任务" aria-label="新任务名称" maxlength="24" hidden>
      <div class="mini-clock"></div>
      <div class="mini-lengths" role="group" aria-label="计时时长"></div>
      <form class="mini-range" hidden>
        <label>开始<input type="time" required aria-label="补记开始时间"></label><span>—</span>
        <label>结束<input type="time" required aria-label="补记结束时间"></label>
      </form>
      <div class="mini-buttons"><button class="mini-go"></button><button class="mini-edit"></button></div>
      <div class="mini-info" role="status"></div>
      <div class="mini-foot">${icon('paw')}<span>今日已记录</span><b></b></div>
    </div>`;
  const cat = window.MiuPixel.mount(find('.mini-cat'));
  const select = find('select'), name = find('.mini-name'), time = find('.mini-clock'), lengths = find('.mini-lengths');
  const range = find('form'), [from,to] = range.querySelectorAll('input');
  const go = find('.mini-go'), edit = find('.mini-edit'), info = find('.mini-info');
  const pad = n => String(n).padStart(2,'0');
  const hhmm = m => pad(Math.floor(m/60)) + ':' + pad(m%60);
  let data, duration = 25, manual = false, feedback, key, lastOptions, lastPhase, day;
  const selected = () => data.items.find(x=>x.id===key);
  const say = message => {
    clearTimeout(feedback); info.textContent = message;
    feedback = setTimeout(()=>{ info.textContent = ''; },4000);
  };
  function draw(){
    const t = data.timer, item = t || selected();
    const phase = !t ? 'idle' : t.phase==='break' ? 'break' : 'focus';
    if (phase !== lastPhase){ cat.setMode(phase); lastPhase = phase; }
    root.dataset.phase = phase;
    find('.mini-date').textContent = data.date + (t ? '　·　' + (phase==='break'?'休息中':t.kind==='free'?'正计时':'专注中') : '');
    find('.sample').className = 'sample ' + (item?.cls || 'c-note');
    find('strong').textContent = item?.title || '新任务';
    select.disabled = !!t;
    name.hidden = !!item;
    time.hidden = manual;
    lengths.hidden = !!t || manual;
    range.hidden = !manual;
    if (!t && !manual){
      time.textContent = duration ? pad(duration)+':00' : '00:00';
      const mins = [...new Set([15,25,45,60,item?.dur||25,duration])].filter(Boolean).sort((a,b)=>a-b);
      lengths.innerHTML = [...mins,0].map(m=>`<button data-min="${m}" aria-label="${m?m+' 分钟':'正计时'}" aria-pressed="${duration===m}">${m?m+'′':'∞'}</button>`).join('');
    }
    go.innerHTML = t ? icon('stop')+(phase==='break'?'跳过休息':'结束计时') : manual ? icon('check')+'保存记录' : icon('play')+(duration?'开始专注':'开始正计时');
    edit.hidden = !!t;
    edit.innerHTML = manual ? '取消' : icon('pen')+'补记';
    find('.mini-foot b').textContent = (data.total>=60 ? Math.floor(data.total/60)+' 小时 ' : '')+(data.total%60)+' 分钟';
  }
  function update(next){
    data = next;
    if (data.timer) manual = false;
    const options = JSON.stringify(data.items.map(x=>[x.id,x.title]));
    if (lastOptions !== options){
      select.replaceChildren(...data.items.map(x=>new Option(x.title,x.id)), new Option('＋ 新任务',''));
      if (key==null || (key && !selected())){
        key = data.items[0]?.id || ''; duration = selected()?.dur || 25;
      }
      select.value = key; lastOptions = options;
    }
    draw();
  }
  select.onchange = () => {
    key = select.value; duration = selected()?.dur || 25; draw();
    if (!key) name.focus();
  };
  lengths.onclick = e => {
    if (!e.target.matches('button')) return;
    duration = Number(e.target.dataset.min);
    draw(); find('[aria-pressed=true]').focus();
  };
  edit.onclick = () => {
    manual = !manual; say('');
    if (manual){
      const d = new Date(), end = d.getHours()*60+d.getMinutes();
      day = d.toDateString();
      from.value = hhmm(Math.max(0,end-(duration || 25))); to.value = hhmm(end);
    }
    draw();
  };
  function submit(){
    if (data.timer){ say(actions.stop()); return; }
    const title = name.value.trim();
    if (!selected() && !title){ name.focus(); return say('先写下任务名称'); }
    const src = selected() || {title};
    if (manual){
      if (!range.reportValidity()) return;
      const now = new Date(), a = from.valueAsNumber/60000, b = to.valueAsNumber/60000;
      if (day !== now.toDateString()) return say('日期已变，请重新打开补记');
      if (b<=a) return say('结束时间要晚于开始时间');
      if (b>now.getHours()*60+now.getMinutes()) return say('只能补记已经过去的时间');
      manual = false;
      key = actions.record(src,a,b); say('已记下 '+(b-a)+' 分钟'); cat.cheer();
    } else { say(''); key = actions.start(src,duration); }
    if (!selected()) key = data.items[0]?.id || '';
    name.value = ''; select.value = key; draw();
  }
  go.onclick = submit;
  range.onsubmit = e=>{e.preventDefault();submit();};
  name.onkeydown = e=>{if (e.key==='Enter' && !e.isComposing) submit();};
  find('.mini-open').onclick = actions.expand;
  const pin = find('.mini-float');
  pin.hidden = !actions.float;
  const failure = ()=>say('无法置顶，请在 Chrome 主窗口中重试');
  pin.onclick = () => actions.float(failure).catch(failure);
  function setTheme(next){
    if (theme===next) return;
    theme=next;
    root.className = 'mini-card theme-' + theme;
    find('.mini-print').outerHTML = landscape(theme);
  }
  return {update, setTheme, clock: value=>{ if (data?.timer && time.textContent!==value) time.textContent = value; }};
}
