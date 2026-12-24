
{
const I18 = window.I18N, T = s => I18.t(s), LOC = () => I18.loc;
const UN = () => I18.lang === 'en' ? {m:' M', b:' B', k:'K'} : {m:' млн', b:' млрд', k:' тыс.'};
const ADMIN_HASH = '80f6e4ec7c403c636cb2d74ec2740648e80db06fea94284644bf7e305f82cdcd'; // SHA-256 от "логин:пароль"
const EVENTS = [
  {id:'island', name:'Остров'},
  {id:'archipelago', name:'Архипелаг'},
  {id:'teams', name:'Команды на событиях'},
  {id:'roster', name:'Состав альянса на событиях'},
  {id:'pompeii', name:'Помпей'}
];
/* вкладки в две группы: до выбора даты и правее от него */
const validEvent = id => EVENTS.some(e => e.id === id);
const TAB_GROUPS = [{sel:'#tabs', ids:['island','archipelago','teams','roster']}];
const TIERS = ['T6','T5','T4'];
const MOBQ = matchMedia('(max-width:900px)');
const ORDER_M = ['place','nick','kpd','points','power','tier','deaths'];   // на телефоне сначала КПД и очки
const COLSHORT = {kpd:'КПД', points:'Очки', power:'БР', tier:'Уровень', deaths:'Смерти'};
const COLS = [
  {k:'place', t:'Место', cls:'pl'},
  {k:'nick', t:'Ник', cls:'nick'},
  {k:'power', t:'Боевой рейтинг', cls:'num', sort:1},
  {k:'tier', t:'Уровень войск', sort:1},
  {k:'deaths', t:'Смерти', cls:'num', sort:1},
  {k:'kpd', t:'КПД', cls:'num', sort:1},
  {k:'points', t:'Очки', cls:'num', sort:1}
];
const colsNow = () => MOBQ.matches ? ORDER_M.map(k => COLS.find(c => c.k === k)) : COLS;
if (MOBQ.addEventListener) MOBQ.addEventListener('change', () => render());

const STATIC = document.documentElement.hasAttribute('data-static');   // обычная версия сайта: данные читаются из файла data.json
let SNAP = null, dlCap = null;
const $ = s => document.querySelector(s);
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const num = v => { const n = parseFloat(String(v ?? '').replace(/\s/g,'').replace(',','.')); return isFinite(n) ? n : 0; };
const fmt = n => Number(n).toLocaleString(LOC());
const fmtPow = n => !n ? '0' : (n/1e6).toLocaleString(LOC(),{maximumFractionDigits:1}) + UN().m;
const fmtBig = n => { const a = Math.abs(n); return a >= 1e9 ? (n/1e9).toLocaleString(LOC(),{maximumFractionDigits:2}) + UN().b : a >= 1e6 ? (n/1e6).toLocaleString(LOC(),{maximumFractionDigits:1}) + UN().m : fmt(n); };
const fmtKpd = n => Number(n).toLocaleString(LOC(),{minimumFractionDigits:2,maximumFractionDigits:2});
const parseD = s => { const [y,m,d] = String(s).split('-').map(Number); return new Date(y, m-1, d); };
const fmtDate = s => parseD(s).toLocaleDateString(LOC(),{day:'numeric',month:'long',year:'numeric'});
const keyOf = (e,d) => e + '_' + d;
const evName = id => T(EVENTS.find(e => e.id === id)?.name || id);

const st = {event:'island', date:null, sort:'points', dir:-1, type:'all', q:'', want:null};
let allBoards = new Map();     // все сохранённые результаты
let boards = new Map();        // то, что видит текущий посетитель (без скрытых событий, если не админ)
const drafts = {};             // черновики админа по ключу событие_дата
let db = null, loaded = false, canSave = null;
const playerView=false;
let admin = document.documentElement.hasAttribute('data-gh');
if(!admin)document.documentElement.classList.add('playerView');

/* «Команды» и «Помпей» видны только администратору: вкладки, даты и результаты скрыты для всех остальных */
const HIDDEN = new Set(['pompeii']);
const evVisible = id => !HIDDEN.has(id);   // «Помпей» убран: вкладки нет ни у кого (данные в базе остаются)
/* дата, где ещё ни у кого нет очков, считается незаполненной: посетители её не видят, в статистику «за всё время» и в историю игрока она не входит */
const boardFilled = b => (Array.isArray(b?.players) ? b.players : []).some(p => cleanPlayer(p).points > 0);
function syncBoards(){ boards = admin ? allBoards : new Map([...allBoards].filter(([k,b]) => !HIDDEN.has(b.event) && boardFilled(b))); }


/* ---------- данные ---------- */
function datesFor(ev){
  const s = new Set();
  for (const b of boards.values()) if (b.event === ev) s.add(b.date);
  if (admin) for (const k of Object.keys(drafts)) if (k.startsWith(ev + '_')) s.add(k.slice(ev.length + 1));
  return [...s].sort((a,b) => parseD(b) - parseD(a));
}
/* ===== СМЕРТИ =====
   смерти = смерти после завершения события − смерти до начала события */
const opt = v => v === '' || v == null || !isFinite(parseFloat(String(v).replace(/\s/g,'').replace(',','.'))) ? null : num(v);
function deathsOf(p){
  const before = opt(p.deathsBefore), after = opt(p.deathsAfter);
  if (before != null && after != null) return {deathsBefore:before, deathsAfter:after, deaths:Math.max(0, after - before)};
  return {deathsBefore:before, deathsAfter:after, deaths:num(p.deaths)};
}
/* вид войск: хранится в строке игрока, показывается только в карточке игрока */
const TROOPS = {archer:'Стрелки', cavalry:'Всадники', infantry:'Пехота'};
const TROOP_IC = {
  archer:'<circle cx="12" cy="12" r="7.5"/><circle cx="12" cy="12" r="2.2"/><path d="M12 2.5v4M12 17.5v4M2.5 12h4M17.5 12h4"/>',
  cavalry:'<path d="M6.5 21V11a5.5 5.5 0 0 1 11 0v10M6.5 16.5h3.2M14.3 16.5h3.2M6.5 12.5h3M14.5 12.5h3"/>',
  infantry:'<path d="M12 3l7.5 3v5.2c0 4.9-3.1 8.4-7.5 9.8-4.4-1.4-7.5-4.9-7.5-9.8V6z"/><path d="M12 7.5v9"/>'};
const troopOf = v => { const t = String(v ?? '').trim().toLowerCase(); if (TROOPS[t]) return t; for (const k in TROOPS) if (TROOPS[k].toLowerCase() === t) return k; return ''; };
function cleanPlayer(p){
  return {nick:String(p.nick ?? '').trim(), power:num(p.power), tier:TIERS.includes(p.tier) ? p.tier : 'T5',
    ...deathsOf(p), troops:troopOf(p.troops), points:num(p.points), bmDown: !(p.bmDown === false || p.bmDown === 'false' || p.bmDown === 0),
    minKpd: p.minKpd === '' || p.minKpd == null || !isFinite(parseFloat(String(p.minKpd).replace(',','.'))) ? null : num(p.minKpd)};
}
/* ===== МИНИМАЛЬНЫЙ КПД =====
   Ставится автоматически по уровню войск; в редакторе можно задать игроку свой. */
const MIN_BY_TIER = {T6:0.7, T5:0.5, T4:null};
const effMin = p => p.minKpd ?? MIN_BY_TIER[p.tier] ?? null;
/* ===== ФОРМУЛА КПД =====
   КПД = очки ÷ боевая мощь + надбавка за смерти
   меньше 200 000 смертей  → −0,3
   200 000 смертей         → +0,2
   каждые следующие 200 000 → ещё +0,1 (400 000 → +0,3; 600 000 → +0,4 …) */
const DEATH_STEP = 200000;
function deathBonus(deaths){
  const steps = Math.floor(num(deaths) / DEATH_STEP);
  return steps < 1 ? -0.3 : 0.2 + (steps - 1) * 0.1;
}
/* «Снизил БР»: по умолчанию да; если выбрано «нет» — КПД уменьшается на 0,3 */
const BM_PENALTY = -0.3;
function calcKpd(p){
  const cp = cleanPlayer(p);
  const base = cp.power > 0 ? cp.points / cp.power : 0;
  const bonus = deathBonus(cp.deaths);
  const bm = cp.bmDown ? 0 : BM_PENALTY;
  const kpd = Math.round((base + bonus + bm) * 1000) / 1000;
  const min = effMin(cp);
  return {base, bonus, bm, kpd, min, fail: min != null && kpd < min};
}
const bmNote = c => c.bm ? ' · БР ' + fmtBonus(c.bm) : '';
const fmtBonus = b => (b >= 0 ? '+' : '−') + Math.abs(b).toLocaleString(LOC(),{minimumFractionDigits:1,maximumFractionDigits:1});
const plural = (n, f) => { const a = n % 10, b = n % 100; return f[a === 1 && b !== 11 ? 0 : a >= 2 && a <= 4 && (b < 12 || b > 14) ? 1 : 2]; };
/* За всё время: очки и смерти суммируются, КПД — среднее по датам,
   мощь, уровень и норма берутся с последнего события игрока */
function aggRows(eventId=st.event){
  const by = new Map();
  const bs = [...boards.values()].filter(b => b.event === eventId && boardFilled(b)).sort((a,b) => parseD(a.date) - parseD(b.date));
  for (const b of bs) for (const p of (Array.isArray(b.players) ? b.players : []).map(cleanPlayer).filter(p => p.nick && activePlayer(p.nick))) {
    const k = p.nick.toLowerCase(), c = calcKpd(p);
    const a = by.get(k) || {n:0, deaths:0, points:0, kSum:0};
    a.n++; a.deaths += p.deaths; a.points += p.points; a.kSum += c.kpd; a.last = p; a.min = c.min;
    by.set(k, a);
  }
  const list = [...by.values()].map(a => {
    const kpd = Math.round(a.kSum / a.n * 1000) / 1000;
    return {...a.last, deaths:a.deaths, points:a.points, kpd, min:a.min, fail: a.min != null && kpd < a.min, n:a.n, agg:true};
  });
  [...list].sort((a,b) => b.points - a.points).forEach((r,i) => r.place = i+1);
  return list;
}
function rows(eventId=st.event,date=st.date){
  if (date === 'all') return aggRows(eventId);
  const b = boards.get(keyOf(eventId, date));
  const list = (b && Array.isArray(b.players) ? b.players : []).map(cleanPlayer).filter(p => p.nick && activePlayer(p.nick)).map(p => ({...p, ...calcKpd(p)}));
  [...list].sort((a,b) => b.points - a.points).forEach((r,i) => r.place = i+1);
  return list;
}

/* ---------- публичная часть ---------- */
function renderTabs(){
  for (const g of TAB_GROUPS) {
    const t = $(g.sel);
    t.querySelectorAll('.tab').forEach(b => b.remove());
    const ids = g.ids.filter(evVisible);
    t.hidden = !ids.length;
    t.insertAdjacentHTML('beforeend', ids.map(id => EVENTS.find(e => e.id === id)).map(e => `<button class="tab" role="tab" id="t-${e.id}" aria-selected="${e.id===st.event}">${e.name}</button>`).join(''));
    ids.forEach(id => $('#t-'+id).onclick = () => { if (location.hash !== '#'+id) window.history.pushState(null, '', '#'+id); route(); window.scrollTo({top:0,behavior:'instant'}); });
  }
  placeInd();
  requestAnimationFrame(placeInd);
}
/* «таблетка» под активной вкладкой плавно переезжает на новое место; в группе без выбранной вкладки она скрыта */
let indReady = false;
function placeInd(){
  for (const g of TAB_GROUPS) {
    const t = $(g.sel), s = t.querySelector('[aria-selected=true]');
    t.classList.toggle('noanim', !indReady);
    if (!s) { t.style.setProperty('--w', '0px'); t.style.setProperty('--o', '0'); continue; }
    if (!s.offsetWidth) continue;
    t.style.setProperty('--x', s.offsetLeft + 'px'); t.style.setProperty('--w', s.offsetWidth + 'px'); t.style.setProperty('--o', '1');
  }
  if (!indReady) requestAnimationFrame(() => requestAnimationFrame(() => { indReady = true; TAB_GROUPS.forEach(g => $(g.sel).classList.remove('noanim')); }));
}
TAB_GROUPS.forEach(g => new ResizeObserver(placeInd).observe($(g.sel)));
document.fonts?.ready.then(placeInd);
const tabSizeObserver = new ResizeObserver(placeInd);
TAB_GROUPS.forEach(g => new MutationObserver(() => { $(g.sel).querySelectorAll(".tab").forEach(b => tabSizeObserver.observe(b)); requestAnimationFrame(placeInd); }).observe($(g.sel), {childList:true,subtree:true,characterData:true}));
function renderDates(){
  const ds = datesFor(st.event);
  if (!ds.includes(st.date) && !(st.date === 'all' && ds.length)) st.date = ds[0] || null;
  $('#date').innerHTML = ds.length ? `<option value="all"${st.date==='all'?' selected':''}>За всё время</option>` + ds.map(d => `<option value="${esc(d)}"${d===st.date?' selected':''}>${esc(matchMedia('(max-width:530px)').matches?parseD(d).toLocaleDateString(LOC(),{day:'2-digit',month:'2-digit',year:'2-digit'}):fmtDate(d))}${boards.has(keyOf(st.event,d)) ? (boardFilled(boards.get(keyOf(st.event,d))) ? '' : ' (скрыто: нет очков)') : ' (не сохранено)'}</option>`).join('') : `<option>${loaded ? 'Нет данных' : 'Загрузка…'}</option>`;
  $('#date').disabled = !ds.length;
}
function renderSum(list){
  const tot = list.reduce((s,r) => s + r.points, 0);
  const avg = list.length ? list.reduce((s,r) => s + r.kpd, 0) / list.length : 0;
  const fails = list.filter(r => r.fail).length;
  $('#sum').innerHTML = `<div class="ev"><b>${esc(evName(st.event))}</b><span>${st.date === 'all' ? (n => `за всё время · ${n} ${plural(n,['дата','даты','дат'])}`)(datesFor(st.event).filter(d => boards.has(keyOf(st.event,d)) && boardFilled(boards.get(keyOf(st.event,d)))).length) : st.date ? esc(fmtDate(st.date)) : 'нет проведённых дат'}</span></div>
    <div><b>${list.length}</b><span>участников</span></div>
    <div><b title="${fmt(tot)}">${fmtBig(tot)}</b><span>очков набрано</span></div>
    <div><b>${fmtKpd(avg)}</b><span>средний КПД</span></div>
    <div class="${fails ? 'sfail' : ''}"><b>${fails}</b><span>не выполнили КПД</span></div>`;
}
const SV = 'viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"';
const ICONS = {
  k:`<svg ${SV}><circle cx="12" cy="12" r="8.5"/><circle cx="12" cy="12" r="3.5"/><path d="M12 1.8v4M12 18.2v4M1.8 12h4M18.2 12h4"/></svg>`,
  d:`<svg ${SV}><path d="M12 2.8c-4.4 0-7.5 3-7.5 7 0 2.5 1.2 4.4 3 5.5V19h9v-3.7c1.8-1.1 3-3 3-5.5 0-4-3.1-7-7.5-7Z"/><path d="M9.5 19v2.2M12 19v2.2M14.5 19v2.2"/><circle cx="9" cy="11" r="1.3"/><circle cx="15" cy="11" r="1.3"/></svg>`,
  p:`<svg ${SV}><path d="M13 2.5 4.5 13.5H11l-1 8 8.5-11H12Z"/></svg>`
};
const X_SVG = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg>';
function topCard(cls, title, sub, list, key, f){
  const top = [...list].sort((a,b) => b[key] - a[key]).slice(0,5);
  const max = top[0]?.[key] || 1;
  const body = !loaded ? '<li class="sk"><span class="n"></span><span class="nm"></span><span class="v"></span></li>'.repeat(5)
    : top.length ? top.map((r,i) => `
    <li><span class="n">${i+1}</span>${pnHtml(r.nick, 'nm pn')}<span class="v">${f(r[key])}</span>
    <span class="bar"><i style="width:${Math.max(0, r[key]/max*100).toFixed(1)}%"></i></span></li>`).join('') : '<li><span></span><span class="nm">Нет данных</span></li>';
  return `<article class="top ${cls}"><div class="th"><span class="ico hand" aria-hidden="true"></span><div><h2>${title}</h2><p>${sub}</p></div></div><ol>${body}</ol></article>`;
}
/* ===== «Альянс на событии»: заполняет администратор; число игроков берётся из рейтинга ===== */
const infoDrafts = {};
const regionDigits = value => String(value ?? '').replace(/\D/g,'').slice(0,39);
function regionCode(value){
  const digits = regionDigits(value);
  return digits ? 'G' + digits : '';
}
const cleanInfo = i => {
  i = i || {};
  const n = v => { const x = Math.round(Number(String(v ?? '').replace(/\D/g, ''))); return x > 0 && isFinite(x) ? x : null; };
  return {regRank:n(i.regRank), regPower:n(i.regPower), region:regionCode(i.region), finalRank:n(i.finalRank)};
};
const infoEmpty = i => !i.regRank && !i.regPower && !i.region && !i.finalRank;
function renderAinfo(list){
  const el = $('#ainfo'), k = curKey(), b = k ? boards.get(k) : null;
  const saved = cleanInfo(b?.info), edit = !!(admin && k);
  if (!k || (!edit && infoEmpty(saved))) { el.hidden = true; el.innerHTML = ''; el.dataset.k = ''; return; }
  if (edit && el.dataset.k === k && el.contains(document.activeElement)) return;   // пока администратор печатает, поля не пересобираем
  el.dataset.k = k;
  const d = infoDrafts[k] ? cleanInfo(infoDrafts[k]) : saved;
  const medal = r => r === 1 ? ' gold' : r === 2 ? ' silver' : r === 3 ? ' bronze' : '';
  const cell = (cls, label, shown, inp) => `<div class="ai-c${cls}"><span class="ai-v">${edit ? inp : shown}</span><span class="ai-l">${label}</span></div>`;
  const numIn = (f, v, ph, mode) => `<input class="ai-in" data-f="${f}" inputmode="numeric" autocomplete="off" placeholder="${ph}" value="${v ? (mode === 'grp' ? grp(v) : v) : ''}" aria-label="${ph}">`;
  el.hidden = false;
  el.innerHTML = `<div class="ai-h">Альянс на событии</div>
    <div class="ai-grid">
      ${cell('', 'место после регистрации', d.regRank ? esc(d.regRank) : '—', numIn('regRank', d.regRank, '—'))}
      ${cell('', 'боевой рейтинг при регистрации', d.regPower ? `<span title="${esc(fmt(d.regPower))}">${esc(fmtBig(d.regPower))}</span>` : '—', numIn('regPower', d.regPower, '—', 'grp'))}
      ${cell('', edit ? 'участвуют' : 'игроков', esc(list.length), `<b id="playing31">${list.length}</b>`)}
      ${cell('', 'регион сражения', d.region ? esc(d.region) : '—', `<label class="regionField"><span aria-hidden="true">G</span><input class="ai-in" data-f="region" type="text" inputmode="numeric" pattern="[0-9]*" autocomplete="off" placeholder="—" value="${regionDigits(d.region)}" aria-label="Регион сражения"></label>`)}
      ${cell(medal(d.finalRank), 'итоговое место', d.finalRank ? esc(d.finalRank) : '—', numIn('finalRank', d.finalRank, '—'))}
    </div>
    ${edit ? `<div class="ai-bar"><button class="btn" id="aiSave" type="button"${boards.has(k) ? '' : ' disabled'}>Сохранить</button><span id="aiMsg" role="status">${boards.has(k) ? 'Здесь сохраняются данные альянса. Участие и результаты сохраните внизу списка.' : 'Данные сохранятся вместе с результатами.'}</span></div>` : ''}`;
}
$('#ainfo').addEventListener('input', e => {
  const inp = e.target.closest('.ai-in'); if (!inp) return;
  const k = curKey(); if (!k) return;
  const f = inp.dataset.f;
  if (f === 'regPower') { inp.value = grp(inp.value); }
  else if (f === 'region') {
    const digits = regionDigits(inp.value);
    if (inp.value !== digits) {
      const pos = regionDigits(inp.value.slice(0,inp.selectionStart)).length;
      inp.value = digits;
      inp.setSelectionRange(pos,pos);
    }
    if (regionCode(digits) === cleanInfo(infoDrafts[k] ?? boards.get(k)?.info).region) return;
  }
  else { inp.value = inp.value.replace(/\D/g, '').slice(0, 4); }
  const cur = infoDrafts[k] || {...cleanInfo(boards.get(k)?.info)};
  cur[f] = inp.value; infoDrafts[k] = cur;
  const m = $('#aiMsg'); if (m) m.textContent = 'Есть несохранённые изменения.';
});
$('#ainfo').addEventListener('click', async e => {
  const bt = e.target.closest('#aiSave'); if (!bt) return;
  const k = curKey(), b = k ? boards.get(k) : null; if (!b) return;
  if (!db) { msg('Нет связи с хранилищем данных', true); return; }
  const info = cleanInfo(infoDrafts[k] ?? b.info), m = $('#aiMsg');
  bt.disabled = true; if (m) m.textContent = 'Сохраняем…';
  const { info:_old, ...rest } = b;
  const body = infoEmpty(info) ? {...rest, updated:Date.now()} : {...rest, info, updated:Date.now()};
  try {
    await dbSet('boards', k, body);
    boards.set(k, body); delete infoDrafts[k];
    toast(localDemo?L2('Данные сохранены в этом браузере.','Saved in this browser.'):'Сохранено');
    $('#ainfo').dataset.k = ''; render();
  } catch(err) { if (m) m.textContent = errText(err); toast(errText(err), true); bt.disabled = false; }
});
function renderTops(list){
  const all = st.date === 'all';
  $('#tops').innerHTML = topCard('k','Топ‑5 по КПД', all ? 'Средний КПД за все даты' : 'Очки ÷ боевая мощь + надбавка за смерти',list,'kpd',fmtKpd)
    + topCard('d','Топ‑5 по смертям', all ? 'Всего смертей за все даты' : 'Больше всех потеряли войск',list,'deaths',fmt)
    + topCard('p','Топ‑5 по очкам', all ? 'Всего очков за все даты' : 'Больше всех набрали за событие',list,'points',fmt);
}
const rPref=(key,v)=>{try{if(v===undefined)return localStorage.getItem('jus.rank.'+key)||'';localStorage.setItem('jus.rank.'+key,v)}catch{return ''}};
const rUI={rank:'',troop:'',tier:'',mode:rPref('mode'),mine:rPref('nick'),data:new Map()};
const rKey=n=>n.trim().toLowerCase();
const rTroop=p=>cardTroop(p.nick)||p.troops||'';
const rType=k=>({archer:L2('Стрелки','Archers'),cavalry:L2('Всадники','Cavalry'),infantry:L2('Пехота','Infantry')})[k]||L2('Не указан','Unknown');
function rNeed(p){
 if(!p.fail||p.agg||!p.power)return null;
 const reaches=n=>Math.round(((p.points+n)/p.power+p.bonus+p.bm)*1000)/1000>=p.min;
 let lo=0,hi=Math.ceil((p.min-p.bonus-p.bm)*p.power-p.points)+2;
 if(!Number.isSafeInteger(hi)||!reaches(hi))return null;
 while(hi-lo>1){let mid=lo+Math.floor((hi-lo)/2);if(reaches(mid))hi=mid;else lo=mid}
 return hi
}
function rTarget(p){
 const t=L2;
 if(!(p.min>0))return '<small>'+t('Без нормы','No target')+'</small>';
 const pct=Math.max(0,100*p.kpd/p.min),gap=rNeed(p),color=!p.fail?'#69d6b7':pct>=80?'#ffc069':'#ff7970';
 return '<div class="rGoal" style="--tone:'+color+';--pct:'+Math.min(100,pct)+'%"><i></i><span>'+Math.min(p.fail?99:Infinity,Math.round(pct))+'% · '+t('норма ','target ')+fmtKpd(p.min)+'</span>'+(gap==null?'':'<small>'+t('Не хватает ','Short by ')+fmt(gap)+t(' очк.',' pts')+'</small>')+'</div>'
}
function rAwards(){
 const t=L2;
 return [
 ['rank','MVP',t('Минимальная сумма мест по очкам и КПД. При равенстве награду получают все лидеры.','Lowest combined points and KPD ranks. Ties share the award.')],
 ['chart',t('Прорыв','Breakthrough'),t('Самый большой подъём по местам с прошлого события.','Largest positive rank change since the preceding event.')],
 ['target',t('Эффективность','Efficiency'),t('Лучший КПД.','Highest KPD.')],
 ['swords',t('Ударная сила','Firepower'),t('Больше всех очков.','Most points.')],
 ['shield',t('Ветеран','Veteran'),t('Норма выполнена на пяти последних событиях подряд.','Target met in five consecutive events.')],
 ['team',t('Рекорд','Record'),t('Больше очков, чем в любом из своих прошлых выступлений на этом событии.','More points than in any prior appearance in this event type.')]
 ]
}
function rPrepare(l,hist){
 const past=st.date==='all'?[]:hist.filter(b=>b.date<st.date),old=new Map(),best=new Map();
 past.forEach(b=>b.l.forEach(p=>{let k=rKey(p.nick);best.set(k,Math.max(best.get(k)??0,p.points))}));
 (past.at(-1)?.l||[]).slice().sort((a,b)=>b.points-a.points).forEach((p,i)=>old.set(rKey(p.nick),i+1));
 const data=l.map(p=>{
 const k=rKey(p.nick),delta=old.has(k)?old.get(k)-p.place:null;
 const score=l.filter(q=>q.points>p.points).length+l.filter(q=>q.kpd>p.kpd).length;
 return {p,k,delta,score,fresh:past.length>0&&!best.has(k),record:best.has(k)&&p.points>best.get(k),vet:past.length>=4&&p.min>0&&!p.fail&&past.slice(-4).every(b=>b.l.some(q=>rKey(q.nick)===k&&q.min>0&&!q.fail))}
 });
 const top=f=>Math.max(...data.map(f)),mvp=top(d=>-d.score),rise=top(d=>d.delta||0),kp=top(d=>d.p.kpd),pts=top(d=>d.p.points);
 for(const d of data)d.wins=st.date==='all'?[]:[-d.score===mvp,d.delta>0&&d.delta===rise,d.p.kpd===kp&&kp>0,d.p.points===pts&&pts>0,d.vet,d.record].flatMap((x,i)=>x?[i]:[]);
 rUI.data=new Map(data.map(d=>[d.k,d]));
 rUI.previous=past.at(-1)?.date;
}
function rMovement(d){
 if(!d||d.delta==null&&!d.fresh)return '';
 const v=d.delta;
 return '<span class="rMove '+(v>0?'rUp':v<0?'rDown':'')+'" title="'+(d.fresh?L2('Первое участие','First appearance'):L2('Изменение места','Rank change'))+'">'+(d.fresh?'NEW':v>0?'↑ '+v:v<0?'↓ '+(-v):'—')+'</span>'
}
function rMedals(d){
 if(!d?.wins.length)return '';
 const a=rAwards();
 return '<span class="rMedals" data-no-translate="true">'+d.wins.map(i=>'<button type="button" class="rMedal rMedal'+i+'" data-award="'+i+'" title="'+a[i][1]+'" aria-label="'+a[i][1]+'">'+(i?ico2(a[i][0]):'MVP')+'</button>').join('')+'</span>'
}
function rSelect(key,title,options,value){
 return '<select aria-label="'+title+'" data-rsel="'+key+'"><option value="">'+title+'</option>'+options.map(([k,label])=>'<option value="'+esc(k)+'" '+(k===value?'selected':'')+'>'+esc(label)+'</option>').join('')+'</select>'
}
function rMine(){
 const t=L2,d=rUI.data.get(rKey(rUI.mine)),p=d?.p;
 const nicks=[...new Set([...playerNicks().filter(n=>activePlayer(n.nick)).map(n=>n.nick),...[...rUI.data.values()].map(d=>d.p.nick)])].sort((a,b)=>a.localeCompare(b,LOC()));
 let content='';
 if(p){
  const next=[...rUI.data.values()].find(x=>x.p.place===p.place-1);
  content='<div class="rPersonal"><div>'+pnHtml(p.nick,'pn')+rMedals(d)+'</div><div><b>№ '+p.place+' '+rMovement(d)+'</b>'+ (next?t('До места № ','To rank #')+next.p.place+' · +'+fmt(next.p.points-p.points+1):t('Лидер рейтинга','Ranking leader'))+'</div><div><b>'+fmt(p.points)+'</b>'+t('Очки','Points')+'</div><div><b>'+t('КПД ','KPD ')+fmtKpd(p.kpd)+'</b>'+rTarget(p)+'</div></div>'
 }else if(rUI.mine)content='<p>'+esc(rUI.mine)+' · '+t('Нет результата за этот период','No result for this period')+'</p>';
 $('#rMine').innerHTML='<div class="rLine"><h2>'+ico2('target')+t('Мой результат','My result')+'</h2>'+rSelect('mine',t('Выберите свой ник','Choose your nickname'),nicks.map(n=>[n,n]),rUI.mine)+(rUI.mine?'<button data-clear-mine>'+t('Сбросить','Forget')+'</button>':'')+'</div>'+content
}
function rControls(){
 const t=L2,keys=['all','pass','fail','up','down','new'],labels=[t('Все','All'),t('Выполнили норму','Met target'),t('Ниже нормы','Below target'),t('Поднялись','Moved up'),t('Опустились','Moved down'),t('Впервые','First time')];
 if(!rUI.previous&&keys.indexOf(st.type)>2)st.type='all';
 $('#types').innerHTML=keys.slice(0,rUI.previous?6:3).map((k,i)=>'<button data-t="'+k+'" aria-pressed="'+(st.type===k)+'">'+labels[i]+'</button>').join('');
 const arr=a=>a.map(x=>[x,x]);
 $('#rFilters').innerHTML=rSelect('rank',t('Все ранги','All ranks'),arr(['R5','R4','R3']),rUI.rank)+rSelect('troop',t('Все войска','All troops'),Object.keys(TROOPS).map(k=>[k,rType(k)]),rUI.troop)+rSelect('tier',t('Все уровни','All tiers'),arr(TIERS),rUI.tier)+'<button data-reset-r>'+t('Сбросить','Reset')+'</button>';
 $('#rTitle').innerHTML=ico2('users')+t('Все игроки','All players')+' <small id="rCount"></small>';
 $('#rHall').innerHTML=ico2('rank')+t('Зал славы','Hall of fame');
 $('#rHelp').innerHTML=st.date==='all'?'':'<details><summary>'+t('Как получить награды','How to earn awards')+'</summary>'+rAwards().map(([icon,n,v])=>'<p>'+ico2(icon)+'<b>'+n+'</b> '+v+'</p>').join('')+'</details>';
 $('#rMode').innerHTML=['table','cards'].map((m,i)=>'<button data-rmode="'+m+'">'+(i?t('Карточки','Cards'):t('Таблица','Table'))+'</button>').join('');
 $('#q').placeholder=t('Поиск по нику','Search nickname');
}
function rFilter(p){
 const d=rUI.data.get(rKey(p.nick));
 return (!rUI.rank||rankOf(p.nick)===rUI.rank)&&(!rUI.tier||p.tier===rUI.tier)&&(!rUI.troop||rTroop(p)===rUI.troop)&&({all:true,pass:p.min!=null&&!p.fail,fail:p.fail,up:d?.delta>0,down:d?.delta<0,new:d?.fresh})[st.type]
}
function rViews(r,total){
 const cards=(rUI.mode||(MOBQ.matches?'cards':'table'))==='cards',t=L2;
 $('#rCount').textContent=r.length+' / '+total;
 $('#rMode').querySelectorAll('button').forEach(b=>b.setAttribute('aria-pressed',String((b.dataset.rmode==='cards')===cards)));
 document.body.classList.toggle('rCompact',cards);
 $('#rCards').innerHTML=!cards?'':r.length?r.map(p=>{
 const d=rUI.data.get(rKey(p.nick));
 return '<article class="rPlayer g'+p.place+(rKey(p.nick)===rKey(rUI.mine)?' rSelf':'')+'"><div class="rRow"><b class="rk">'+p.place+'</b>'+pnHtml(p.nick,'pn')+rMovement(d)+'</div><div class="rLine"><small>'+rankOf(p.nick)+' · '+insignia(p.tier)+' · '+rType(rTroop(p))+'</small>'+rMedals(d)+'</div><div class="rNumbers"><div>'+t('Очки','Points')+'<b>'+fmt(p.points)+'</b>'+t('БР','CR')+' · '+fmtBig(p.power)+'</div><div>'+t('КПД','KPD')+'<b>'+fmtKpd(p.kpd)+'</b>'+t('Потери','Deaths')+' · '+fmt(p.deaths)+'</div></div>'+rTarget(p)+'</article>'
 }).join(''):'<p>'+t('Нет совпадений','No matches')+'</p>'
}
function rRefresh(){renderTypes();renderTable(rows())}
document.addEventListener('change',e=>{
 const k=e.target.dataset.rsel;if(!k)return;
 rUI[k]=e.target.value;
 if(k==='mine'){rPref('nick',rUI.mine);rMine()}
 renderTable(rows())
});
document.addEventListener('click',e=>{
 const b=e.target.closest('[data-award],[data-rmode],[data-clear-mine],[data-reset-r]');if(!b)return;
 if(b.hasAttribute('data-award')){
  const [icon,n,v]=rAwards()[+b.dataset.award];
  const box=$('#rAwardInfo');box.innerHTML='<button autofocus aria-label="'+L2('Закрыть','Close')+'">×</button><h2>'+ico2(icon)+n+'</h2><p>'+v+'</p>';box.querySelector('button').onclick=()=>box.close();box.showModal();return
 }
 if(b.dataset.rmode){rUI.mode=b.dataset.rmode;rPref('mode',rUI.mode)}
 if(b.hasAttribute('data-clear-mine')){rUI.mine='';rPref('nick','');rMine()}
 if(b.hasAttribute('data-reset-r')){rUI.tier=rUI.troop=rUI.rank=st.q=$('#q').value='';st.type='all'}
 rRefresh()
});

function renderTypes(){if(!analytics&&['island','archipelago'].includes(st.event))rControls()}
function renderTable(list){
  const cols = colsNow();
  $('#th').innerHTML = '<tr>' + cols.map(c => {
    const s = st.sort === c.k ? ` aria-sort="${st.dir<0?'descending':'ascending'}"` : '';
    const dc = c.k !== 'place' && c.k !== 'nick' ? ` dc c-${c.k}` : '';
    return `<th class="${(c.cls==='num'?'num':'') + dc}"${s}>${c.sort ? `<button data-k="${c.k}">${c.t}</button>` : c.t}</th>`;
  }).join('') + '</tr>';
  const q = st.q.trim().toLowerCase();
  const tierN = t => parseInt(String(t).replace(/\D/g,'')) || 0;
  const r = list.filter(x => rFilter(x) && (!q || x.nick.toLowerCase().includes(q)));
  r.sort((a,b) => {
    let A = a[st.sort], B = b[st.sort];
    if (st.sort === 'tier') { A = tierN(A); B = tierN(B); }
    if (st.sort === 'min') { A = A ?? -1; B = B ?? -1; }
    if (typeof A === 'string') return st.dir * A.localeCompare(B, 'ru');
    return st.dir * (A - B) || a.place - b.place;
  });
  if(!analytics&&['island','archipelago'].includes(st.event))rViews(r,list.length);
  const empty = list.length?L2('Нет совпадений','No matches'):st.type === 'fail' && list.length ? 'Все игроки выполнили минимальный КПД' : !loaded ? 'Загружаем рейтинг…' : !db && !STATIC ? 'Рейтинг сейчас недоступен' : list.length ? 'Никого не нашли — измените поиск или фильтр' : 'По этому событию пока нет результатов';
  const cellOf = (k, x) => ({
    place: `<td class="pl"><span class="rk">${x.place}</span>${rMovement(rUI.data.get(rKey(x.nick)))}</td>`,
    nick: `<td class="nick">${pnHtml(x.nick, 'pn')}${rMedals(rUI.data.get(rKey(x.nick)))}${x.agg ? `<small class="cnt">${x.n} ${plural(x.n,['событие','события','событий'])}</small>` : ''}</td>`,
    power: `<td class="num bmv dc c-power">${fmtPow(x.power).replace(/\s(млн|млрд|тыс\.?|M|B)$/,' <span class="u">$1</span>')}</td>`,
    tier: `<td class="dc c-tier">${insignia(x.tier)}</td>`,
    deaths: `<td class="num dc c-deaths">${fmt(x.deaths)}</td>`,
    kpd: `<td class="num kp dc c-kpd"><b>${fmtKpd(x.kpd)}</b><small>${x.agg ? 'среднее' : fmtKpd(x.base) + ' ' + fmtBonus(x.bonus) + bmNote(x)}</small>${rTarget(x)}</td>`,
    points: `<td class="num pts dc c-points"><b>${fmt(x.points)}</b></td>`
  })[k];
  $('#tb').innerHTML = r.length ? r.map(x => `<tr class="g${x.place}${rKey(x.nick)===rKey(rUI.mine)?" rSelf":""}${x.fail ? ' fail' : ''}">${cols.map(c => cellOf(c.k, x)).join('')}</tr>`).join('')
    : `<tr><td colspan="${cols.length}" class="empty">${empty}</td></tr>`;
  requestAnimationFrame(fitTable);
}
/* ---------- телефон: столбцы всегда целиком, индикатор «листайте вбок» ---------- */
const SW = {on:false, W:0, k:0, n:0, S:0, touching:false, nudged:false};
function fitTable(){
  const sc = document.querySelector('.scroll.rating'), tbl = $('#tbl'), bar = $('#swipe'), wrap = document.querySelector('.rwrap');
  if (!sc || !tbl || !bar || !wrap) return;
  const off = () => { SW.on = false; bar.classList.remove('on'); wrap.classList.remove('can-l','can-r'); tbl.style.removeProperty('--cw'); tbl.style.removeProperty('--nm'); tbl.classList.remove('tiny'); wrap.style.removeProperty('--sw'); };
  const th1 = tbl.querySelector('th:nth-child(1)'), th2 = tbl.querySelector('th:nth-child(2)');
  if (!MOBQ.matches || !sc.clientWidth || !th1 || !th2 || tbl.querySelector('td.empty')) { off(); return; }
  const cols = colsNow().filter(c => c.k !== 'place' && c.k !== 'nick'), n = cols.length, WMIN = 88, total = sc.clientWidth;
  tbl.classList.toggle('tiny', total < 315);                      // совсем узкий экран: без аватарок, чтобы влезли два столбца
  tbl.style.setProperty('--cw', WMIN + 'px'); tbl.style.setProperty('--nm', '108px');
  let S = th1.offsetWidth + th2.offsetWidth;
  const room = total - 2 * WMIN;                                  // место под «Место» и ник, чтобы рядом поместились минимум два столбца
  if (S > room) { tbl.style.setProperty('--nm', Math.max(56, 108 - (S - room)) + 'px'); S = th1.offsetWidth + th2.offsetWidth; }
  const avail = total - S, k = Math.max(1, Math.min(n, Math.floor(avail / WMIN))), W = Math.floor(avail / k);
  tbl.style.setProperty('--cw', W + 'px'); wrap.style.setProperty('--sw', S + 'px');
  Object.assign(SW, {on:k < n, W, k, n, S, cols});
  bar.classList.toggle('on', SW.on);
  if (!SW.on) { wrap.classList.remove('can-l','can-r'); return; }
  swUpdate();
  if (!SW.nudged && sc.scrollLeft < 2 && !matchMedia('(prefers-reduced-motion: reduce)').matches) {   // один раз «подмигиваем» таблицей, чтобы было видно: она листается
    SW.nudged = true;
    try { if (sessionStorage.getItem('jus-nudge')) return; sessionStorage.setItem('jus-nudge', '1'); } catch(e) {}
    setTimeout(() => { if (sc.scrollLeft < 2) sc.scrollTo({left:Math.round(W * .45), behavior:'smooth'}); }, 1100);
  }
}
function swUpdate(){
  const sc = document.querySelector('.scroll.rating'), wrap = document.querySelector('.rwrap');
  if (!sc || !SW.on) return;
  const max = sc.scrollWidth - sc.clientWidth, x = sc.scrollLeft, more = x < max - 2;
  wrap.classList.toggle('can-r', more); wrap.classList.toggle('can-l', x > 2);
  const pages = Math.ceil(SW.n / SW.k), step = SW.k * SW.W, idx = !more ? pages - 1 : Math.min(pages - 1, Math.round(x / step));
  $('#swDots').innerHTML = Array.from({length:pages}, (_, i) => `<i class="${i === idx ? 'on' : ''}"></i>`).join('');
  const c0 = Math.min(SW.n - SW.k, Math.round(x / SW.W));
  $('#swLbl').textContent = SW.cols.slice(c0, c0 + SW.k).map(c => T(COLSHORT[c.k])).join(' · ');
  $('#swL').disabled = x <= 2; $('#swR').disabled = !more;
}
(() => {
  const sc = document.querySelector('.scroll.rating'); let t = 0;
  const snap = () => { if (!SW.on || SW.touching) return; const max = sc.scrollWidth - sc.clientWidth, x = sc.scrollLeft, tg = Math.min(max, Math.round(x / SW.W) * SW.W); if (Math.abs(tg - x) > 1) sc.scrollTo({left:tg, behavior:'smooth'}); };
  sc.addEventListener('scroll', () => { swUpdate(); clearTimeout(t); t = setTimeout(snap, 140); }, {passive:true});
  sc.addEventListener('touchstart', () => { SW.touching = true; }, {passive:true});
  const end = () => { SW.touching = false; clearTimeout(t); t = setTimeout(snap, 140); };
  sc.addEventListener('touchend', end, {passive:true}); sc.addEventListener('touchcancel', end, {passive:true});
  const go = d => sc.scrollTo({left:Math.max(0, Math.min(sc.scrollWidth - sc.clientWidth, Math.round(sc.scrollLeft / SW.W) * SW.W + d * SW.k * SW.W)), behavior:'smooth'});
  $('#swL').onclick = () => go(-1); $('#swR').onclick = () => go(1);
  new ResizeObserver(() => fitTable()).observe(document.querySelector('.rwrap'));
  document.fonts?.ready.then(fitTable);
})();
function renderAuth(){
  if(!admin){$('#auth').replaceChildren();return;}
  $('#auth').innerHTML='<button type="button" class="hbtn" id="ghSetup" aria-label="GitHub">GitHub</button><button type="button" class="hbtn" id="localExport"></button>';
  $('#ghSetup').onclick=ghAskToken;
  $('#localExport').onclick=()=>{const a=document.createElement('a');a.download='JUS-backup.json';a.href=URL.createObjectURL(new Blob([snapText()],{type:'application/json'}));a.click();setTimeout(()=>URL.revokeObjectURL(a.href),30000)};
}
function openLogin(){ $('#lerr').textContent = ''; $('#lf').reset(); $('#login').showModal(); $('#lu').focus(); }
function render(){
  renderAuth(); renderTabs(); renderDates();
  const l = rows(); renderSum(l); renderAinfo(l); if(!analytics&&['island','archipelago'].includes(st.event))rPrepare(l,series2()); renderTypes(); renderTable(l); renderAdmin(); renderTeams(); hqRender(l);
}

/* ---------- окна: плавное закрытие ---------- */
function closeDlg(d){
  if (!d.open || d.classList.contains('closing')) return;
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) { d.close(); return; }
  d.classList.add('closing');
  const done = () => { d.removeEventListener('animationend', on); if (d.classList.contains('closing')) { d.classList.remove('closing'); d.close(); } };
  const on = e => { if (e.target === d) done(); };
  d.addEventListener('animationend', on);
  setTimeout(done, 450);   // страховка, если событие анимации не придёт
}
document.querySelectorAll('dialog:not(#cardEditDialog):not(#teamEditDialog)').forEach(d => {
  d.addEventListener('cancel', e => { e.preventDefault(); closeDlg(d); });   // клавиша Esc
  d.addEventListener('click', e => { if (e.target === d && !(d.id === 'pcard' && matchMedia('(max-width:640px), (pointer:coarse)').matches)) closeDlg(d); });     // клик по затемнённому фону
});
/* ---------- вход ---------- */
async function sha(s){
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s));
  return [...new Uint8Array(buf)].map(b => b.toString(16).padStart(2,'0')).join('');
}
$('#lf').onsubmit = async e => {
  e.preventDefault();
  let h = '';
  try { h = await sha($('#lu').value.trim() + ':' + $('#lp').value); } catch(err) { $('#lerr').textContent = 'Браузер не поддерживает вход'; return; }
  if (h !== ADMIN_HASH) { $('#lerr').textContent = 'Неверный логин или пароль'; $('#lp').value = ''; $('#lp').focus(); return; }
  if(STATIC)return; admin = true; syncBoards();
  try { sessionStorage.setItem('dls-admin','1'); } catch(err) {}
  closeDlg($('#login')); render();
  $('#admin').scrollIntoView({behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block:'start'});
};
$('#lc').onclick = () => closeDlg($('#login'));
$('#eye').onclick = () => { const p = $('#lp'), show = p.type === 'password'; p.type = show ? 'text' : 'password'; $('#eye').setAttribute('aria-pressed', show); $('#eye').setAttribute('aria-label', show ? 'Скрыть пароль' : 'Показать пароль'); p.focus(); };

/* ---------- редактор ---------- */
let toastT;
function toast(t, bad){ const el = $('#toast'); el.textContent = t; el.className = 'show' + (bad ? ' bad' : ''); clearTimeout(toastT); toastT = setTimeout(() => { el.className = ''; }, 3800); }
const msg = (t, bad) => { const m = $('#msg'); m.textContent = t; m.className = bad ? 'bad' : ''; if (t && (bad || /^(Сохранено|Дата удалена)/.test(t))) toast(t, bad); };
function curKey(){ return st.date && st.date !== 'all' ? keyOf(st.event, st.date) : null; }
const withOrig = p => { const c = cleanPlayer(p); c._o = c.nick; return c; };   // _o — ник, с которым строка была сохранена: так видно, что игрока переименовали
function registered(b){
 return [...(b?.players||[]).map(withOrig),...(b?.skipped||[]).map(nick=>({...withOrig({nick,tier:ratingNicks().find(n=>nlc(n.nick)===nlc(nick))?.tier,troops:troopFor(nick)}),skip:true}))];
}
function draft(){
  const k = curKey(); if (!k) return null;
  if(!drafts[k])drafts[k]=registered(boards.get(k));
  return drafts[k];
}
function isDirty(k){
  if (!drafts[k]) return false;
  const comparable=p=>p.skip?{nick:p.nick.trim(),skip:true}:cleanPlayer(p);const saved=JSON.stringify(registered(boards.get(k)).map(comparable));
  return JSON.stringify(drafts[k].map(comparable)) !== saved || !boards.has(k);
}
const blank0 = v => v == null ? '' : v;
const grp = v => { const d = String(v ?? '').replace(/\D/g, '').replace(/^0+(?=\d)/, ''); return d.replace(/\B(?=(\d{3})+(?!\d))/g, ' '); };   // 1000000 → «1 000 000»
const NUMF = ['power','deathsBefore','deathsAfter','points'];
const blankZero = v => v == null || v === '' || Number(v) === 0 ? '' : v;   // нулевые мощь и очки в редакторе показываются пустым полем с серым «0»
function deathsHint(p){
  const d = deathsOf(p);
  if (d.deathsBefore != null && d.deathsAfter != null && d.deathsAfter < d.deathsBefore) return `<b class="red">ошибка</b><small>«после» меньше «до»</small>`;
  if (d.deathsBefore == null || d.deathsAfter == null) return d.deaths ? `<b>${fmt(d.deaths)}</b><small>внесено ранее</small>` : `<b>0</b><small>${d.deathsBefore != null ? 'ждём «после»' : d.deathsAfter != null ? 'нет «до»' : 'не заполнено'}</small>`;
  return `<b>${fmt(d.deaths)}</b><small>после − до</small>`;
}
function kpdHint(p){ if(!num(p.points)&&!num(p.power)&&!deathsOf(p).deaths)return '<b>—</b><small>'+L2('Нет данных','No data')+'</small>';const c = calcKpd(p); return `<b class="${c.fail ? 'red' : ''}">${fmtKpd(c.kpd)}</b><small>${fmtKpd(c.base)} ${fmtBonus(c.bonus)}${bmNote(c)}${c.fail ? ' · ниже нормы' : ''}</small>`; }
function renderAdmin(){
  $('#admin').hidden = !admin;
  if (!admin) return;
  try {   // подсказка ников из карточек: так игрока из карточек легко добавить в рейтинг
    let dl = document.getElementById('cardNickList'); if (!dl) { dl = document.createElement('datalist'); dl.id = 'cardNickList'; document.body.appendChild(dl); }
    dl.innerHTML = playerNicks().filter(n => n.off).map(n => `<option value="${esc(n.nick)}">`).join('');
  } catch(_) {}
  const k = curKey();
  $('#admin #actx').textContent = k ? `${evName(st.event)} · ${fmtDate(st.date)}${boards.has(k) ? (boardFilled(boards.get(k)) ? '' : ' · скрыто от посетителей, пока ни у кого нет очков') : ' · ещё не сохранено'}` : `${evName(st.event)} · ${st.date === 'all' ? 'сейчас открыт рейтинг за всё время' : 'выберите или добавьте дату'}`;
  $('#rights').hidden = canSave !== false && !!db;
  $('#rights').textContent = !db ? 'Нет связи с хранилищем данных — сохранить изменения сейчас нельзя.'
    : (GH ? 'Сохранение записывает данные в ваш репозиторий на GitHub: при первом сохранении попросим токен доступа. У игроков рейтинг обновится через 1–2 минуты. «Помпей» хранится только в этом браузере.' : 'Сохранять может только владелец сайта и редакторы, которым он открыл доступ на claude.ai.');
  const d = draft();
  if ($('#eb').contains(document.activeElement) && d && d.length === $('#eb').querySelectorAll('tr[data-i]').length) return;
  ['#save','#undo','#addRow'].forEach(s => $(s).disabled = !k);
  if($('#entryFind').dataset.key!==k){$('#entryFind').value='';$('#entryFind').dataset.key=k||''}
  $('#admin h2').textContent=k&&!boards.has(k)?L2('Регистрация на событие','Event registration'):L2('Редактирование результатов','Edit results');
  $('#addRow').hidden=!boards.has(k);
  countEntry();
  $('#eb').innerHTML = !d ? `<tr><td colspan="12" class="empty">${st.date === 'all' ? 'Чтобы вносить результаты, выберите конкретную дату в списке «Дата проведения» или добавьте новую' : 'Добавьте дату события, чтобы вносить результаты'}</td></tr>`
    : !d.length ? `<tr><td colspan="12" class="empty">Список пуст — нажмите «+ Игрок»</td></tr>`
    : d.map((p,i) => `<tr class="${p.skip?'skipped':''}" data-i="${i}">
      <td data-l="Ник" class="wide"><div class="regId">${p.nick?ddAv(p.nick,'unAv'):''}<input ${boards.has(k)?'':'readonly'} data-f="nick" value="${esc(p.nick)}" aria-label="Ник" placeholder="Ник" list="cardNickList"></div><label class="attend" data-no-translate="true"><input type="checkbox" aria-label="${L2('Участвует в событии','Playing in event')} · ${esc(p.nick)}" data-skip ${p.skip?'':'checked'}><span>${attendText(p)}</span></label></td>
      <td data-l="Боевой рейтинг"><input data-f="power" class="nf" type="text" inputmode="numeric" autocomplete="off" value="${esc(grp(blankZero(p.power)))}" placeholder="0" aria-label="Боевой рейтинг"></td>
      <td data-l="Снизил БР" class="yn-td"><div class="yn" role="radiogroup" aria-label="Снизил боевой рейтинг"><label><input type="radio" name="bm${i}" data-f="bmDown" value="1"${p.bmDown !== false ? ' checked' : ''}><span>Да</span></label><label><input type="radio" name="bm${i}" data-f="bmDown" value="0"${p.bmDown === false ? ' checked' : ''}><span>Нет</span></label></div></td>
      <td data-l="Уровень войск"><select data-f="tier" aria-label="Уровень войск">${TIERS.map(t => `<option value="${t}"${t===p.tier?' selected':''}>${roman(t)}</option>`).join('')}</select></td>
      <td data-l="Вид войск"><select data-f="troops" aria-label="Вид войск"><option value="">—</option>${Object.entries(TROOPS).map(([k, v]) => `<option value="${k}"${k === p.troops ? ' selected' : ''}>${v}</option>`).join('')}</select></td>
      <td data-l="Смерти до"><input data-f="deathsBefore" class="nf" type="text" inputmode="numeric" autocomplete="off" value="${esc(grp(blank0(p.deathsBefore)))}" placeholder="до" aria-label="Смерти до начала события"></td>
      <td data-l="Смерти после"><input data-f="deathsAfter" class="nf" type="text" inputmode="numeric" autocomplete="off" value="${esc(grp(p.deathsAfter))}" placeholder="после" aria-label="Смерти после завершения события"></td>
      <td data-l="Смерти" class="auto" data-dea>${deathsHint(p)}</td>
      <td data-l="Очки"><input data-f="points" class="nf" type="text" inputmode="numeric" autocomplete="off" value="${esc(grp(blankZero(p.points)))}" placeholder="0" aria-label="Очки"></td>
      <td data-l="КПД" class="auto" data-kpd>${kpdHint(p)}</td>
      <td data-l="Мин. КПД"><input data-f="minKpd" type="number" min="0" step="0.05" inputmode="decimal" value="${esc(p.minKpd ?? '')}" placeholder="${MIN_BY_TIER[p.tier] == null ? 'нет' : String(MIN_BY_TIER[p.tier]).replace('.', LOC() === 'ru-RU' ? ',' : '.')}" aria-label="Минимальный КПД"></td>
      <td data-l="" class="del"><button ${boards.has(k)?'':'hidden'} class="x" type="button" data-del="${i}" aria-label="Удалить игрока">${X_SVG}</button></td></tr>`).join('');
  filterEntry();
  { const dirty = !!(k && isDirty(k)); $('#save').textContent = dirty ? 'Сохранить изменения' : 'Сохранено'; $('#save').classList.toggle('saved', !dirty); }
}
$('#eb').oninput = e => {
  const tr = e.target.closest('tr[data-i]'); const f = e.target.dataset.f; if (!tr || !f) return;
  if (NUMF.includes(f)) {
    const el = e.target, pos = el.selectionStart ?? el.value.length;
    const digitsBefore = el.value.slice(0, pos).replace(/\D/g, '').length, text = grp(el.value);
    if (text !== el.value) {
      el.value = text;
      let n = 0, np = 0; while (np < text.length && n < digitsBefore) { if (/\d/.test(text[np])) n++; np++; }
      try { el.setSelectionRange(np, np); } catch(_) {}
    }
    el.dataset.raw = text.replace(/\s/g, '');
  }
  const d = draft(); d[+tr.dataset.i][f] = f === 'bmDown' ? e.target.value === '1' : NUMF.includes(f) ? e.target.value.replace(/\s/g, '') : e.target.value;
  const p = d[+tr.dataset.i];
  if (f === 'tier') { p.minKpd = null; const m = tr.querySelector('[data-f=minKpd]'); m.value = ''; m.placeholder = MIN_BY_TIER[p.tier] == null ? 'нет' : String(MIN_BY_TIER[p.tier]).replace('.', LOC() === 'ru-RU' ? ',' : '.'); }
  if (f === 'deathsBefore' || f === 'deathsAfter') tr.querySelector('[data-dea]').innerHTML = deathsHint(p);
  tr.querySelector('[data-kpd]').innerHTML = kpdHint(p);
  $('#save').textContent = 'Сохранить изменения'; $('#save').classList.remove('saved'); msg('');
};
$('#eb').addEventListener('focusin', e => { if (e.target.matches('input.nf, input[type=number]')) { const el = e.target, v0 = el.value; setTimeout(() => { if (el.value === v0) { try { el.select(); } catch(_){} } }, 0); } });
$('#eb').onclick = e => {
  const b = e.target.closest('[data-del]'); if (!b) return;
  draft().splice(+b.dataset.del, 1); renderAdmin(); msg('Игрок убран из списка — не забудьте сохранить');
};
function filterEntry(){
 const q=$('#entryFind').value.toLowerCase().trim();
 const list=$('#eb').querySelectorAll('tr[data-i]');
 let visible=0;
 for(const row of list){
   row.hidden=!row.querySelector('[data-f=nick]').value.toLowerCase().includes(q);
   if(!row.hidden)visible++;
 }
 $('#noEntry').hidden=!list.length||!!visible
}
$('#entryFind').oninput=filterEntry;
$('#addRow').onclick = () => {
  $('#entryFind').value='';
  draft().push({nick:'', power:'', tier:'T5', troops:'', deathsBefore:'', deathsAfter:'', deaths:0, points:'', minKpd:null, bmDown:true});
  renderAdmin(); const ins = $('#eb').querySelectorAll('input[data-f=nick]'); ins[ins.length-1]?.focus();
};

function roman(t){return ({T4:'IV',T5:'V',T6:'VI'})[t]||'—'}
function insignia(t){if(!t)return '';return '<span class="tier '+esc(t)+'" title="'+esc(t)+'">'+roman(t)+'</span>'}
function attendText(p){return p.skip?L2('Пропускает','Skipping'):L2('Участвует','Participating')}
function countEntry(){
 const list=draft()||[],skip=list.filter(p=>p.skip).length;
 $('#entryStats').textContent=L2('Участвуют · ','Playing · ')+(list.length-skip)+L2('    /    Пропускают · ','    /    Skipping · ')+skip;
 const count=$('#playing31');if(count)count.textContent=list.length-skip;
}
$('#eb').addEventListener('change',e=>{
 if(!e.target.matches('[data-skip]'))return;
 const row=e.target.closest('tr'),p=draft()[+row.dataset.i];
 p.skip=!e.target.checked;row.classList.toggle('skipped',p.skip);
 e.target.nextElementSibling.textContent=attendText(p);
 countEntry();$('#save').classList.remove('saved');$('#save').textContent=L2('Сохранить изменения','Save changes');msg('');
});
$('#undo').onclick=()=>{
 const k=curKey();if(!k)return;
 if((isDirty(k)||infoDrafts[k])&&!confirm(L2('Отменить несохранённые изменения?','Discard unsaved changes?')))return;
 delete drafts[k];delete infoDrafts[k];if(!boards.has(k)){st.date=null;editing=false}render();msg('');
};
function mainRoster(){
 return playerNicks().filter(n=>activePlayer(n.nick)&&['R5','R4','R3'].includes(rankOf(n.nick))).sort((a,b)=>rankOf(b.nick).localeCompare(rankOf(a.nick))||a.nick.localeCompare(b.nick,LOC()));
}
$('#start31').onclick=()=>{
 if(!admin||!loaded)return;
 const el=$('#newd');el.value=new Date().toLocaleDateString('sv-SE',{timeZone:'Europe/Moscow'});el.setCustomValidity('');
 $('#eventName31').textContent=evName(st.event)+' · '+mainRoster().length+L2(' в основном составе',' on the roster');
 $('#event31').showModal()
};
$('#newd').oninput=e=>e.target.setCustomValidity('');
$('#cancel31').onclick=()=>$('#event31').close();
$('#newForm31').onsubmit=e=>{
 e.preventDefault();if(!admin)return;
 const el=$('#newd'),v=el.value,k=keyOf(st.event,v);
 if(boards.has(k)||drafts[k]){el.setCustomValidity(L2('Дата уже есть. Выберите её в рейтинге.','Date in use. Select it in the ranking.'));el.reportValidity();return}
 const list=mainRoster();if(!list.length)return toast(L2('Основной состав пуст','Empty roster'),true);
 drafts[k]=list.map(n=>withOrig({nick:n.nick,tier:n.tier,troops:troopFor(n.nick),bmDown:true}));
 $('#event31').close();st.date=v;editing=true;stash2();render();msg('');$('#ainfo').scrollIntoView({block:'start'})
};

function errText(err){
  if (err?.code === 'gh_cancel') return 'Сохранение отменено: без токена GitHub данные не записать';
  if (err?.code === 'gh_auth') { ghLS.del('jus-gh-token'); return 'GitHub не принял токен — он неверный или истёк. Нажмите «Доступ к GitHub» и вставьте новый'; }
  if (err?.code === 'gh_perm' || err?.code === 'gh_none') return 'Нет доступа к репозиторию: проверьте название и что у токена есть право Contents: Read and write (кнопка «Доступ к GitHub»)';
  if (err?.code === 'gh_conflict') return 'Файл на GitHub изменился одновременно — нажмите «Сохранить» ещё раз';
  if (err?.code === 'invalid_argument') { canSave = false; renderAdmin(); return 'Нет прав на сохранение: войдите на claude.ai как владелец или редактор сайта'; }
  if (err?.code === 'quota_exceeded') return 'Хранилище заполнено — удалите старые даты';
  return 'Не удалось сохранить — проверьте связь и попробуйте ещё раз';
}
$('#save').onclick = async () => {
  const k = curKey(); if (!k) return;
  if (!db) { msg('Нет связи с хранилищем данных', true); return; }
  /* пустые мощь и очки сохраняются как 0; «смерти до» и «после» заполняют в разное время — пустое остаётся пустым, итог смертей пока 0 */
  const skipped=draft().filter(p=>p.skip).map(p=>p.nick.trim()),entries=draft().map(cleanPlayer);
  const players = draft().filter(p=>!p.skip).map(cleanPlayer).map(p => {
    const one = (p.deathsBefore == null) !== (p.deathsAfter == null);
    return one ? {...p, deaths:0} : p;
  });
  const noName = entries.findIndex(p => !p.nick);
  const badD = players.find(p => p.deathsBefore != null && p.deathsAfter != null && p.deathsAfter < p.deathsBefore);
  if (badD) { msg(`У игрока «${badD.nick || 'без ника'}» смертей после события меньше, чем до — проверьте цифры`, true); return; }
  if (noName >= 0) { msg(`У игрока в строке ${noName+1} нет ника`, true); return; }
  const seen = new Set(); const dup = entries.find(p => { const n = p.nick.toLowerCase(); if (seen.has(n)) return true; seen.add(n); });
  if (dup) { msg(`Ник «${dup.nick}» встречается дважды`, true); return; }
  /* ник в строке изменили → это тот же игрок: меняем его везде. Если новый ник уже есть у кого-то — это просто выбор другой строки, ничего не переименовываем */
  const removedResults=draft().filter(p=>p.skip&&boards.get(k)?.players?.some(r=>nlc(r.nick)===nlc(p._o)&&(num(r.points)||num(r.power)||num(r.deathsBefore)||num(r.deathsAfter)||num(r.deaths))));
  if(removedResults.length&&!confirm(L2('Отметить пропуск и убрать ранее сохранённые результаты за эту дату?','Mark as skipped and remove previously saved results for this date?')+'\n'+removedResults.map(p=>p.nick).join(', ')))return;
  const ren = draft().filter(p => p._o && p.nick.trim() && p._o !== p.nick.trim()).map(p => ({from:p._o, to:p.nick.trim()}))
    .filter(r => !nickTaken(r.to, r.from) && !players.some(p => nlc(p.nick) === nlc(r.from)));
  $('#save').disabled = true; msg('Сохраняем…');
  const known = new Set([...ratingNicks().map(n => nlc(n.nick)), ...[...cards.values()].map(c => nlc(c?.nick))]);   // кто уже известен до этого сохранения
  const body = {event:st.event, date:st.date, players, skipped, updated:Date.now()};
  const shot=boards.get(k)?.teamShot||missions[k]?.shot||opShot(k);if(shot)body.teamShot=shot;
  { const oi=cleanInfo(infoDrafts[k]??boards.get(k)?.info);if(!infoEmpty(oi))body.info=oi; }
  try {
    await dbSet('boards', k, body);
    boards.set(k, body); delete drafts[k];delete infoDrafts[k];stash2();render();
    let note = '';
    for (const r of ren) { try { await renameEverywhere(r.from, r.to, {skipKey:k}); note += ` Ник «${r.from}» изменён на «${r.to}» везде.`; } catch(err) { note += ` Ник «${r.from}» удалось изменить не везде — повторите сохранение.`; } }
    note += await makeCards(players.filter(p => !known.has(nlc(p.nick))));
    msg((GH ? 'Сохранено на GitHub — у игроков рейтинг обновится через 1–2 минуты.' : 'Сохранено в этом браузере.') + note);
  } catch(err) { msg(errText(err), true); }
  $('#save').disabled = false;
};

/* новый игрок в рейтинге → сразу создаётся его карточка (отряды потом укажет он сам или администратор) */
async function dbSetCards(bodies){
  const col = db.collection('cards');
  if (typeof col.setMany === 'function') { await col.setMany(bodies.map(b => ({id:cardId(b.nick), body:b}))); return; }
  for (const b of bodies) await dbSet('cards', cardId(b.nick), b);
}
async function makeCards(newPlayers){
  const bodies = [], seen = new Set();
  for (const p of newPlayers) {
    const nick = String(p.nick || '').trim(), id = nick ? cardId(nick) : '';
    if (!nick || cards.has(id) || seen.has(id)) continue;
    seen.add(id);
    bodies.push({nick, squads:[], heroes:[], out:false, primeFrom:'', primeTo:'', avatar:avatarOf(nick), troops:troopOf(p.troops), updated:Date.now()});
  }
  if (!bodies.length) return '';
  try {
    await dbSetCards(bodies);
    for (const b of bodies) cards.set(cardId(b.nick), b);
    render();
    return ` Созданы карточки новых игроков: ${bodies.length}.`;
  } catch(err) { return ' Рейтинг сохранён, но карточки новых игроков создать не удалось — создайте их позже в разделе «Состав альянса на событиях».'; }
}

/* ---------- данные для обычного сайта ---------- */
function snapText(){
  const list = [...boards.values()].filter(b => !HIDDEN.has(b.event)).sort((a,b) => parseD(a.date) - parseD(b.date) || a.event.localeCompare(b.event))
    .map(b => ({event:b.event, date:b.date, players:b.players, teamShot:b.teamShot, ...(b.info ? {info:b.info} : {}), updated:b.updated}));
  const tl = [...teams.values()].filter(t => t && (!t.event || validEvent(t.event)) && t.id && Array.isArray(t.members));   // все команды, включая черновики сборщиков
  const cl = [...cards.values()].filter(c => c && c.nick).sort((a,b) => String(a.nick).localeCompare(String(b.nick), 'ru'));
  return JSON.stringify({updated:Date.now(), boards:list, teams:tl, cards:cl, missions, communications:radioData, collectCards:inviteEnabled});
}
$('#expBtn').onclick = () => { $('#expText').value = snapText(); $('#expMsg').textContent = boards.size || cards.size || teams.size ? `Выгружено: дат ${[...boards.values()].filter(b => !HIDDEN.has(b.event)).length}, команд ${teams.size}, карточек игроков ${cards.size}. Только сохранённые данные.` : 'Пока нет сохранённых данных'; $('#exp').showModal(); };
$('#expX').onclick = () => closeDlg($('#exp'));
/* одноразовый перенос: данные с GitHub (файл import-data.json рядом со страницей) → база админки */
let impData = null, impArm = false;
(async () => {
  if (STATIC || document.documentElement.hasAttribute("data-gh")) return;
  try { const r = await fetch('import-data.json', {cache:'no-store'}); if (!r.ok) return; impData = await r.json(); $('#impRow').hidden = false; } catch(e) {}
})();
$('#impBtn').onclick = async () => {
  const b = $('#impBtn'), m = $('#expMsg');
  if (!impData || !db) { m.textContent = 'Файл с данными не найден.'; return; }
  const ib = (impData.boards || []).filter(x => x && validEvent(x.event) && x.date && !HIDDEN.has(x.event)), it = (impData.teams || []).filter(t => t && (!t.event || validEvent(t.event)) && t.id && Array.isArray(t.members)), ic = (impData.cards || []).filter(c => c && c.nick);
  if (!impArm) { impArm = true; b.textContent = 'Точно заменить? Нажмите ещё раз'; m.textContent = `Будет загружено: дат ${ib.length}, команд ${it.length}, карточек ${ic.length}. Всё, чего нет в файле, удалится из админки.`; return; }
  impArm = false; b.disabled = true; b.textContent = 'Загружаем…';
  try {
    const wantB = new Set(ib.map(x => keyOf(x.event, x.date))), wantT = new Set(it.map(t => t.id)), wantC = new Set(ic.map(c => cardId(c.nick)));
    for (const x of ib) await dbSet('boards', keyOf(x.event, x.date), x);
    for (const t of it) await dbSet('teams', t.id, t);
    for (let i = 0; i < ic.length; i += 6) await dbSetCards(ic.slice(i, i + 6));
    for (const [k, x] of [...boards]) if (!wantB.has(k) && !HIDDEN.has(x.event)) { await db.collection('boards').doc(k).delete(); }
    for (const id of [...teams.keys()]) if (!wantT.has(id)) await db.collection('teams').doc(id).delete();
    for (const id of [...cards.keys()]) if (!wantC.has(id)) await db.collection('cards').doc(id).delete();
    m.textContent = `Готово: дат ${ib.length}, команд ${it.length}, карточек ${ic.length}. Данные админки совпадают с GitHub.`; toast('Данные с GitHub загружены');
  } catch(err) { m.textContent = 'Не удалось загрузить: ' + errText(err) + ' Нажмите кнопку ещё раз.'; }
  b.disabled = false; b.textContent = 'Загрузить данные с GitHub в админку';
};
$('#expDl').onclick = async () => {
  const text = $('#expText').value, m = $('#expMsg');
  try {
    if (dlCap) { await dlCap.save({filename:'data.json', data:text}); m.textContent = 'Файл data.json сохранён. Загрузите его на хостинг вместо старого.'; return; }
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text], {type:'application/json'})); a.download = 'data.json';
    document.body.appendChild(a); a.click(); a.remove(); m.textContent = 'Файл data.json скачивается. Если ничего не произошло, нажмите «Скопировать».';
  } catch(e) { m.textContent = e && e.code === 'declined' ? 'Сохранение отменено.' : 'Не удалось сохранить файл. Нажмите «Скопировать» и вставьте текст в файл data.json.'; }
};
$('#expCp').onclick = async () => {
  const t = $('#expText');
  try { await navigator.clipboard.writeText(t.value); $('#expMsg').textContent = 'Скопировано. Вставьте текст в файл data.json.'; }
  catch(e) { t.focus(); t.select(); let ok = false; try { ok = document.execCommand('copy'); } catch(e2) {} $('#expMsg').textContent = ok ? 'Скопировано. Вставьте текст в файл data.json.' : 'Текст выделен: скопируйте его вручную (Ctrl+C).'; }
};
/* ---------- один игрок = один ник: рейтинг, команды и карточка меняются вместе ---------- */
const nlc = v => String(v ?? '').trim().toLowerCase();
async function dbSet(coll, id, body){
  try { await db.collection(coll).doc(id).set(body); }
  catch(err) { if (err?.code !== 'unavailable') throw err; await new Promise(r => setTimeout(r, 800 + Math.random()*800)); await db.collection(coll).doc(id).set(body); }
}
function nickTaken(nu, old){   // занят ли новый ник другим игроком (рейтинг, команды, карточки)
  const k = nlc(nu); if (k === nlc(old)) return false;
  return ratingNicks().some(n => nlc(n.nick) === k) || cards.has(cardId(nu)) || teamList().some(t => t.members.some(m => nlc(m.nick) === k));
}
async function renameEverywhere(old, nu, o = {}){   // o.skipKey — доска, которую уже сохранили; o.card === false — карточку сохранит вызвавший
  const ko = nlc(old);
  for (const [k, b] of [...boards]) {
    if (k === o.skipKey || !Array.isArray(b?.players) || !(b.skipped||[]).some(n=>nlc(n)===ko) && !b.players.some(p => nlc(p?.nick) === ko)) continue;
    const body = {...b, skipped:(b.skipped||[]).map(n=>nlc(n)===ko?nu:n), players:b.players.map(p => nlc(p?.nick) === ko ? {...p, nick:nu} : p), updated:Date.now()};
    await dbSet('boards', k, body); boards.set(k, body);
  }
  for (const d of Object.values(drafts)) for (const p of d) { if (nlc(p.nick) === ko) p.nick = nu; if (nlc(p._o) === ko) p._o = nu; }
  for (const [id, t] of [...teams]) {
    if (!(t.members || []).some(m => nlc(m?.nick) === ko)) continue;
    const body = {...t, members:t.members.map(m => nlc(m?.nick) === ko ? {...m, nick:nu} : m), updated:Date.now()};
    await dbSet('teams', id, body); teams.set(id, body);
  }
  if (o.card !== false) {
    const oid = cardId(old), nid = cardId(nu), c = cards.get(oid), av = avatarOf(old);
    if (c || av) {
      const body = {...cleanCard(c || {}), nick:nu, avatar:av || '', updated:Date.now()};
      await dbSet('cards', nid, body); cards.set(nid, body);
      if (oid !== nid && c) { await db.collection('cards').doc(oid).delete(); cards.delete(oid); }
    }
  }
}
/* ---------- карточка игрока ---------- */
const EV_STYLE = {island:{c:'var(--e1)', shape:'circle'}, archipelago:{c:'var(--e2)', shape:'square'}, teams:{c:'var(--e4)', shape:'diamond'}, pompeii:{c:'var(--e5)', shape:'circle'}};
const fmtShort = v => { const a = Math.abs(v); return a >= 1e6 ? (v/1e6).toLocaleString(LOC(),{maximumFractionDigits:1}) + UN().m : a >= 1000 ? Math.round(v/1000).toLocaleString(LOC()) + UN().k : fmt(Math.round(v)); };
const fmtDay = t => new Date(t).toLocaleDateString(LOC(),{day:'numeric', month:'short'});
let card = null;

function history(nick){
  const k = nick.trim().toLowerCase(), out = [];
  for (const b of boards.values()) {
    if (!boardFilled(b)) continue;
    const ps = (Array.isArray(b.players) ? b.players : []).map(cleanPlayer).filter(p => p.nick);
    const p = ps.find(x => x.nick.toLowerCase() === k); if (!p) continue;
    const place = 1 + ps.filter(x => x.points > p.points).length;
    out.push({...p, ...calcKpd(p), event:b.event, date:b.date, t:parseD(b.date).getTime(), place, of:ps.length});
  }
  const ord = EVENTS.map(e => e.id);
  return out.sort((a,b) => a.t - b.t || ord.indexOf(a.event) - ord.indexOf(b.event));
}
function markSvg(shape, x, y, c){
  const s = `class="mk" style="color:${c}" fill="${c}" stroke="var(--chart,var(--panel))" stroke-width="2.5"`;
  const gl = `<circle cx="${x-1.5}" cy="${y-1.7}" r="1.4" fill="rgba(255,255,255,.7)" pointer-events="none"/>`;
  if (shape === 'square') return `<rect x="${x-4.5}" y="${y-4.5}" width="9" height="9" rx="1.5" ${s}/>` + gl;
  if (shape === 'diamond') return `<path d="M${x} ${y-6.5}L${x+6} ${y}L${x} ${y+6.5}L${x-6} ${y}Z" ${s}/>` + gl;
  if (shape === 'tri') return `<path d="M${x} ${y-6}L${x+5.5} ${y+4}H${x-5.5}Z" ${s}/>` + gl;
  return `<circle cx="${x}" cy="${y}" r="4.8" ${s}/>` + gl;
}
function niceTicks(lo, hi, n){
  if (hi === lo) { hi = lo + (Math.abs(lo) || 1); lo = lo - (Math.abs(lo) || 1) * (lo > 0 ? .2 : 0); }
  const raw = (hi - lo) / n, p = 10 ** Math.floor(Math.log10(raw));
  const s = [1,2,2.5,5,10].map(m => m*p).find(m => m >= raw);
  const a = Math.floor(lo/s)*s, b = Math.ceil(hi/s)*s, ts = [];
  for (let v = a; v <= b + s/2; v += s) ts.push(Math.round(v/s)*s);
  return {lo:a, hi:b, ts};
}
/* series: [{name, c, shape, pts:[{t,v,ev}]}]; line=false → только точки по порядку времени одной линией */
function smoothPath(P){
  if (P.length < 2) return '';
  if (P.length === 2) return `M${P[0][0]} ${P[0][1]}L${P[1][0]} ${P[1][1]}`;
  const n = P.length, d = [], m = [];
  for (let i = 0; i < n-1; i++) d.push((P[i+1][1] - P[i][1]) / ((P[i+1][0] - P[i][0]) || 1));
  m[0] = d[0]; m[n-1] = d[n-2];
  for (let i = 1; i < n-1; i++) m[i] = d[i-1] * d[i] <= 0 ? 0 : (d[i-1] + d[i]) / 2;
  for (let i = 0; i < n-1; i++) {
    if (d[i] === 0) { m[i] = 0; m[i+1] = 0; continue; }
    const a = m[i] / d[i], b = m[i+1] / d[i], s = a*a + b*b;
    if (s > 9) { const t = 3 / Math.sqrt(s); m[i] = t*a*d[i]; m[i+1] = t*b*d[i]; }
  }
  let p = `M${P[0][0].toFixed(1)} ${P[0][1].toFixed(1)}`;
  for (let i = 0; i < n-1; i++) {
    const dx = (P[i+1][0] - P[i][0]) / 3;
    p += `C${(P[i][0]+dx).toFixed(1)} ${(P[i][1]+m[i]*dx).toFixed(1)} ${(P[i+1][0]-dx).toFixed(1)} ${(P[i+1][1]-m[i+1]*dx).toFixed(1)} ${P[i+1][0].toFixed(1)} ${P[i+1][1].toFixed(1)}`;
  }
  return p;
}
/* series: [{name, c, pts:[{t,v,ev}]}] */
function drawChart(fig, o){
  const svg = fig.querySelector('svg'), tip = fig.querySelector('.tip');
  const W = fig.clientWidth, H = fig.clientHeight; if (!W || !H) return;
  const narrow = W < 520, multi = o.series.length > 1;
  const m = {l: narrow ? 64 : 58, r: multi && !narrow ? 200 : narrow ? 16 : 28, t: 22, b: 30};
  const iw = W - m.l - m.r, ih = H - m.t - m.b, id = fig.id;
  const all = o.series.flatMap(s => s.pts);
  let t0 = Math.min(...o.times), t1 = Math.max(...o.times);
  if (t0 === t1) { t0 -= 4*864e5; t1 += 4*864e5; }
  const vals = all.map(p => p.v).concat(o.ref && o.refIn ? [o.ref.v] : []);
  let lo = Math.min(...vals), hi = Math.max(...vals);
  if (o.zero) lo = Math.min(0, lo);
  else { const pad = (hi - lo) * .18 || Math.abs(hi) * .1 || 1; lo -= pad; hi += pad; if (o.floor0) lo = Math.max(0, lo); }
  const Y = niceTicks(lo, hi, H < 240 ? 3 : 4);
  const x = t => m.l + (t - t0) / (t1 - t0) * iw, y = v => m.t + ih - (v - Y.lo) / (Y.hi - Y.lo) * ih;
  const uniq = [...new Set(o.times)].sort((a,b) => a-b);
  const anim = o.animate ? ' class="draw"' : '';
  let defs = '', g = '';
  /* зоны: ниже нормы / зона надбавки */
  const refOn = o.ref && o.ref.v >= Y.lo && o.ref.v <= Y.hi;
  defs += `<pattern id="${id}h" width="8" height="8" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="8" height="8" fill="rgba(229,72,77,.05)"/><line x1="0" y1="0" x2="0" y2="8" stroke="rgba(229,72,77,.3)" stroke-width="2"/></pattern>
    <linearGradient id="${id}z" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="#22b3a6" stop-opacity=".16"/><stop offset="1" stop-color="#22b3a6" stop-opacity=".02"/></linearGradient>`;
  if (refOn && o.zone === 'below') g += `<rect x="${m.l}" y="${y(o.ref.v)}" width="${iw}" height="${m.t + ih - y(o.ref.v)}" class="zbad" style="fill:url(#${id}h)"/>`;
  if (refOn && o.zone === 'above') g += `<rect x="${m.l}" y="${m.t}" width="${iw}" height="${y(o.ref.v) - m.t}" class="zgood" style="fill:url(#${id}z)"/>`;
  g += Y.ts.map(v => `<line x1="${m.l}" x2="${m.l+iw}" y1="${y(v)}" y2="${y(v)}" class="${v === Y.lo ? 'base' : 'grid'}"/>
    <text x="${m.l-10}" y="${y(v)+4}" text-anchor="end" class="ax">${esc(o.fy(v))}</text>`).join('');
  let lastX = 1e9; const xt = [...uniq].reverse().filter(t => { if (lastX - x(t) < 72) return false; lastX = x(t); return true; });
  g += xt.map(t => { const late = x(t) > W - 34; return `<text x="${late ? W - 2 : x(t)}" y="${H-8}" text-anchor="${late ? 'end' : 'middle'}" class="ax">${esc(fmtDay(t))}</text>`; }).join('');
  if (refOn) g += `<line x1="${m.l}" x2="${m.l+iw}" y1="${y(o.ref.v)}" y2="${y(o.ref.v)}" class="refl"/>`;
  const ends = [];
  o.series.forEach((s, si) => {
    if (!s.pts.length) return;
    const P = s.pts.map(p => [x(p.t), y(p.v)]);
    const path = smoothPath(P);
    if (o.area && P.length > 1) {
      defs += `<linearGradient id="${id}g${si}" x1="0" x2="0" y1="0" y2="1"><stop offset="0" style="stop-color:${s.c};stop-opacity:.44"/><stop offset="1" style="stop-color:${s.c};stop-opacity:0"/></linearGradient>`;
      g += `<path d="${path}L${P[P.length-1][0]} ${m.t+ih}L${P[0][0]} ${m.t+ih}Z" fill="url(#${id}g${si})"${o.animate ? ' class="fadein"' : ''}/>`;
    }
    if (P.length > 1) {
      const w = multi ? 2.5 : 3, dc = o.animate ? ' class="draw"' : '';
      g += `<path d="${path}" fill="none" stroke="${s.c}" stroke-opacity=".14" stroke-width="${w+7}" stroke-linecap="round" pathLength="1"${dc}/>`;
      g += `<path d="${path}" fill="none" stroke="${s.c}" stroke-width="${w}" stroke-linecap="round" pathLength="1" style="color:${s.c}" class="ln${o.animate ? ' draw' : ''}"/>`;
      g += `<path d="${path}" fill="none" stroke="rgba(255,255,255,.42)" stroke-width="1" stroke-linecap="round" pathLength="1" transform="translate(0,-1.1)"${dc}/>`;
    }
    const l = s.pts[s.pts.length-1];
    ends.push({y:y(l.v), x:x(l.t), name:s.name, v:l.v, c:s.c});
  });
  for (const s of o.series) for (const p of s.pts) { const st = EV_STYLE[p.ev]; g += markSvg(st.shape, x(p.t), y(p.v), st.c); }
  if (multi && !narrow) {
    ends.sort((a,b) => a.y - b.y);
    for (let i = 1; i < ends.length; i++) if (ends[i].y - ends[i-1].y < 30) ends[i].y = ends[i-1].y + 30;
    const over = ends.length ? ends[ends.length-1].y - (m.t + ih) : 0;
    if (over > 0) ends.forEach(e => e.y -= over);
    g += ends.map(e => `<g class="endl"><rect x="${m.l+iw+12}" y="${e.y-13}" width="182" height="26" rx="3" fill="${e.c}" fill-opacity=".16" stroke="${e.c}" stroke-opacity=".5"/>
      <circle cx="${m.l+iw+24}" cy="${e.y}" r="4" fill="${e.c}"/>
      <text x="${m.l+iw+34}" y="${e.y+4}" class="lbl">${esc(e.name)}</text>
      <text x="${m.l+iw+186}" y="${e.y+4}" text-anchor="end" class="lblv">${esc(o.ft(e.v))}</text></g>`).join('');
  } else if (!multi && ends[0]) {
    const e = ends[0];
    g += `<text x="${Math.min(e.x, m.l+iw)}" y="${e.y-14}" text-anchor="${e.x > m.l + iw - 40 ? 'end' : 'middle'}" class="lblv halo">${esc(o.ft(e.v))}</text>`;
  }
  if (refOn) g += `<text x="${m.l+8}" y="${y(o.ref.v) + (o.zone === 'below' ? 16 : -8)}" class="ax ref">${esc(o.ref.label)}</text>`;
  g += `<line class="cross" x1="0" x2="0" y1="${m.t}" y2="${m.t+ih}" visibility="hidden"/><g class="hov"></g>
    <rect class="hit" x="${m.l-10}" y="0" width="${iw+20}" height="${H}" fill="transparent"/>`;
  svg.classList.add('profilePlotHQ');svg.setAttribute('viewBox', `0 0 ${W} ${H}`); svg.innerHTML = `<defs>${defs}</defs>` + g;
  const cross = svg.querySelector('.cross'), hit = svg.querySelector('.hit'), hov = svg.querySelector('.hov');
  hit.onpointermove = e => {
    const r = svg.getBoundingClientRect(), px = e.clientX - r.left;
    let best = uniq[0]; for (const t of uniq) if (Math.abs(x(t) - px) < Math.abs(x(best) - px)) best = t;
    const pts = all.filter(p => p.t === best), cx = x(best);
    cross.setAttribute('x1', cx); cross.setAttribute('x2', cx); cross.setAttribute('visibility', 'visible');
    hov.innerHTML = pts.map(p => `<circle cx="${cx}" cy="${y(p.v)}" r="11" fill="${EV_STYLE[p.ev].c}" opacity=".18"/>${markSvg(EV_STYLE[p.ev].shape, cx, y(p.v), EV_STYLE[p.ev].c).replace('r="4.8"','r="6"')}`).join('');
    tip.innerHTML = `<b>${esc(fmtDate(new Date(best).toLocaleDateString('sv')))}</b>` + pts.map(p => `<div><i style="background:${EV_STYLE[p.ev].c}"></i>${esc(evName(p.ev))}<span>${esc(o.ft(p.v))}</span></div>`).join('');
    tip.hidden = false;
    const tw = tip.offsetWidth; tip.style.left = Math.max(4, Math.min(W - tw - 4, cx + (cx + tw + 20 > W ? -tw - 16 : 16))) + 'px';
    tip.style.top = Math.max(0, Math.min(...pts.map(p => y(p.v))) - tip.offsetHeight / 2) + 'px';
  };
  hit.onpointerleave = () => { cross.setAttribute('visibility','hidden'); hov.innerHTML = ''; tip.hidden = true; };
}
function drawCard(){
  if (!card || !$('#pcard').open) return;
  const h=card.filtered||card.h;if(!h.length)return;const times=h.map(r=>r.t), animate=card.anim; card.anim=false;
  drawChart($('#dPoints'),{times,animate,area:true,series:[{c:'#f07668',pts:h.map(r=>({t:r.t,v:r.points,ev:r.event}))}],fy:fmtShort,ft:fmtShort,floor0:true});
  drawChart($('#cPow'), {times, animate, area:true, series:[{c:'#e6b575', pts:h.map(r=>({t:r.t,v:r.power,ev:r.event}))}], fy:fmtShort, ft:fmtPow, floor0:true});
  const en=I18.lang==='en';
  for(const ev of ['island','archipelago','teams','pompeii']){
    const rows=h.filter(r=>r.event===ev), last=rows[rows.length-1];
    for(const kind of ['Kpd','Dea']){
      const fig=$('#c'+kind+'-'+ev), panel=fig.parentElement, empty=panel.querySelector('.event-chart-empty');
      panel.hidden=!rows.length;
      panel.querySelector('[data-event-name]').textContent=evName(ev);
      fig.hidden=!rows.length; empty.hidden=!!rows.length;
      empty.textContent=en?'No event results yet':'Пока нет результатов';
      const val=$('#v'+kind+'-'+ev); val.textContent=rows.length?(kind==='Kpd'?fmtKpd(rows.reduce((a,r)=>a+r.kpd,0)/rows.length):fmtShort(rows.reduce((a,r)=>a+r.deaths,0))):'—';
      if(!rows.length){fig.querySelector('svg').innerHTML='';fig.querySelector('.tip').hidden=true;continue;}
      const k=kind==='Kpd', ref=k?(last.min!=null?{v:last.min,label:(en?'Target ':'Норма ')+fmtKpd(last.min)}:null):{v:DEATH_STEP,label:en?'Bonus threshold':'Порог надбавки'};
      drawChart(fig,{times:rows.map(r=>r.t),animate,area:true,series:[{c:k?'#66d4bc':'#ff676b',pts:rows.map(r=>({t:r.t,v:k?r.kpd:r.deaths,ev:r.event}))}],fy:k?fmtKpd:fmtShort,ft:k?fmtKpd:fmtShort,zero:!k,floor0:k,ref,refIn:k||Math.max(...rows.map(r=>r.deaths))>=DEATH_STEP*.6,zone:k?'below':null});
    }
  }
}
const cardRO = new ResizeObserver(() => drawCard());
document.querySelectorAll('#pcard .fig').forEach(el=>cardRO.observe(el));
function renderRatingProfile(nick){
  const raw=cards.get(cardId(nick)), c=raw ? cleanCard(raw):null;
  const en=I18.lang==='en', t=(ru,eng)=>en?eng:ru;
  const count=c?.squads.length||0, total=c?.squads.reduce((a,b)=>a+b,0)||0;
  const prime=primeOf(c)||t('не указан','not set');
  const birthday=cleanBirthday(c?.birthday)||t('не указан','not set');
  const status=activePlayer(nick)?t('Активен','Active'):t('Неактивен','Inactive');
  const participation=count?String(count):c?.out?t('Вне команд','Not in teams'):t('Не определился','Undecided');
  const portrait=name=>{const h=heroOf(name);return h?`<button type="button" class="hchip" data-hero="${esc(h.n)}" title="${esc(h.n)}"><img src="${heroSrc(h,true)}" alt="${esc(h.n)}" loading="lazy"><span>${esc(h.n)}</span></button>`:`<div class="rp-empty">${esc(name)}</div>`};
  const fact=(label,value)=>`<span>${label}<b>${value}</b></span>`;
  $('#pcProfile').innerHTML=`${awakeBlock(c,false,nick)}<div class="artLine squadLine"><span class="profileScenery" aria-hidden="true"></span><strong>${badgeHQ('squad')}${t('Боевые отряды','Combat squads')}</strong></div><div class="profile-facts">${fact(t('Статус','Status'),esc(status))}${fact(t('Отряды','Squads'),esc(participation))}${fact(t('День рождения','Birthday'),esc(birthday))}${fact(t('Прайм-тайм','Prime time'),prime)}</div>${roleView(c,portrait)}${count?`<div class="rp-squads">${c.squads.map((v,i)=>`<article class="rp-squad"><div class="rp-squad-head"><strong>${t('Отряд','Squad')} ${String(i+1).padStart(2,'0')}</strong><b class="rp-power"><small>${t('Мощь','Power')}</small>${v?fullPow(v):'—'}</b></div><div class="rp-heroes">${Array.from({length:2},(_,j)=>c.heroes[i]?.[j]?portrait(c.heroes[i][j]):`<div class="rp-empty">${t('Герой не выбран','Hero not selected')}</div>`).join('')}</div>${beastInfo(c,i)}</article>`).join('')}</div><div class="rp-total"><span>${t('Общая мощь отрядов','Total squad power')}</span><b>${total?fullPow(total):'—'}</b></div>`:`<p class="note">${esc(participation)}</p>`}`;
}

function openCard(nick,dateOverride){
 if(!admin&&!activePlayer(nick))return;
 dShow(nick,history(nick).filter(r=>dEvents.includes(r.event)),dateOverride)
}
document.addEventListener('click', e => { const b = e.target.closest('[data-nick]'); if (b) openCard(b.dataset.nick,b.dataset.resultDate); });
$('#pcClose').onclick = () => closeDlg($('#pcard'));
/* Закрытие свайпом только с шапки: прокрутка содержимого никогда не закрывает карточку. */
(() => {
  const d = $('#pcard'), shell = $('#pcScrollShell'), grip = d.querySelector('.pc-swipe-grip');
  const mq = matchMedia('(max-width:640px), (pointer:coarse)'), reduced = matchMedia('(prefers-reduced-motion: reduce)');
  let start = null;
  const reset = () => {start=null;d.classList.remove('pc-dragging');d.style.removeProperty('--pc-drag');d.style.removeProperty('--pc-exit');};
  grip.addEventListener('touchstart', e => {
    if(d.classList.contains('closing'))return;
    reset();
    if(!mq.matches||!d.open||shell.scrollTop>1||e.touches.length!==1)return;
    const t=e.touches[0];start={id:t.identifier,x:t.clientX,y:t.clientY};
  }, {passive:true});
  grip.addEventListener('touchmove', e => {
    if(!start)return;
    if(e.touches.length!==1){reset();return;}
    const t=e.touches[0],dx=t.clientX-start.x,dy=t.clientY-start.y;
    if(t.identifier!==start.id||dy < -12||(Math.abs(dx)>24&&Math.abs(dx)>Math.abs(dy))){reset();return;}
    if(!reduced.matches&&dy>6){d.classList.add('pc-gesture-ready','pc-dragging');d.style.setProperty('--pc-drag',Math.max(0,dy)+'px');}
    else if(d.classList.contains('pc-dragging'))d.style.setProperty('--pc-drag',Math.max(0,dy)+'px');
  }, {passive:true});
  grip.addEventListener('touchend', e => {
    if(!start)return;
    const t=Array.from(e.changedTouches).find(t=>t.identifier===start.id),dy=t?t.clientY-start.y:0,dx=t?t.clientX-start.x:0;
    start=null;
    if(d.open&&mq.matches&&shell.scrollTop<=1&&dy>=120&&dy>Math.abs(dx)*1.5){
      const drag=Math.max(0,parseFloat(d.style.getPropertyValue('--pc-drag'))||0);
      d.style.setProperty('--pc-exit',Math.ceil(innerHeight-d.getBoundingClientRect().top+drag+24)+'px');
      d.getBoundingClientRect();d.classList.remove('pc-dragging');closeDlg(d);
    }else reset();
  }, {passive:true});
  grip.addEventListener('touchcancel',()=>{if(!d.classList.contains('closing'))reset();},{passive:true});
  d.addEventListener('close',()=>{reset();d.classList.remove('pc-gesture-ready');});
})();

/* ---------- навигация и фильтры ---------- */
function route(){ editing=false;if(location.hash==="#roster"){unit.tab=0;unit.f={};unit.panel="";selectedRank=cQ=$("#cQ").value=""}
  const h = location.hash.slice(1);analytics=h==='analytics';
  st.event = (analytics||h==='voice') ? lastEvent : EVENTS.some(e => e.id === h && evVisible(e.id)) ? h : 'island';
  if (!analytics && h && h!=='voice' && st.event === 'island' && h !== 'island') { try { window.history.replaceState(null, '', '#island'); } catch(e) {} }
  st.date = st.want || (st.date === 'all' ? 'all' : null); st.want = null;
  render();
}
window.addEventListener('hashchange', route);
$('#date').onchange = e => { st.date = e.target.value; if(!curKey())editing=false;render();msg(''); };
$('#q').oninput = e => { st.q = e.target.value; renderTable(rows()); };
$('#types').onclick = e => { const b = e.target.closest('[data-t]'); if (!b) return; st.type = b.dataset.t; renderTypes(); renderTable(rows()); };
$('#th').onclick = e => {
  const b = e.target.closest('[data-k]'); if (!b) return;
  if (st.sort === b.dataset.k) st.dir *= -1; else { st.sort = b.dataset.k; st.dir = -1; }
  renderTable(rows());
};


/* ---------- команды ---------- */
const T_SLOTS = 5, T_SQ_EACH = 5, T_SQ_TOTAL = 7;
let teams = new Map(), tEdit = null, tArm = null;
/* «Сборщик команды»: каждый сборщик собирает свои команды (видны только администраторам, для обсуждения);
   посетителям показываются только «Итоговые команды» */
const BUILDERS = ['КнягиняК', 'BUMER', 'Добрыня', 'T1ratore', 'fATher', 'Raven'], FINAL = 'final';
let tBuilder = FINAL, teamEvent = 'archipelago_2026-12-09', extraTeamEvents = new Set();
const teamEventKey = t => t?.event && t?.date ? keyOf(t.event,t.date) : '';
function teamEventOptions(){
 const m = new Map();
 for(const k of Object.keys(missions))if(/^(island|archipelago)_\d{4}-\d{2}-\d{2}$/.test(k)){const [event,date]=k.split('_');m.set(k,{event,date})}
 for(const b of boards.values()) if(b.event !== 'teams' && !HIDDEN.has(b.event)) m.set(keyOf(b.event,b.date),{event:b.event,date:b.date});
 for(const t of teams.values()) if(teamEventKey(t) && (admin || bOf(t)===FINAL)) m.set(teamEventKey(t),{event:t.event,date:t.date});
 for(const k of extraTeamEvents){const [event,date]=k.split('_');m.set(k,{event,date});}
 return [{key:'',label:'Без привязки к событию'}, ...[...m].sort((a,b)=>b[1].date.localeCompare(a[1].date)||a[0].localeCompare(b[0])).map(([key,b])=>({key,label:(EVENTS.find(e=>e.id===b.event)?.name||b.event)+' · '+b.date.split('-').reverse().join('.')}))];
}
function teamEventSelect(k){return teamEventOptions().map(o=>`<option value="${esc(o.key)}" ${o.key===k?'selected':''}>${esc(o.label)}</option>`).join('');}
function teamPoints(nicks,k){const board=boards.get(k), unique=[...new Set(nicks.filter(Boolean).map(n=>n.trim().toLowerCase()))];const p=new Map((board?.players||[]).filter(p=>p.points!=null&&Number.isFinite(Number(p.points))).map(p=>[String(p.nick).trim().toLowerCase(),Number(p.points)]));let sum=0,known=0;for(const n of unique)if(p.has(n)){sum+=p.get(n);known++;}return {sum,known,all:unique.length};}
function teamPointsChip(nicks,k){const p=teamPoints(nicks,k);return `<span class="tsq team-points"><span>Общие очки</span> <b>${p.known?fullPow(p.sum):'—'}</b><small>${!k?'Событие не выбрано':p.known===p.all&&p.all?'Все участники':`В рейтинге: ${p.known} из ${p.all}`}</small></span>`;}

try { const sb = sessionStorage.getItem('jus-builder'); if (sb && BUILDERS.includes(sb)) tBuilder = sb; } catch(_) {}
const bOf = t => BUILDERS.includes(t?.builder) ? t.builder : FINAL;
const bLabel = b => b === FINAL ? T('Итоговые команды') : b;
const sqW = n => `${n} ${plural(n, ['отряд','отряда','отрядов'])}`;
function cleanTeam(t){
  const seen = new Set();
  const members = (Array.isArray(t.members) ? t.members : []).map(m => ({nick:String(m?.nick || '').trim(), squads:Math.min(T_SQ_EACH, Math.max(1, Math.round(Number(m?.squads)) || 1))}))
    .filter(m => { const k = m.nick.toLowerCase(); if (!m.nick || seen.has(k)) return false; seen.add(k); return true; }).slice(0, T_SLOTS);
  return {id:t.id, name:String(t.name || '').trim().slice(0, 40) || 'Команда', order:Number(t.order) || 0, builder:bOf(t), event:t.event||'', date:t.date||'', members, updated:t.updated || 0};
}
// Sort by the assigned team number, not by creation time.
function teamNumber(t){
  const match = String(t.name || '').trim().match(/^(?:Команда|Team)\s*(?:[№#]\s*)?(\d+)$/iu);
  return match ? Number(match[1]) : Infinity;
}
function compareTeams(a,b){
  const x = teamNumber(a), y = teamNumber(b);
  if (x !== y) return x < y ? -1 : 1;
  return String(a.name).localeCompare(String(b.name), 'ru', {numeric:true, sensitivity:'base'}) || a.order - b.order || String(a.id).localeCompare(String(b.id));
}
const teamList = (scope = 'all', eventKey = teamEvent) => [...teams.values()].map(cleanTeam).filter(t => (scope === 'all' || t.builder === scope) && (scope === 'all' || teamEventKey(t) === eventKey)).sort(compareTeams);
const teamSq = t => t.members.reduce((x, m) => x + m.squads, 0);
function ratingNicks(){      // ники из рейтинга: последний известный уровень войск
  const m = new Map();
  for (const b of boards.values()) {
    if (!b || b.event === 'teams' || HIDDEN.has(b.event)) continue;
    const t = parseD(b.date).getTime();
    for (const p of (Array.isArray(b.players) ? b.players : [])) {
      const n = String(p?.nick || '').trim(); if (!n) continue;
      const k = n.toLowerCase(), o = m.get(k), cp = cleanPlayer(p);
      const e = !o || t >= o.t ? {nick:n, tier:cp.tier, t, troops:o?.troops || '', tt:o?.tt ?? -1} : o;
      if (cp.troops && (!e.troops || t >= e.tt)) { e.troops = cp.troops; e.tt = t; }
      m.set(k, e);
    }
  }
  return [...m.values()].sort((a,b) => a.nick.localeCompare(b.nick, 'ru', {sensitivity:'base'}));
}
const troopChip = (tr, cls = '') => TROOPS[tr] ? `<span class="troop sm ${cls}" title="Вид войск: ${TROOPS[tr]}"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${TROOP_IC[tr]}</svg><span class="tn">${TROOPS[tr]}</span></span>` : '';
const ratingTroop = nick => ratingNicks().find(n => n.nick.toLowerCase() === nick.trim().toLowerCase())?.troops || '';
const cardTroop = nick => { const c = cards.get(cardId(nick)); return c ? cleanCard(c).troops : ''; };
const troopFor = nick => cardTroop(nick) || ratingTroop(nick);   // в карточке выбрано → оно, иначе из рейтинга
const troopMap = () => new Map(playerNicks().map(n => [n.nick.toLowerCase(), cardTroop(n.nick) || n.troops || '']));
function playerNicks(){      // игроки из рейтинга + добавленные вручную (только карточка)
  const r = ratingNicks(), have = new Set(r.map(n => n.nick.toLowerCase())), extra = [];
  for (const c of cards.values()) { const n = String(c?.nick || '').trim(), k = n.toLowerCase(); if (n && !have.has(k)) { have.add(k); extra.push({nick:n, tier:'', t:0, off:true}); } }
  return r.concat(extra).filter(n => admin || activePlayer(n.nick)).sort((a,b) => a.nick.localeCompare(b.nick, 'ru', {sensitivity:'base'}));
}
function takenNicks(exceptId, scope, eventKey = teamEvent){   // ник (в нижнем регистре) → название команды, где он уже состоит
  const m = new Map();
  for (const t of teamList(scope || 'all', eventKey)) if (t.id !== exceptId) for (const x of t.members) m.set(x.nick.toLowerCase(), t.name);
  return m;
}
// «3 отряда · 298 000 000+» — что игрок указал в карточке
function playerMeta(nick){
  const c = cardOfNick(nick); if (c && c.out) return '';
  const tp = TROOPS[troopFor(nick)] || '';   // тип войск: из карточки, иначе из рейтинга
  if (!c || !c.squads.length) return ['отряды не указаны', tp].filter(Boolean).join(' · ');
  const sum = c.squads.reduce((x, y) => x + y, 0);
  return [sqW(c.squads.length) + (sum ? ' · ' + fullPow(sum).replace(/<[^>]*>/g, '') : ''), tp].filter(Boolean).join(' · ');
}
const cardOfNick = nick => { const r = cards.get(cardId(nick)); return r ? cleanCard(r) : null; };
function primeRanges(c){
  const source=Array.isArray(c?.primeSlots)?c.primeSlots:[{from:c?.primeFrom,to:c?.primeTo}];
  const hour=s=>/^([01]?\d|2[0-3]):[0-5]\d$/.test(s)?String(s).padStart(5,'0').slice(0,2)+':00':'';
  return source.map(r=>({from:hour(r?.from),to:hour(r?.to)})).filter(r=>r.from&&r.to);
}
function primeMask(r){
  const a=parseInt(r.from,10),b=parseInt(r.to,10);
  let mask=0;
  for(let h=a;h<(b<a?b+24:b);h++) mask|=1<<(h%24);
  return mask;
}
function primeOf(c){
  const slots=primeRanges(c);
  if(!slots.length)return '';
  return slots.map(r=>`<span class="primeSlot">${r.from}–${r.to} <small class="utc">UTC</small></span>`).join('');
}
function primeEditor(slots){
  const en=I18.lang==='en';
  const field=(r,i,key,title)=>`<label>${title}<select aria-label="${title} · ${i+1} UTC" data-window="${i}" data-endpoint="${key}">${HOURS.map(h=>`<option value="${h.v}"${r[key]===h.v?' selected':''}>${h.v||'—'}</option>`).join('')}</select></label>`;
  return `<div class="primeEditor" data-no-translate="true">
    ${slots.map((r,i)=>`<div class="playWindow">
      ${field(r,i,'from',en?'From':'С')}${field(r,i,'to',en?'To':'До')}
      <button type="button" class="dropWindow" data-drop-window="${i}" aria-label="${en?'Remove interval':'Удалить интервал'} ${i+1}">×</button>
    </div>`).join('')}
    <button class="addWindow" type="button" data-add-window>＋ ${en?'Add interval':'Добавить интервал'}</button>
    <small>${en?'UTC · Overnight intervals are supported, e.g. 22:00–02:00.':'Время в UTC. Можно указать ночной интервал, например 22:00–02:00.'}</small>
  </div>`;
}
$('#cEdit').addEventListener('change',ev=>{
  const el=ev.target.closest('select[data-window]');
  if(el&&cEdit)cEdit.primeSlots[+el.dataset.window][el.dataset.endpoint]=el.value;
});
$('#cEdit').addEventListener('click',ev=>{
  const btn=ev.target.closest('[data-add-window],[data-drop-window]');
  if(!btn||!cEdit)return;
  const slots=cEdit.primeSlots, adding=btn.hasAttribute('data-add-window');
  if(adding)slots.push({from:'',to:''});
  else slots.splice(+btn.dataset.dropWindow,1);
  if(!slots.length)slots.push({from:'',to:''});
  btn.closest('.primeEditor').outerHTML=primeEditor(slots);
  const target=adding?$('#cEdit .playWindow:last-of-type select'):$('#cEdit .addWindow');
  target?.focus({preventScroll:true});
  target?.scrollIntoView({block:'nearest'});
});
function teamRankChip(nick){
  return activePlayer(nick) ? rankChip(nick) : '<span class="rank-inactive">Неактивен</span>';
}
function memberDetail(nick, from, count, withPrime, inEditor=false){
  const c = cardOfNick(nick); let h = inEditor ? teamRankChip(nick) : '';
  if (withPrime) { const p = primeOf(c); h += `<div class="mprime${p ? '' : ' none'}">${CLOCK}<span>Прайм-тайм</span><b>${p || 'не указан'}</b></div>`; }
  for (let k = from; k < from + count; k++) {
    const v = c && c.squads[k], hs = c && c.heroes[k] || [];
    h += `<div class="msq" data-unit="${activePlayer(nick)?rankOf(nick):'idle'}"><span class="n" aria-hidden="true">${k+1}</span><span class="lbl">Отряд ${k+1}</span><span class="v">${v ? fullPow(v) : '—'}</span>${hs.length ? `<span class="hs">${hs.map(heroChip).join('')}</span>` : ''}</div>`;
  }
  return h ? `<div class="mdet">${h}</div>` : '';
}
// общая мощь отрядов, которые стоят в команде (по карточкам игроков)
function rowsPower(rows){
  const seen = new Map(); let sum = 0, known = 0, all = 0;
  for (const n of rows) { if (!n) continue; const k = n.toLowerCase(), i = seen.get(k) || 0; seen.set(k, i + 1);
    const c = cardOfNick(n), v = c && c.squads[i]; all++; if (v) { sum += v; known++; } }
  return {sum, known, all};
}
const teamPowerChip = p => `<span class="tsq tpow" title="${p.known < p.all ? `Мощь указана у ${p.known} из ${p.all} отрядов` : 'Сумма мощи всех отрядов команды'}">Мощь <b>${p.sum ? fullPow(p.sum) : '—'}</b></span>`;
function teamCard(t, info){

  const sq = teamSq(t), full = sq >= T_SQ_TOTAL, tmap = troopMap();
  const lis = [];
  for (let i = 0; i < T_SLOTS; i++) {
    const m = t.members[i];
    if (!m) { if (full) continue; lis.push(`<li class="free"><span class="n">${i+1}</span><span>свободное место</span></li>`); continue; }
    lis.push(`<li><span class="n">${i+1}</span><span class="mwho">${pnHtml(m.nick, 'pn')}${teamRankChip(m.nick)}${troopChip(tmap.get(m.nick.toLowerCase()), 'xs')}</span><span class="sq" title="${sqW(m.squads)}"><span class="pips">${'<i></i>'.repeat(m.squads)}</span><b>${m.squads}</b></span>${memberDetail(m.nick, 0, m.squads, true)}</li>`);
  }
  const miss = T_SLOTS - t.members.length;
  return `<article class="tm${full ? ' full' : ''}" data-id="${esc(t.id)}"><div class="tmh"><h3>${ico2("team")}${esc(t.name)}</h3><span class="tsq">Отрядов <b>${sq}</b>/${T_SQ_TOTAL}</span></div>
    <div class="fillHQ" aria-hidden="true" style="--pct:${Math.min(100,sq/T_SQ_TOTAL*100)}%"></div><div class="tpowrow">${teamPowerChip(rowsPower(t.members.flatMap(m => Array(m.squads).fill(m.nick))))}${teamPointsChip(t.members.map(m=>m.nick),teamEventKey(t))}</div>
    <ol class="tmem">${lis.join('')}</ol>
    ${admin || (miss && !full) ? `<div class="tmf">${miss && !full ? `<p class="note">Можно добавить ещё ${sqW(T_SQ_TOTAL - sq)}</p>` : ''}${admin ? `<button class="btn ghost" type="button" data-ta="edit">Править</button><button class="btn ghost danger" type="button" data-ta="del">Удалить</button>` : ''}</div>` : ''}</article>`;
}
function teamRowsInfo(rows){     // сколько раз выбран каждый ник и сколько разных игроков
  const c = new Map();
  for (const n of rows) if (n) c.set(n.toLowerCase(), (c.get(n.toLowerCase()) || 0) + 1);
  return c;
}
/* ---------- свой выпадающий список (логотип + ник) ---------- */
function ddAv(nick, cls){
  const a = avatarOf(nick);
  return a ? `<img class="${cls}" src="${a}" alt="">` : `<span class="${cls} ph">${esc([...String(nick).trim()][0]?.toUpperCase() || '?')}</span>`;
}
function ddHtml(key, cur, ph, opts, o = {}){
  const sel = opts.find(x => x.v === cur && x.v !== '');
  const one = (x, cls) => `${x.nick ? ddAv(x.nick, 'dd-av') : ''}${x.meta ? `<span class="dd-tw"><span class="dd-t">${esc(x.label)}</span><span class="dd-m">${esc(x.meta)}</span></span>` : `<span class="dd-t">${esc(x.label)}</span>`}${cls === 'opt' && x.sub ? `<small>${esc(x.sub)}</small>` : ''}`;
  return `<div class="dd${o.big ? ' big' : ''}" data-dd="${esc(key)}"><button class="dd-btn" type="button" aria-haspopup="listbox" aria-expanded="false"${key==='t:0'?' aria-describedby="captainLabel"':''}>${sel ? one(sel, 'btn') : `<span class="dd-t ph">${esc(ph)}</span>`}<i class="dd-ch" aria-hidden="true"></i></button>
    <div class="dd-pop${o.big ? ' big' : ''}" role="listbox" hidden>${o.search ? key==='t:0' ? `<input class="dd-q" type="search" placeholder="${L2('Найти капитана…','Find captain…')}" autocomplete="off" aria-label="${L2('Выбор капитана','Select captain')}">` : '<input class="dd-q" type="search" placeholder="Найти игрока…" autocomplete="off" aria-label="Поиск игрока">' : ''}<div class="dd-list">${opts.map(x => `<button class="dd-opt${x.v === cur ? ' on' : ''}${x.v === '' ? ' none' : ''}" type="button" role="option" aria-selected="${x.v === cur}" data-v="${esc(x.v)}" data-s="${esc((x.label || '').toLowerCase())}"${x.disabled ? ' disabled' : ''}>${one(x, 'opt')}</button>`).join('')}</div></div></div>`;
}
let ddOpen = null, ddPop = null;
// пока список открыт, страница под ним не прокручивается (колесо, тачпад, касание)
function ddLock(on){
  const h = document.documentElement;
  if (on) { const w = innerWidth - h.clientWidth; if (w > 0) h.style.setProperty('--sbw', w + 'px'); h.classList.add('ddlock'); }
  else { h.classList.remove('ddlock'); h.style.removeProperty('--sbw'); }
}
const ddBlock = e => { if (ddOpen && !(e.target.closest && e.target.closest('.dd-list'))) e.preventDefault(); };
addEventListener('wheel', ddBlock, {passive:false, capture:true});
addEventListener('touchmove', ddBlock, {passive:false, capture:true});
addEventListener('keydown', e => { if (ddOpen && [' ', 'PageDown', 'PageUp', 'Home', 'End'].includes(e.key) && !e.target.matches?.('.dd-q, .dd-opt')) e.preventDefault(); }, true);
function ddClose(){
  if (!ddOpen) return;
  ddLock(false);
  if (ddPop) { ddPop.hidden = true; ddOpen.appendChild(ddPop); }
  ddOpen.querySelector('.dd-btn')?.setAttribute('aria-expanded', 'false'); ddOpen.classList.remove('open', 'up'); ddOpen = null; ddPop = null;
}
function ddShow(dd){
  ddClose(); const btn = dd.querySelector('.dd-btn'), pop = dd.querySelector('.dd-pop'), r = btn.getBoundingClientRect();
  (dd.closest('dialog[open]') || document.body).appendChild(pop); pop._dd = dd; ddPop = pop;
  pop.hidden = false; pop.style.width = r.width + 'px'; pop.style.left = r.left + 'px';
  const below = innerHeight - r.bottom - 12, above = r.top - 12, up = below < 230 && above > below;
  const lst = pop.querySelector('.dd-list'), q = pop.querySelector('.dd-q'), room = Math.max(160, up ? above : below) - (q ? 56 : 0);
  lst.style.maxHeight = Math.min(340, room) + 'px';
  if (up) { pop.style.top = 'auto'; pop.style.bottom = (innerHeight - r.top + 6) + 'px'; } else { pop.style.bottom = 'auto'; pop.style.top = (r.bottom + 6) + 'px'; }
  if (!dd.closest('dialog[open]')) ddLock(true); ddT = Date.now(); dd.classList.add('open'); pop.classList.toggle('up', up); btn.setAttribute('aria-expanded', 'true'); ddOpen = dd;
  if (q) { q.value = ''; pop.querySelectorAll('.dd-opt').forEach(o => o.hidden = false); if (!matchMedia('(pointer: coarse)').matches) q.focus({preventScroll:true}); }
  { const on = pop.querySelector('.dd-opt.on'); if (on) lst.scrollTop = Math.max(0, on.offsetTop - lst.clientHeight / 2); }
}
function ddPick(key, v){
  if (key.startsWith('t:')) {
    if (!tEdit) return;
    const i = +key.slice(2), had = v && tEdit.rows.some(x => x.toLowerCase() === v.toLowerCase());
    tEdit.rows[i] = v;
    if (v && !had) {   // новый игрок в команде — подтягиваем столько отрядов, сколько указано в его карточке
      const c = cardOfNick(v), want = Math.min(T_SQ_EACH, Math.max(1, c ? c.squads.length : 1));
      let put = 1;
      for (let j = 1; j < tEdit.rows.length && put < want; j++) if (j !== i && !tEdit.rows[j]) { tEdit.rows[j] = v; put++; }
      if (put < want) toast(`В команде не хватило места: добавлено ${sqW(put)} из ${want} по карточке`, true);
    }
    renderTeamEdit();
  } else if (key === 'tb') {
    if (!BUILDERS.includes(v) && v !== FINAL) return;
    tBuilder = v; tEdit = null; try { sessionStorage.setItem('jus-builder', v); } catch(_) {}
    renderTeams();
  } else if (key === 'tn') {
    if (!tEdit) return;
    tEdit.name = v; renderTeamEdit();
  } else if (key === 'tr') {
    if (!cEdit) return;
    readCardEdit(); cEdit.troops = troopOf(v); renderCardEdit();

  }
}
document.addEventListener('click', e => {
  const btn = e.target.closest('.dd-btn');
  if (btn) { const dd = btn.closest('.dd'); if (dd === ddOpen) ddClose(); else ddShow(dd); return; }
  const opt = e.target.closest('.dd-opt');
  if (opt) { if (opt.disabled) return; const dd = opt.closest('.dd-pop')._dd, key = dd.dataset.dd; ddClose(); ddPick(key, opt.dataset.v); return; }
  if (ddOpen && !e.target.closest('.dd-pop')) ddClose();
}, true);
document.addEventListener('input', e => {
  if (!e.target.matches('.dd-q')) return;
  const t = e.target.value.trim().toLowerCase();
  e.target.closest('.dd-pop').querySelectorAll('.dd-opt').forEach(o => o.hidden = !!t && !o.classList.contains('none') && !o.dataset.s.includes(t));
});
document.addEventListener('keydown', e => {
  if (!ddOpen) return;
  if (e.key === 'Escape') { ddOpen.querySelector('.dd-btn').focus(); ddClose(); e.stopPropagation(); return; }
  if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
    const list = [...ddPop.querySelectorAll('.dd-opt')].filter(o => !o.hidden && !o.disabled), i = list.indexOf(document.activeElement);
    e.preventDefault(); (list[e.key === 'ArrowDown' ? Math.min(list.length - 1, i + 1) : Math.max(0, i - 1)] || list[0])?.focus();
  }
}, true);
let ddW = innerWidth;
addEventListener('resize', () => { if (innerWidth !== ddW) { ddW = innerWidth; ddClose(); } });
let ddT = 0;
addEventListener('scroll', e => { if (ddOpen && Date.now() - ddT > 350 && !document.activeElement?.matches?.('.dd-q') && !(e.target.closest && e.target.closest('.dd-pop'))) ddClose(); }, true);

const teamName = k => 'Команда ' + k;
function teamNameOpts(){
  const used = new Map(), grp0 = teamList(tEdit.builder, tEdit.eventKey); for (const t of grp0) if (t.id !== tEdit.id) used.set(String(t.name || '').trim().toLowerCase(), t.name);
  const n = Math.max(10, grp0.length + 2), opts = [];
  for (let k = 1; k <= n; k++) { const nm = teamName(k), u = used.has(nm.toLowerCase()); opts.push({v:nm, label:nm, sub:u ? 'уже создана' : '', disabled:u}); }
  const cur = String(tEdit.name || '').trim();
  if (cur && !opts.some(o => o.v.toLowerCase() === cur.toLowerCase())) opts.unshift({v:cur, label:cur, sub:'прежнее название'});
  return opts;
}
function freeTeamName(b = FINAL){ const used = new Set(teamList(b).map(t => String(t.name || '').trim().toLowerCase())); let k = 1; while (used.has(teamName(k).toLowerCase())) k++; return teamName(k); }
let teamEditorPosition=null;
function openTeamEditorDialog(){
  const d=$('#teamEditDialog'); if(d.open)return;
  teamEditorPosition={x:window.scrollX,y:window.scrollY,trigger:document.activeElement};
  document.documentElement.classList.add('ted-lock');
  d.showModal(); $('#teamEditScroll').scrollTop=0; $('#tedClose').focus({preventScroll:true});
  d.append($('#toast'));
}
function closeTeamEditorDialog(){
  const d=$('#teamEditDialog'); if(!d.open)return;
  if(ddOpen && d.contains(ddOpen))ddClose();
  const pos=teamEditorPosition;teamEditorPosition=null;
  document.body.append($('#toast'));d.close();document.documentElement.classList.remove('ted-lock');
  if(pos){const restore=()=>window.scrollTo({left:pos.x,top:pos.y,behavior:'instant'});restore();requestAnimationFrame(()=>{restore();requestAnimationFrame(restore)});if(pos.trigger?.isConnected&&!pos.trigger.hidden)pos.trigger.focus({preventScroll:true});}
}
function cancelTeamEditor(){if($('#tSave')?.disabled)return;tEdit=null;renderTeams();}
$('#tedClose').addEventListener('click',cancelTeamEditor);
$('#teamEditDialog').addEventListener('cancel',e=>{e.preventDefault();if(ddOpen){ddClose();return;}cancelTeamEditor()});
$('#teamEditDialog').addEventListener('click',e=>{if(e.target===e.currentTarget){const r=e.currentTarget.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)cancelTeamEditor()}});
function renderTeamEdit(){
  const box = $('#tEdit');
  if (!admin || !tEdit) { closeTeamEditorDialog(); box.innerHTML = ''; return; }
  const cardTotal = n => { const c = cardOfNick(n); return c && !c.out ? c.squads.reduce((x, y) => x + y, 0) : 0; };
  // сначала игроки с указанной мощью (от большей к меньшей), затем без мощи, в конце — не участвующие в командах
  const gOf = n => { const c = cardOfNick(n); return c && c.out ? 2 : cardTotal(n) > 0 ? 0 : 1; };
  const nicks = playerNicks().filter(p=>activePlayer(p.nick)).sort((a, b) => gOf(a.nick) - gOf(b.nick) || cardTotal(b.nick) - cardTotal(a.nick) || a.nick.localeCompare(b.nick, 'ru'));
  const taken = takenNicks(tEdit.id, tEdit.builder, tEdit.eventKey), rows = tEdit.rows, cnt = teamRowsInfo(rows);
  const real = rows.filter(Boolean).length, players = cnt.size;
  const list = rows.map((cur, i) => {
    const me = cur.toLowerCase();
    const opts = nicks.map(n => {
      const k = n.nick.toLowerCase(), other = taken.get(k), c = cnt.get(k) || 0;
      // что станет, если в этой строке выбрать этот ник
      const dist = players - (me && cnt.get(me) === 1 ? 1 : 0) + (c === 0 || k === me ? (k === me ? 0 : 1) : 0);
      const tooMany = k !== me && (c >= T_SQ_EACH || (c === 0 && dist > T_SLOTS));
      const sub = other ? `в «${other}»` : c && k !== me ? 'уже в этой команде' : k === me && c > 1 ? sqW(c) : '';
      const oc = cards.get(cardId(n.nick)), inactive = !activePlayer(n.nick), off = (inactive || !!(oc && cleanCard(oc).out)) && k !== me;
      return {v:n.nick, label:n.nick, nick:n.nick, meta:playerMeta(n.nick), sub:inactive ? 'Неактивен' : off ? 'не участвует в командах' : sub, disabled:!!(other || tooMany || off || (c && k !== me))};
    });
    if (cur && !nicks.some(n => n.nick.toLowerCase() === me)) opts.push({v:cur, label:cur, nick:cur, meta:playerMeta(cur), sub:'нет в рейтинге'});
    opts.unshift({v:'', label:'— никого —'});
    const kth = cur ? rows.slice(0, i).filter(x => x.toLowerCase() === me).length : 0;
    return `<div class="trow${i===0?' captainRow':''}">${i===0?`<strong class="captainTag" id="captainLabel"><svg width="20" height="18" viewBox="0 0 24 20" fill="currentColor" aria-hidden="true"><path d="M1 4l6 5 5-8 5 8 6-5-3 11H4zM4 17h16v2H4z"/></svg>${L2('Капитан команды','Team captain')}</strong>`:''}<span class="n">${i+1}</span>${ddHtml('t:' + i, cur, i===0?L2("Выберите капитана","Choose captain"):`— отряд ${i+1}: выберите игрока —`, opts, {search:true, big:true})}${cur ? memberDetail(cur, kth, 1, kth === 0, true) : ''}</div>`;
  }).join('');
  const en=I18.lang==='en';
  $('#teamEditTitle').textContent=tEdit.id?(en?'Edit team':'Изменить команду'):(en?'Create a team':'Создать команду');
  box.innerHTML = `<section class="admin tedit">
    <div class="ted-panel"><span class="ted-builder">${tEdit.id ? 'Редактирование' : 'Новая команда'} · ${esc(bLabel(tEdit.builder))}</span><h3 class="ted-section-title">${en?'Team settings':'Параметры команды'}</h3><div class="ted-meta"><div class="cnt tnrow"><span class="cntl">Команда</span>${ddHtml('tn', tEdit.name, 'Выберите команду', teamNameOpts())}</div>
    <label class="date team-event-edit">Событие команды<select id="teamEditEvent">${teamEventSelect(tEdit.eventKey)}</select></label></div></div>
    <div class="ted-panel"><h3 class="ted-section-title">${en?'Team roster':'Состав команды'}</h3><div class="ted-roster">${list}</div><p class="ted-note" id="teamCtx">Каждая строка — один отряд. Чтобы у игрока было несколько отрядов, выберите его ник в нескольких строках.</p></div>
    <div class="ted-panel"><h3 class="ted-section-title">${en?'Team totals':'Итоги команды'}</h3><div class="tsum">${teamPowerChip(rowsPower(rows))}${teamPointsChip(rows,tEdit.eventKey)}<span class="tsq">Отрядов <b>${real}</b>/${T_SQ_TOTAL}</span><span class="tsq">Игроков <b>${players}</b>/${T_SLOTS}</span><p class="note">Не больше ${T_SQ_EACH} отрядов у одного игрока.</p></div></div>
    <div class="ted-panel ted-actions"><button class="btn" id="tSave" type="button">Сохранить команду</button><button class="btn ghost" id="tCancel" type="button">Отмена</button></div></section>`;
}
function renderTeams(){
  const on = st.event === 'teams' || st.event === 'roster';
  document.body.classList.toggle('teamsMode', on);
  $('#teams').hidden = !on;
  if (!admin) { tEdit = null; if(!playerSession)cEdit = null; }
  if (!on) return;
  tView = st.event === 'roster' ? 'cards' : 'teams';
  $('#tTeamsPane').hidden = tView !== 'teams'; $('#tCardsPane').hidden = tView !== 'cards';
  if (tView === 'cards') { renderCards(); return; }
  if (!admin) tBuilder = FINAL;
  const es=$('#teamEvent'); es.innerHTML=teamEventSelect(teamEvent); es.disabled=!!tEdit;
  $('#teamEventAdd').hidden=!admin||!!tEdit;
  const et=$('#teamEventType'); if(!et.options.length) et.innerHTML=EVENTS.filter(e=>e.id!=='teams'&&e.id!=='roster'&&!HIDDEN.has(e.id)).map(e=>`<option value="${e.id}">${esc(e.name)}</option>`).join('');
  $('#teamEventNote').textContent=teamEvent?(boards.has(teamEvent)?'Очки суммируются по рейтингу этой даты.':'Рейтинг ещё не опубликован. Очки появятся после добавления результатов.'):'Существующие составы без указанной даты. В админке можно назначить событие при редактировании.';
  $('#tNew').hidden = !admin || !!tEdit; renderActs();
  const bx = $('#tBuilder');
  if (admin) {
    const opts = [FINAL, ...BUILDERS].map(b => { const n = teamList(b).length; return {v:b, label:bLabel(b), sub:n ? `${n} ${plural(n, ['команда','команды','команд'])}` : 'пока пусто'}; });
    bx.hidden = false;
    bx.innerHTML = `<div class="cnt tnrow"><span class="cntl">Сборщик команды</span>${ddHtml('tb', tBuilder, 'Выберите сборщика', opts)}</div>
      <p class="note tbnote">${tBuilder === FINAL ? 'Итоговые команды видят все посетители сайта.' : `Команды сборщика «${esc(tBuilder)}» видны только администраторам — это черновики для обсуждения. Посетители их не видят.`}</p>`;
  } else { bx.hidden = true; bx.innerHTML = ''; }
  renderTeamEdit();
  tactics(teamList(admin?tBuilder:FINAL));

}
function openTeamEdit(id){
  const t = id ? cleanTeam(teams.get(id)) : null;
  const rows = [];
  if (t) for (const m of t.members) for (let i = 0; i < m.squads; i++) rows.push(m.nick);
  while (rows.length < T_SQ_TOTAL) rows.push('');
  tEdit = {id: id || null, eventKey:t?teamEventKey(t):teamEvent, name: t ? t.name : freeTeamName(tBuilder), builder: t ? t.builder : tBuilder, rows: rows.slice(0, T_SQ_TOTAL), order: t ? t.order : 0};
  renderTeams();
  openTeamEditorDialog();
}
async function saveTeam(){
  const e = tEdit; if (!e) return;
  if(!e.rows[0]){
    $('#tEdit .captainRow .dd-btn')?.focus();
    toast(L2('Выберите капитана команды в первом отряде','Choose the team captain in the first squad'),true);
    return;
  }
  const order = [], cnt = new Map();
  for (const n of e.rows) if (n) { const k = n.toLowerCase(); if (!cnt.has(k)) order.push(n); cnt.set(k, (cnt.get(k) || 0) + 1); }
  const members = order.map(n => ({nick:n, squads:cnt.get(n.toLowerCase())}));
  if (members.length > T_SLOTS) { toast(`В команде не больше ${T_SLOTS} игроков`, true); return; }
  if (members.some(m => m.squads > T_SQ_EACH)) { toast(`У одного игрока не больше ${T_SQ_EACH} отрядов`, true); return; }
  if (!members.length) { toast('Выберите хотя бы одного игрока', true); return; }
  const available=new Map(opRoster(e.eventKey).map(p=>[oid(p),p]));
  const invalid=members.find(p=>(!available.has(oid(p))||p.squads>available.get(oid(p)).squads)&&!teamList(e.builder,e.eventKey).find(t=>t.id===e.id)?.members.some(q=>oid(q)===oid(p)&&q.squads===p.squads));
  if(invalid)return toast(invalid.nick+' · '+L2('Проверьте участие и число отрядов','Check availability and squad count'),true);
  const taken = takenNicks(e.id, e.builder, e.eventKey), bad = members.find(m => taken.has(m.nick.toLowerCase()));
  if (bad) { toast(`${bad.nick} уже состоит в команде «${taken.get(bad.nick.toLowerCase())}»`, true); return; }
  if (members.reduce((x, m) => x + m.squads, 0) > T_SQ_TOTAL) { toast(`В команде не больше ${T_SQ_TOTAL} отрядов`, true); return; }
  if (!db) { toast('Сохранение сейчас недоступно: нет подключения к хранилищу', true); return; }
  const id = e.id || 't' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5);
  const [event='',date=''] = (e.eventKey||'').split('_');
  const body = {id, event, date, name:(String(e.name || '').trim() || 'Команда').slice(0, 40), order:e.id ? e.order : Date.now(), builder:e.builder || FINAL, members, updated:Date.now()};
  const b = $('#tSave'); b.disabled = true;
  try { await db.collection('teams').doc(id).set(body); teams.set(id, body); teamEvent=e.eventKey; tEdit = null; renderTeams(); toast('Команда сохранена'); }
  catch(err) { b.disabled = false; toast(errText(err), true); }
}
async function deleteTeam(id, btn){
  if (tArm !== id) { tArm = id; btn.textContent = 'Точно удалить?'; setTimeout(() => { if (tArm === id) { tArm = null; if (btn.isConnected) btn.textContent = 'Удалить'; } }, 4000); return; }
  tArm = null; btn.disabled = true;
  try { await db.collection('teams').doc(id).delete(); teams.delete(id); renderTeams(); toast('Команда удалена'); }
  catch(err) { btn.disabled = false; btn.textContent = 'Удалить'; toast(errText(err), true); }
}
$('#tNew').onclick = () => openTeamEdit(null);

/* ---------- «Зафиксировать» и «Удалить все» ---------- */
let bulkArm = null, bulkTimer = 0;
function renderActs(){
  const box = $('#tActs'), note = $('#tActNote');
  const show = admin && !tEdit && st.event === 'teams' && tView === 'teams';
  box.hidden = !show; if (!show) { note.hidden = true; return; }
  const n = teamList(tBuilder).length, draft = tBuilder !== FINAL;
  const fx = $('#tFix'), wp = $('#tWipe');
  fx.hidden = !draft; fx.disabled = !n;
  wp.disabled = !n;
  fx.textContent = bulkArm === 'fix' ? 'Точно зафиксировать?' : 'Зафиксировать команды';
  wp.textContent = bulkArm === 'wipe' ? 'Точно удалить все?' : 'Удалить все команды';
  if (bulkArm === 'fix' && draft) note.textContent = `В «Итоговые команды» попадут команды сборщика «${tBuilder}»: ${n}. Нынешние итоговые команды будут заменены, и их увидят все посетители. Нажмите «Точно зафиксировать?» ещё раз.`;
  else if (bulkArm === 'wipe') note.textContent = `Будут удалены все команды сборщика «${bLabel(tBuilder)}»: ${n}. Нажмите «Точно удалить все?» ещё раз.`;
  note.hidden = !bulkArm;
}
function armBulk(kind){ bulkArm = kind; clearTimeout(bulkTimer); bulkTimer = setTimeout(() => { bulkArm = null; renderActs(); }, 6000); renderActs(); }
async function teamsBulk(delIds, bodies){
  const col = db.collection('teams');
  if (typeof col.bulk === 'function') { await col.bulk(delIds, bodies); return; }
  for (const b of bodies) await dbSet('teams', b.id, b);
  for (const id of delIds) await col.doc(id).delete();
}
$('#tFix').onclick = async () => {
  if (tBuilder === FINAL) return;
  const src = teamList(tBuilder); if (!src.length) return;
  const eligible=new Map(opRoster(teamEvent).map(p=>[oid(p),p.squads]));
  const unavailable=src.flatMap(g=>g.members).filter(p=>!eligible.has(oid(p))||eligible.get(oid(p))<p.squads);
  if(unavailable.length)return toast(L2('Проверьте участие и отряды · ','Check availability and squads · ')+unavailable.map(p=>p.nick).join(', '),true);
  if (bulkArm !== 'fix') { armBulk('fix'); return; }
  if (!db) { toast('Сейчас недоступно: нет подключения к хранилищу', true); return; }
  bulkArm = null; clearTimeout(bulkTimer); const b = $('#tFix'); b.disabled = true; b.textContent = 'Фиксируем…';
  const oldIds = teamList(FINAL).map(t => t.id), now = Date.now();
  const bodies = src.map((t, i) => ({id:'t' + now.toString(36) + i + Math.random().toString(36).slice(2, 5), name:t.name, order:t.order || (now + i), builder:FINAL, event:t.event, date:t.date, members:t.members.map(m => ({nick:m.nick, squads:m.squads})), updated:now}));
  try {
    await teamsBulk(oldIds, bodies);
    for (const id of oldIds) teams.delete(id);
    for (const x of bodies) teams.set(x.id, x);
    tBuilder = FINAL; try { sessionStorage.setItem('jus-builder', FINAL); } catch(_) {}
    renderTeams(); toast(`Зафиксировано команд: ${bodies.length}. Они в «Итоговых командах»`);
  } catch(err) { toast(errText(err), true); }
  b.disabled = false; renderActs();
};
$('#tWipe').onclick = async () => {
  const list = teamList(tBuilder); if (!list.length) return;
  if (bulkArm !== 'wipe') { armBulk('wipe'); return; }
  if (!db) { toast('Сейчас недоступно: нет подключения к хранилищу', true); return; }
  bulkArm = null; clearTimeout(bulkTimer); const b = $('#tWipe'); b.disabled = true; b.textContent = 'Удаляем…';
  const ids = list.map(t => t.id);
  try { await teamsBulk(ids, []); for (const id of ids) teams.delete(id); renderTeams(); toast(`Удалено команд: ${ids.length}`); }
  catch(err) { toast(errText(err), true); }
  b.disabled = false; renderActs();
};
$('#teams').addEventListener('click', e => {
  const a = e.target.closest('[data-ta]');
  if (a) { const id = a.closest('.tm')?.dataset.id; if (a.dataset.ta === 'edit') openTeamEdit(id); else deleteTeam(id, a); return; }
  if (e.target.closest('#tSave')) saveTeam();
  else if (e.target.closest('#tCancel')) cancelTeamEditor();
});
$('#teamEvent').addEventListener('change',e=>{teamEvent=e.target.value;bulkArm=null;renderTeams();});
$('#teamEventCreate').addEventListener('click',()=>{const d=$('#teamEventDate').value;if(!d){toast('Выберите дату события',true);return;}teamEvent=keyOf($('#teamEventType').value,d);extraTeamEvents.add(teamEvent);bulkArm=null;renderTeams();});
$('#teams').addEventListener('change', e => {
  if(e.target.id==='teamEditEvent' && tEdit){tEdit.eventKey=e.target.value;renderTeamEdit();return;}
  const s = e.target.closest('select[data-i]'); if (!s || !tEdit) return;
  const nm = $('#tName'); if (nm) tEdit.name = nm.value;
  tEdit.rows[+s.dataset.i] = s.value;
  renderTeamEdit();
});

/* ---------- карточки игроков ---------- */
let cards = new Map(), tView = 'teams', cEdit = null, cQ = '';
const CARD_SQ_MAX = 5;
const HEROES = [{n:'Аммара',f:'ammara'},{n:'Бард',f:'bard'},{n:'Белла',f:'bella'},{n:'Бодала',f:'bodala'},{n:'Бойд Уорден',f:'boyd-uorden'},{n:'Бьянка Дрейк',f:'byanka-dreyk'},{n:'Валерия Моретти',f:'valeriya-moretti'},{n:'Виктор Блэквуд',f:'viktor-blekvud'},{n:'Джанет Лайт',f:'dzhanet-layt'},{n:'Джейкоб',f:'dzheykob'},{n:'Джек Бронте',f:'dzhek-bronte'},{n:'Джонатан',f:'dzhonatan'},{n:'Джонни Керри',f:'dzhonni-kerri'},{n:'Джулия',f:'dzhuliya'},{n:'Дэрил',f:'deril'},{n:'Елена',f:'elena'},{n:'Жюльен',f:'zhyulen'},{n:'Изабелла Винсенс',f:'izabella-vinsens'},{n:'Итан',f:'itan'},{n:'Кассиус',f:'kassius'},{n:'Клод Ле Блан',f:'klod-le-blan'},{n:'Кэтрин Катастрофа',f:'ketrin-katastrofa'},{n:'Ли Сун Вон',f:'li-sun-von'},{n:'Линн',f:'linn'},{n:'Луи',f:'lui'},{n:'Май Ширануи',f:'may-shiranui'},{n:'Максвелл',f:'maksvell'},{n:'Марко и Эри',f:'marko-i-eri'},{n:'Мастер Цзинь',f:'master-czin'},{n:'Меток Цо',f:'metok-co'},{n:'Миямото Доичи',f:'miyamoto-doichi'},{n:'Накано Маая',f:'nakano-maaya'},{n:'Нова',f:'nova'},{n:'Петерсон Гром',f:'peterson-grom'},{n:'Петр Карелин',f:'petr-karelin'},{n:'Райгоро',f:'raygoro'},{n:'Ривен',f:'riven'},{n:'Рик Лайт',f:'rik-layt'},{n:'Роберт',f:'robert'},{n:'Розалия',f:'rozaliya'},{n:'Рубина',f:'rubina'},{n:'Сакура',f:'sakura'},{n:'Свен Шефер',f:'sven-shefer'},{n:'Себастьян',f:'sebastyan'},{n:'Седрик',f:'sedrik'},{n:'Синтия Катастрофа',f:'sintiya-katastrofa'},{n:'Софи',f:'sofi'},{n:'Спектра',f:'spektra'},{n:'Стелла',f:'stella'},{n:'Том',f:'tom'},{n:'Феликс',f:'feliks'},{n:'Харон',f:'haron'},{n:'Хэнк Яновиц',f:'henk-yanovic'},{n:'Чейзи',f:'cheyzi'},{n:'Чунь',f:'chun'},{n:'Эдди',f:'eddi'},{n:'Эйлин Вольт',f:'eylin-volt'},{n:'Эрен Йегер',f:'eren-yeger'}];
const hnorm = x => String(x || '').trim().toLowerCase().replace(/ё/g, 'е');
const HERO_BY = new Map(HEROES.map(h => [hnorm(h.n), h]));
const heroOf = name => HERO_BY.get(hnorm(name)) || null;
const HERO_ASSETS = {"heroes/ammara.webp":"jus-media-3/jus-d709362e76541168.webp","heroes/bard.webp":"jus-media-1/jus-23ea2d19388d620d.webp","heroes/bella.webp":"jus-media-2/jus-76ead5cfd494488f.webp","heroes/bodala.webp":"jus-media-1/jus-016f17f0ee656c16.webp","heroes/boyd-uorden.webp":"jus-media-2/jus-6fa28318c4821391.webp","heroes/byanka-dreyk.webp":"jus-media-1/jus-55efbef69faba819.webp","heroes/cheyzi.webp":"jus-media-1/jus-1132fe57f120db46.webp","heroes/chun.webp":"jus-media-2/jus-6b140a8cc4424715.webp","heroes/deril.webp":"jus-media-1/jus-00aad97080a0a76b.webp","heroes/dzhanet-layt.webp":"jus-media-1/jus-0b29ce4b6745e2c1.webp","heroes/dzhek-bronte.webp":"jus-media-2/jus-c1d330a483ee083c.webp","heroes/dzheykob.webp":"jus-media-2/jus-c75feca7401f972c.webp","heroes/dzhonatan.webp":"jus-media-3/jus-f900eb5844d974c0.webp","heroes/dzhonni-kerri.webp":"jus-media-2/jus-7d9b4dc23a163839.webp","heroes/dzhuliya.webp":"jus-media-1/jus-26045eb36cbcb600.webp","heroes/eddi.webp":"jus-media-2/jus-cd78869e498956b8.webp","heroes/elena.webp":"jus-media-2/jus-94ae23c8883cba1b.webp","heroes/eren-yeger.webp":"jus-media-2/jus-691cbcd993115693.webp","heroes/eylin-volt.webp":"jus-media-3/jus-fd66063b82b8247e.webp","heroes/feliks.webp":"jus-media-1/jus-27fbe557816690d1.webp","heroes/haron.webp":"jus-media-1/jus-3642cf5b2c1da980.webp","heroes/henk-yanovic.webp":"jus-media-2/jus-6389cd3e48d4b77e.webp","heroes/itan.webp":"jus-media-1/jus-4fca6746113570f0.webp","heroes/izabella-vinsens.webp":"jus-media-3/jus-d0055527c9053bb0.webp","heroes/kassius.webp":"jus-media-1/jus-46af74682fd4dba3.webp","heroes/ketrin-katastrofa.webp":"jus-media-3/jus-d6dca2b859d0a166.webp","heroes/klod-le-blan.webp":"jus-media-1/jus-34aaba73e370f6d4.webp","heroes/li-sun-von.webp":"jus-media-1/jus-5354b9496e4158e9.webp","heroes/linn.webp":"jus-media-3/jus-f786cde47298b4e9.webp","heroes/lui.webp":"jus-media-1/jus-5b09fbfab5e8a203.webp","heroes/maksvell.webp":"jus-media-2/jus-b55f99f5d513f9e1.webp","heroes/marko-i-eri.webp":"jus-media-1/jus-536e56617cef34db.webp","heroes/master-czin.webp":"jus-media-1/jus-3a1bef530661eac3.webp","heroes/may-shiranui.webp":"jus-media-3/jus-fd71f0e691dba29b.webp","heroes/metok-co.webp":"jus-media-3/jus-def1e392c9207696.webp","heroes/miyamoto-doichi.webp":"jus-media-2/jus-83af296b8fa1fd29.webp","heroes/nakano-maaya.webp":"jus-media-1/jus-265273fb007e7b73.webp","heroes/nova.webp":"jus-media-2/jus-c7a5e46370c30b72.webp","heroes/peterson-grom.webp":"jus-media-1/jus-5fab2a0e74729f42.webp","heroes/petr-karelin.webp":"jus-media-2/jus-9908ae309783765f.webp","heroes/raygoro.webp":"jus-media-2/jus-abe5ff621193a507.webp","heroes/rik-layt.webp":"jus-media-1/jus-35002d8061787519.webp","heroes/riven.webp":"jus-media-1/jus-4314b9156b5d8903.webp","heroes/robert.webp":"jus-media-2/jus-6ee7948bb2c332d0.webp","heroes/rozaliya.webp":"jus-media-1/jus-4e4663435b697c00.webp","heroes/rubina.webp":"jus-media-2/jus-b5959941426a529c.webp","heroes/sakura.webp":"jus-media-1/jus-34590e6b4f2f9730.webp","heroes/sebastyan.webp":"jus-media-1/jus-5cdb06444027ab6b.webp","heroes/sedrik.webp":"jus-media-1/jus-564f2b3c6f7afd7e.webp","heroes/sintiya-katastrofa.webp":"jus-media-2/jus-c0f4e20410c6c93d.webp","heroes/sofi.webp":"jus-media-1/jus-1b20ff1fa0f2d459.webp","heroes/spektra.webp":"jus-media-2/jus-67c46188b39582b3.webp","heroes/stella.webp":"jus-media-2/jus-93bb7ce30d3e27e0.webp","heroes/sven-shefer.webp":"jus-media-2/jus-b85b3a1597ca59d4.webp","heroes/tom.webp":"jus-media-1/jus-4dd5da5621a4e4bd.webp","heroes/valeriya-moretti.webp":"jus-media-2/jus-6935c94a940b0a3f.webp","heroes/viktor-blekvud.webp":"jus-media-3/jus-ce0b2945ea463dc0.webp","heroes/zhyulen.webp":"jus-media-1/jus-0ec9e35e21406e4e.webp","heroes/t/ammara.webp":"jus-media-3/jus-e2b25402a36a1267.webp","heroes/t/bard.webp":"jus-media-1/jus-21cd3b1b5c96a256.webp","heroes/t/bella.webp":"jus-media-1/jus-5dd272923f4734aa.webp","heroes/t/bodala.webp":"jus-media-2/jus-9c200826e1d3358d.webp","heroes/t/boyd-uorden.webp":"jus-media-3/jus-e2c789adeac9c188.webp","heroes/t/byanka-dreyk.webp":"jus-media-3/jus-e24f2e628ce431d9.webp","heroes/t/cheyzi.webp":"jus-media-1/jus-069de725a15aba63.webp","heroes/t/chun.webp":"jus-media-1/jus-3ad9f9c76c0d299a.webp","heroes/t/deril.webp":"jus-media-1/jus-4064b42a8a173f63.webp","heroes/t/dzhanet-layt.webp":"jus-media-2/jus-87dafb27761a4d79.webp","heroes/t/dzhek-bronte.webp":"jus-media-3/jus-e81935e533d42a30.webp","heroes/t/dzheykob.webp":"jus-media-2/jus-79a32f3df2d0de9a.webp","heroes/t/dzhonatan.webp":"jus-media-1/jus-0532bef3d0867ddf.webp","heroes/t/dzhonni-kerri.webp":"jus-media-1/jus-153e331da2f2f7e5.webp","heroes/t/dzhuliya.webp":"jus-media-1/jus-189a13508ffab4c6.webp","heroes/t/eddi.webp":"jus-media-1/jus-28dd93ab19d62432.webp","heroes/t/elena.webp":"jus-media-2/jus-6c35a4730f8b4552.webp","heroes/t/eren-yeger.webp":"jus-media-1/jus-454d9577beda1978.webp","heroes/t/eylin-volt.webp":"jus-media-2/jus-76750d6bebfa1868.webp","heroes/t/feliks.webp":"jus-media-2/jus-65a466e4d07c9712.webp","heroes/t/haron.webp":"jus-media-2/jus-aea2f9f5fc598f8f.webp","heroes/t/henk-yanovic.webp":"jus-media-2/jus-869c740d44336b5e.webp","heroes/t/itan.webp":"jus-media-2/jus-663b05dd6be8aadc.webp","heroes/t/izabella-vinsens.webp":"jus-media-2/jus-7b70242facdb7e48.webp","heroes/t/kassius.webp":"jus-media-1/jus-5f7b6f3dc04e5886.webp","heroes/t/ketrin-katastrofa.webp":"jus-media-2/jus-8105837fdc53bdd5.webp","heroes/t/klod-le-blan.webp":"jus-media-2/jus-7d53f2c3a39709d9.webp","heroes/t/li-sun-von.webp":"jus-media-2/jus-7ccbbe7eeeb44b0c.webp","heroes/t/linn.webp":"jus-media-1/jus-5435b0206d51e5dc.webp","heroes/t/lui.webp":"jus-media-3/jus-ee59d78f320647ae.webp","heroes/t/maksvell.webp":"jus-media-2/jus-8cfe05b11bbd197c.webp","heroes/t/marko-i-eri.webp":"jus-media-1/jus-47a5ac1745fce5ec.webp","heroes/t/master-czin.webp":"jus-media-1/jus-00b4f6df7f76378a.webp","heroes/t/may-shiranui.webp":"jus-media-1/jus-22d4b5c176f5bb16.webp","heroes/t/metok-co.webp":"jus-media-1/jus-0b9db6a6098c6d5c.webp","heroes/t/miyamoto-doichi.webp":"jus-media-1/jus-2906143490e9422d.webp","heroes/t/nakano-maaya.webp":"jus-media-1/jus-25343d863973734b.webp","heroes/t/nova.webp":"jus-media-1/jus-56301fc25d7f06ad.webp","heroes/t/peterson-grom.webp":"jus-media-1/jus-24c9ef615fa20255.webp","heroes/t/petr-karelin.webp":"jus-media-3/jus-df174b32936b0adb.webp","heroes/t/raygoro.webp":"jus-media-3/jus-d70edf41309e19e0.webp","heroes/t/rik-layt.webp":"jus-media-1/jus-53df84ff41a979f5.webp","heroes/t/riven.webp":"jus-media-2/jus-c57f429bff1bbcb8.webp","heroes/t/robert.webp":"jus-media-2/jus-8be048f5c5d49564.webp","heroes/t/rozaliya.webp":"jus-media-3/jus-f410c7a75c59ab2a.webp","heroes/t/rubina.webp":"jus-media-1/jus-0857fad488fd7de0.webp","heroes/t/sakura.webp":"jus-media-3/jus-ffdf520ad2020f1b.webp","heroes/t/sebastyan.webp":"jus-media-3/jus-d2fce4076dfc19c9.webp","heroes/t/sedrik.webp":"jus-media-3/jus-d03a034c1524e15a.webp","heroes/t/sintiya-katastrofa.webp":"jus-media-3/jus-e63ca89b2474c00d.webp","heroes/t/sofi.webp":"jus-media-2/jus-7b3f74d388ff0ac8.webp","heroes/t/spektra.webp":"jus-media-1/jus-57cc396ead2effb3.webp","heroes/t/stella.webp":"jus-media-1/jus-5b1c03c08b8c096a.webp","heroes/t/sven-shefer.webp":"jus-media-2/jus-70f557f3f25df81f.webp","heroes/t/tom.webp":"jus-media-3/jus-cd9e0e7a9be1ee54.webp","heroes/t/valeriya-moretti.webp":"jus-media-1/jus-2d7f3d2f9cb8f8d1.webp","heroes/t/viktor-blekvud.webp":"jus-media-3/jus-f01971b5c511d2b0.webp","heroes/t/zhyulen.webp":"jus-media-1/jus-39b64c11c268a475.webp"};
const heroSrc = (h, big) => HERO_ASSETS['heroes/' + (big ? '' : 't/') + h.f + '.webp'] || HERO_ASSETS['heroes/' + h.f + '.webp'] || '';
const HERO_MAX = 2;
const HOURS = [{v:'', label:'Не указано'}].concat(Array.from({length:24}, (_, h) => { const t = String(h).padStart(2, '0') + ':00'; return {v:t, label:t}; }));
const cardId = nick => 'c' + [...new TextEncoder().encode(nick.trim().toLowerCase())].map(b => b.toString(16).padStart(2, '0')).join('');
const ALLIANCE_RANKS = {R5:'Лидер альянса',R4:'Офицеры альянса',R3:'Воины альянса'};
const rankOf = nick => {const r=cards.get(cardId(nick))?.rank;return Object.hasOwn(ALLIANCE_RANKS,r)?r:'R3';};
const activePlayer = nick => cards.get(cardId(nick))?.active !== false;
const rankChip = nick => { const rank = rankOf(nick), label = ALLIANCE_RANKS[rank] || rank; return `<span class="rank-chip rank-${rank}" title="${label}"><span class="rcode">${rank}</span><span class="rlabel">${label}</span></span>`; };

const cleanBirthday = v => { const m=String(v||'').trim().match(/^(\d{1,2})[.](\d{1,2})$/); if(!m)return ''; const d=+m[1], mo=+m[2], dt=new Date(2000,mo-1,d); return mo>=1&&mo<=12&&d>=1&&dt.getMonth()===mo-1&&dt.getDate()===d ? String(d).padStart(2,'0')+'.'+String(mo).padStart(2,'0') : ''; };
let birthdayShown=false;
function showBirthday(){if(birthdayShown)return; const now=new Date(), today=String(now.getDate()).padStart(2,'0')+'.'+String(now.getMonth()+1).padStart(2,'0'); const matches=[...cards.values()].filter(c=>c.active!==false&&cleanBirthday(c.birthday)===today); if(!matches.length)return; if(!matches.length)return; birthdayShown=true; const box=document.createElement('div'); box.className='birthday-toast';box.setAttribute('role','status'); let index=0, timer; const next=()=>{clearTimeout(timer); if(index>=matches.length){box.remove();return;} box.innerHTML=[matches[index++]].map(c=>{const av=avatarOf(c.nick)||SEED_AV[c.nick.trim().toLowerCase()]||''; return `<div class="bday-card"><h2 class="bday-title">С днём рождения!</h2><button class="bday-close" type="button" aria-label="Закрыть поздравление">×</button>${av?`<img class="pcav" src="${esc(av)}" alt="">`:`<span class="pcav bday-avatar">${esc(c.nick[0]||'?')}</span>`}<div class="bday-copy"><span class="bday-nick">${esc(c.nick)}</span><small>Альянс JUS желает побед и удачи!</small></div><img class="bday-cake" src="jus-18f55b6bb07f4bb3.png" alt="" aria-hidden="true"></div>`;}).join('');if(!box.isConnected)document.body.appendChild(box);timer=setTimeout(next,3000);};box.addEventListener("click",e=>{if(e.target.closest(".bday-close"))next();});next();}

const BEAST_CATALOG=[{"ru":"Бронированный титан","en":"Armored Titan","g":"grass","img":"jus-media-1/jus-5c4d71d86e367382.webp"},{"ru":"Акнология","en":"Acnologia","g":"fire","img":"jus-media-2/jus-60caba078f27a7fd.webp"},{"ru":"Олень Гайи","en":"Gaia Deer","g":"grass","img":"jus-media-2/jus-928aeb9cbec131e3.webp"},{"ru":"Остроголов","en":"Knifehead","g":"grass","img":"jus-media-1/jus-53fab7b229f9bc2d.webp"},{"ru":"Звездоглазый лев","en":"Star-eyed Lion","g":"physical","img":"jus-media-2/jus-c1dd0a3a1d3fca8c.webp"},{"ru":"Траурнокрыл","en":"Mourningwing","g":"physical","img":"jus-media-2/jus-78a23fe391965dca.webp"},{"ru":"Фраудрин","en":"Fraudrin","g":"water","img":"jus-media-1/jus-1dbe323cf2457c5c.webp"},{"ru":"Отачи","en":"Otachi","g":"water","img":"jus-media-2/jus-a07289ea657707a1.webp"},{"ru":"Конг","en":"Kong","g":"fire","img":"jus-media-2/jus-a1286868addcdd5a.webp"},{"ru":"Певучая медуза","en":"Singing Jellyfish","g":"water","img":"jus-media-3/jus-f024c9db99488f18.webp"},{"ru":"Олень-споровик","en":"Spore Deer","g":"grass","img":"jus-media-2/jus-c5957ee5dfab3f44.webp"},{"ru":"Панголин-молот","en":"Hammer Pangolin","g":"physical","img":"jus-media-2/jus-7e20ce64359dd28d.webp"},{"ru":"Бык-нежить","en":"Undead Bull","g":"physical","img":"jus-media-2/jus-a2171ddd82a9f429.webp"},{"ru":"Гигантский краб","en":"Giant Crab","g":"water","img":"jus-media-3/jus-ce6c51a28d7d1e38.webp"},{"ru":"Штормовой дракончик","en":"Storm Drake","g":"grass","img":"jus-media-2/jus-a1214c772da0f69f.webp"},{"ru":"Ураганный дракончик","en":"Hurricane Drake","g":"grass","img":"jus-media-1/jus-31a317a0378c5aa5.webp"},{"ru":"Медуза-мимик","en":"Mimic Jellyfish","g":"water","img":"jus-media-2/jus-8139ef79c8a1c7b6.webp"},{"ru":"Бык-трупоед","en":"Carrion Bull","g":"physical","img":"jus-media-2/jus-7e615c5e539a9713.webp"},{"ru":"Вулканосорог","en":"Volcano Rhino","g":"fire","img":"jus-media-3/jus-f8a8799d9426e574.webp"},{"ru":"Пепельный саблезуб","en":"Ash Sabertooth","g":"fire","img":"jus-media-3/jus-f95181b2a284a125.webp"},{"ru":"Кирин","en":"Kirin","g":"fire","img":"jus-media-1/jus-356f64349341744a.webp"},{"ru":"Краб-генерал","en":"Crab General","g":"water","img":"jus-media-2/jus-addf4372d186bf2e.webp"},{"ru":"Лавовый носорог","en":"Lava Rhino","g":"fire","img":"jus-media-2/jus-af7797624e605c12.webp"},{"ru":"Пылающий саблезуб","en":"Blazing Sabertooth","g":"fire","img":"jus-media-2/jus-a40db748051947f3.webp"}];
function beastFind(n){return BEAST_CATALOG.find(b=>b.ru===n||b.en===n)}
function beastLabel(n){const b=beastFind(n);return b?(I18.lang==='en'?b.en:b.ru):n}
function beastImage(n){const b=beastFind(n);return b?`<img class="beast-photo" src="${b.img}" alt="${esc(beastLabel(n))}">`:''}
function beastSlot(i,j,n){const b=beastFind(n),en=I18.lang==='en';return `<button type="button" class="hslot beast-choice${n?' has':''}" data-beast-slot="${i}.${j}" data-no-translate="true" aria-label="${esc(pickerContext(i,j,true)+(n?' — '+beastLabel(n):''))}">${n?`${b?`<img class="beast-slot-icon" src="${b.img}" alt="" width="40" height="40" loading="lazy">`:''}<span class="hn">${esc(beastLabel(n))}</span><i class="hx" aria-hidden="true">${en?'Replace':'заменить'}</i>`:`<span class="hp1">＋</span><span class="hn">${en?'Beast':'Зверь'} ${j+1}</span>`}</button><input type="hidden" data-bn="${i}.${j}" value="${esc(n||'')}">`}

function openBeastPicker(i,j){
  readCardEdit();
  const en=I18.lang==='en';
  const d=document.createElement('dialog'); d.className='hdlg beast-picker'; d.dataset.noTranslate='true'; d.setAttribute('aria-label',en?'Choose beast':'Выбор зверя');
  d.innerHTML=`<div class="hphead"><div><h2>${en?'Choose beast':'Выбор зверя'}</h2><p>${pickerContext(i,j,true)}</p></div><button class="btn ghost hpx beast-close" type="button" aria-label="${en?'Close':'Закрыть'}"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg></button></div><input type="search" placeholder="${en?'Find beast…':'Найти зверя…'}" autocomplete="off" aria-label="${en?'Search beast':'Поиск зверя'}"><div class="hpgrid"></div><div class="row hpfoot"><button class="btn ghost beast-clear" type="button">${en?'Remove beast':'Убрать зверя'}</button></div>`;
  document.body.append(d);
  const q=d.querySelector('input'), grid=d.querySelector('.hpgrid'), close=d.querySelector('.beast-close'), clear=d.querySelector('.beast-clear');
  const cur=beastFind(roleBeasts(i)[j]||'')?.ru||roleBeasts(i)[j]||''; clear.hidden=!cur;
  const choose=n=>{readCardEdit();if(cEdit){if(typeof i==='string')cEdit.roles[i].beasts[j]=n;else{cEdit.beasts[i]??=['',''];cEdit.beasts[i][j]=n;}d.close();renderCardEdit()}else d.close()};
  const draw=()=>{const v=q.value.trim().toLowerCase();const groups=[['fire','Огонь','Fire'],['water','Вода','Water'],['grass','Трава','Grass'],['physical','Физический','Physical']];grid.innerHTML=groups.map(([g,ru,eng])=>{const a=BEAST_CATALOG.filter(b=>b.g===g&&(b.ru.toLowerCase().includes(v)||b.en.toLowerCase().includes(v))).sort((a,b)=>(en?a.en:a.ru).localeCompare(en?b.en:b.ru));return a.length?`<h3 class="hpgroup hpgroup-${g}"><span>${en?eng:ru}</span><small>${a.length}</small></h3>`+a.map(b=>`<button class="hpt${b.ru===cur?' sel':''}" type="button" data-beast-name="${esc(b.ru)}" aria-label="${esc(beastLabel(b.ru))}"><img src="${b.img}" alt="${esc(beastLabel(b.ru))}" loading="lazy"><span class="beast-name">${esc(beastLabel(b.ru))}</span>${b.ru===cur?`<span class="tag">${en?'Selected':'выбран'}</span>`:''}</button>`).join(''):''}).join('')||`<p class="hpnone">${en?'No matching beasts':'Такого зверя нет в списке'}</p>`};
  q.addEventListener('input',draw);d.addEventListener('click',e=>{const b=e.target.closest('[data-beast-name]');if(b)choose(b.dataset.beastName);else if(e.target.closest('.beast-clear'))choose('');else if(e.target.closest('.beast-close')||e.target===d)d.close()});d.addEventListener('close',()=>d.remove(),{once:true});draw();
  const touch=matchMedia('(pointer: coarse), (hover: none)').matches;q.autofocus=!touch;close.autofocus=touch;d.showModal();d.scrollTop=0;grid.scrollTop=0;if(!touch)q.focus({preventScroll:true});
}
document.addEventListener('click',e=>{const b=e.target.closest('[data-beast-slot]');if(b&&cEdit){const [i,j]=b.dataset.beastSlot.split('.').map(v=>ROLE_KEYS.includes(v)?v:Number(v));openBeastPicker(i,j)}});

function beastInfo(c,i){const p=c?.beastPowers?.[i]||0, names=c?.beasts?.[i]||[];if(!p&&!names.some(Boolean))return '';const en=I18.lang==='en';return `<div class="beast-info"><b>${en?'Beast power':'Мощь зверя'}: ${p?fullPow(p):'—'}</b>${names.map((n,j)=>n?`<span data-no-translate="true">${en?'Beast':'Зверь'} ${j+1}: ${esc(beastLabel(n))}${beastImage(n)}</span>`:'').join('')}</div>`;}
const ROLE_KEYS=['garrison','siege'];
function roleLabel(k){return k==='garrison'?(I18.lang==='en'?'Garrison':'Гарнизон'):(I18.lang==='en'?'Siege':'Осада')}
function rolePowerValue(v){const n=Number(String(v??'').replace(/\D/g,''));return Number.isSafeInteger(n)&&n>=0?n:0}
function rolePowerLabel(k){return k==='power'?(I18.lang==='en'?'Power':'Мощь'):(I18.lang==='en'?'Beast power':'Мощь зверя')}
function rolePowerView(r,k){return `<div class="role-power"><span>${rolePowerLabel(k)}</span><b>${r[k]?fullPow(r[k]):'—'}</b></div>`}
function cleanRoles(c){return Object.fromEntries(ROLE_KEYS.map(k=>{const r=c?.roles?.[k];return [k,{enabled:r?.enabled===true,power:rolePowerValue(r?.power),beastPower:rolePowerValue(r?.beastPower),heroes:[0,1].map(j=>String(r?.heroes?.[j]??'').trim().slice(0,60)),beasts:[0,1].map(j=>String(r?.beasts?.[j]??'').trim().slice(0,60))}]}))}
function roleIcon(k){return `<span class="role-emblem" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">${k==='garrison'?'<path d="M12 2.5 21 6v6c0 4.5-4 7.7-9 10-5-2.3-9-5.5-9-10V6z"/><path d="M12 6v11M7.5 10.5h9"/>':'<path d="m3 3 6 2 11 11-4 4L5 9zM21 3l-6 2-3 3M8 12l-4 4 4 4 4-4M13 18l5-5M6 22l-4-4M18 22l4-4"/>'}</svg></span>`}
function roleHeading(k){return `<div class="role-head">${roleIcon(k)}<h4>${roleLabel(k)}</h4></div>`}
function roleUnitTitle(beast){return `<div class="role-unit-title">${I18.lang==='en'?(beast?'Beasts':'Heroes'):(beast?'Звери':'Герои')}</div>`}
function roleView(c, portraitFn=heroChip){return ROLE_KEYS.filter(k=>c?.roles?.[k]?.enabled).map(k=>{const r=c.roles[k];return `<section class="role-panel role-loadout role-${k}" data-no-translate="true">${roleHeading(k)}<div class="role-unit">${roleUnitTitle(false)}${rolePowerView(r,'power')}<div class="role-pair">${r.heroes.filter(Boolean).map(portraitFn).join('')}</div></div><div class="role-unit">${roleUnitTitle(true)}${rolePowerView(r,'beastPower')}<div class="role-pair">${r.beasts.filter(Boolean).map(n=>`<div class="beast-info">${beastImage(n)}<b>${esc(beastLabel(n))}</b></div>`).join('')}</div></div></section>`}).join('')}
function cleanCard(c){
  const sq = (Array.isArray(c?.squads) ? c.squads : []).slice(0, CARD_SQ_MAX).map(v => Math.max(0, Math.round(Number(v)) || 0));
  const primeSlots=primeRanges(c);
  const av = typeof c?.avatar === 'string' && /^data:image\/(webp|png|jpeg);base64,[A-Za-z0-9+\/=]+$/.test(c.avatar) && c.avatar.length < 90000 ? c.avatar : '';
  const hs = sq.map((_, i) => (Array.isArray(c?.heroes?.[i]) ? c.heroes[i] : []).map(x => String(x ?? '').trim().slice(0, 30)).filter(Boolean).slice(0, HERO_MAX));
  return {awakened:awakenList(c),roles:cleanRoles(c),birthday:cleanBirthday(c?.birthday),rank:Object.hasOwn(ALLIANCE_RANKS,c?.rank)?c.rank:'R3', active:c?.active !== false, nick:String(c?.nick || '').trim(), squads:sq, heroes:hs, beastPowers:sq.map((_,i)=>Math.max(0,Math.round(Number(c?.beastPowers?.[i]))||0)), beasts:sq.map((_,i)=>[0,1].map(j=>String(c?.beasts?.[i]?.[j]??'').trim().slice(0,60))), out:!sq.length && c?.out === true, primeSlots, primeFrom:primeSlots[0]?.from||'', primeTo:primeSlots[0]?.to||'', avatar:av, troops:troopOf(c?.troops), updated:c?.updated || 0};
}
const SEED_AV = {"tw3nto":"jus-media-2/jus-9f130d0834b65bef.webp","polipoae":"jus-media-3/jus-ef4f19d4f41097b4.webp","1senya":"jus-media-2/jus-aa8c1ba86873c7aa.webp","grimtooth":"jus-media-1/jus-20d2d4857d8af2b1.webp","markus111":"jus-media-1/jus-0c6e60cb7e901b6d.webp","metrix321":"jus-media-2/jus-ca5ee2b6dc5bbef0.webp","lit":"jus-media-1/jus-2f9fe5277021f8d5.webp","bombina":"jus-media-2/jus-8f216cfc01c6b864.webp","stich626":"jus-media-1/jus-4e15df6f26408900.webp","кратос":"jus-media-1/jus-45d33d6295f3debd.webp","плохаяучилка":"jus-media-1/jus-5aaf9dad0f78e4e3.webp","raven":"jus-media-2/jus-a8d483eadf2c0650.webp","бумер":"jus-media-2/jus-a9c7c94344fc5276.webp","брест":"jus-media-3/jus-d685ec4c8ab900dc.webp","костян":"jus-media-2/jus-84f758444db32438.webp","rolandion":"jus-media-3/jus-fda36412b871e1eb.webp","алекс":"jus-media-2/jus-9a2944eaaa558f18.webp","раздва":"jus-media-3/jus-e4050d1ce6beee62.webp","peregrine":"jus-media-2/jus-8f292fc6ca256637.webp","сталин":"jus-media-2/jus-bf7cee59fc0b3053.webp","княгиняк":"jus-media-2/jus-988c204f47700d8a.webp","бармалей":"jus-media-1/jus-22ccb87bf0627e91.webp","добрыня":"jus-media-3/jus-e9ab5efdf6dc899e.webp","iceman":"jus-media-2/jus-815991af8fec1260.webp","lirik":"jus-media-3/jus-ddea896cfe57b1f5.webp","морской":"jus-media-3/jus-e2518968bbc3e065.webp","t1ratore":"jus-media-2/jus-9d23aaeb30a95f82.webp","ikaoss":"jus-media-1/jus-41105c0a0e9ae5e5.webp","zefirinka":"jus-media-3/jus-eea1491ebb27de99.webp","geroy43cm":"jus-media-2/jus-ac16eedd1e30d3af.webp","banshik_50":"jus-media-1/jus-232cbda614de28bc.webp","фазер":"jus-media-1/jus-24eb4526bf69fafa.webp","яжевика":"jus-media-1/jus-401c36c1249b10d5.webp","lionscsi":"jus-media-3/jus-ce18cd73293957e0.webp"};
const avatarOf = nick => { const c = cards.get(cardId(nick)); return c ? cleanCard(c).avatar : (SEED_AV[nick.trim().toLowerCase()] || ''); };
function pnHtml(nick, cls){
  const b = `<button class="${cls}" type="button" data-nick="${esc(nick)}">${esc(nick)}</button>`, a = avatarOf(nick);
  return `<span class="pnw">${a ? `<img class="mav" src="${a}" alt="" width="34" height="34" data-nick="${esc(nick)}">` : `<span class="mav ph" aria-hidden="true">${esc([...nick.trim()][0]?.toUpperCase() || '?')}</span>`}${b}</span>`;
}
const powHtml = n => fmtPow(n).replace(/\s(млн|млрд|тыс\.?|M|B)$/, ' <span class="u">$1</span>');
const CLOCK = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/></svg>';
const fullPow = v => grp(v).replace(/ /g, '\u00a0') + '<span class="pl">+</span>';   // 5000000 → «5 000 000+»
const heroChip = name => { const h = heroOf(name); return h ? `<button class="hchip" type="button" data-hero="${esc(h.n)}" title="${esc(h.n)}"><img src="${heroSrc(h)}" alt="" width="30" height="30" loading="lazy"><span>${esc(h.n)}</span></button>` : `<span class="hchip"><span>${esc(name)}</span></span>`; };
function playerCard(nick, raw, off, tr){
  const c = raw ? cleanCard(raw) : null, ok = c && c.squads.length, out = !!(c && c.out);
  tr = (c && c.troops) || tr;
  const prime = primeOf(c);
  const total = ok ? c.squads.reduce((x, y) => x + y, 0) : 0;
  return `<article class="tm pc${out ? ' out' : ''}${off ? ' norank' : ''}" data-unit="${activePlayer(nick)?rankOf(nick):'idle'}" data-nick-card="${esc(nick)}"><div class="tmh pch">${(av => av ? `<img class="pcav" src="${av}" alt="" width="56" height="56"${off ? '' : ` data-nick="${esc(nick)}"`}>` : `<span class="pcav ph" aria-hidden="true">${esc([...nick.trim()][0]?.toUpperCase() || '?')}</span>`)(avatarOf(nick))}<div class="pwho">${off ? `<button class="pn pcn" type="button" data-nick="${esc(nick)}">${esc(nick)}</button>` : `<button class="pn pcn" type="button" data-nick="${esc(nick)}">${esc(nick)}</button>`}<div class="pchips">${activePlayer(nick)?rankChip(nick):''}${admin && !activePlayer(nick) ? '<span class="rank-inactive">Неактивен</span>' : ''}${troopChip(tr)}${insignia(ratingNicks().find(n=>nlc(n.nick)===nlc(nick))?.tier||"")}${ok ? `<span class="tsq">Отрядов <b>${c.squads.length}</b></span>` : out ? '<span class="tsq off">Вне команд</span>' : '<span class="tsq und">Не определился</span>'}</div></div></div>
    ${ok ? `<ul class="pcl">${c.squads.map((v, i) => `<li><span class="n">${i+1}</span><span class="lbl">Отряд ${i+1}</span><span class="v">${v ? fullPow(v) : '—'}</span>${c.heroes[i].length ? `<span class="hs">${c.heroes[i].map(heroChip).join('')}</span>` : ''}${beastInfo(c,i)}</li>`).join('')}${c.squads.length > 1 && total ? `<li class="tot"><span class="lbl">Всего</span><span class="v">${fullPow(total)}</span></li>` : ''}</ul>` : out ? '<p class="note off">Не участвует в командах</p>' : '<ul class="pcl"><li class="ph"><span class="n">?</span><span class="lbl">Количество отрядов</span><span class="v">не определился</span></li></ul>'}
    ${c?.awakened.length?`<details class="awBrief"><summary>${badgeHQ('awake')}${L2('Пробуждённые герои','Awakened heroes')} · ${c.awakened.length}</summary><div class="awChosen">${c.awakened.map(heroChip).join('')}</div></details>`:''}${roleView(c)}
    ${off ? '<p class="pcrk"><i></i>Пока не в рейтинге — появится там, когда ник добавят в результаты события</p>' : ''}
    <div class="pcp${prime ? '' : ' none'}">${CLOCK}<span>Прайм-тайм</span><b>${prime || 'не указан'}</b></div>
    ${admin ? `<div class="bday-line">День рождения: ${esc(c?.birthday || "не указан")}</div>` : ""}${admin ? `<div class="tmf"><button class="btn ghost" type="button" data-ca="edit">${ok || prime || out ? 'Править' : 'Заполнить'}</button></div>` : ''}</article>`;
}
const heroSlot = (i, j, name) => { const h = name ? heroOf(name) : null;
  return `<button class="hslot${name ? ' has' : ''}" type="button" data-hs="${i}.${j}" aria-label="${pickerContext(i,j)}${name ? ' — ' + esc(name) : ''}">${name ? `${h ? `<img src="${heroSrc(h)}" alt="" width="40" height="40" loading="lazy">` : ''}<span class="hn">${esc(name)}</span><i class="hx" aria-hidden="true">заменить</i>` : `<span class="hp1">＋</span><span class="hn">${I18.lang==='en'?'Hero':'Герой'} ${j+1}</span>`}</button>`; };
function birthdayDays(month){return month ? new Date(2000, Number(month), 0).getDate() : 31;}
function birthdayDayOptions(month, day){return '<option value="">День</option>'+Array.from({length:31},(_,i)=>{const v=String(i+1).padStart(2,'0');return `<option value="${v}" ${v===day?'selected':''}>${v}</option>`;}).join('');}
function birthdayPicker(value){const [day='',month='']=String(value||'').split('.');return `<div class="bday-field bday-picker"><span>День рождения</span><div class="bday-selects"><label class="bday-part" for="cBirthdayDay"><span data-no-translate="true">${I18.lang==='en'?'Day':'День'}</span><select id="cBirthdayDay" aria-label="День">${birthdayDayOptions(month,day)}</select></label><label class="bday-part" for="cBirthdayMonth"><span data-no-translate="true">${I18.lang==='en'?'Month':'Месяц'}</span><select id="cBirthdayMonth" aria-label="Месяц"><option value="">Месяц</option>${Array.from({length:12},(_,i)=>{const v=String(i+1).padStart(2,'0');return `<option value="${v}" ${v===month?'selected':''}>${v}</option>`;}).join('')}</select></label><button type="button" class="btn ghost" id="cBirthdayClear" aria-label="Очистить дату">×</button></div></div>`;}
function rolePowerInput(e,k,p){const v=e.roles[k][p];return `<label class="role-power-input">${rolePowerLabel(p)}<input class="nf" data-role-power="${k}.${p}" type="text" inputmode="numeric" autocomplete="off" value="${v?esc(grp(v)):''}" placeholder="${rolePowerLabel(p)}" aria-label="${roleLabel(k)} — ${rolePowerLabel(p)}"></label>`}
function roleEdit(e){const en=I18.lang==='en';return `<section class="role-panel role-editor" data-no-translate="true"><div class="role-editor-title">${en?'Combat specializations':'Боевые специализации'}</div><div class="role-options">${ROLE_KEYS.map(k=>`<label class="role-check role-${k}"><input type="checkbox" role="switch" aria-label="${roleLabel(k)}" data-role-toggle="${k}" ${e.roles[k].enabled?'checked':''}>${roleIcon(k)}<span class="role-toggle-copy"><strong>${roleLabel(k)}</strong><small><span class="role-state-off">${en?'Inactive':'Не выбрано'}</span><span class="role-state-on">${en?'Active':'Выбрано'}</span></small></span><span class="role-switch" aria-hidden="true"></span></label>`).join('')}</div>${ROLE_KEYS.filter(k=>e.roles[k].enabled).map(k=>`<section class="role-panel role-loadout role-${k}">${roleHeading(k)}<div class="role-unit">${roleUnitTitle(false)}${rolePowerInput(e,k,'power')}<div class="role-pair">${[0,1].map(j=>heroSlot(k,j,e.roles[k].heroes[j])).join('')}</div></div><div class="role-unit">${roleUnitTitle(true)}${rolePowerInput(e,k,'beastPower')}<div class="role-pair">${[0,1].map(j=>beastSlot(k,j,e.roles[k].beasts[j])).join('')}</div></div></section>`).join('')}</section>`}
function roleHeroes(i){return typeof i==='string'?cEdit.roles[i].heroes:(cEdit.heroes[i]||[])}
function roleBeasts(i){return typeof i==='string'?cEdit.roles[i].beasts:(cEdit.beasts[i]||[])}
function pickerContext(i,j,beast=false){const en=I18.lang==='en';return `${typeof i==='string'?roleLabel(i):(en?'Squad':'Отряд')+' '+(i+1)}, ${beast?(en?'beast':'зверь'):(en?'hero':'герой')} ${j+1}`}
function badgeHQ(type){
 const paths={awake:'M12 2l3 7 7 3-7 3-3 7-3-7-7-3 7-3z M4 3v4m-2-2h4M20 17v4m-2-2h4',squad:'M3 4l9-2 9 2v8q-1 6-9 10-8-4-9-10z M7 9l5-3 5 3M7 14l5-3 5 3',id:'M7 3h10l4 4v13H3V7z M7 16h10 M12 6l1 3 3 1-3 1-1 3-1-3-3-1 3-1z'};
 return '<svg class="jusGlyph" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round" stroke-linecap="round"><path d="'+paths[type]+'"/></svg>';
}
function squadChoice(e){
 const selected=e.und?'u':String(e.squads.length);
 return `<fieldset class="squadChoice" data-no-translate="true"><legend>${L2('Сколько отрядов выделит игрок?','How many squads will the player send?')}</legend>
 ${['1','2','3','4','5','0','u'].map((v,i)=>`<label class="${i>4?'altCount':''}"><input type="radio" name="jusCount" value="${v}" ${v===selected?'checked':''}><span>${i===5?L2('0 · Вне команд','0 · No teams'):i===6?L2('Не определился','Undecided'):v}</span></label>`).join('')}</fieldset>`;
}
$('#cEdit').addEventListener('change',ev=>{
 if(cEdit && ['cRank','cActive'].includes(ev.target.id)) $('#cEdit .ahead').dataset.unit=$('#cActive').checked?'idle':$('#cRank').value;
 const el=ev.target;if(!cEdit||el.name!=='jusCount')return;
 const y=el.closest('fieldset').getBoundingClientRect().top;
 const backup=cEdit.savedSquads??=[];
 readCardEdit();
 for(let i=0;i<cEdit.squads.length;i++)backup[i]=[cEdit.squads[i],cEdit.heroes[i],cEdit.beasts[i],cEdit.beastPowers[i]];
 cEdit.und=el.value==='u';
 const n=Number(el.value)||0;
 ['squads','heroes','beasts','beastPowers'].forEach((key,j)=>cEdit[key]=Array.from({length:n},(_,i)=>backup[i]?.[j]??([0,[],['',''],0][j])));
 renderCardEdit();
 const field=$('#cEdit .squadChoice');
 $('#cardEditScroll').scrollTop+=field.getBoundingClientRect().top-y;
 field.querySelector(':checked').focus({preventScroll:true});
});
function awakenList(c){
 return [...new Set((Array.isArray(c?.awakened)?c.awakened:[]).filter(n=>typeof n==='string').map(n=>heroOf(n)?.n).filter(Boolean))].slice(0,20);
}
function awakeName(n){return esc(I18.lang==='en'?T(n):n)}
function myAwake(nick){
 if(admin)return null;
 try{const a=JSON.parse(localStorage.getItem('jus-awake:'+cardId(nick)));return Array.isArray(a)?awakenList({awakened:a}):null}catch{return null}
}
function awakeBlock(c,editing=false,nick=''){
 const local=editing?null:myAwake(nick),names=local??awakenList(c);
 return `<section class="awakeBlock" data-no-translate="true">
 <div class="artLine fireLine"><span class="profileScenery" aria-hidden="true"></span><strong>${badgeHQ('awake')}${L2('Пробуждённые герои','Awakened heroes')}</strong><b>${names.length} / 20</b></div>
 ${names.length?`<div class="awChosen">${names.map(n=>`<button type="button" class="${editing?'awRemove':'hchip'}" ${editing?'data-remove-aw':'data-hero'}="${esc(n)}" aria-label="${editing?L2('Убрать ','Remove '):''}${awakeName(n)}"><img alt="" src="${heroSrc(heroOf(n),!editing)}"><span>${awakeName(n)}</span>${editing?'<i>×</i>':''}</button>`).join('')}</div>`:`<p>${L2('Герои пока не указаны','No heroes listed yet')}</p>`}
 ${editing||!admin?`<div class="awActions"><button type="button" data-open-aw="${editing?'edit':'local'}">＋ ${L2('Выбрать героев','Select heroes')}</button>${!editing&&names.length?'<button type="button" data-copy-aw>'+L2('Скопировать список','Copy list')+'</button>':''}${local?'<button type="button" data-reset-aw>'+L2('Вернуть данные альянса','Restore alliance list')+'</button>':''}</div>`:''}
 ${!admin&&!editing?`<p>${L2('Личный выбор хранится в этом браузере. Чтобы обновить профиль, откройте «Альянс» → «Заполнить свою карточку».','Your selection stays in this browser. To update your profile, go to Alliance → Update my player card.')}</p>`:''}
 </section>`;
}
function refreshAwake(edit){
 const block=$(edit?'#cEdit .awakeBlock':'#pcProfile .awakeBlock');
 queueMicrotask(()=>{if(edit)dUpdate();else{dAwake();const count=$('#pcStats>div:nth-child(3) b');if(count)count.textContent=(myAwake(card.nick)??awakenList(cardOfNick(card.nick))).length}});if(block)block.outerHTML=edit?awakeBlock(cEdit,true):awakeBlock(cardOfNick(card.nick),false,card.nick);
}
function chooseAwake(edit){
 const d=document.createElement('dialog');d.id='awPicker';d.dataset.noTranslate='true';d.setAttribute('aria-labelledby','awTitle');
 const chosen=new Set(edit?cEdit.awakened:myAwake(card.nick)??awakenList(cardOfNick(card.nick)));
 d.innerHTML=`<header class="artLine fireLine"><span class="profileScenery" aria-hidden="true"></span><strong id="awTitle">${badgeHQ('awake')}${L2('Пробуждённые герои','Awakened heroes')}</strong><button type="button" class="awClose" aria-label="${L2('Закрыть','Close')}">×</button></header>
 <div class="awSearch"><input type="search" aria-label="${L2('Поиск героя','Search heroes')}" placeholder="${L2('Найти по имени','Search by name')}"><button type="button" aria-pressed="false">${L2('Выбранные','Selected')}</button></div>
 ${edit?`<details class="awImport"><summary>${L2('Вставить список игрока','Paste player list')}</summary><input placeholder="${L2('Имена через запятую','Comma-separated names')}"><button type="button">${L2('Применить','Apply')}</button></details>`:''}
 <div class="awList"></div><footer><span role="status"></span><button type="button">${edit?L2('Готово','Done'):L2('Сохранить у себя','Save locally')}</button></footer>`;
 document.body.append(d);
 const find=s=>d.querySelector(s),grid=find('.awList'),query=find('input'),filter=find('.awSearch button');
 let only=false;
 const status=msg=>find('[role=status]').textContent=msg||L2('Выбрано ','Selected ')+chosen.size+' / 20';
 function paint(){
  const q=hnorm(query.value);
  const items=HEROES.filter(h=>(!only||chosen.has(h.n))&&(!q||hnorm(h.n).includes(q)||hnorm(T(h.n)).includes(q)||h.f.includes(q)));
  grid.innerHTML=groupedHeroes(items,h=>`<button type="button" data-aw="${esc(h.n)}" aria-pressed="${chosen.has(h.n)}"><span class="hpt"><img src="${heroSrc(h)}" alt="" loading="lazy"></span><span class="awCaption">${awakeName(h.n)}</span></button>`)||'<p>'+L2('Нет героев для показа','No heroes to show')+'</p>';
  grid.scrollTop=0;
  status();
 }
 query.oninput=paint;
 filter.onclick=()=>{only=!only;filter.setAttribute('aria-pressed',String(only));paint()};
 grid.onclick=e=>{
  const b=e.target.closest('[data-aw]');if(!b)return;
  const n=b.dataset.aw;
  if(chosen.has(n))chosen.delete(n);
  else if(chosen.size===20)return status(L2('Можно выбрать до 20 героев','Select up to 20 heroes'));
  else chosen.add(n);
  b.setAttribute('aria-pressed',String(chosen.has(n)));if(only)paint();status();
 };
 if(edit&&playerSession)find('.awImport summary').textContent=L2('Вставить свой список','Paste your list');
 if(edit)find('.awImport button').onclick=()=>{
  const vals=find('.awImport input').value.split(/[,;]+/).map(x=>x.trim()).filter(Boolean);
  const names=new Set(vals.map(v=>HEROES.find(h=>hnorm(h.n)===hnorm(v)||hnorm(T(h.n))===hnorm(v))?.n));
  if(!names.size||names.has(undefined)||names.size>20)return status(L2('Проверьте имена и количество','Check names and count'));
  chosen.clear();names.forEach(n=>chosen.add(n));query.value='';only=true;filter.setAttribute('aria-pressed','true');paint();
 };
 find('.awClose').onclick=()=>d.close();
 find('footer button').onclick=()=>{
  if(edit)cEdit.awakened=[...chosen];
  else try{localStorage.setItem('jus-awake:'+cardId(card.nick),JSON.stringify([...chosen]))}catch{return status(L2('Не удалось сохранить','Could not save'))}
  d.close();refreshAwake(edit);
 };
 d.onclose=()=>d.remove();paint();d.showModal();if(matchMedia('(pointer:fine)').matches)query.focus();
}
document.addEventListener('click',async e=>{
 const b=e.target.closest('.awakeBlock button');if(!b)return;
 if(b.dataset.openAw)chooseAwake(b.dataset.openAw==='edit');
 if(b.dataset.removeAw&&cEdit){cEdit.awakened=cEdit.awakened.filter(n=>n!==b.dataset.removeAw);refreshAwake(true)}
 if(b.hasAttribute('data-reset-aw')){localStorage.removeItem('jus-awake:'+cardId(card.nick));refreshAwake(false)}
 if(b.hasAttribute('data-copy-aw')){
 const s=(myAwake(card.nick)??awakenList(cardOfNick(card.nick))).join(', ');
 try{await navigator.clipboard.writeText(s);b.textContent=L2('Скопировано','Copied')}catch{prompt(L2('Скопируйте список','Copy list'),s)}
 }
});

function renderCardEdit(){
  const box = $('#cEdit');
  if ((!admin&&!playerSession) || !cEdit) { closeCardEditor(); box.innerHTML = ''; return; }
  const e = cEdit;
  const rows = e.squads.map((v, i) => { const hh = e.heroes[i] || []; return `<div class="sqrow"><div class="squad-edit-title"><span class="n">${i+1}</span>${I18.lang==='en'?'Squad':'Отряд'}</div><div class="role-unit">${roleUnitTitle(false)}<label class="role-power-input">${I18.lang==='en'?'Squad power':'Мощь отряда'}<input class="nf" data-sqp="${i}" type="text" inputmode="numeric" autocomplete="off" value="${v ? esc(grp(v)) : ''}" placeholder="Мощь отряда ${i+1}" aria-label="Мощь отряда ${i+1}"></label><div class="sqh">${[0, 1].map(j => heroSlot(i, j, hh[j])).join('')}</div></div><div class="role-unit">${roleUnitTitle(true)}<div class="beast-edit"><label class="role-power-input">${I18.lang==='en'?'Beast power':'Мощь зверя'}<input class="nf" data-bp="${i}" type="text" inputmode="numeric" autocomplete="off" value="${e.beastPowers?.[i]?esc(grp(e.beastPowers[i])):''}" placeholder="${I18.lang==='en'?'Beast power':'Мощь зверя'}" aria-label="${I18.lang==='en'?'Beast power':'Мощь зверя'}"></label><div class="beast-names">${[0,1].map(j=>beastSlot(i,j,e.beasts?.[i]?.[j]||'')).join('')}</div></div></div></div>`; }).join('');
  box.innerHTML = `<section class="admin tedit pce"><div class="ahead" data-unit="${e.active===false?"idle":e.rank||"R3"}"><span class="profileScenery" aria-hidden="true"></span><div><span class="badge"><i></i>${e.isNew ? 'Новый игрок' : 'Карточка игрока'}</span><label class="player-nick-label" data-no-translate="true">${I18.lang==='en'?'Nickname':'Никнейм'}<input class="tname" id="cNick" value="${esc(e.nick)}" maxlength="40" aria-label="Ник игрока" placeholder="${e.isNew ? 'Ник нового игрока' : 'Ник игрока'}" autocomplete="off"></label><p id="profileCtx" data-no-translate="true">${e.isNew?(I18.lang==='en'?'Enter the player’s in-game nickname.':'Укажите игровой ник.'):(I18.lang==='en'?'Changing the nickname updates rankings and teams.':'Изменение ника обновит рейтинг и команды.')}</p></div></div>
    <div id="dEdit" class="dBox" data-no-translate="true"></div><div class="player-top-grid"><section class="card-edit-panel profile-panel"><h3 class="card-edit-heading" data-no-translate="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 21v-2a7 7 0 0 0-14 0v2"/><circle cx="13" cy="7" r="4"/></svg>${I18.lang==='en'?'Profile and troop type':'Профиль и тип войск'}</h3><div class="cnt"><span class="cntl">Тип войск</span>${ddHtml('tr', e.troops || '', 'Не указан', [{v:'', label:'Не указан'}].concat(Object.entries(TROOPS).map(([v, label]) => ({v, label}))))}</div>
    <div class="avrow">${e.avatar ? `<img class="pcav big" src="${e.avatar}" alt="">` : '<span class="pcav big none">нет</span>'}<div><b>Логотип игрока</b><div class="row"><label class="btn ghost avpick">Загрузить картинку<input id="cAvFile" type="file" accept="image/*" hidden></label>${e.avatar ? '<button class="btn ghost" id="cAvDel" type="button">Убрать</button>' : ''}</div></div></div>
    </section><section class="card-edit-panel time-panel"><h3 class="card-edit-heading" data-no-translate="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg>${I18.lang==='en'?'Prime time':'Прайм-тайм'}</h3>${primeEditor(e.primeSlots)}<div id="dHours"></div>
    </section></div>
    <section class="card-edit-panel profile-panel"><h3 class="card-edit-heading" data-no-translate="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 21v-2a7 7 0 0 0-14 0v2"/><circle cx="13" cy="7" r="4"/></svg>${I18.lang==='en'?'Player details':'Основные данные'}</h3><div class="rank-edit">${birthdayPicker(e.birthday)}<label>Ранг в альянсе<select id="cRank">${Object.entries(ALLIANCE_RANKS).map(([r,l])=>`<option value="${r}" ${r===(e.rank||'R3')?'selected':''}>${r} — ${l}</option>`).join('')}</select></label><label class="rank-check"><input type="checkbox" id="cActive" ${e.active===false?'checked':''}><span class="status31" data-no-translate="true">${L2('Неактивный игрок альянса','Inactive alliance member')}</span><span class="role-switch" aria-hidden="true"></span></label><p class="note" data-no-translate="true">${I18.lang==='en'?'Inactive members are excluded from the public roster and new events. History is kept.':'Неактивный игрок скрыт из основного состава и рейтинга. В новые события он не попадёт. История сохранится.'}</p></div></section>

    ${roleEdit(e)}
    ${awakeBlock(e,true)}
    <section class="card-edit-panel squadHQ"><div class="artLine squadLine" data-no-translate="true"><span class="profileScenery" aria-hidden="true"></span><strong>${badgeHQ('squad')}${L2('Боевые отряды','Combat squads')}</strong></div>${squadChoice(e)}${e.und ? '<p class="note offnote">Игрок ещё не решил, сколько отрядов выделит.</p>' : e.squads.length ? '' : '<p class="note offnote">Игрок не участвует в командах: в списке команд его выбрать нельзя.</p>'}
    ${rows}</section>
    <div class="row card-edit-actions"><button class="btn" id="cSave" type="button">Сохранить карточку</button><button class="btn ghost" id="cCancel" type="button">Отмена</button>${e.exists ? `<button class="btn ghost danger" id="cDel" type="button">${e.off ? 'Удалить игрока' : 'Очистить карточку'}</button>` : ''}</div></section>`;
 if(playerSession){
  $('#cNick').readOnly=true;
  box.querySelector('#profileCtx').textContent=L2('Ник, ранг и статус в альянсе меняет администратор.','Only the admin can change name, rank and participation.');
  $('#cRank').disabled=true;$('#cActive').disabled=true;$('#cDel')?.remove();
  if(playerSession.preview)$('#cSave').textContent=L2('Завершить предпросмотр','End preview');
 }
 box.querySelector('.squadHQ')?.insertAdjacentHTML('afterbegin','<p class="round31">'+L2('Мощь отрядов, зверей, гарнизона и осады округляется вниз до 50 000.','Squad, beast, garrison and siege power rounds down to the nearest 50,000.')+'</p>');
 dUpdate();
}
$('.ced-emblem').innerHTML=badgeHQ('id');
let inviteEnabled=false,playerSession=null,inviteBusy=false;
const cardService='https://jus-cards.valeriinezh.workers.dev';
const localDemo=admin&&STATIC;
const adminStoreKey=location.search==='?snapshot=archipelago09'?'jus:admin:archipelago09':location.search==='?snapshot=20261222'?'jus:admin:snapshot:20261222':'jus:admin:local:v1';
const cardsBackup='https://cards.justicesurviving.ru';
let chosenCardsHost=cardService;
async function cardsFetch(host,path,payload,ms){
 const ctrl=new AbortController(),timer=setTimeout(()=>ctrl.abort(),ms);
 try{
 const r=await fetch(host+'/'+path,{method:payload?'POST':'GET',credentials:'omit',cache:'no-store',redirect:'error',signal:ctrl.signal,...(payload?{headers:{'Content-Type':'application/json'},body:JSON.stringify(payload)}:{})});
 if(!r.ok)throw {status:r.status};
 return await r.json()
 }finally{clearTimeout(timer)}
}
async function cardRequest(path,payload){
 const host=chosenCardsHost,other=host===cardService?cardsBackup:cardService;
 try{return await cardsFetch(host,path,payload,25000)}
 catch(err){
 if(err.status || path==='manage')throw err;
 try{
 const check=await cardsFetch(other,'ready',null,9000);
 if(check.ready===true){
 chosenCardsHost=other;
 if(path==='ready')return check;
 err.switched=true;
 }
 }catch{}
 throw err
 }
}
function cardsFailure(err,save){
 if(err.status)return 'HTTP '+err.status+' · '+(err.status===400?L2('Проверьте данные карточки или настройки сервиса.','Check card data or service settings.'):err.status===403?L2('Проверьте ник, пароль и доступ.','Check nickname, password and access.'):L2('Ошибка сервиса карточек.','Card service error.'));
 const reason=err.name==='AbortError'?L2('Время ожидания истекло.','Request timed out.'):err.name==='SyntaxError'?L2('Неожиданный ответ сервера.','Unexpected server response.'):L2('Нет подтверждения от сервера.','No server confirmation.');
 return reason+' '+(err.switched?L2('Резервный адрес доступен. Повторите попытку.','Backup available. Try again.'):save?L2('Не закрывайте форму. Проверьте сеть.','Keep the form open. Check your network.'):L2('Проверьте сеть или откройте cards-test.html','Check your network or open cards-test.html'));
}
function inviteBar(){
 const bar=$('#collectHQ');bar.hidden=false;
 const t=L2;
 bar.innerHTML=admin?`<label class="collectSwitch"><input type="checkbox" role="switch" ${inviteEnabled?'checked':''} ${inviteBusy?'disabled':''}><span></span><b>${t('Собрать информацию по карточкам игроков','Collect player card information')}</b></label><small>${inviteEnabled?t('Приглашение включено','Invitation on'):t('Приглашение выключено','Invitation off')}</small><button type="button">${t('Предпросмотр','Preview')}</button>`:`<button type="button">${t('Заполнить свою карточку','Update my player card')}</button><small>${t('Понадобится личный пятизначный код','Your five-digit code is required')}</small>`;
 bar.querySelector('button').onclick=()=>inviteDialog(admin||playerView);
 if(!admin)return;
 bar.querySelector('input').onchange=async e=>{
 const value=e.target.checked;if(inviteBusy)return;
 inviteBusy=true;e.target.disabled=true;bar.querySelector('small').textContent=t('Сохраняем…','Saving…');
 try{
 if(localDemo){const next={...SNAP,collectCards:value};localStorage.setItem(adminStoreKey,JSON.stringify(next));SNAP=next}
 else{
 if(value){
   try{
    if((await cardRequest('ready')).ready!==true)throw Error();
   }catch(error){
    const reason=error.status===503?t('Проверьте доступ Worker к data.json и секреты GH_TOKEN, PINS.','Check Worker access to data.json and GH_TOKEN, PINS secrets.'):
     error.status===400?t('Проверьте формат JSON в PINS.','Check the JSON format in PINS.'):
     t('Проверьте адрес workers.dev и подключение к сети.','Check the workers.dev address and network connection.');
    toast(t('Карточки · ','Cards · ')+(error.status?'HTTP '+error.status+' · ':'')+reason,true);
    return;
   }
  }
 
 await ghCommit(data=>{data.collectCards=value},value?'JUS · открыть сбор карточек':'JUS · завершить приглашение');
 }
 inviteEnabled=value;
 }catch(err){toast(err.code?errText(err):t('Сервис карточек недоступен. Проверьте Cloudflare.','Check the card service on Cloudflare.'),true)}
 finally{inviteBusy=false;inviteBar()}
 };
}
function inviteDialog(preview=false){
 if($('#joinHQ')||playerSession)return;
 const t=L2,d=document.createElement('dialog');d.id='joinHQ';d.dataset.noTranslate='true';d.setAttribute('aria-labelledby','joinTitle');
 d.innerHTML=`<header class="artLine"><span class="profileScenery" aria-hidden="true"></span><div><small>JUS  /  ${preview?t('ПРЕДПРОСМОТР','PREVIEW'):t('АЛЬЯНС','ALLIANCE')}</small><h2 id="joinTitle">${t('Карточка игрока','Player card')}</h2></div><button type="button" aria-label="${t('Закрыть','Close')}" class="joinX">×</button></header>
 <div class="joinBody"><div class="joinCopy"><strong>${t('Друзья, привет!','Hello, friends!')}</strong>
 <p>${t('Заполните, пожалуйста, свою карточку. Это займёт всего пару минут.','Please take a couple of minutes to fill out your player card.')}</p>
 <p>${t('Расскажите, какие у вас отряды и когда вам удобно играть. Так нам будет проще собрать команды для <b>Острова</b> и <b>Архипелага</b>.','Knowing your squads and when you like to play helps us put together teams for <b>Island</b> and <b>Archipelago</b>.')}</p>
 <p>${t('А ещё ваша карточка поможет нам вместе продумать тактику для <b>Помпей</b>. Спасибо за помощь!','For <b>Pompeii</b>, this information helps us plan our strategy together. Thanks for your help!')}</p>
 <p>${t('Обновить карточку можно в любой момент в разделе <a class="joinAlliance" href="#roster">«Альянс»</a>.','You can update your card anytime in <a class="joinAlliance" href="#roster">Alliance</a>.')}</p></div>
 <button type="button" class="joinSelect" aria-expanded="false">${t('Выбрать ник','Select nickname')} <span>⌄</span></button>
 <div class="joinOptions" hidden><input type="search" aria-label="${t('Найти игрока','Find player')}" placeholder="${t('Поиск по нику','Search nicknames')}"><div class="joinList"></div></div>
 <form hidden autocomplete="off"><label>${t('Пятизначный пароль','Five-digit password')}<input name="pin" inputmode="numeric" autocomplete="off" type="password" maxlength="5" pattern="[0-9]{5}" required placeholder="• • • • •"></label>
 <small></small><button class="joinGo">${t('Открыть карточку','Open card')}</button></form>
 <div role="status"></div><button type="button" class="joinLater">${t('Заполнить позже','Maybe later')}</button></div>`;
 document.body.append(d);
 const find=s=>d.querySelector(s),sel=find('.joinSelect'),options=find('.joinOptions'),list=find('.joinList'),search=find('[type=search]'),form=find('form'),pin=find('[name=pin]'),msg=find('[role=status]');
 let current='',demo='';
 d.onclose=()=>{pin.value='';d.remove()};
 find('.joinAlliance').onclick=e=>{
  if(e.ctrlKey||e.metaKey||e.shiftKey||e.altKey)return;
  e.preventDefault();d.close();unit.tab=0;jump2('roster');
  const title=$('#tCardsPane h2');title.tabIndex=-1;title.focus({preventScroll:true});
 };
 find('.joinX').onclick=find('.joinLater').onclick=()=>d.close();
 const names=playerNicks().map(x=>x.nick).filter(activePlayer);
 const row=n=>{const src=avatarOf(n)||SEED_AV[n.toLowerCase()];return (src?`<img alt="" src="${esc(src)}">`:'<i>'+esc(n[0])+'</i>')+'<b>'+esc(n)+'</b><small>'+rankOf(n)+'</small>'};
 function show(){list.innerHTML=['R5','R4','R3'].map(r=>{
 const group=names.filter(n=>rankOf(n)===r&&hnorm(n).includes(hnorm(search.value)));
 return group.length?`<h3>${r} · ${group.length}</h3>`+group.map(n=>`<button type="button" data-id="${names.indexOf(n)}">${row(n)}</button>`).join(''):''
 }).join('')||t('Игрок не найден','No players found');list.scrollTop=0}
 const manualEntry=()=>matchMedia('(pointer: coarse), (hover: none), (any-pointer: coarse), (max-width: 768px)').matches;
 search.oninput=show;
 sel.onclick=()=>{options.hidden=!options.hidden;sel.setAttribute('aria-expanded',String(!options.hidden));form.hidden=!options.hidden||!current;msg.textContent='';if(!options.hidden){search.value='';show();if(manualEntry())sel.focus({preventScroll:true});else search.focus()}};
 list.onclick=e=>{
 const b=e.target.closest('[data-id]');if(!b)return;
 current=names[+b.dataset.id];pin.value='';sel.innerHTML=row(current)+'<span>⌄</span>';sel.click();
 demo=preview?String(10000+Math.floor(Math.random()*90000)):'';
 find('form small').textContent=preview?t('Тестовый код для предпросмотра · ','Preview code · ')+demo:t('Код выдаёт администратор альянса. Данные карточки видны на сайте.','Ask your alliance admin for the code. Card details are public.');
 if(manualEntry())sel.focus({preventScroll:true});else pin.focus()
 };
 pin.oninput=()=>{pin.value=pin.value.replace(/\D/g,'');msg.textContent=''};
 form.onsubmit=async e=>{
 e.preventDefault();if(!current||!/^\d{5}$/.test(pin.value)||sel.disabled)return;
 const secret=pin.value;pin.value='';sel.disabled=pin.disabled=find('.joinGo').disabled=true;msg.textContent=t('Проверяем…','Checking…');
 try{
 if(preview&&secret!==demo)throw {status:403};
 const c=preview?cards.get(cardId(current)):(await cardRequest('open',{nick:current,pin:secret})).card;
 if(!d.open)return;
 if(!preview){if(!c||cardId(c.nick)!==cardId(current))throw Error();cards.set(cardId(current),c)}
 playerSession={nick:current,preview,pin:preview?'':secret,version:c?.updated??0};
 d.close();openCardEdit(current)
 }catch(err){playerSession=null;msg.textContent=err.status===403?t('Проверьте ник и пароль.','Check nickname and password.'):err.status===429?t('Слишком много попыток. Попробуйте позже.','Too many attempts. Try later.'):cardsFailure(err,false)}
 finally{sel.disabled=pin.disabled=find('.joinGo').disabled=false;if(d.open&&!manualEntry())pin.focus()}
 };
 d.showModal()
}
async function submitProfile(body){
 const s=playerSession,btn=$('#cSave');btn.disabled=true;
 try{
 if(!s.preview){
 const {nick,active,rank,updated,primeFrom,primeTo,...patch}=body;
 const {card}=await cardRequest('save',{nick:s.nick,pin:s.pin,version:s.version,patch});
 if(!card||cardId(card.nick)!==cardId(s.nick))throw Error();
 cards.set(cardId(s.nick),card);
 try{if(JSON.stringify(myAwake(s.nick))===JSON.stringify(card.awakened))localStorage.removeItem('jus-awake:'+cardId(s.nick))}catch{}
 }
 if(!s.preview)dClear();cancelProfile();render();toast(s.preview?L2('Предпросмотр завершён. Данные не изменены.','Preview ended. No changes saved.'):L2('Карточка сохранена','Card saved'))
 }catch(err){btn.disabled=false;toast(err.status===409?L2('Карточка изменилась. Откройте её заново.','Card changed. Reopen it.'):err.status===429?L2('Слишком много попыток. Повторите позже.','Too many attempts. Try later.'):cardsFailure(err,true),true)}
}
function cancelProfile(){playerSession=null;cEdit=null;closeCardEditor();$('#cEdit').replaceChildren()}

const unit={tab:0,f:{},zone:0,hour:null,panel:'',check:'',expand:false};
function unitLog(entries){
 if(!admin)return;
 try{const k=adminStoreKey+'.audit';localStorage.setItem(k,JSON.stringify([...entries.map(([nick,action])=>({nick,action,time:Date.now()})),...JSON.parse(localStorage.getItem(k)||'[]')].slice(0,250)))}catch{toast(L2('Журнал недоступен','Log unavailable'),true)}
}
function unitProfile(n){
 const c=cleanCard(cards.get(cardId(n.nick))),mask=c.primeSlots.reduce((a,r)=>a|primeMask(r),0);
 const missing=[!c.troops&&L2('тип войск','troops'),!mask&&L2('прайм-тайм','prime time'),!c.out&&!c.squads.length&&L2('отряды','squads'),...c.squads.map((v,i)=>!v&&L2('мощь отряда ','power of squad ')+(i+1))].filter(Boolean);
 const pct=dProgress(c).pct;
 return {...n,c,mask,rank:c.rank,tr:c.troops||n.troops||'',pow:c.squads.reduce((a,b)=>a+b,0),missing,pct,stale:c.updated?Date.now()-c.updated>=2592000000:pct>0,state:pct===100?'full':pct?'part':'blank',honors:[],awake:c.awakened.length}
}
function unitHonors(active){
 const t=L2,log=new Map(active.map(p=>[axKey(p.nick),[]]));
 const events=[...boards.values()].filter(b=>['island','archipelago'].includes(b.event)&&boardFilled(b)).sort((a,b)=>a.date.localeCompare(b.date));
 events.forEach((b,i)=>{
  const list=b.players.map(cleanPlayer).filter(p=>p.nick),top=Math.max(...list.map(p=>p.points));
  for(const p of list)log.get(axKey(p.nick))?.push({...p,idx:i,win:p.points>0&&p.points===top});
 });
 active.forEach(p=>{
 const h=log.get(axKey(p.nick));
 p.wins=h.filter(x=>x.win).length;
 p.streak=h.length>=5&&h.slice(-5).every((x,i)=>x.idx===events.length-5+i)?5:0;
 const powers=h.filter(x=>x.power>0);p.growth=powers.length>1?powers.at(-1).power-powers.at(-2).power:0;
 for(const k of ROLE_KEYS)p[k]=p.c.roles[k].enabled?p.c.roles[k].power:0
 });
 return [
 ['wins','rank',t('Легенда JUS','JUS legend'),t('Больше всего первых мест по очкам на Острове и Архипелаге','Most first places by points on Island and Archipelago')],
 ['garrison','shield',t('Страж альянса','Guardian'),t('Самый мощный гарнизон','Highest garrison power')],
 ['siege','swords',t('Разрушитель','Destroyer'),t('Максимальная мощь осады','Highest siege power')],
 ['pow','team',t('Ударная сила','Strike force'),t('Самая высокая сумма мощи отрядов','Highest total squad power')],
 ['streak','users',t('Ветеран','Veteran'),t('Участие в пяти последних событиях подряд','Attended all five latest events')],
 ['growth','chart',t('Прорыв','Breakthrough'),t('Максимальный прирост БР между последними двумя замерами на событиях','Largest combat power gain between last two recorded values')],
 ['awake','target',t('Пробуждение','Awakening'),t('Больше всего пробуждённых героев','Most awakened heroes')]
 ].map(([k,icon,name,rule],i)=>{
 const best=Math.max(0,...active.map(p=>p[k])),people=active.filter(p=>best&&p[k]===best);
 people.forEach(p=>p.honors.push({name,icon,i}));
 return {name,icon,i,rule,people,value:best?fmtBig(best):'—'}
 })
}
function unitBirthday(p,now){
 if(!p.c.birthday)return null;
 const [d,m]=p.c.birthday.split('.').map(Number),today=Date.UTC(now.getFullYear(),now.getMonth(),now.getDate());
 for(let y=now.getFullYear();y<=now.getFullYear()+8;y++){
 const b=Date.UTC(y,m-1,d);if(b>=today&&new Date(b).getUTCDate()===d)return {...p,days:(b-today)/86400000}
 }
}

function unitRender(){

 const u=unit,t=L2,all=playerNicks().map(unitProfile),a=all.filter(p=>p.c.active),n=a.length,honors=unitHonors(a),power=ps=>axSum(ps,p=>p.pow);
 if(!admin){u.check='';if(selectedRank==='idle')selectedRank=''}
 const h=i=>String((i+24)%24).padStart(2,'0')+':00',hourName=i=>h(i+u.zone),zone=u.zone?t('МСК','MSK'):'UTC';
 const troop=k=>({archer:t('Стрелки','Archers'),infantry:t('Пехота','Infantry'),cavalry:t('Всадники','Cavalry')})[k]||t('Не указан','Unknown');
 const titles=[t('Состав','Roster'),t('Боевой потенциал','Combat potential'),t('Прайм-тайм','Prime time'),t('Достижения','Honors')];
 const listFor=k=>a.filter(p=>k===p.state||({all:true,pow:p.pow>0,awake:p.awake,stale:p.stale,garrison:p.c.roles.garrison.enabled,siege:p.c.roles.siege.enabled})[k]);
 const stats=[['all','users',t('Активные игроки','Active players'),n],['pow','team',t('Мощь отрядов','Squad power'),power(a)?fmtBig(power(a)):'—'],...ROLE_KEYS.map((k,i)=>[k,i?'swords':'shield',roleLabel(k),listFor(k).length]),['awake','target',t('Пробуждённые герои','Awakened heroes'),axSum(a,p=>p.awake)],['full','chart',t('Карточки заполнены','Complete profiles'),n?Math.round(listFor('full').length*100/n)+'%':'—']];
 const status={full:t('Заполнены','Complete'),part:t('Частично','Partial'),blank:t('Не заполнены','Empty'),stale:t('Обновить','Review')};
 const heroes=[...new Set(a.flatMap(p=>p.c.awakened))].sort((x,y)=>a.filter(p=>p.c.awakened.includes(y)).length-a.filter(p=>p.c.awakened.includes(x)).length);
 const btn=(act,label,on=false)=>`<button type="button" data-u="${esc(act)}" aria-pressed="${on}">${label}</button>`;
 const note=s=>`<p class="unNote">${s}</p>`;
 const who=p=>`<button type="button" class="unWho" data-u="nick:${esc(p.nick)}">${ddAv(p.nick,'unAv')}<b>${esc(p.nick)}</b></button>`;
 const rows=(people,info=p=>p.pow?fmtBig(p.pow):'—')=>people.length?`<div class="unRows">${people.map(p=>`<div>${who(p)}<span>${info(p)}</span>${admin?btn('edit:'+p.nick,t('Править','Edit')):''}</div>`).join('')}</div>`:note(t('Нет подходящих игроков','No matching players'));
 const medal=m=>`<span class="unCoin c${m.i}" title="${m.name}">${ico2(m.icon)}</span>`;
 const badges=p=>`<div class="unMedals" data-no-translate="true">${p.honors.map(m=>btn('honor:'+m.i,medal(m)+`<span class="sr">${m.name}</span>`)).join('')}</div>`;

 const select=(k,text,choices)=>`<label>${text}<select data-uf="${k}"><option value="">${t('Все','All')}</option>${choices.map(([v,label])=>`<option value="${esc(String(v))}" ${String(v)===u.f[k]?'selected':''}>${label}</option>`).join('')}</select></label>`;
 const criteria=[['tr',t('Тип войск','Troops'),Object.keys(TROOPS).map(k=>[k,troop(k)])],['tier',t('Уровень','Tier'),TIERS.map(k=>[k,k])],['role',t('Роль','Role'),[...ROLE_KEYS.map(k=>[k,roleLabel(k)]),['both',t('Обе роли','Both')]]],['sq',t('Отряды','Squads'),Array.from({length:6},(_,i)=>[i,i])],['hero',t('Пробуждённый герой','Awakened hero'),HEROES.map(({n:v})=>[v,awakeName(v)])],['hour',t('Прайм-тайм','Prime time')+' · '+zone,Array.from({length:24},(_,i)=>[(i+24-u.zone)%24,h(i)])]];
 const f=u.f;
 const match=p=>(!f.tr||p.tr===f.tr)&&(!f.tier||p.tier===f.tier)&&(!f.role||(f.role==='both'?ROLE_KEYS.every(k=>p.c.roles[k].enabled):p.c.roles[f.role].enabled))&&(!f.sq||(+f.sq===0?p.c.out:p.c.squads.length===+f.sq))&&(!f.hero||p.c.awakened.includes(f.hero))&&(!f.hour||p.mask&(1<<+f.hour));
 const root=$('#tCardsPane');
 let head=$('#unHead');if(!head){head=document.createElement('div');head.id='unHead';head.dataset.noTranslate='true';root.prepend(head)}
 let area=$('#unArea');if(!area){area=document.createElement('div');area.id='unArea';area.dataset.noTranslate='true';$('#collectHQ').after(area)}
 const menu=stats.map(([k,ic,name,value])=>btn('stat:'+k,`<span>${ico2(ic)}${name}</span><strong>${value}</strong>`,u.panel===k)).join('');
 const nav=titles.map((label,i)=>btn('tab:'+i,`<i style="background-image:url('unit-tab-${i}.webp')"></i><b>${label}</b>`,u.tab===i)).join('');
 head.innerHTML=`<div class="unStats">${menu}</div><div id="unDrill"></div><nav class="unNav">${nav}</nav>`;
 if(u.panel){
 const ps=listFor(u.panel),label=stats.find(x=>x[0]===u.panel)?.[2];
 $('#unDrill').innerHTML=`<div class="unPanel"><div class="unLine"><h3>${label} · ${ps.length}</h3>${btn('close',t('Закрыть','Close'))}</div>${rows(ps.sort((p,q)=>q.pow-p.pow),p=>u.panel==='awake'?p.awake:ROLE_KEYS.includes(u.panel)?p[u.panel]?fmtBig(p[u.panel]):'—':u.panel==='full'?p.pct+'%':p.pow?fmtBig(p.pow):'—')}</div>`
 }
 const roster=u.tab===0;
 root.querySelector('.thead').hidden=!roster;$('#collectHQ').hidden=!roster;$('#cGrid').hidden=!roster;
 if($('#rankFilters'))$('#rankFilters').hidden=!roster;
 const heading=(name,body)=>`<section class="unPanel"><h3>${name}</h3>${body}</section>`;


 let html='';
 const pending=a.filter(p=>p.pct<100||p.stale);
 const stamp=x=>Number(x)?new Date(+x).toLocaleDateString(LOC()):t('Дата неизвестна','Date unknown');
 if(roster){
 if(admin){
 const days=a.map(p=>unitBirthday(p,new Date())).filter(Boolean).sort((a,b)=>a.days-b.days).slice(0,5);
 let audit=[];try{audit=JSON.parse(localStorage.getItem(adminStoreKey+'.audit')||'[]')}catch{}
 const events=[t('Создание','Created'),t('Правка','Edited'),t('Вернули в состав','Reactivated'),t('Перенесли в неактивные','Deactivated'),t('Удаление','Removed'),t('Сброс результатов','Reset results')];
 html+=`<details class="unPanel" id="unManage" ${u.expand?'open':''}><summary>${t('Управление карточками','Profile management')} · ${pending.length} ${t('к проверке','to review')}</summary>
 <div class="unActions">${Object.entries(status).map(([k,v])=>btn('check:'+k,v+' · '+listFor(k).length,u.check===k)).join('')}</div>
 ${note(t('Для заполнения нужны тип войск, время игры и мощь всех отрядов либо отметка об их отсутствии. «Обновить» — карточки без даты или старше 30 дней.','Complete profiles need troop type, play times and squad powers or explicit opt-out. Review includes undated or 30-day-old profiles.'))}
 ${rows(u.check?listFor(u.check):a,p=>p.pct+'% · '+stamp(p.c.updated)+'<br>'+ (p.missing.join(', ')||t('Карточка заполнена','Profile complete')))}
 ${btn('copy',t('Скопировать список к проверке','Copy review list')+' · '+pending.length)}
 <details><summary>${t('Ближайшие дни рождения','Upcoming birthdays')}</summary>${rows(days,p=>p.c.birthday+' · '+(p.days?t('через ','in ')+p.days+t(' дн.',' days'):t('сегодня','today')))}</details>
 <details><summary>${t('История изменений','Change history')}</summary>${note(t('Последние 250 изменений администратора в этом браузере с момента обновления.','Last 250 admin changes in this browser since the upgrade.'))}<div class="unRows">${audit.map(x=>`<div><b>${esc(x.nick)}</b><span>${events[x.action]} · ${new Date(x.time).toLocaleString(LOC())}</span></div>`).join('')||note(t('Изменений пока нет','No changes yet'))}</div></details></details>`
 }
 const count=Object.values(f).filter(Boolean).length;
 html+=`<div class="unActions">${btn('filters',t('Фильтры','Filters')+(count?' · '+count:''),u.filters)}${count||selectedRank||cQ?btn('reset',t('Сбросить','Reset')):''}</div>`+(u.filters?`<div class="unSelect">${criteria.map(v=>select(...v)).join('')}</div>`:'');

 }
 if(u.tab===1){
 const dist=[...Object.keys(TROOPS),''].map(k=>{
 const ps=a.filter(p=>p.tr===k);return btn('tr:'+k,`<b>${troop(k)} · ${ps.length}</b><strong>${fmtBig(power(ps))}</strong><i style="--pct:${100*ps.length/(n||1)}%"></i>`,u.tr===k)
 }).join('');
 const catalog=[...heroes,...HEROES.map(x=>x.n).filter(x=>!heroes.includes(x))];
 const owners=catalog.map(v=>btn('hero:'+v,`<img loading="lazy" src="${heroSrc(heroOf(v),true)}" alt=""><b>${awakeName(v)} · ${a.filter(p=>p.c.awakened.includes(v)).length}</b>`,u.hero===v)).join('');
 html=heading(t('Распределение войск','Troop distribution'),note(t('Число игроков и суммарная мощь отрядов. Выберите тип войск, чтобы увидеть состав.','Player count and squad power. Select troops to view players.'))+`<div class="unDist">${dist}</div>`+(u.tr!==undefined?rows(a.filter(p=>p.tr===u.tr)):''))+
 heading(t('Пробуждённые герои','Awakened heroes'),owners?note(t("Число рядом с портретом показывает, сколько игроков указали этого героя. Нажмите на портрет, чтобы увидеть список.","Select a portrait to see the players who reported this hero."))+`<div class="unHeroes">${owners}</div>`+(u.hero?`<h4>${awakeName(u.hero)}</h4>`+rows(a.filter(p=>p.c.awakened.includes(u.hero)),p=>p.rank):''):note(t('Пока никто не указал героев','No heroes reported yet')))+
 `<div class="unPair">${ROLE_KEYS.map(k=>heading(roleLabel(k),listFor(k).sort((p,q)=>q[k]-p[k]).map(p=>`<div class="unLine">${who(p)}<b>${p[k]?fmtBig(p[k]):'—'}</b></div><div class="unTags">${p.c.roles[k].heroes.filter(Boolean).map(heroChip).join('')}${p.c.roles[k].beasts.filter(Boolean).map(v=>`<span>${beastImage(v)}${esc(beastLabel(v))}</span>`).join('')}</div>`).join('')||note(t('Роль пока не указана','No players yet')))).join('')}</div>`
 }
 if(u.tab===2){
 const buckets=Array.from({length:24},(_,i)=>a.filter(p=>p.mask&(1<<i))),sums=buckets.map(power),hi=Math.max(...sums),lo=Math.min(...sums),peak=Math.max(...buckets.map(x=>x.length));
 const at=u.hour??(hi?sums.indexOf(hi):buckets.findIndex(ps=>ps.length===peak));
 const clock=(i)=>hourName(i)+'–'+hourName(i+1);
 const extremes=hi&&hi!==lo?`<div class="unActions">${[hi,lo].map((v,i)=>btn('hour:'+sums.indexOf(v),(i?t('Минимум','Low'):t('Пик мощности','Peak'))+' · '+clock(sums.indexOf(v))+' · '+fmtBig(v))).join('')}</div>`:'';
 html=heading(t('Прайм-тайм','Prime time')+' · '+zone,`<div class="unActions">${btn('tz:0','UTC',!u.zone)}${btn('tz:3',t('МСК','MSK'),!!u.zone)}</div>`+note(t('Указали время','Submitted hours')+' · '+a.filter(p=>p.mask).length+'/'+n+'. '+t('Заявленное расписание. Высота столбца показывает число игроков.','Declared schedule. Bar height shows player count.'))+extremes+
 `<div class="unHours">${buckets.map((_,j)=>{const i=(24+j-u.zone)%24;return btn('hour:'+i,`<b>${buckets[i].length}</b><i style="--pct:${buckets[i].length/(peak||1)*100}%"></i>${h(j).slice(0,2)}`,i===at)}).join('')}</div><h4>${clock(at)} ${zone} · ${buckets[at].length} ${t('игр.','players')} · ${t('Мощь','Power')} ${sums[at]?fmtBig(sums[at]):'—'}</h4>`+rows(buckets[at].slice().sort((x,y)=>y.pow-x.pow)))
 }
 if(u.tab===3)html=`<div class="unHonors">${honors.map(m=>heading(medal(m)+m.name,note(m.rule)+(m.people.length?rows(m.people,()=>m.value):note(t('Пока нет победителя','Not yet awarded'))))).join('')}</div>`;
 area.innerHTML=html;

 if($('#unManage'))$('#unManage').ontoggle=e=>{if(e.target.isConnected)u.expand=e.target.open};
 root.onchange=e=>{
 const x=e.target.dataset;
 if(x.uf){u.f[x.uf]=e.target.value;renderCards()}

 };


 root.onclick=async e=>{
 const b=e.target.closest('[data-u]');if(!b)return;
 const [key,...rest]=b.dataset.u.split(':'),v=rest.join(':');
 if(key==='nick'){
 const p=all.find(p=>p.nick===v);if(!p)return;
 return openCard(v);
 }
 if(key==='honor'){const m=honors[+v];const d=document.createElement('dialog');d.className='unAward';d.innerHTML=`<button aria-label="${t('Закрыть','Close')}">×</button>${medal(m)}<h3>${m.name}</h3>${note(m.rule)}<strong>${m.value}</strong>`;document.body.append(d);d.querySelector('button').onclick=()=>d.close();d.onclose=()=>d.remove();d.showModal();return}
 if(key==='edit'&&admin)return openCardEdit(v);
 if(key==='stat')u.panel=u.panel===v?'':v;
 if(key==='close')u.panel='';
 if(key==='tab'){u.tab=+v;u.panel=''}

 if(key==='filters')u.filters=!u.filters;
 if(key==='reset'){u.f={};selectedRank='';$('#cQ').value=cQ=''}
 if(key==='tr')u.tr=u.tr===v?undefined:v;
 if(key==='hero')u.hero=u.hero===v?'':v;
 if(key==='tz')u.zone=+v;
 if(key==='hour')u.hour=+v;
 if(admin){
 if(key==='check'){u.expand=true;u.check=u.check===v?'':v}


 if(key==='copy'){
 const s=pending.map(p=>p.nick+' — '+(p.missing.join(', ')||status.stale)).join('\n');
 if(!s)return toast(t('Все карточки заполнены','All profiles complete'));
 try{await navigator.clipboard.writeText(s);toast(t('Список скопирован','Copied'))}catch{window.prompt(t('Скопируйте список','Copy this list'),s)}return
 }

 }
 renderCards();
 const next=[...root.querySelectorAll('[data-u]')].find(x=>x.dataset.u===b.dataset.u);next?.focus({preventScroll:true})
 };
 return {roster,all,match,card:p=>playerCard(p.nick,cards.get(cardId(p.nick)),!!p.off,p.tr).replace('</article>',badges(p)+'</article>')};

}

let selectedRank='';
function renderCards(){
  inviteBar();if(!admin){if(!playerSession)cEdit=null; if(selectedRank==='idle')selectedRank=''; }
  renderCardEdit();
  const dashboard=unitRender();
  if(!dashboard.roster)return;
  const q=cQ.trim().toLowerCase();
  const groups={R5:[],R4:[],R3:[]};
  if(admin)groups.idle=[];
  for(const n of dashboard.all){
    if(!dashboard.match(n))continue;
    if(q&&!n.nick.toLowerCase().includes(q))continue;
    if(activePlayer(n.nick)) groups[rankOf(n.nick)].push(n);
    else if(admin) groups.idle.push(n);
  }
  const names={R5:L2('Лидер альянса','Alliance leader'),R4:L2('Офицеры альянса','Alliance officers'),R3:L2('Воины альянса','Alliance warriors'),idle:L2('Неактивные игроки','Inactive players')};
  const ranks=Object.keys(groups);
  const total=[groups.R5,groups.R4,groups.R3].reduce((a,b)=>a+b.length,0);
  $('#cAdd').hidden=!admin||!!cEdit;
  let filters=$('#rankFilters');
  if(!filters){filters=document.createElement('div');filters.id='rankFilters';$('#cGrid').before(filters)}
  filters.dataset.noTranslate='true';
  filters.innerHTML=['',...ranks].map(r=>`<button type="button" data-group="${r}" aria-pressed="${selectedRank===r}">${r==='idle'?names.idle:r||L2('Основной состав','Main roster')} <b>${r?groups[r].length:total}</b></button>`).join('');
  filters.onclick=e=>{
    const b=e.target.closest('button');if(!b)return;
    const key=b.dataset.group;
    selectedRank=key===selectedRank?'':key;
    renderCards();
    filters.querySelector('[data-group="'+key+'"]')?.focus({preventScroll:true});
  };
  const sections=ranks.map((r,i)=>{
    const members=groups[r],inactive=r==='idle';
    if(inactive&&selectedRank!=='idle')return '';
    if(selectedRank&&selectedRank!==r||!members.length&&!selectedRank)return '';
    const html=members.map(dashboard.card).join('');
    return `<section class="rank-section section-${r}" aria-labelledby="unit-${r}">
      <div class="unitArt" data-no-translate="true">
        <img src="alliance-${i}.webp?v=unit26" width="1536" height="252" alt="">
        <div><span>${inactive?L2('Только для администратора','Admin only'):r}</span>
        <h3 id="unit-${r}">${names[r]}</h3>
        <small>${L2('Игроков','Players')} · ${members.length}</small></div>
      </div>
      ${inactive? `<p class="returnHint" data-no-translate="true">${L2('Чтобы вернуть игрока в состав, выключите «Неактивный игрок альянса» в его карточке и сохраните изменения.','To restore a player, turn off Inactive alliance member in their profile and save.')}</p>`:''}
      ${html?`<div class="rank-grid tgrid">${html}</div>`:`<p class="note" data-no-translate="true">${q?L2('Нет совпадений','No matches'):L2('В этой группе нет игроков','No players in this group')}</p>`}
    </section>`;
  }).join('');
  $('#cGrid').innerHTML=sections||`<p class="note" role="status" data-no-translate="true">${!loaded?L2('Загружаем игроков…','Loading players…'):q?L2('Нет совпадений','No matches'):L2('В этой группе нет игроков','No players in this group')}</p>`;
  masonry();
}
// карточки разной высоты не растягиваются по строке: следующие встают в свободное место (порядок слева направо сохраняется)
function masonry(){
  const g = $('#cGrid'); if (!g) return;
  const gap = 20, unit = 4;
  for (const c of g.querySelectorAll('.rank-grid > .pc')) { c.style.gridRowEnd = ''; const h = c.getBoundingClientRect().height; c.style.gridRowEnd = 'span ' + Math.max(1, Math.ceil((h + gap) / unit)); }
}
{ let mq = 0; const again = () => { cancelAnimationFrame(mq); mq = requestAnimationFrame(masonry); };
  addEventListener('resize', again); addEventListener('load', again);
  if (window.ResizeObserver) { const ro = new ResizeObserver(again); ro.observe($('#cGrid')); new MutationObserver(() => { for (const c of $('#cGrid').querySelectorAll('.rank-grid > .pc')) ro.observe(c); }).observe($('#cGrid'), {childList:true}); }
  $('#cGrid').addEventListener('load', again, true); }
let cardEditorPosition=null;
function openCardEditor(){
  const d=$('#cardEditDialog'); if(d.open)return;
  cardEditorPosition={x:window.scrollX,y:window.scrollY,trigger:document.activeElement};
  document.documentElement.classList.add('ced-lock');
  d.showModal(); $('#cardEditScroll').scrollTop=0; $('#cedClose').focus({preventScroll:true});
  d.append($('#toast'));
}
function closeCardEditor(){
  const d=$('#cardEditDialog'); if(!d.open)return;
  if(ddOpen && d.contains(ddOpen)) ddClose();
  const pos=cardEditorPosition; cardEditorPosition=null;
  document.body.append($('#toast')); d.close();
  document.documentElement.classList.remove('ced-lock');
  if(pos){const restore=()=>{window.scrollTo({left:pos.x,top:pos.y,behavior:'instant'});};restore();requestAnimationFrame(()=>{restore();requestAnimationFrame(restore)});if(pos.trigger?.isConnected)pos.trigger.focus({preventScroll:true});}
}
function cancelCardEditor(){if($('#cSave')?.disabled||$('#cDel')?.disabled)return;if(dDirty&&!playerSession?.preview&&!confirm(L2('Закрыть без сохранения в профиле? Изменения останутся в черновике этой вкладки, если он доступен.','Close without saving the profile? Your draft stays in this tab if available.')))return;if(playerSession)return cancelProfile();cEdit=null;renderCards();}
$('#cedClose').addEventListener('click',cancelCardEditor);
$('#cardEditDialog').addEventListener('cancel',e=>{e.preventDefault();cancelCardEditor()});
$('#cardEditDialog').addEventListener('click',e=>{if(e.target===e.currentTarget){const r=e.currentTarget.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)cancelCardEditor()}});
function openCardNew(){
  cEdit = {awakened:[],roles:cleanRoles(null),birthday:'',rank:'R3', active:true, nick:'', isNew:true, exists:false, off:true, avatar:'', troops:'', und:true, squads:[], heroes:[], beastPowers:[], beasts:[], primeSlots:[{from:'',to:''}]};
  dStart();renderCardEdit(); openCardEditor();
  if(!matchMedia('(pointer: coarse), (hover: none)').matches) $('#cNick')?.focus({preventScroll:true});
}
function openCardEdit(nick){
  const c = cards.get(cardId(nick)), cc = c ? cleanCard(c) : null;
  cEdit = {awakened:awakenList(cc),roles:cleanRoles(cc),birthday:cleanBirthday(cc?.birthday),rank:rankOf(nick), active:activePlayer(nick), nick, orig:nick, exists:!!c, off:!ratingNicks().some(n => n.nick.toLowerCase() === nick.trim().toLowerCase()), avatar:avatarOf(nick), troops:troopFor(nick), und:!(cc && (cc.out || cc.squads.length)), squads:cc && cc.squads.length ? cc.squads.slice() : [], heroes:cc && cc.squads.length ? cc.heroes.map(h => h.slice()) : [], beastPowers:cc?.beastPowers?.slice()||[], beasts:cc?.beasts?.map(a=>a.slice())||[], primeSlots:cc?.primeSlots.length?cc.primeSlots:[{from:'',to:''}]};
  dStart();renderCardEdit(); openCardEditor();
}
$('#cEdit').addEventListener('change', e => {if(e.target.id==='cBirthdayMonth'){const d=$('#cBirthdayDay'), old=d.value;d.innerHTML=birthdayDayOptions(e.target.value,old);}});
$('#cEdit').addEventListener('click', e => {if(e.target.closest('#cBirthdayClear')){ $('#cBirthdayMonth').value=''; $('#cBirthdayDay').innerHTML=birthdayDayOptions('',''); if(cEdit)cEdit.birthday=''; }});
$('#cEdit').addEventListener('change',e=>{const k=e.target.dataset.roleToggle;if(!cEdit||!ROLE_KEYS.includes(k))return;readCardEdit();cEdit.roles[k].enabled=e.target.checked;renderCardEdit();});
function readCardEdit(){
  if (!cEdit) return;
  for(const el of document.querySelectorAll('#cEdit [data-role-power]')){const [k,p]=el.dataset.rolePower.split('.');if(ROLE_KEYS.includes(k)&&['power','beastPower'].includes(p))cEdit.roles[k][p]=rolePowerValue(el.value)}
  const bd=$('#cBirthdayDay'), bm=$('#cBirthdayMonth'); if(bd&&bm)cEdit.birthday=(bd.value||bm.value)?bd.value+'.'+bm.value:'';
  cEdit.rank = $('#cRank')?.value || cEdit.rank || 'R3';
  if($('#cActive')&&!playerSession)cEdit.active=!$('#cActive').checked;
  cEdit.nick = ($('#cNick')?.value ?? cEdit.nick).trim();
  const inp = [...document.querySelectorAll('#cEdit [data-sqp]')];
  cEdit.squads = inp.map(i => Number(String(i.value).replace(/\D/g, '')) || 0);
  cEdit.heroes = cEdit.squads.map((_, i) => (cEdit.heroes?.[i] || []).filter(Boolean));
  cEdit.beastPowers=cEdit.squads.map((_,i)=>Number(String(document.querySelector(`[data-bp="${i}"]`)?.value||'').replace(/\D/g,''))||0);
  cEdit.beasts=cEdit.squads.map((_,i)=>[0,1].map(j=>(document.querySelector(`[data-bn="${i}.${j}"]`)?.value||'').trim()));
}
async function saveCard(){
  readCardEdit(); const e = cEdit; if (!e) return;
  if(e.birthday && !cleanBirthday(e.birthday)){toast('Выберите день и месяц рождения или очистите дату',true);return;}
  if (e.isNew) {
    if (!e.nick) { toast('Впишите ник игрока', true); $('#cNick')?.focus(); return; }
    const k = e.nick.toLowerCase();
    if (ratingNicks().some(n => n.nick.toLowerCase() === k) || cards.has(cardId(e.nick))) { toast('Игрок с таким ником уже есть — найдите его в списке и нажмите «Править»', true); return; }
  }
  const primeSlots=[];
  let occupied=0;
  for(const [i,r] of e.primeSlots.entries()){
    if(!r.from&&!r.to)continue;
    const mask=r.from&&r.to?primeMask(r):0;
    if(!mask||(mask&occupied)){
      const message=!r.from||!r.to?L2('Укажите оба часа','Select both hours'):!mask?L2('Начало и конец совпадают','Start and end are the same'):L2('Интервалы пересекаются','Intervals overlap');
      toast(L2('Интервал ','Interval ')+(i+1)+' · '+message,true);
      const el=$('#cEdit [data-window="'+i+'"][data-endpoint="'+(!r.from?'from':'to')+'"]');
      el?.focus();return;
    }
    occupied|=mask;
    primeSlots.push({...r});
  }
  const renaming = !e.isNew && e.nick !== e.orig;
  if (!e.isNew && !e.nick) { toast('Впишите ник игрока', true); $('#cNick')?.focus(); return; }
  if (renaming && nickTaken(e.nick, e.orig)) { toast('Игрок с таким ником уже есть — выберите другой ник', true); $('#cNick')?.focus(); return; }
  if (!db&&!playerSession) { toast('Нет подключения',true);return; }
  for (let i = 0; i < e.heroes.length; i++) { const h = e.heroes[i].map(x => x.toLowerCase()); if (h.length > 1 && h[0] === h[1]) { toast(`В отряде ${i+1} выбран один и тот же герой дважды`, true); return; } }
  const und = e.und || false, sqs = und ? [] : e.squads.slice(0, CARD_SQ_MAX);
  const id = cardId(e.nick), body = {awakened:awakenList(e),roles:cleanRoles(e),birthday:cleanBirthday(e.birthday),rank:e.rank, active:e.active, nick:e.nick, squads:sqs, heroes:sqs.map((_, i) => (e.heroes[i] || []).slice(0, HERO_MAX)), beastPowers:sqs.map((_,i)=>e.beastPowers?.[i]||0), beasts:sqs.map((_,i)=>e.beasts?.[i]||['','']), out:!und && !sqs.length, primeSlots, primeFrom:primeSlots[0]?.from||'', primeTo:primeSlots[0]?.to||'', avatar:e.avatar || '', troops:troopOf(e.troops), updated:Date.now()};
  const previous=cleanCard(cards.get(cardId(e.orig||'')));
  for(const key of ['squads','beastPowers'])body[key]=body[key].map((v,i)=>previous[key][i]===v?v:floorPower(v));
  for(const key of ROLE_KEYS)for(const field of ['power','beastPower'])if(body.roles[key][field]!==previous.roles[key][field])body.roles[key][field]=floorPower(body.roles[key][field]);
  if(playerSession)return submitProfile(body);
  const changedStatus=!e.isNew&&activePlayer(e.orig)!==body.active;
  const b = $('#cSave'); b.disabled = true;
  try {
    if (renaming) await renameEverywhere(e.orig, e.nick, {card:false});
    await db.collection('cards').doc(id).set(body); cards.set(id, body);
    unitLog([[body.nick,e.isNew?0:changedStatus?(body.active?2:3):1]]);
    if (renaming && cardId(e.orig) !== id) { await db.collection('cards').doc(cardId(e.orig)).delete(); cards.delete(cardId(e.orig)); }
    dClear();cEdit = null; closeCardEditor();render();
    if(st.event==='roster' && changedStatus){
      toast(body.active?L2('Игрок возвращён в основной состав','Player returned to the active roster'):L2('Игрок перенесён в «Неактивные»','Player moved to inactive'));
      return;
    }
    toast(renaming ? `Ник изменён на «${body.nick}» — в рейтинге, командах и карточке` : 'Карточка сохранена');
  }
  catch(err) { b.disabled = false; toast(errText(err), true); }
}
async function deleteCard(){
  const e = cEdit; if (!e) return;
  const b = $('#cDel'); if (b.dataset.arm !== '1') { b.dataset.arm = '1'; b.textContent = e.off ? 'Точно удалить?' : 'Точно очистить?'; setTimeout(() => { if (b.isConnected) { b.dataset.arm = ''; b.textContent = e.off ? 'Удалить игрока' : 'Очистить карточку'; } }, 4000); return; }
  b.disabled = true; const id = cardId(e.orig || e.nick);
  try { await db.collection('cards').doc(id).delete(); cards.delete(id); unitLog([[e.orig,4]]);dClear(); cEdit = null; renderCards(); toast(e.off ? 'Игрок удалён' : 'Карточка очищена'); }
  catch(err) { b.disabled = false; toast(errText(err), true); }
}

$('#cQ').oninput = e => { cQ = e.target.value; renderCards(); };
$('#cAdd').onclick = openCardNew;
$('#cGrid').addEventListener('click', e => { const a = e.target.closest('[data-ca]'); if (a) openCardEdit(a.closest('.pc').dataset.nickCard); });
$('#cEdit').addEventListener('click', e => {
  if (e.target.closest('#cSave')) saveCard();
  else if (e.target.closest('#cCancel')) cancelCardEditor();
  else if (e.target.closest('#cDel')) deleteCard();
});
$('#cEdit').addEventListener('change', e => {
  if (e.target.id !== 'cAvFile' || !cEdit || !e.target.files[0]) return;
  const f = e.target.files[0], url = URL.createObjectURL(f), img = new Image();
  img.onload = () => {
    const k = Math.min(1, 256 / Math.max(img.width, img.height)), cv = document.createElement('canvas');
    cv.width = Math.max(1, Math.round(img.width * k)); cv.height = Math.max(1, Math.round(img.height * k));
    cv.getContext('2d').drawImage(img, 0, 0, cv.width, cv.height); URL.revokeObjectURL(url);
    let d = cv.toDataURL('image/webp', .88); if (!d.startsWith('data:image/webp')) d = cv.toDataURL('image/png');
    if (d.length >= 90000) { toast('Картинка слишком тяжёлая, возьмите меньше', true); return; }
    readCardEdit(); cEdit.avatar = d; renderCardEdit();
  };
  img.onerror = () => { URL.revokeObjectURL(url); toast('Не удалось открыть картинку', true); };
  img.src = url;
});
$('#cEdit').addEventListener('click', e => { if (e.target.closest('#cAvDel') && cEdit) { readCardEdit(); cEdit.avatar = ''; renderCardEdit(); } });
/* ---- выбор героя ---- */
let hpCtx = null;
const heroTaken = (i, j) => new Set(roleHeroes(i).filter((_, k) => k !== j).map(hnorm));
const HP_GROUPS = {"ranged": ["bard", "valeriya-moretti", "dzhek-bronte", "dzhuliya", "itan", "haron", "nova", "sedrik", "chun", "lui", "linn", "dzhonni-kerri", "nakano-maaya", "dzheykob", "sebastyan", "spektra", "sofi"], "rider": ["eren-yeger", "deril", "elena", "feliks", "maksvell", "bella", "cheyzi", "may-shiranui", "metok-co", "rik-layt", "rubina", "ketrin-katastrofa", "sintiya-katastrofa", "sven-shefer", "dzhanet-layt", "dzhonatan"], "infantry": ["ammara", "kassius", "eylin-volt", "zhyulen", "marko-i-eri", "sakura", "bodala", "boyd-uorden", "eddi", "miyamoto-doichi", "riven", "stella", "robert", "raygoro", "peterson-grom", "tom", "rozaliya"], "general": ["klod-le-blan", "byanka-dreyk", "izabella-vinsens", "master-czin", "viktor-blekvud", "henk-yanovic", "li-sun-von", "petr-karelin"]};
const HP_LABELS = {ranged:['Стрелки','Ranged'],rider:['Всадники','Riders'],infantry:['Пехота','Infantry'],general:['Лидеры','Leaders']};
function groupedHeroes(list,renderHero){
  const en=I18.lang==="en";
  return Object.entries(HP_GROUPS).map(([key, ids]) => {
    const group = list.filter(h => ids.includes(h.f));
    if (!group.length) return '';
    return `<h3 class="hpgroup hpgroup-${key}"><span>${HP_LABELS[key][en ? 1 : 0]}</span><small>${group.length}</small></h3>` + group.map(renderHero).join('');
  }).join('');
}
function hpRender(){
  const q = hnorm($('#hpQ').value), cur = hnorm(roleHeroes(hpCtx.i)[hpCtx.j] || ''), taken = heroTaken(hpCtx.i, hpCtx.j);
  const list = HEROES.filter(h => !q || hnorm(h.n).includes(q) || hnorm(T(h.n)).includes(q));
  const en = I18.lang === 'en';
  const renderHero = h => { const n = hnorm(h.n), dis = taken.has(n);
    return `<button class="hpt${n === cur ? ' sel' : ''}${dis ? ' dis' : ''}" type="button" data-hp="${esc(h.n)}"${dis ? ' disabled' : ''} aria-label="${esc(h.n)}${dis ? ' — уже выбран в этом отряде' : ''}"><img src="${heroSrc(h)}" alt="" loading="lazy">${n === cur ? '<span class="tag">выбран</span>' : dis ? '<span class="tag">в отряде</span>' : ''}</button>`; };
  $('#hpGrid').innerHTML = list.length ? groupedHeroes(list,renderHero) : `<p class="hpnone">${en ? 'No matching heroes' : 'Такого героя нет в списке'}</p>`;
}

function hpOpen(i, j){
  readCardEdit(); hpCtx = {i, j};
  $('#hpS').textContent = pickerContext(i,j);
  $('#hpQ').value = ''; hpRender();
  const cur = roleHeroes(i)[j]; $('#hpClear').hidden = !cur;
  const touch = matchMedia('(pointer: coarse), (hover: none)').matches;
  $('#hpQ').autofocus = !touch;
  $('#hpClose').autofocus = touch;
  $('#heroPick').showModal(); $('#hpGrid').scrollTop = 0; $('#heroPick').scrollTop = 0;
  if (!touch) $('#hpQ').focus({preventScroll:true});
}
function hpSet(name){
  if (!hpCtx || !cEdit) return;
  const {i, j} = hpCtx; if(typeof i==='string'){cEdit.roles[i].heroes[j]=name;closeDlg($('#heroPick'));renderCardEdit();return;} const arr = (cEdit.heroes[i] = (cEdit.heroes[i] || []).slice());
  const cur = arr.slice(0, 2); while (cur.length < 2) cur.push('');
  cur[j] = name;
  cEdit.heroes[i] = cur.filter(Boolean).slice(0, HERO_MAX);
  closeDlg($('#heroPick')); renderCardEdit();
  setTimeout(() => document.querySelector(`#cEdit [data-hs="${i}.${Math.min(j, cEdit.heroes[i].length)}"]`)?.focus?.({preventScroll:true}), 0);
}
function heroShow(name){ const h = heroOf(name); if (!h) return; $('#hvImg').src = heroSrc(h, true); $('#hvImg').alt = h.n; $('#heroView').showModal(); }
$('#hpQ').addEventListener('input', hpRender);
$('#hpGrid').addEventListener('click', e => { const b = e.target.closest('[data-hp]'); if (b && !b.disabled) hpSet(b.dataset.hp); });
$('#hpClear').onclick = () => hpSet('');
$('#hpClose').onclick = () => closeDlg($('#heroPick'));
$('#hvClose').onclick = () => closeDlg($('#heroView'));
for (const id of ['heroPick', 'heroView']) $('#' + id).addEventListener('click', e => { if (e.target === e.currentTarget) closeDlg(e.currentTarget); });
$('#cEdit').addEventListener('click', e => { const b = e.target.closest('[data-hs]'); if (b && cEdit) { const [i, j] = b.dataset.hs.split('.').map(v=>ROLE_KEYS.includes(v)?v:Number(v)); hpOpen(i, j); } });
document.addEventListener('click', e => { const b = e.target.closest('button.hchip[data-hero]'); if (b) { e.stopPropagation(); heroShow(b.dataset.hero); } }, true);
$('#cEdit').addEventListener('input', e => { if (e.target.matches('[data-sqp],[data-bp],[data-role-power]')) e.target.value = grp(e.target.value); });
function floorPower(v){return Math.floor(rolePowerValue(v)/50000)*50000}
$('#cEdit').addEventListener('change',e=>{
 const el=e.target;if(!cEdit||!el.matches('[data-sqp],[data-bp],[data-role-power]')||!el.value)return;
 el.value=grp(floorPower(el.value));readCardEdit();dUpdate()
},true);

let lastRanking=null;
let analytics=false,lastEvent='island',editing=false;
const L2=(ru,en)=>I18.lang==='en'?en:ru;
const ico2=k=>'<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="'+({
shield:'M12 2 3 5v7q0 6 9 10 9-4 9-10V5Z M8 10l4 4 4-4',
rank:'M8 3h8v6a4 4 0 0 1-8 0Z M8 5H3q0 6 5 6m8-6h5q0 6-5 6m-4 2v7m-5 1h10',
users:'M15 7a4 4 0 1 1-8 0 4 4 0 0 1 8 0M3 21v-2a6 5 0 0 1 6-5h4a6 5 0 0 1 6 5v2M18 4q6 3 0 7m2 3q3 1 3 6',
team:'M2 7l10-5 10 5-10 5ZM2 12l10 5 10-5M2 17l10 5 10-5',
chart:'M4 20v-6m5 6V9m5 11v-8m5 8V4',
edit:'M4 16 17 3l4 4L8 20l-5 1ZM14 6l4 4',
down:'M12 3v12m-5-5 5 5 5-5M3 16v5h18v-5',
target:'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0M16 12a4 4 0 1 1-8 0 4 4 0 1 1 8 0M12 12 22 2',
warn:'M12 3 1 21h22ZM12 10v4m0 3v.1',
undo:'M4 4v7h7M4 11a9 9 0 1 1 2 8',
swords:'M3 3l5 1 12 15M3 3l1 5 15 12m-4 0 5-5M4 19l5-5m6-6 4-4 2-1-1 5-3 3M4 15l5 5',
head:'M3 15v-4a9 9 0 1 1 18 0v5M3 12h4v8H3ZM17 12h4v8h-4Z'
})[k]+'"/></svg>';
$('#barIn').append($('.topbar'));


const radioDefaults={
 lolka:true,max:true,
 lolkaURL:'https://lolka.gg/0g4DtxXe9',maxURL:'https://max.ru/join/-swa69emBCRagJtT4B_epvd2bLpk_EKYemqRWRZtH-w',
 ru:'Отключайте микрофон, если вокруг шумно.\nНа событиях слушайте координатора.\nДайте капитану закончить команду, прежде чем ответить.\nУважайте других игроков и их мнение.\nОскорбления и обсуждение политики запрещены.',
 en:'Mute your microphone when there is background noise.\nFollow the coordinator during events.\nLet captains finish giving instructions before speaking.\nRespect other players and their opinions.\nNo insults or political discussions.',
 announce:false,message:'',translation:'',start:'',end:'',revision:0
};
let radioData={},radioDraft=null,radioPreview=false,radioTimer,radioBusy=false,radioRead='';
function radioURL(value,key){
 try{const u=new URL(value);return u.protocol==='https:'&&!u.username&&!u.password&&!u.port&&u.pathname.length>1&&(key==='max'?u.hostname==='max.ru'&&/^\/join\/[^/]+/.test(u.pathname):['lolka.gg','lolka.app'].includes(u.hostname))?u.href:''}catch{return ''}
}
function radioTime(value){return Date.parse(value+':00+03:00')}
function radioActive(c,time=Date.now()){return !!(c.announce&&c.message&&time>=radioTime(c.start)&&time<radioTime(c.end))}
function radioDate(v){return new Date(radioTime(v)).toLocaleString(LOC(),{timeZone:'Europe/Moscow',day:'numeric',month:'short',hour:'2-digit',minute:'2-digit'})}
function radioBulletin(c,preview=false){
 const t=L2;
 if(!(radioActive(c)||preview&&c.announce&&c.message))return '';
 return `<article class="comNews"><strong>${ico2('head')}${t('Объявление альянса','Alliance bulletin')}</strong><p>${esc(I18.lang==='en'&&c.translation||c.message)}</p><small>${t('Показ','Visible')} · ${radioDate(c.start)} — ${radioDate(c.end)} ${t('МСК','MSK')}</small></article>`
}
function radioTick(){
 clearTimeout(radioTimer);
 const c={...radioDefaults,...radioData},now=Date.now(),active=radioActive(c,now),on=document.body.dataset.view==='voice';
 const key='jus.comm.seen',id=String(c.revision||c.start);
 try{radioRead=localStorage.getItem(key)||radioRead}catch{}
 if(on&&active&&!radioPreview&&!document.hidden){radioRead=id;try{localStorage.setItem(key,id)}catch{}}
 const b=$('#nav2 [data-go="voice"]');
 if(b){const fresh=active&&radioRead!==id;b.classList.toggle('comFresh',fresh);if(fresh)b.setAttribute('aria-label',L2('Связь, новое объявление','Comms, new announcement'));else b.removeAttribute('aria-label')}
 if(on&&!radioPreview&&$('#comNews'))$('#comNews').innerHTML=radioBulletin(c);
 const next=[radioTime(c.start),radioTime(c.end)].filter(n=>n>now).sort((a,b)=>a-b)[0];
 if(c.announce&&next)radioTimer=setTimeout(radioTick,Math.min(2147483000,next-now+50))
}
document.addEventListener('visibilitychange',radioTick);
function radioContent(c,preview){
 const t=L2,en=I18.lang==='en';
 const apple=/iPhone|iPad|iPod/i.test(navigator.userAgent)||navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1,android=/Android/i.test(navigator.userAgent);
 const store=(name,os,url,icon,best)=>`<a href="${url}" target="_blank" rel="noopener noreferrer" class="${best?'comBest':''}"><svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">${icon}</svg><span><small>${os}</small>${name}</span><b>↗</b></a>`;
 const stores=store('App Store','iPhone · iPad','https://apps.apple.com/ru/app/lolka/id6758314437','<path d="M17 1c0 3-2 5-5 5 0-3 2-5 5-5M21 16c-1 3-3 7-5 7-2 0-2-1-4-1s-3 1-4 1C4 23-1 11 5 7c3-2 5 0 7 0 2 0 5-3 9 1-4 2-4 7 0 8"/>',apple)+store('Google Play','Android','https://play.google.com/store/apps/details?id=com.lolka','<path fill="#50bfff" d="M3 2l10 10L3 22Z"/><path fill="#52d794" d="M4 1l13 7-4 4Z"/><path fill="#ffd351" d="M17 8l6 4-6 4-4-4Z"/><path fill="#ff6066" d="M4 23l13-7-4-4Z"/>',android)+store('RuStore','Android','https://www.rustore.ru/catalog/app/com.lolka','<rect width="24" height="24" rx="6" fill="#1481ff"/><path fill="white" d="M4 8l9 2v10l-9-2zm4-2 9 2v10l-2-1V9L8 7zm4-2 8 2v10l-2-1V7l-6-2z"/>',android);
 const link=(key,title,desc,action,logo)=>c[key]&&radioURL(c[key+'URL'],key)?`<article class="comChannel com-${key}"><div class="comArt"></div><div class="comBrand"><img src="${logo}" alt=""><h3>${title}</h3></div><p>${desc}</p><a class="comGo" href="${esc(radioURL(c[key+'URL'],key))}" target="_blank" rel="noopener noreferrer">${action}<span aria-hidden="true">↗</span></a></article>`:'';
 const cards=link('lolka','LOLKA',t('Голосовая связь для сборов и координации в бою.','Voice chat for rallies and combat coordination.'),t('Подключиться к серверу JUS','Join the JUS voice server'),'jus-7a854b359c1f2cf7.png')+link('max','MAX',t('Новости, объявления и повседневное общение альянса.','Alliance news, announcements and group chat.'),t('Вступить в группу JUS','Join the JUS group'),'jus-f20e9a4a7a6cc457.png');
 const steps=[
 [t('Установите LOLKA','Install LOLKA'),t('<b>Выберите магазин</b> для своего устройства.','<b>Choose the store</b> for your device.')],
 [t('Укажите ник','Set your nickname'),t('Игровой ник и имя в скобках.','Use your game nickname and name in parentheses.')+' <b>fATher (Валерий)</b>'],
 [t('Войдите на сервер','Join the server'),t('Нажмите <b>«Подключиться к серверу JUS»</b> и примите приглашение.','Select <b>“Join the JUS voice server”</b> and accept the invitation.')],
 [t('Включите уведомления','Turn on notifications'),t('<b>В Lolka — только важное, без спама.</b> Напомним, к какому времени собраться, и срочно предупредим, если чью-то базу могут сжечь.','<b>Only important alerts in Lolka. No spam.</b> We’ll remind you when to rally and warn you right away if someone’s base is at risk of being burned.')]];
 return `<header class="comHero"><div class="comArt"></div><div><div class="comEyebrow"><i></i> JUS · ${t('Радиоцентр','Radio station')}</div><h2>${t('Связь альянса','Alliance communications')}</h2><p>${t('Оставайся на связи. Действуй вместе.','Stay connected. Act together.')}</p></div></header>
 <div id="comNews" aria-live="polite">${radioBulletin(c,preview)}</div>
 <div class="comChannels">${cards||`<p>${t('Каналы временно отключены.','Channels are temporarily disabled.')}</p>`}</div>
 ${c.lolka?`<div class="comStores"><div><h3>${t('Скачать LOLKA','Download LOLKA')}</h3><small>${t('Российский аналог Discord','Russian alternative to Discord')}</small></div>${stores}</div>
 <details class="comFold"><summary>${ico2('head')}${t('Как подключиться к LOLKA?','How do I join LOLKA?')}</summary><div class="comSteps">${steps.map(([name,desc],i)=>`<article><div><i class="comArt"></i><b>0${i+1}</b></div><h4>${name}</h4><p>${desc}</p></article>`).join('')}</div></details>`:''}
`
}


function renderRadio(){
 const box=$('#comm'),t=L2,on=document.body.dataset.view==='voice';
 if(!on){radioPreview=false;box.replaceChildren();radioTick();return}
 const c={...radioDefaults,...radioData},d=radioDraft||c;
 const toggle=(k,label)=>`<label class="comSwitch"><input type="checkbox" name="${k}" ${d[k]?'checked':''}>${label}</label>`;
 const field=(k,label,type='url',count=400)=>`<label>${label}${type==='textarea'?`<textarea name="${k}" rows="${count>500?6:3}" maxlength="${count}">${esc(d[k])}</textarea>`:`<input name="${k}" type="${type}" maxlength="500" value="${esc(d[k])}">`}</label>`;
 box.innerHTML=(admin&&radioPreview?`<div class="comReturn"><b>${t('Предпросмотр для игрока','Player preview')}</b> <button id="comBack">${t('Вернуться к настройкам','Back to settings')}</button></div>`:'')+radioContent(radioPreview?d:c,radioPreview)+(admin&&!radioPreview?`<details class="comFold" id="comAdmin" ${radioDraft?'open':''}><summary>${ico2('edit')}${t('Настройки связи','Communication settings')}</summary>
 <form id="comForm" novalidate>
 ${localDemo?`<p>${t('В этой версии настройки сохраняются в текущем браузере.','Settings in this version are saved in this browser.')}</p>`:''}
 <div class="comFields">${['lolka','max'].map(k=>`<div>${toggle(k,k.toUpperCase())}${field(k+'URL',t('Ссылка-приглашение','Invitation link'))}</div>`).join('')}</div>

 ${toggle('announce',t('Показывать объявление','Enable announcement'))}
 <div class="comFields">${field('message',t('Текст объявления','Announcement'),'textarea')}${field('translation',t('Перевод на английский · необязательно','English translation · optional'),'textarea')}
 ${field('start',t('Начало показа · МСК','Show from · MSK'),'datetime-local')}${field('end',t('Скрыть · МСК','Hide at · MSK'),'datetime-local')}</div>
 <p role="status" id="comMsg"></p>
 <div class="comActions"><button type="submit">${t('Сохранить','Save')}</button><button type="button" id="comTest">${t('Предпросмотр','Preview')}</button><button type="button" id="comUndo">${t('Отменить изменения','Discard changes')}</button></div></form></details>`:'');
 radioTick();
 if(!admin)return;
 const back=()=>{radioPreview=false;renderRadio();$('#comAdmin').open=true;$('#comAdmin').scrollIntoView({block:'center'})};
 if(radioPreview){$('#comBack').onclick=back;return}
 const form=$('#comForm'),msg=$('#comMsg'),el=k=>form.elements.namedItem(k);
 const read=()=>{const v={...d};for(const x of form.elements)if(x.name)v[x.name]=x.type==='checkbox'?x.checked:x.value;return v};
 form.oninput=()=>{radioDraft=read();msg.textContent=''};
 const check=()=>{
 const v=read(),fail=(k,s)=>{msg.textContent=s;el(k).focus();el(k).setCustomValidity(s);el(k).reportValidity();el(k).setCustomValidity('');return null};
 for(const k of ['lolka','max'])if((v[k]||v[k+'URL'])&&!radioURL(v[k+'URL'],k))return fail(k+'URL',t('Нужна ссылка HTTPS на ','Enter an HTTPS invitation on ')+(k==='max'?'max.ru/join/':'lolka.gg/'));

 v.message=v.message.trim();v.translation=v.translation.trim();
 if(v.announce){
 if(!v.message)return fail('message',t('Введите текст объявления','Enter announcement text'));
 if(!Number.isFinite(radioTime(v.start)))return fail('start',t('Укажите начало показа','Set a start time'));
 if(!(radioTime(v.end)>Math.max(radioTime(v.start),Date.now())))return fail('end',t('Окончание должно быть позже начала и текущего времени.','End must be after the start and in the future.'))
 }
 v.revision=['message','translation','announce','start','end'].some(k=>v[k]!==c[k])?Date.now():c.revision;
 return v
 };
 $('#comTest').onclick=()=>{const v=check();if(!v)return;radioDraft=v;radioPreview=true;renderRadio();box.scrollIntoView()};
 $('#comUndo').onclick=()=>{radioDraft=null;back()};
 form.onsubmit=async e=>{
 e.preventDefault();if(!admin||radioBusy)return;
 const v=check();if(!v)return;
 radioBusy=true;for(const x of form.elements)x.disabled=true;
 try{
 if(localDemo){
 const cache=localStorage.getItem(adminStoreKey);if(!SNAP||cache&&cache!==JSON.stringify(SNAP))throw Error('reload');
 const next={...SNAP,communications:v,updated:Date.now()};
 localStorage.setItem(adminStoreKey,JSON.stringify(next));remember(SNAP);SNAP=next
 }else if(GH){await ghCommit(data=>{data.communications=v},'JUS · связь альянса')}
 else throw Error('unavailable');
 radioData=v;radioDraft=null;renderRadio();toast(t('Настройки связи сохранены','Communication settings saved'))
 }catch(err){msg.textContent=err.message==='reload'?t('Данные изменились. Обновите страницу.','Data changed. Reload the page.'):errText(err)}
 finally{radioBusy=false;for(const x of form.elements)x.disabled=false}
 }
}


const barNav=$('#nav2');
function jump2(id){
 if(location.hash!=='#'+id)window.history.pushState(null,'','#'+id);
 route();window.scrollTo(0,0)
}
for(const link of document.querySelectorAll('a.homeJus')){
 link.addEventListener('click',e=>{
   if(e.defaultPrevented||e.button!==0||e.ctrlKey||e.metaKey||e.altKey||e.shiftKey)return;
   e.preventDefault();
   jump2('island');
 });
}
barNav.onclick=e=>{const b=e.target.closest('button');if(!b)return;jump2(b.dataset.go)};
$('#events2').onclick=e=>{const id=e.target.dataset.ev;if(!id)return;if(analytics){periodHQ=baseHQ=queryHQ='';scopeHQ=metric===3?'low':'all';lastEvent=st.event=id;st.date=null;render()}else jump2(id)};
$('#edit2').onclick=()=>{if(!admin||!curKey())return;editing=!editing;hqRender(rows());if(editing){renderAdmin();$('#ainfo').scrollIntoView({block:'start'})}};
function vals2(list){
 const sum=k=>list.reduce((v,r)=>v+(r[k]||0),0);
 return [list.length,sum('points'),sum('kpd')/(list.length||1),list.filter(r=>r.fail).length,sum('power'),sum('deaths')]
}
function series2(){
return [...boards.values()].filter(b=>b.event===st.event&&boardFilled(b)).sort((a,b)=>a.date.localeCompare(b.date)).map(b=>{
const l=b.players.map(cleanPlayer).filter(p=>p.nick&&(analytics||activePlayer(p.nick))).map(p=>({...p,...calcKpd(p)}));return {date:b.date,skipped:b.skipped||[],l,v:vals2(l)}
})}
function spark2(v,i){
 if(v.length<2)return '';
 const lo=Math.min(...v),hi=Math.max(...v),p=v.map((n,j)=>[3+94*j/(v.length-1),hi===lo?19:34-29*(n-lo)/(hi-lo)]);
 const line=smoothPath(p);
 return '<svg class="spark" viewBox="0 0 100 42" aria-hidden="true"><defs><linearGradient id="sp'+i+'" x2="0" y2="1"><stop stop-color="currentColor" stop-opacity=".38"/><stop offset="1" stop-color="currentColor" stop-opacity="0"/></linearGradient></defs><path d="'+line+'L97 42H3Z" fill="url(#sp'+i+')"/><path fill="none" stroke="currentColor" stroke-width="2.4" d="'+line+'"/>'+p.map(([x,y],j)=>'<circle cx="'+x+'" cy="'+y+'" r="'+(j===p.length-1?3:1.9)+'" stroke="currentColor" stroke-width="1.5" fill="'+(j===p.length-1?'currentColor':'#17191c')+'"/>').join('')+'</svg>'
}
function areaHQ(xy){
 if(xy.length<2)return '';
 const d=smoothPath(xy);
 return '<svg aria-hidden="true" viewBox="0 0 100 100" preserveAspectRatio="none"><defs><linearGradient id="hqWash" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="0" y2="107"><stop stop-color="currentColor" stop-opacity=".39"/><stop offset="1" stop-color="currentColor" stop-opacity=".015"/></linearGradient></defs><path fill="url(#hqWash)" d="'+d+'L100 107H0Z"/><path class="traceHQ" fill="none" stroke="currentColor" stroke-width="3" vector-effect="non-scaling-stroke" stroke-linecap="round" d="'+d+'"/></svg>'

}
const v2=(v,i)=>i===2?fmtKpd(v):fmtBig(v);
let openMetric=-1;
const exactHQ=(n,i)=>i===2?fmtKpd(n):fmt(n);
function explainHQ(list,i,aggregate=false){
 const t=L2,n=list.length;
 if(!n)return t('Нет участников за эту дату','No entries on this date');
 const numbers=vals2(list);
 const sum=list.reduce((s,p)=>s+Math.round(p.kpd*1000),0)/1000;
 const valid=list.filter(p=>p.min!=null).length;
 const notes=[
 t('Сумма боевых рейтингов участников на дату события.','Combined combat rating of participants on the event date.'),
 t('Суммарные очки участников рейтинга.','Sum of all participants’ points.'),
 t('Сумма КПД игроков ÷ число участников.','Sum of player KPD values ÷ number of participants.'),
 t('Считаем игроков, чей КПД ниже личной нормы или нормы их уровня.','Players below their personal or tier KPD target.'),
 t('Сумма боевого рейтинга всех участников на дату события.','Sum of all players’ combat rating on the event date.'),
 t('Сумма смертей всех участников за событие.','Sum of all players’ deaths in this event.')];
 const totals=[t('Участники','Participants')+' · '+n+'<span class="sumPowerHQ">'+t('Суммарный боевой рейтинг','Total combat rating')+' · '+fmt(numbers[4])+'</span>',t('Очки','Points')+' · '+fmt(numbers[1]),fmt(sum)+' ÷ '+n+' ≈ '+fmtKpd(numbers[2]),numbers[3]+t(' из ',' of ')+valid+t(' с установленной нормой',' with a target'),t('БР','CR')+' · '+fmt(numbers[4]),t('Смерти','Deaths')+' · '+fmt(numbers[5])];
 const multi=[t('Для каждого игрока берём БР на дату его последнего участия.','Each player contributes their latest recorded power once.'),t('Сумма очков за все даты.','Total points across all dates.'),t('Сначала считаем средний КПД каждого игрока за его участия, затем среднее по игрокам.','Each player’s average KPD is calculated first, then averaged across players.'),t('Сравниваем средний КПД каждого игрока с его последней нормой.','Each player’s average KPD is compared with their latest target.')];
 return '<b>'+totals[i]+'</b><p>'+(aggregate?(multi[i]||notes[i]):notes[i])+'</p>'
}
function lowHQ(b){
 const t=L2,failed=b.l.filter(p=>p.fail).sort((a,c)=>(c.min-c.kpd)-(a.min-a.kpd));
 if(!failed.length)return '<p class="zeroLow">'+t('Нет игроков с КПД ниже нормы','No players below target')+'</p>';
 return '<div class="lowGrid"><div class="anLine anCols"><span>'+t('Игрок','Player')+'</span><span>'+t('КПД','KPD')+'</span><span>'+t('Норма','Target')+'</span><span>'+t('Не хватило','Shortfall')+'</span></div>'+failed.map(p=>'<button type="button" class="anLine" data-result-date="'+esc(b.date)+'" data-nick="'+esc(p.nick)+'"><span>'+ddAv(p.nick,'miniHQ')+'<b>'+esc(p.nick)+'</b></span><span>'+fmt(p.kpd)+'</span><span>'+fmt(p.min)+'</span><span>'+fmt(Math.round((p.min-p.kpd)*1000)/1000)+'</span></button>').join('')+'</div>'
}
function breakdownHQ(b,i){
 if(i===4||i===5){
 const key=i===4?'power':'deaths',label=i===4?L2('БР','CR'):L2('Потери','Deaths');
 return '<div class="pointList">'+b.l.slice().sort((a,c)=>c[key]-a[key]).map(p=>'<button class="anLine" data-result-date="'+esc(b.date)+'" data-nick="'+esc(p.nick)+'"><span>'+ddAv(p.nick,'miniHQ')+esc(p.nick)+'</span><span>'+label+'</span><span>'+fmt(p[key])+'</span></button>').join('')+'</div>'
 }
 const t=L2,list=b.l.slice().sort((a,c)=>i===0?a.nick.localeCompare(c.nick):i===1?c.points-a.points:c.kpd-a.kpd);
 const total=vals2(list)[1];
 const titles=i===2?[t('КПД','KPD'),t('Норма','Target')]:[t('Очки','Points'),i===1?t('Доля','Share'):t('КПД','KPD')];
 return '<div class="pointList"><div class="anLine anCols"><span>'+t('Игрок','Player')+' · '+list.length+'</span><span>'+titles.join('</span><span>')+'</span></div>'+list.map(p=>'<button type="button" class="anLine" data-result-date="'+esc(b.date)+'" data-nick="'+esc(p.nick)+'"><span>'+ddAv(p.nick,'miniHQ')+'<span><b>'+esc(p.nick)+'</b>'+(i===0?'<small class="playerPowerHQ">'+t('БР','Power')+' · '+fmt(p.power)+'</small>':'')+'</span></span><span>'+fmt(i===2?p.kpd:p.points)+'</span><span>'+(i===2?(p.min==null?'—':fmt(p.min)):i===1?(total?fmt(Math.round(p.points*1000/total)/10)+'%':'—'):fmt(p.kpd))+'</span></button>').join('')+'</div>'
}
function plotHQ(hist,i,labels,l){
 const t=L2,box=$('#metricHQ'),agg=st.date==='all';
 box.hidden=i<0;
 if(i<0){box.replaceChildren();return}
 const vals=hist.map(b=>b.v[i]),min=Math.min(...vals),max=Math.max(...vals),count=hist.length;
 const xy=vals.map((n,j)=>[count===1?50:100*j/(count-1),min===max?50:100-100*(n-min)/(max-min)]);
 box.dataset.index=i;
 box.innerHTML='<div class="metricHeader"><h3>'+labels[i]+' · '+esc(evName(st.event))+'</h3><button type="button" class="metricClose" aria-label="'+t('Закрыть график','Close chart')+'">×</button></div>'+
 (agg?'<button type="button" data-point="-1" class="allLow">'+t('За всё время','All time')+' · '+v2(vals2(l)[i],i)+'</button>':'')+
 (count?'<p>'+t('Выбери дату на графике, чтобы увидеть игроков.','Select a date on the chart to see players.')+'</p><div class="metricScroll"><div class="metricPath" style="min-width:calc('+count+' * var(--stepHQ))"><div>'+areaHQ(xy)+xy.map(([x,y],j)=>'<button type="button" data-point="'+j+'" style="left:'+x+'%;--y:'+y+'%"><b><span>'+exactHQ(vals[j],i)+'</span><em>'+v2(vals[j],i)+'</em></b><i></i><time>'+fmtDay(parseD(hist[j].date))+'</time></button>').join('')+'</div></div></div><div class="metricExplain"></div>':t('Пока нет результатов','No results yet'));
 function pick(j){
  const b=j<0?{l,date:'all'}:hist[j],prev=hist[j-1],d=prev?(i===2?(Math.round(vals[j]*100)-Math.round(vals[j-1]*100))/100:vals[j]-vals[j-1]):null;
  box.querySelectorAll('[data-point]').forEach(btn=>btn.setAttribute('aria-pressed',String(+btn.dataset.point===j)));
  if(i===3){
   box.querySelector('.metricExplain').innerHTML='<div class="lowTitle" aria-live="polite">'+(j<0?t('За всё время','All time'):fmtDate(b.date))+' · '+labels[3]+' · '+b.l.filter(p=>p.fail).length+'</div>'+(j<0?'<p>'+t('Средний КПД за все участия сравнивается с последней нормой игрока.','Average KPD compared with each player’s last target.')+'</p>':'')+lowHQ(b);
   return
  }
  box.querySelector('.metricExplain').innerHTML='<div class="pointInfo" aria-live="polite"><time>'+(j<0?t('За всё время','All time'):fmtDate(b.date))+'</time>'+explainHQ(b.l,i,j<0)+(prev?'<span>'+t('Изменение с ','Change since ')+fmtDate(prev.date)+' · '+(d>0?'+':'')+exactHQ(d,i)+'</span>':'')+'</div>'+breakdownHQ(b,i);
 }
 if(count){pick(agg?-1:count-1);const sc=box.querySelector('.metricScroll');sc.scrollLeft=sc.scrollWidth}
 box.onclick=e=>{
  const btn=e.target.closest('button');if(!btn)return;
  if(btn.dataset.point!=null){pick(+btn.dataset.point);revealPlayersHQ()}
  else if(btn.classList.contains('metricClose')){const trigger=$('#overview [aria-expanded=true]');trigger.click();trigger.focus({preventScroll:true})}
 }
}
function revealPlayersHQ(){
 const box=$('#metricHQ'),row=box.querySelector('button.anLine,.zeroLow');
 if(row&&row.getBoundingClientRect().bottom+55>innerHeight){
 const top=box.getBoundingClientRect().top-12;
 if(top>0)window.scrollBy({top:Math.min(top,row.getBoundingClientRect().bottom+120-innerHeight),behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth'})
 }
}
function metricCards(hist,labels,l,v){
 const bar=$('#overview');
 if(!$('#metricHQ'))bar.insertAdjacentHTML('afterend','<section hidden id="metricHQ"></section>');
 if(analytics||document.body.dataset.view!=='rank')openMetric=-1;
 const prev=st.date==='all'?null:hist.filter(x=>x.date<st.date).at(-1);
 bar.innerHTML=v.slice(0,6).map((n,i)=>{
 const old=prev?.v[i],d=prev?n-old:0,sign=d>0?'+':'',pct=old>0&&[1,4,5].includes(i);
 const change=pct?fmtKpd(100*d/old)+'%':v2(d,i);
 const tone=!d||i===5?'':(i===3?d<0:d>0)?'rUp':'rDown';
 return '<article><button type="button" data-trend="'+i+'" aria-controls="metricHQ"><span>'+ico2(['users','rank','target','warn','shield','swords'][i])+labels[i]+'</span><strong>'+v2(n,i)+'</strong><small class="rDelta '+tone+'">'+(prev?sign+change+' · '+fmtDay(parseD(prev.date)):st.date==='all'?L2('За всё время','All time'):L2('Нет сравнения','No comparison'))+'</small>'+spark2(hist.map(r=>r.v[i]),i)+'</button></article>'
 }).join('');
 const sync=()=>{
  bar.querySelectorAll('button').forEach(b=>b.setAttribute('aria-expanded',String(+b.dataset.trend===openMetric)));
  plotHQ(hist,openMetric,labels,l)
 };
 bar.onclick=e=>{const btn=e.target.closest('button');if(!btn)return;const i=+btn.dataset.trend;openMetric=i===openMetric?-1:i;sync();revealPlayersHQ()};
 sync()
}

function showFormula(){
 const t=L2;
 $('#calc31').innerHTML=`<h2>${t('Как считается КПД','How KPD works')}</h2>
 <div class="equation31"><b>${t('КПД','KPD')}</b> = ${t('Очки ÷ боевой рейтинг','Points ÷ combat rating')} <em>+</em> ${t('поправка за смерти','death adjustment')} <em>−</em> ${t('штраф за БР','CR penalty')}</div>
 <div class="rules31">
 <article><h3>${t('Смерти за событие','Event deaths')}</h3>
 <p>${t('Меньше 200 000','Below 200,000')}<b class="neg">−0,30</b></p>
 <p>${t('От 200 000','From 200,000')}<b>+0,20</b></p>
 <p>${t('За каждые следующие полные 200 000','Each additional full 200,000')}<b>+0,10</b></p></article>
 <article><h3>${t('Боевой рейтинг','Combat rating')}</h3>
 <p>${t('Снизил БР перед событием','Lowered CR before event')}<b>0</b></p>
 <p>${t('Не снизил БР','Did not lower CR')}<b class="neg">−0,30</b></p></article>
 <article><h3>${t('Минимальный КПД','Minimum KPD')}</h3>
 ${TIERS.slice().reverse().map(k=>'<p>'+insignia(k)+'<b>'+(MIN_BY_TIER[k]==null?t('Без нормы','No target'):MIN_BY_TIER[k].toFixed(2).replace('.',t(',','.')))+'</b></p>').join('')}</article></div>
 <div class="example31">${t('Пример · 100 млн очков, 150 млн БР, 400 000 смертей. Игрок снизил БР.','Example · 100M points, 150M CR, 400,000 deaths. CR was lowered.')} <strong>${t('100 ÷ 150 + 0,30 ≈ 0,97','100 ÷ 150 + 0.30 ≈ 0.97')}</strong></div>`
}
function hqRender(l){
 showFormula();
const rating=['island','archipelago'].includes(st.event),en=I18.lang==='en';
if(rating)lastEvent=st.event;
if(rating&&!analytics&&st.date)lastRanking={event:st.event,date:st.date};
for(const link of document.querySelectorAll('a.homeJus'))link.setAttribute('aria-label',L2('JUS · Рейтинг Острова','JUS · Island ranking'));
const mode=location.hash==='#voice'?'voice':analytics?'analytics':rating?'rank':st.event;
document.body.dataset.view=mode;document.body.classList.toggle('editing',editing&&rating&&!analytics);
barNav.innerHTML=['rank','teams','roster','analytics','voice'].map((m,i)=>'<button data-go="'+(i?m:lastEvent)+'" aria-pressed="'+(mode===m)+'">'+ico2(['rank','team','users','chart','head'][i])+'<span>'+(en?['Ranking','Teams','Alliance','Analytics','Comms']:['Рейтинг','Команды','Альянс','Аналитика','Связь'])[i]+'</span></button>').join('');
if(admin){const ex=$('#localExport');ex.title=L2('Скачать локальную копию JSON','Download local JSON');ex.setAttribute('aria-label',ex.title);ex.innerHTML=ico2('down');
}
$('.controls').hidden=!rating;
renderRadio();if(mode==='voice'){$('.controls').hidden=true;openMetric=-1;return}
if(!rating){openMetric=-1;if($('#metricHQ'))$('#metricHQ').hidden=true;return;}
$('#events2').innerHTML=['island','archipelago'].map((ev,i)=>'<button data-ev="'+ev+'" aria-pressed="'+(ev===st.event)+'">'+(en?['Island','Archipelago']:['Остров','Архипелаг'])[i]+'</button>').join('');
$('#start31').hidden=!admin||analytics||editing;$('#start31').disabled=!loaded;$('#start31').textContent=L2('+ Начать новое событие','+ Start new event');
$('#edit2').hidden=!admin;$('#edit2').disabled=!curKey();$('#edit2').title=!curKey()?L2('Выберите дату','Select date'):L2('Редактор результатов','Results editor');
$('#edit2').innerHTML=ico2('edit')+(editing?L2('К рейтингу','View ranking'):(boards.has(curKey())?L2('Редактировать','Edit results'):L2('Продолжить','Resume')));
const all=series2(),hist=all.filter(b=>st.date==='all'||b.date<=st.date),v=vals2(l);
const labels=en?['Participants','Total points','Average KPD','Below target','Combat rating','Deaths']:['Участники','Общие очки','Средний КПД','Ниже нормы','Боевой рейтинг','Смерти'];
metricCards(hist,labels,l,v);
if(analytics){analyze2(all,labels);return}
rMine();
$('#tops').innerHTML=['points','kpd','deaths'].map((key,i)=>{
const best=l.slice().sort((a,b)=>b[key]-a[key]).slice(0,5),first=best[0],value=x=>i===1?fmtKpd(x[key]):fmt(x[key]);
if(!first)return '';
return '<article class="leaders"><h3>'+ico2(['rank','target','swords'][i])+(en?['Points leader','KPD leader','Most losses']:['Лидер по очкам','Лидер по КПД','Наибольшие потери'])[i]+'<small>ТОП 5</small></h3><button class="rWinner" data-nick="'+esc(first.nick)+'">'+ddAv(first.nick,'portrait')+'<span><b>'+esc(first.nick)+'</b><small>'+rankOf(first.nick)+' · '+rType(rTroop(first))+'</small><strong>'+value(first)+'</strong></span></button>'+best.slice(1).map((x,j)=>'<button data-nick="'+esc(x.nick)+'"><em>'+(j+2)+'</em>'+ddAv(x.nick,'portrait')+'<b>'+esc(x.nick)+'</b><strong>'+value(x)+'</strong></button>').join('')+'</article>'
}).join('');
$('#rHall').hidden=!l.length;
}
let metric=1,periodHQ='',baseHQ='',queryHQ='',scopeHQ='all';
let axTab=0,axFilter=0,axHour=-1,axPair=[],axQuery='';
const axKey=n=>n.trim().toLowerCase(), axSum=(a,f)=>a.reduce((s,p)=>s+(Number(f(p))||0),0);
function comparisonDates(all,past,now,before,overview){
 const t=L2, first=overview?'anThen':'axBase', last=overview?'anNow':'axNow';
 const options=(set,d)=>set.slice().reverse().map(b=>'<option value="'+esc(b.date)+'" '+(d===b.date?'selected':'')+'>'+esc(fmtDate(b.date))+'</option>').join('');
 const hint=before?t('Результаты за ','Results for ')+fmtDate(now.date)+t(' · Изменения относительно ',' compared with ')+fmtDate(before.date):
   t('Это первое событие. Более ранних результатов для сравнения нет.','This is the first event. No earlier results are available.');
 return `<div class="anDates datePair" role="group" aria-label="${t('Сравнение событий','Compare events')}">
 <label>${t('Было','Before')}<select id="${first}" ${before?'':'disabled'}>${before?options(past,before.date):'<option>'+t('Нет данных','No data')+'</option>'}</select></label>
 <span aria-hidden="true">→</span>
 <label>${t('Стало','After')}<select id="${last}">${options(all,now.date)}</select></label>
 <small aria-live="polite">${hint}</small></div>`;
}
function analyze2(all,labels){
 const box=$('#insights'),t=L2,en=I18.lang==='en';
 box.setAttribute('data-no-translate','true');
 const tabs=en?['Overview','Players','Teams','Combat potential']:['Обзор','Игроки','Команды','Боевой потенциал'];
 const now=all.find(b=>b.date===periodHQ)||all.at(-1),past=all.filter(b=>b.date<now.date),before=past.find(b=>b.date===baseHQ)||past.at(-1),seq=now?[...past,now]:[];
 periodHQ=now?.date||'';baseHQ=before?.date||'';
 for(const b of all)b.v[6]=Math.round(b.v[1]/(b.v[0]||1));
 const map=b=>new Map((b?.l||[]).map(p=>[axKey(p.nick),p])),cur=map(now),old=map(before),common=[...cur].filter(([k])=>old.has(k)).map(([k,p])=>({...p,q:old.get(k)})),added=[...cur.values()].filter(p=>!old.has(axKey(p.nick))),lost=[...old.values()].filter(p=>!cur.has(axKey(p.nick)));
 const points=a=>axSum(a,p=>p.points),delta=p=>p.points-p.q.points,sign=n=>(n>0?'+':'')+fmtBig(n),down=common.filter(p=>delta(p)<0),up=common.filter(p=>delta(p)>0);
 const roster=playerNicks().filter(n=>activePlayer(n.nick)).map(({nick})=>{
 const c=cleanCard(cards.get(cardId(nick))),mask=c.primeSlots.reduce((v,r)=>v|primeMask(r),0);
 return {...c,nick,mask,pow:axSum(c.squads,x=>x),ready:!!(c.troops&&mask&&(c.out||c.squads.length&&c.squads.every(Boolean)))}
 });
 const refresh=()=>analyze2(all,labels),opts=(list,val)=>list.slice().reverse().map(b=>'<option value="'+b.date+'" '+(b.date===val?'selected':'')+'>'+fmtDate(b.date)+'</option>').join('');
 const panel=(name,body)=>'<section class="anPanel axPanel"><h3>'+name+'</h3>'+body+'</section>',note=s=>'<p class="axNote">'+s+'</p>',empty=note(t('Нет записей по этому условию','No matching records'));
 const tiles=a=>'<div class="axTiles">'+a.map(([name,v])=>'<div><small>'+name+'</small><strong>'+v+'</strong></div>').join('')+'</div>';
 const names=(a,f)=>a.length?a.map(p=>{
 const n=p.nick,has=history(n).length;
 return '<button class="axName" '+(has?'data-nick="'+esc(n)+'"':'disabled')+'>'+ddAv(n,'miniHQ')+'<b>'+esc(n)+'</b><small>'+esc(rankOf(n))+'</small><span>'+f(p)+'</span>'+'</button>'
 }).join(''):empty;
 const historyMap=new Map();
 seq.forEach(b=>map(b).forEach((p,k)=>{if(!historyMap.has(k))historyMap.set(k,[]);historyMap.get(k).push(p)}));
 box.onclick=null;
 box.innerHTML='<nav class="axNav" style="--tabs:'+tabs.length+'">'+tabs.map((s,i)=>'<button data-ax="'+i+'" aria-pressed="'+(axTab===i)+'"><i></i><span>'+s+'</span></button>').join('')+'</nav><section id="axFrame" aria-labelledby="axHeading">'+(axTab===0&&now?'':'<h2 id="axHeading">'+tabs[axTab]+(axTab<3?' · '+esc(evName(st.event)):'')+'</h2>')+'<div id="axBody"></div></section>';
 const body=$('#axBody');
 if(axTab<2){
 const registrations=[...boards.values()].filter(b=>b.event===st.event&&!boardFilled(b)&&b.skipped?.length);
 for(const b of registrations)body.insertAdjacentHTML('beforebegin','<details class="miss31"><summary>'+t('Регистрация','Registration')+' · '+fmtDate(b.date)+' · '+t('Пропускают','Skipping')+' '+b.skipped.length+'</summary>'+b.skipped.map(n=>'<button type="button" data-nick="'+esc(n)+'">'+esc(n)+'</button>').join('')+'</details>');
 const miss=now?.skipped||[];
 if(miss.length)body.insertAdjacentHTML('beforebegin','<section class="miss31"><h3>'+t('Пропустили событие','Skipped event')+' · '+miss.length+' / '+fmtDate(now.date)+'</h3>'+miss.map(n=>'<button type="button" data-nick="'+esc(n)+'">'+esc(n)+'</button>').join('')+'</section>');
 }
 box.querySelectorAll('[data-ax]').forEach(b=>b.onclick=()=>{axTab=+b.dataset.ax;axFilter=0;axQuery='';refresh()});
 if(!now&&axTab<3){body.innerHTML=note(t('Пока нет результатов','No results yet'));return}
 if(!axTab){
 axOverview(all,labels);
 const diff=before?now.v[1]-before.v[1]:0;
 const headline=before?(before.v[1]?((diff>0?'+':'')+(100*diff/before.v[1]).toLocaleString(LOC(),{maximumFractionDigits:1})+'%'):sign(diff)):'';
 const summary=before?'<strong>'+headline+' · '+t('общие очки','total points')+'</strong>'+note(t('Участники','Participants')+' '+before.l.length+' → '+now.l.length+'. '+t('Играли в обоих событиях','Played both')+' — '+common.length+' ('+sign(axSum(common,delta))+'). '+t('Улучшили результат','Improved')+' — '+up.length+', '+t('набрали меньше','scored less')+' — '+down.length+'.')+note(t('Присоединились','Joined')+' — '+added.length+' ('+sign(points(added))+'). '+t('Отсутствовали','Absent')+' — '+lost.length+' ('+sign(-points(lost))+').')+'<button class="axAction" id="axDetails">'+t('Сравнить игроков','Compare players')+' →</button>':note(t('Первая запись. Сравнение появится после следующего события.','First record. Comparison requires another event.'));
 body.querySelector('.anMetrics').insertAdjacentHTML('afterend','<div class="axBrief">'+summary+'</div>');
 body.querySelector('.anHead').insertAdjacentHTML('afterend',note(t('В итогах учтены все участники события, включая тех, кто позже стал неактивным.','Includes all participants, even those now inactive.')));
 if(before)$('#axDetails').onclick=()=>{axTab=1;axFilter=down.length?2:0;refresh()};
 return
 }
 const timeline=!now||axTab===3?'':axTab===1?comparisonDates(all,past,now,before,false):'<div class="anDates"><label>'+t('Результаты за','Results for')+'<select id="axNow">'+opts(all,periodHQ)+'</select></label></div>';
 body.innerHTML=timeline+'<div id="axContent"></div>';
 if($('#axNow'))$('#axNow').onchange=e=>{periodHQ=e.target.value;axPair=[];refresh()};
 if($('#axBase'))$('#axBase').onchange=e=>{baseHQ=e.target.value;refresh()};
 const content=$('#axContent');
 function groups(g){
 const index=g[axFilter]?axFilter:0,[title,a,hint,f]=g[index];
 content.innerHTML=panel(title,'<div class="anFilters">'+g.map(([s,list],i)=>'<button data-group="'+i+'" aria-pressed="'+(i===index)+'">'+s+' · '+list.length+'</button>').join('')+'</div>'+note(hint)+'<input class="axFind" type="search" placeholder="'+t('Найти игрока','Find player')+'" aria-label="'+t('Поиск','Search')+'" value="'+esc(axQuery)+'"><div id="axList"></div>');
 const populate=()=>$('#axList').innerHTML=names(a.filter(p=>axKey(p.nick).includes(axKey(axQuery))),f);
 populate();content.querySelector('.axFind').oninput=e=>{axQuery=e.target.value;populate()};
 content.querySelectorAll('[data-group]').forEach(b=>b.onclick=()=>{axFilter=+b.dataset.group;axQuery='';refresh()});
 }
 if(axTab===1){
 const records=[...historyMap.values()].map(a=>({nick:a.at(-1).nick,a})),sort=f=>(a,b)=>f(b)-f(a),scores=p=>fmtBig(p.points),compare=p=>scores(p.q)+' → '+scores(p)+' ('+sign(delta(p))+')',compareHint=before?t('Очки за две выбранные даты и разница','Points at both dates and change'):t('Нужны две даты','Two dates required'),growth=p=>p.power-p.q.power;
 groups([
 [t('Участники','Participants'),[...cur.values()].sort(sort(p=>p.points)),t('Очки за выбранное событие','Points on selected date'),scores],
 [t('Рост','Improved'),up.sort(sort(delta)),compareHint,compare],
 [t('Снижение','Declined'),down.sort(sort(p=>-delta(p))),compareHint,compare],
 [t('Стабильность','Consistency'),records.filter(({a})=>a.length>=3&&a.slice(-3).every(p=>p.min!=null&&!p.fail)),t('Норма выполнена в трёх последних участиях. Показан КПД.','Target met in last three appearances. KPD shown.'),p=>p.a.slice(-3).map(r=>fmtKpd(r.kpd)).join(' · ')],
 [t('Ниже нормы','Below target'),[...cur.values()].filter(p=>p.fail),t('КПД / норма','KPD / target'),p=>fmtKpd(p.kpd)+' / '+fmtKpd(p.min)],
 [t('Повторно ниже','Repeated misses'),records.filter(({a})=>a.length>=2&&a.slice(-2).every(p=>p.fail)),t('Ниже нормы в двух последних участиях. Показан КПД.','Below target in last two appearances. KPD shown.'),p=>p.a.slice(-2).map(r=>fmtKpd(r.kpd)).join(' → ')],
 [t('Посещаемость','Attendance'),records.sort(sort(p=>p.a.length)),t('Участия / все события до выбранной даты включительно','Appearances / all events through selected date'),p=>p.a.length+' / '+seq.length],
 [t('Рост БР','Power growth'),common.filter(p=>p.q.power&&growth(p)>0).sort(sort(growth)),t('Изменение боевого рейтинга за две даты','Combat power change between dates'),p=>sign(growth(p))],
 [t('Впервые','First appearance'),added.filter(p=>historyMap.get(axKey(p.nick)).length===1),t('Первая запись в истории этого события','First recorded appearance in this event type'),scores],
 [t('Присоединились','Joined'),before?added:[],t('Не играли в сравниваемую дату','Absent on comparison date'),scores],
 [t('Пропустили','Absent'),lost,t('Очки в сравниваемую дату','Points on comparison date'),scores]
 ]);
 }
 if(axTab===2){
 if(!['island','archipelago'].includes(st.event)){content.innerHTML=note(t('Команды доступны на Острове и Архипелаге','Teams available for Island and Archipelago'));return}
 const dk=keyOf(st.event,periodHQ),frozen=missions[dk]?.shot||boards.get(dk)?.teamShot,dated=frozen?.list||teamList('final',dk),saved=dated.length>0;
 const list=saved?structuredClone(dated):teamList('final',''),counts=new Map();
 for(const team of list){
 team.people=team.members.filter(m=>saved||activePlayer(m.nick)).map(m=>{const k=axKey(m.nick);counts.set(k,(counts.get(k)||0)+1);return {...m,r:cur.get(k)}});
 const rows=team.people.flatMap(m=>Array(m.squads).fill(m.nick)),sq=frozen?{sum:axSum(team.people,p=>axSum(frozen.pool.find(x=>oid(x)===oid(p))?.units?.slice(0,p.squads)||[],x=>x)),known:rows.filter(n=>frozen.pool.some(p=>oid(p)===axKey(n))).length,all:rows.length}:rowsPower(rows),v=vals2(team.people.map(m=>m.r).filter(Boolean));
 team.stats=[team.people.length,v[0]?v[1]:null,v[0]?v[4]:null,sq.known?sq.sum:null,v[0]?v[2]:null];
 team.known=v[0];team.sq=sq
 }
 const order=list.filter(x=>x.known).sort((a,b)=>b.stats[1]-a.stats[1]);
 const title=t('Сравнение команд','Compare teams'),dateNote=saved?t('Итоговые составы на дату события.','Saved final rosters on event date.'):t('На эту дату нет сохранённых команд. Пример по текущему итоговому составу и очкам выбранной даты.','No saved roster for this date. Projection using current final teams and selected results.');
 if(!list.length){content.innerHTML=panel(title,note(t('Нет итоговых составов. Черновики не учитываются.','No final teams. Drafts excluded.')));return}
 const pick=(i,other)=>list.find(x=>x.id===axPair[i]&&x!==other)||list.find(x=>x!==other),left=pick(0),right=pick(1,left),pair=[left,right].filter(Boolean);
 axPair=pair.map(x=>x.id);
 const select=(x,i)=>'<select aria-label="'+t('Команда','Team')+' '+(i+1)+'" data-pair="'+i+'">'+list.map(y=>'<option value="'+esc(y.id)+'" '+(x===y?'selected':'')+'>'+esc(y.name)+'</option>').join('')+'</select>';
 const statNames=en?['Players','Points','Combat rating','Squad power','Avg KPD']:['Игроки','Очки','Боевой рейтинг','Мощь отрядов','Средний КПД'];
 const val=(x,i)=>x==null?'—':i===4?fmtKpd(x):fmtBig(x);
 content.innerHTML=panel(title,note(dateNote+' '+(frozen?t('Мощь из снимка','Frozen power'):t('Мощь отрядов рассчитана по текущим карточкам. Место по очкам среди команд с результатами.','Squad power uses current profiles. Ranked by points among teams with results.')))+([...counts.values()].some(n=>n>1)?note(t('Есть общие игроки. Их очки полностью показаны в каждой команде.','Shared players count in full on both teams.')):'')+'<div class="axDuo">'+pair.map(select).join('')+'</div>'+statNames.map((s,i)=>{
 const a=left.stats[i],b=right?.stats[i],max=Math.max(a||0,b||0,1);
 return '<div class="axVersus"><b>'+val(a,i)+'</b><small>'+s+'</small><b>'+val(b,i)+'</b><i style="width:'+100*a/max+'%"></i><i style="width:'+100*(b||0)/max+'%"></i></div>'
 }).join(''))+'<div class="axDuo">'+pair.map(x=>panel((x.known?'#'+(1+order.filter(y=>y.stats[1]>x.stats[1]).length):'—')+' · '+esc(x.name),note(t('С результатом','With results')+' '+x.known+'/'+x.people.length+' · '+t('Отряды с мощью','Known squads')+' '+x.sq.known+'/'+x.sq.all)+names(x.people.sort((a,b)=>(b.r?.points||0)-(a.r?.points||0)),p=>p.r?fmtBig(p.r.points)+(x.stats[1]?' · '+Math.round(100*p.r.points/x.stats[1])+'%':''):'—'))).join('')+'</div>';
 content.querySelectorAll('[data-pair]').forEach(b=>b.onchange=()=>{const i=+b.dataset.pair;if(axPair[1-i]===b.value)axPair.reverse();else axPair[i]=b.value;refresh()})
 }
 if(axTab===3){
 const squads=roster.flatMap(p=>p.squads),known=roster.filter(p=>p.mask),power=a=>axSum(a,p=>p.pow),hours=Array.from({length:24},(_,i)=>known.filter(p=>p.mask&(1<<i))),peak=Math.max(...hours.map(a=>a.length)),h=axHour<0?hours.findIndex(a=>a.length===peak):axHour,hh=i=>String(i).padStart(2,'0')+':00',heroes=new Map();
 roster.forEach(p=>p.awakened.forEach(n=>heroes.set(n,(heroes.get(n)||0)+1)));
 const role=(key,title)=>{
 const a=roster.filter(p=>p.roles[key].enabled).sort((a,b)=>b.roles[key].power-a.roles[key].power);
 return panel(title+' · '+a.length,names(a.slice(0,5),p=>fmtBig(p.roles[key].power)||'—'))
 };
 content.innerHTML=tiles([[t('Активные','Active'),roster.length],[t('Карточки заполнены','Complete profiles'),roster.filter(p=>p.ready).length+' / '+roster.length],[t('Отряды с мощью','Known squads'),squads.filter(Boolean).length+' / '+squads.length],[t('Мощь отрядов','Squad power'),power(roster)?fmtBig(power(roster)):'—']])+note(t('Для заполненной карточки нужны тип войск, прайм-тайм и мощь всех отрядов либо отметка об их отсутствии.','Complete profiles include troop type, prime time and all squad powers or an explicit opt-out.'))+
 panel(t('Прайм-тайм · UTC','Prime time · UTC'),note(t('Указали время','Submitted hours')+' '+known.length+'/'+roster.length+'. '+t('Это заявленные часы игры. Выберите час, чтобы увидеть игроков и суммарную мощь их отрядов.','Declared availability. Select an hour to see players and total squad power.'))+
 '<div class="axHours">'+hours.map((a,i)=>'<button data-hour="'+i+'" aria-pressed="'+(i===h)+'" title="'+hh(i)+' UTC · '+a.length+' · '+(power(a)?fmtBig(power(a)):'—')+'">'+a.length+'<i style="height:'+Math.max(3,64*a.length/(peak||1))+'px"></i>'+hh(i).slice(0,2)+'</button>').join('')+'</div><h4>'+hh(h)+'–'+hh((h+1)%24)+' UTC · '+t('Игроки','Players')+' '+hours[h].length+' · '+t('Мощь','Power')+' '+(power(hours[h])?fmtBig(power(hours[h])):'—')+'</h4>'+names(hours[h].sort((a,b)=>b.pow-a.pow),p=>p.pow?fmtBig(p.pow):'—'))+
 panel(t('Типы войск','Troop types'),tiles([...Object.keys(TROOPS),''].map(k=>[k?(en?T(TROOPS[k]):TROOPS[k]):t('Не указано','Unknown'),roster.filter(p=>(p.troops||'')===k).length])))+
 '<div class="axDuo">'+role('garrison',t('Гарнизон · топ 5','Garrison · top 5'))+role('siege',t('Осада · топ 5','Siege · top 5'))+'</div>'+
 panel(t('Пробуждённые герои','Awakened heroes'),note(t('Заполнили','Reported')+' '+roster.filter(p=>p.awakened.length).length+'/'+roster.length+' · '+t('Количество владельцев по карточкам','Owners by profile'))+(heroes.size?'<div class="axHeroes">'+[...heroes].sort((a,b)=>b[1]-a[1]).map(([n,count])=>'<div><img loading="lazy" src="'+esc(heroSrc(heroOf(n)))+'" alt="">'+awakeName(n)+' <b>× '+count+'</b></div>').join('')+'</div>':empty));
 content.querySelectorAll('[data-hour]').forEach(b=>b.onclick=()=>{axHour=+b.dataset.hour;refresh()})
 }
}
function axOverview(all,labels){
 const box=$('#axBody'),t=L2,en=I18.lang==='en';
 if(!all.length){box.textContent=t('Пока нет результатов для сравнения','No results to compare yet');return}
 let idx=all.findIndex(b=>b.date===periodHQ);
 if(idx<0)idx=all.length-1;
 const now=all[idx],past=all.slice(0,idx),before=past.find(b=>b.date===baseHQ)||past.at(-1),upto=all.slice(0,idx+1);
 periodHQ=now.date;baseHQ=before?.date||'';
 const byNick=b=>new Map((b?.l||[]).map(r=>[r.nick.toLowerCase(),r])),cur=byNick(now),old=byNick(before);
 const names=labels.slice();names[6]=t('Очки на игрока','Points per player');names[3]=t('КПД ниже нормы','Below KPD target');names[4]=t('Суммарный БР','Total CR');
 const keys=['','points','kpd','','power','deaths'];
 const value=(n,m=metric)=>m===2?fmtKpd(n):fmtBig(n);
 const diff=(a,b,m=metric)=>{
  if(b==null)return '';
  const d=m===2?Math.round(a*100)-Math.round(b*100):a-b;
  const tone=!d||m===5?'flat':(m===3?d<0:d>0)?'gain':'loss';
  return '<span class="'+tone+'">'+(d>0?'+':d<0?'−':'')+value(Math.abs(d)/(m===2?100:1),m)+'</span>'
 };

 const plotted=all,maximum=Math.max(1,...plotted.map(b=>b.v[metric]));
 const title=t('Итоги альянса','Alliance results')+' · '+esc(evName(st.event));
 const history=new Map();
 for(const b of upto)for(const [k,p] of byNick(b)){if(!history.has(k))history.set(k,[]);history.get(k).push(p)}
 const picks=before?[...cur.keys(),...[...old.keys()].filter(k=>!cur.has(k))]:[...cur.keys()];
 const counts=[...cur.values()].filter(r=>r.fail).length;
 const out=picks.length-cur.size;
 if(!before&&scopeHQ==='out')scopeHQ='all';
 const pm=keys[metric]?metric:metric===3?2:1;
 const pLabel=['',t('Очки','Points'),t('КПД','KPD'),'',t('БР','CR'),t('Смерти','Deaths')][pm];
 const btn=(k,label)=>'<button data-scope="'+k+'" aria-pressed="'+(k===scopeHQ)+'">'+label+'</button>';
 box.innerHTML=`
 <div class="anHead"><h2 id="axHeading">${title}</h2>${comparisonDates(all,past,now,before,true)}</div>
 <div class="anPanel">
 <div class="anHint">${t('Выберите показатель для графика','Select a chart metric')}</div>
 <div class="anMetrics">${[1,0,6,2,3,4,5].map(i=>'<button data-met="'+i+'" aria-pressed="'+(metric===i)+'"><span>'+ico2(['users','rank','target','warn','shield','swords','chart'][i])+names[i]+'</span><strong>'+value(now.v[i],i)+'</strong>'+(before?diff(now.v[i],before.v[i],i):'')+'</button>').join('')}</div>
 <div class="anTrend" data-series="${metric}"><h3>${names[metric]}</h3><div class="anExplain">${metric===6?fmtBig(now.v[1])+' ÷ '+now.v[0]+' = '+fmtBig(now.v[6]):explainHQ(now.l,metric)}</div>
 <p>${t('Выбери дату для просмотра состава и результатов.','Select a date to view the roster and results.')}</p>
 ${plotted.slice().reverse().map(b=>('<button type="button" data-plotdate="'+b.date+'" aria-pressed="'+(b===now)+'"')+' class="anRow '+(b===now?'today':b===before?'then':'')+'"><time>'+parseD(b.date).toLocaleDateString(LOC(),{day:'2-digit',month:'2-digit',year:'2-digit'})+'</time><div><i style="width:'+100*b.v[metric]/maximum+'%"></i></div><b>'+value(b.v[metric])+'</b>'+'</button>').join('')}</div></div>
 <div class="anPanel anPeople">
 <div class="anHead"><h3>${t('Результаты игроков','Player results')}</h3><input type="search" id="anSearch" placeholder="${t('Поиск по нику','Search nickname')}" aria-label="${t('Поиск по нику','Search nickname')}" value="${esc(queryHQ)}"></div>
 <div class="anFilters">${btn('all',t('Участники','Participants')+' · '+cur.size)+btn('low',t('КПД ниже нормы','Below target')+' · '+counts)+(before?btn('out',t('Пропустили','Absent')+' · '+out):'')+btn('history',t('За весь период','Full period'))}</div>
 <div id="anList"></div></div>`;
 function populate(){
 const hist=scopeHQ==='history',query=queryHQ.trim().toLowerCase();
 const pool=(hist?[...history.keys()]:picks).filter(k=>k.includes(query)&&(hist||(scopeHQ==='out'?!cur.has(k):scopeHQ==='low'?cur.get(k)?.fail:cur.has(k))));
 const growth=k=>{const a=history.get(k);return a.length>1?a.at(-1).power-a[0].power:-Infinity};
 pool.sort((a,b)=>hist?growth(b)-growth(a):((cur.get(b)||old.get(b))[keys[pm]]-(cur.get(a)||old.get(a))[keys[pm]]));
 const low=scopeHQ==='low';
 const col=low?[t('Норма','Target'),t('КПД','KPD'),t('Не хватило','Shortfall')]:hist?[t('Участие','Played'),t('Рост мощи','Power Δ'),t('Ниже нормы','Below target')]:[before?fmtDay(parseD(before.date)):'',fmtDay(parseD(now.date)),before?t('Разница','Change'):t('Место','Rank')];
 const note=low?t('КПД ниже личной нормы за ','Below personal KPD target on ')+fmtDate(now.date):hist?t('Участие и результаты ниже нормы с первой даты до выбранной. Рост мощи от первого до последнего участия.','Attendance and missed targets. Power change from first to last appearance.'):pLabel+' · '+(scopeHQ==='out'?t('Играли ','Played on ')+fmtDate(before.date)+t(', но пропустили ', ', missed ')+fmtDate(now.date):scopeHQ==='low'?t('Ниже личной нормы на выбранную дату','Below individual target on the selected date'):t('Нажмите на ник, чтобы открыть карточку','Select a player to view their profile')+(before?t('. Прочерк — нет результата за дату.', '. A dash means no result for that date.'):''));
 const fmtCell=p=>p?value(p[keys[pm]],pm):'—';
 $('#anList').innerHTML='<p>'+note+'</p><div class="anLine anCols"><span>'+t('Игрок','Player')+'</span>'+col.map(x=>'<span>'+x+'</span>').join('')+'</div>'+pool.map((k,i)=>{
 const a=history.get(k),p=cur.get(k),q=old.get(k),nick=a.at(-1).nick;
 const cells=low?[fmt(p.min),fmt(p.kpd),'<span class="loss">'+fmt(Math.round((p.min-p.kpd)*1000)/1000)+'</span>']:hist?[a.length+' / '+upto.length,a.length>1?diff(a.at(-1).power,a[0].power,4):'—',a.filter(r=>r.fail).length]:[before?fmtCell(q):'',fmtCell(p),!before?'#'+(1+now.l.filter(v=>v[keys[pm]]>p[keys[pm]]).length):!p?'—':!q?'—':diff(p[keys[pm]],q[keys[pm]],pm)];
 return '<button class="anLine" data-nick="'+esc(nick)+'"><span>'+ddAv(nick,'miniHQ')+'<b>'+esc(nick)+'</b></span>'+cells.map(n=>'<span>'+n+'</span>').join('')+'</button>'
 }).join('')+(!pool.length?'<p>'+(low&&!counts?t('Нет игроков с КПД ниже нормы','No players below target'):t('Нет игроков по этому фильтру','No matching players'))+'</p>':'')
 }
 populate();
 const update=()=>analyze2(all,labels);
 $('#anNow').onchange=e=>{periodHQ=e.target.value;if(metric===3){scopeHQ='low';queryHQ=''}update()};
 $('#anThen').onchange=e=>{baseHQ=e.target.value;update()};
 $('#anSearch').oninput=e=>{queryHQ=e.target.value;populate()};
 box.onclick=e=>{
 const b=e.target.closest('button');if(!b)return;
 if(b.dataset.met!=null){metric=+b.dataset.met;scopeHQ=metric===3?'low':'all';if(metric===3)queryHQ='';update();document.querySelector('[data-met="'+metric+'"]').focus({preventScroll:true})}
 if(b.dataset.plotdate){periodHQ=b.dataset.plotdate;queryHQ='';scopeHQ=metric===3?'low':'all';update();document.querySelector('.anPeople .anHead').scrollIntoView({block:'nearest'});return}
 if(b.dataset.scope){scopeHQ=b.dataset.scope;if(scopeHQ==='low')$('#anSearch').value=queryHQ='';box.querySelectorAll('[data-scope]').forEach(x=>x.setAttribute('aria-pressed',String(x===b)));populate()}
 }
}
function ratingResult(nick){
 const dlg=$('#pcard'),box=$('#pcScrollBody');
 $('#matchHQ')?.remove();
 $('#careerHQ')?.remove();
 dlg.classList.remove('resultHQ');
 const roster=st.event==='roster';
 if(!analytics&&!roster&&document.body.dataset.view!=='rank')return;
 let {event,date}=roster&&lastRanking?lastRanking:st;
 const findPlayer=p=>p.nick.toLowerCase()===nick.toLowerCase();
 let list=analytics?(series2().find(b=>b.date===date)?.l||[]).slice().sort((a,b)=>b.points-a.points).map((p,i)=>({...p,place:i+1})):rows(event,date);
 let r=list.find(findPlayer);
 if(roster&&!r){
   const latest=card.h.at(-1);
   event=latest.event;date=latest.date;
   list=rows(event,date);
   r=list.find(findPlayer)||latest;
 }
 if(!r)return;
 const all=date==='all',s=document.createElement('section');
 s.id='matchHQ';
 const label=evName(event)+' · '+(all?L2('За всё время','All time')+' ('+r.n+')':fmtDate(date));
 const status=all||r.min==null?'':'<span class="'+(r.fail?'low':'good')+'">'+(r.fail?L2('Ниже нормы','Below target'):L2('Норма выполнена','Target met'))+' · '+fmtKpd(r.min)+'</span>';
 s.innerHTML='<div class="matchTitle">'+esc(label)+'</div><div class="matchLead"><div>'+ico2('rank')+'<strong>'+r.place+'</strong><span>'+L2('из','of')+' '+(r.of??list.length)+'</span></div><div><small>'+L2('Очки','Points')+'</small><strong>'+fmt(r.points)+'</strong></div></div><dl>'+
 [[all?L2('Средний КПД','Average KPD'):L2('КПД','KPD'),fmtKpd(r.kpd)+status],[L2('Смерти','Deaths'),fmt(r.deaths)],[all?L2('Последний боевой рейтинг','Latest power'):L2('Боевой рейтинг','Power'),fmt(r.power)]].map(([key,v])=>'<div><dt>'+key+'</dt><dd>'+v+'</dd></div>').join('')+'</dl>';
 dlg.classList.add('resultHQ');
 box.prepend(s);
 for(const child of box.children)child.classList.remove('hqHide');
 box.querySelector('.pctab').open=true;
 const heading=document.createElement('h4');
 heading.textContent=L2('За все события','All events');
 heading.id='careerHQ';
 $('#pcStats').before(heading);
}

const dKey=r=>keyOf(r.event,r.date),dEvents=['island','archipelago','pompeii'],dSame=(a,b)=>a?.trim().toLowerCase()===b?.trim().toLowerCase();
function dClock(c){
 const mask=primeRanges(c).reduce((m,v)=>m|primeMask(v),0),a=Array.from({length:24},(_,i)=>!!(mask&(1<<i)));
 return '<div class="dClock"><strong>'+L2('Прайм-тайм','Prime time')+' · UTC</strong><b>'+(mask?a.filter(Boolean).length+L2(' ч в сутки',' h/day'):'—')+'</b><div>'+a.map((on,i)=>'<i title="'+i+':00 UTC" class="'+(on?'lit':'')+'">'+(i%4?'':String(i).padStart(2,'0'))+'</i>').join('')+'</div><footer>'+primeOf(c)+'</footer></div>'
}
function dAwards(h,events,nick){
 const t=L2,cap=[...teams.values()].find(x=>dSame(x.members[0]?.nick,nick)),by=new Map(h.map(r=>[dKey(r),r])),won=[],prev={};
 let streak=0,met=0;
 for(const b of events){
 const r=by.get(dKey(b));streak=r?streak+1:0;met=r&&r.min!=null&&!r.fail?met+1:0;
 if(!r)continue;
 if(r.place===1&&r.points>0&&r.event!=='pompeii')won[r.event==='island'?0:1]??=r.date;
 if(met>=5)won[2]??=r.date;
 if(r.deaths===0&&met)won[4]??=r.date;
 if(prev[r.event]>0&&r.points>=prev[r.event]*1.5)won[5]??=r.date;
 if(streak>=10)won[7]??=r.date;
 prev[r.event]=r.points;
 }
 won[3]=h[19]?.date;won[6]=cap?true:false;
 const defs=[
 ['rank',t('Легенда острова','Island legend'),t('Первое место на Острове','First place on Island')],
 ['target',t('Покоритель архипелага','Archipelago champion'),t('Первое место на Архипелаге','First place on Archipelago')],
 ['shield',t('Стабильность','Consistency'),t('Выполнить норму 5 раз подряд','Meet 5 targets in a row')],
 ['swords',t('Ветеран','Veteran'),t('Сыграть 20 событий','Play 20 events')],
 ['head',t('Бессмертный','Immortal'),t('Выполнить норму без смертей','Meet the target with zero deaths')],
 ['chart',t('Прорыв','Breakthrough'),t('Набрать на 50% больше очков, чем в прошлый раз на том же событии','Improve by 50% in the same event type')],
 ['users',t('Капитан','Captain'),t('Первый игрок действующей команды','First player on a current team')],
 ['team',t('Железная воля','Iron will'),t('Сыграть 10 событий подряд','Play 10 events in a row')]];
 return '<section class="dBox"><h3>'+t('Награды','Awards')+' · '+won.filter(Boolean).length+' / 8</h3><div class="dMedals">'+defs.map(([ic,n],i)=>'<button type="button" class="'+(won[i]?'earned':'')+'" data-prize="'+i+'" aria-pressed="false"><i>'+ico2(ic)+'</i>'+n+'</button>').join('')+'</div>'+defs.map(([,n,rule],i)=>'<p hidden data-rule="'+i+'"><b>'+n+'</b> · '+rule+' · '+(!won[i]?t('Не получено','Locked'):i===6?esc(cap.name||t('Капитан','Captain')):fmtDate(won[i]))+'</p>').join('')+'</section>'
}
function typesForPeriod(rows){
 return [...new Set(rows.map(r=>r.event))].map(e=>'<span><svg width="14" height="14" viewBox="0 0 14 14">'+markSvg(EV_STYLE[e].shape,7,7,EV_STYLE[e].c)+'</svg>'+esc(evName(e))+'</span>').join('')
}
function dReport(nick,h,events,ev,limit){
 const t=L2,subset=a=>a.filter(b=>!ev||b.event===ev).slice(-limit),period=subset(events),keys=new Set(period.map(dKey)),rows=h.filter(r=>keys.has(dKey(r))),last=rows.at(-1),first=period[0],root=$('#dReport');
 const mean=(l,k)=>l.length?l.reduce((s,p)=>s+p[k],0)/l.length:null,percent=(a,b)=>b?Math.round(100*a/b):null;
 const target=rows.filter(r=>r.min!=null),rate=percent(target.filter(r=>!r.fail).length,target.length);
 const people=new Map(playerNicks().filter(n=>activePlayer(n.nick)).map(n=>[cardId(n.nick),[]]));
 for(const b of period)for(const p of b.players)if(p.nick)people.get(cardId(p.nick))?.push(cleanPlayer(p));
 const peers=[...people.values()].map(l=>({points:mean(l,'points'),power:l.at(-1)?.power,rate:percent(l.length,period.length)})),bench=k=>mean(peers.filter(p=>p[k]!=null),k);
 const diff=(a,b,pp=false)=>{if(a==null||b==null||(!pp&&!b))return '—';const v=Math.round(pp?a-b:100*(a/b-1));return '<em class="'+(v>0?'gain':v<0?'loss':'')+'">'+(v>0?'+':'')+v+(pp?t(' п.п.',' pp'):'%')+'</em>'};
 const cell=(n,v)=>'<div><small>'+n+'</small><b>'+v+'</b></div>',num=v=>v==null?'—':fmtShort(Math.round(v)),pct=v=>v==null?'—':Math.round(v)+'%';
 const comp=(name,a,k,pp=false)=>{const b=bench(k),f=pp?pct:num;return '<div><strong>'+name+'</strong><b>'+f(a)+'</b><b>'+f(b)+'</b>'+diff(a,b,pp)+'</div>'};
 root.innerHTML='<small>'+fmtDate(first.date)+' — '+fmtDate(period.at(-1).date)+'</small><div class="dMetrics">'+cell(t('Рекорд','Best'),rows.length?num(Math.max(...rows.map(r=>r.points))):'—')+cell(t('Средние очки','Avg. points'),num(mean(rows,'points')))+cell(t('Последние очки','Latest points'),num(last?.points))+cell(t('К прошлому','Change'),diff(last?.points,rows.at(-2)?.points))+cell(t('Сыграно','Played'),rows.length+' / '+period.length)+cell(t('В норме','Target met'),pct(rate))+cell(t('Смерти','Deaths'),rows.length?num(rows.reduce((s,r)=>s+r.deaths,0)):'—')+cell(t('Средний КПД','Avg. KPD'),last?fmtKpd(mean(rows,'kpd')):'—')+'</div><h3>'+t('Сравнение с альянсом','Alliance comparison')+'</h3><div class="dCompare"><div><small>'+t('Показатель','Metric')+'</small><small>'+t('Игрок','Player')+'</small><small>'+t('Альянс','Alliance')+'</small><small>Δ</small></div>'+comp(t('Ср. очки','Avg. pts'),mean(rows,'points'),'points')+comp(t('Участие','Played'),percent(rows.length,period.length),'rate',true)+comp(t('Мощь','Power'),last?.power,'power')+'</div><p>'+t('Сравнение с активными игроками за этот период. Очки — среднее за сыгранные события, мощь — последняя известная. Участие учитывает пропуски.','Active players in this period. Points per appearance, latest recorded power. Attendance includes missed events.')+'</p>';
 $('#dHistory').innerHTML=rows.length?rows.slice().reverse().map((r,i)=>{
 const b=boards.get(dKey(r)),pr=rows[rows.length-2-i];
 return '<details><summary><strong>'+esc(evName(r.event))+' · '+fmtDate(r.date)+'</strong><b>#'+r.place+' / '+r.of+'</b><b>'+num(r.points)+' '+t('очк.','pts')+'</b>'+diff(r.points,pr?.points)+'</summary><div class="dMetrics">'+cell(t('Регион','Region'),esc(cleanInfo(b?.info).region||'—'))+cell(t('Очки','Points'),fmt(r.points))+cell(t('Смерти','Deaths'),fmt(r.deaths))+cell(t('Мощь','Power'),fmtPow(r.power))+cell(t('КПД','KPD'),fmtKpd(r.kpd))+cell(t('Норма','Target'),r.min==null?'—':(r.fail?'✕ ':'✓ ')+fmtKpd(r.min))+'</div></details>'}).join(''):'<p>'+t('Нет участий за период','No appearances in this period')+'</p>';
 const missed=period.filter(b=>b.skipped?.some(n=>dSame(n,nick)));
 if(missed.length)root.insertAdjacentHTML('afterbegin','<p class="missNote31">'+t('Пропуски','Skipped')+' · '+missed.map(b=>esc(evName(b.event))+' '+fmtDate(b.date)).join(' / ')+'</p>');
 card.filtered=rows;
 $('#pcLegend').hidden=!last;
 $('#pcLegend').innerHTML=typesForPeriod(rows);
 $('#dPointsTitle').textContent=t('Динамика очков','Event points');
 $('#dPointsLast').textContent=last?fmtShort(last.points):'—';
 $('#cPow').closest('.pcc').querySelector('.ch p').textContent=t('За выбранный период','Selected period');
 $('#pcard .pctab').hidden=!rows.length;
 [...$('#pcRows').children].forEach((el,i)=>el.hidden=!keys.has(dKey(h[h.length-1-i])));
 document.querySelectorAll('#pcard .pcc').forEach(el=>el.hidden=!rows.length);
 $('#vPow').textContent=last?fmtPow(last.power):'—';$('#vDea').textContent=rows.length?fmt(rows.reduce((s,r)=>s+r.deaths,0)):'—';$('#vKpd').textContent=rows.length?fmtKpd(mean(rows,'kpd')):'—';
 requestAnimationFrame(drawCard)
}
function dAwake(){
 const box=$('#pcProfile .awChosen');if(!box)return;
 const list=[...box.children];box.replaceChildren();
 for(const [key,ids] of Object.entries(HP_GROUPS)){
 const group=list.filter(el=>ids.includes(heroOf(el.dataset.hero)?.f));if(!group.length)continue;
 const heading=document.createElement('h4');heading.textContent=HP_LABELS[key][+(I18.lang==='en')]+' · '+group.length;
 box.append(heading,...group)
 }
 box.append(...list.filter(el=>!el.isConnected));
 if(list.length>6){const d=document.createElement('details');d.open=true;d.innerHTML='<summary>'+L2('Коллекция','Collection')+' · '+list.length+'</summary>';box.before(d);d.append(box)}
}
function dShow(nick,h,dateOverride){
 const t=L2,last=h.at(-1),c=cleanCard(cards.get(cardId(nick))),tr=c.troops||troopFor(nick),root=$('#pcard'),box=$('#pcScrollBody');
 root.classList.add('resultHQ','d28');card={nick,h,anim:!matchMedia('(prefers-reduced-motion: reduce)').matches};
 const events=[...boards.values()].filter(b=>dEvents.includes(b.event)&&boardFilled(b)&&((h.length&&b.date>=h[0].date)||b.skipped?.some(n=>dSame(n,nick)))).sort((a,b)=>a.date.localeCompare(b.date)||dEvents.indexOf(a.event)-dEvents.indexOf(b.event));
 root.dataset.tier=last?.tier||'';root.dataset.hero='0';
 const head=root.querySelector('.pchead');head.dataset.unit=activePlayer(nick)?rankOf(nick):'idle';root.dataset.kind=tr||'mixed';
 head.querySelector('.profileScenery').style.setProperty('--scene','url(d28-'+({infantry:0,archer:1,cavalry:2}[tr]??5)+'.webp)');
 $('#pcName').textContent=nick;const av=avatarOf(nick);$('#pcAv').className='av '+(av?'has':last?.tier||'');$('#pcAv').innerHTML=av?'<img src="'+esc(av)+'" alt="">':esc([...nick][0]||'?');
 $('#pcMeta').innerHTML=rankChip(nick)+(last?insignia(last.tier):'')+troopChip(tr)+'<span class="dState">'+(activePlayer(nick)?t('Основной состав','Main roster'):t('Неактивный игрок альянса','Inactive alliance member'))+'</span>'+(c.birthday?'<span class="dState">'+ico2('users')+' '+t('День рождения','Birthday')+' · '+esc(c.birthday)+'</span>':'');
 box.querySelectorAll('.dDynamic,#matchHQ,#careerHQ').forEach(el=>el.remove());
 box.querySelector('.pcsec').hidden=true;box.querySelector('.pctab').hidden=!last;
 $('#pcStats').innerHTML=[['swords',t('Боевая мощь','Power'),last?fmtPow(last.power):'—'],['team',t('Боевые отряды','Squads'),c.squads.length],['shield',t('Пробуждённые','Awakened'),(myAwake(nick)??c.awakened).length],['chart',t('Участие','Attendance'),events.length?Math.round(h.length/events.length*100)+'%':'—']].map(([ic,n,v])=>'<div>'+ico2(ic)+'<b>'+v+'</b><small>'+n+'</small></div>').join('');
   $('#pcRows').innerHTML = [...h].reverse().map(r => `<tr class="${r.fail ? 'fail' : ''}"><td>${esc(fmtDate(r.date))}</td><td><span class="evc"><svg width="14" height="14" viewBox="0 0 14 14" aria-hidden="true">${markSvg(EV_STYLE[r.event].shape, 7, 7.5, EV_STYLE[r.event].c)}</svg>${esc(evName(r.event))}</span></td>
    <td class="num">${r.place} из ${r.of}</td><td class="num">${fmtPow(r.power)}</td><td class="num">${fmt(r.deaths)}</td><td class="num">${fmt(r.points)}</td>
    <td class="num kp"><b>${fmtKpd(r.kpd)}</b></td><td class="num">${r.min == null ? '—' : fmtKpd(r.min)}</td></tr>`).join('');
box.prepend($('#pcStats'));
 if(last){
   if(dateOverride){const saved=st.date;try{st.date=dateOverride;ratingResult(nick)}finally{st.date=saved}}else if(analytics){const saved=st.date;try{const dates=series2().filter(b=>b.date<=periodHQ&&b.l.some(p=>p.nick.toLowerCase()===nick.toLowerCase()));st.date=dates.find(b=>b.date===periodHQ)?.date||dates.find(b=>b.date===baseHQ)?.date||dates.at(-1)?.date;ratingResult(nick)}finally{st.date=saved}}else ratingResult(nick);
 $('#careerHQ')?.remove();const match=$('#matchHQ');if(match)$('#pcStats').after(match);
 }
 const anchor=$('#matchHQ')||$('#pcStats');
 anchor.insertAdjacentHTML('afterend','<section class="dDynamic" data-no-translate="true">'+dClock(c)+dAwards(h,events,nick)+'</section>');
 $('#awards').replaceChildren();if(last)medals(h);
 renderRatingProfile(nick);dAwake();
 $('#pcProfile .profile-facts')?.remove();
 if(!c.squads.length&&$('#pcProfile .note'))$('#pcProfile .note').textContent=c.out?t('Вне команд','Not in teams'):t('Отряды пока не указаны','Squads not set yet');
 const best=Math.max(...c.squads);
 box.querySelectorAll('.rp-squad').forEach((el,i)=>{
 const v=c.squads[i],hero=heroOf(c.heroes[i]?.[0]),kind=Object.keys(HP_GROUPS).find(k=>HP_GROUPS[k].includes(hero?.f));
 el.dataset.kind=({ranged:'archer',infantry:'infantry',rider:'cavalry'})[kind]||tr;
 el.querySelector('.rp-squad-head').style.setProperty('--war','url(sq28-'+i+'.webp)');
 el.querySelector('.rp-squad-head strong').insertAdjacentHTML('beforeend','<small>'+insignia(last?.tier)+(v&&v===best?' · ★ '+t('Сильнейший','Strongest'):'')+'</small>');
 });
 const types=dEvents.filter(ev=>events.some(b=>b.event===ev));
 $('#pcProfile').insertAdjacentHTML('afterend','<section class="dBox dDynamic" data-no-translate="true"><h3>'+t('Личная статистика','Personal stats')+'</h3>'+(last?'<div class="dFilter"><select aria-label="'+t('Событие','Event')+'"><option value="">'+t('Все события','All events')+'</option>'+types.map(e=>'<option value="'+e+'">'+esc(evName(e))+'</option>').join('')+'</select><select aria-label="'+t('Период','Period')+'"><option value="0">'+t('С первого участия','Since first appearance')+'</option>'+[3,5,10].map(n=>'<option value="'+n+'">'+t('Последние ','Last ')+n+'</option>').join('')+'</select></div><div id="dReport"></div>':'<p>'+t('Пока нет результатов','No recorded events yet')+'</p>')+'</section>');
 box.querySelector('.pctab').insertAdjacentHTML('beforebegin','<section class="dBox dDynamic" data-no-translate="true" '+(!last?'hidden':'')+'><h3>'+t('История событий','Event timeline')+'</h3><div id="dHistory"></div></section>');
 box.querySelector('.pctab').open=false;
 if(last){
 const [a,b]=box.querySelectorAll('.dFilter select');
 a.onchange=b.onchange=()=>dReport(nick,h,events,a.value,+b.value);a.onchange();
 }else{box.querySelectorAll('.pcc,#pcLegend').forEach(el=>el.hidden=true);$('#pcRows').replaceChildren()}
 if(admin)dControls(nick,c,h);
 if(!root.open)root.showModal();$('#pcScrollShell').scrollTop=0;requestAnimationFrame(drawCard)
}
$('#pcard').addEventListener('close',()=>{$('#pcard .dAdmin')?.remove()});
$('#pcard').addEventListener('click',e=>{
 const b=e.target.closest('[data-prize]');if(!b)return;
 const pick=b.getAttribute('aria-pressed')==='true'?'':b.dataset.prize;
 document.querySelectorAll('#pcard [data-prize]').forEach(x=>x.setAttribute('aria-pressed',String(x.dataset.prize===pick)));
 document.querySelectorAll('#pcard [data-rule]').forEach(x=>x.hidden=x.dataset.rule!==pick)
});
const dPrivate=new Map();
function dControls(nick,c,h){
 const t=L2,id=cardId(nick),panel=document.createElement('details');panel.className='dBox dDynamic dAdmin';panel.dataset.noTranslate='true';
 let log=[];try{log=JSON.parse(localStorage.getItem(adminStoreKey+'.audit')||'[]').filter(x=>dSame(x.nick,nick))}catch{}
 const date=x=>new Date(x).toLocaleString(LOC()),labels=[t('Создание','Created'),t('Правка','Edited'),t('Возврат','Activated'),t('Неактивен','Deactivated'),t('Удаление','Removed'),t('Сброс результатов','Reset results')];
 panel.innerHTML='<summary>'+t('Управление карточкой','Manage profile')+'</summary><p>'+t('Обновлено','Updated')+' · '+(c.updated?date(c.updated):'—')+' · '+t('Заполнение','Completion')+' '+dProgress(c).pct+'%</p><button data-edit>'+t('Править','Edit')+'</button> <button data-demo>'+t('Как видит игрок','Player preview')+'</button><details><summary>'+t('История изменений на устройстве','Device edit log')+'</summary>'+ (log.map(x=>'<p>'+date(x.time)+' · '+(labels[x.action]||'—')+'</p>').join('')||'—')+'</details><details><summary>'+t('Личные заметки и пароль','Private notes and PIN')+'</summary>'+(localDemo?'<p>'+t('В предпросмотре заметка доступна до перезагрузки. Смена пароля доступна на сервере.','Preview notes last until reload. PIN reset requires the server.')+'</p>':'<input type="password" autocomplete="off" placeholder="'+t('Ключ администратора','Admin key')+'"><button data-read>'+t('Открыть заметку','Load note')+'</button>')+'<textarea maxlength="1500" '+(localDemo?'':'disabled')+' aria-label="'+t('Заметка','Note')+'"></textarea><button data-note '+(localDemo?'':'disabled')+'>'+t('Сохранить заметку','Save note')+'</button><button data-pin '+(localDemo?'disabled':'')+'>'+t('Сменить пароль','Reset PIN')+'</button><p role="status"></p></details>'+
 (h.length?'<details><summary>'+t('Сброс статистики','Reset results')+'</summary><p>'+t('Отметьте события, которые нужно сохранить. Остальные результаты игрока будут удалены.','Check results to keep. All other results for this player will be removed.')+'</p>'+h.slice().reverse().map(r=>'<label><input type="checkbox" checked value="'+esc(dKey(r))+'">'+esc(evName(r.event))+' · '+fmtDate(r.date)+'</label>').join('')+'<button data-reset>'+t('Сбросить неотмеченные','Reset unchecked results')+'</button><p data-info></p></details>':'');
 $('#pcScrollBody').append(panel);
 const q=s=>panel.querySelector(s),field=q('textarea');field.value=dPrivate.get(id)||'';
 q('[data-edit]').onclick=()=>{$('#pcard').close();openCardEdit(nick)};
 q('[data-demo]').onclick=()=>{
 panel.hidden=true;
 const back=document.createElement('button');back.className='dDynamic dReturn';back.textContent=t('Вернуться к управлению','Back to management');$('#pcStats').before(back);$('#pcScrollShell').scrollTop=0;back.onclick=()=>{back.remove();panel.hidden=false;panel.scrollIntoView({block:'center'})}
 };
 for(const action of ['read','note','pin']){
 const btn=q('[data-'+action+']');if(!btn)continue;
 btn.onclick=async()=>{
 const status=q('[role=status]');status.textContent='';
 if(action==='pin'&&!confirm(t('Заменить пароль игрока ','Replace PIN for ')+nick+'?'))return;
 btn.disabled=true;
 try{
 if(localDemo){if(action==='note')dPrivate.set(id,field.value)}
 else{
 const key=q('input[type=password]');
 const data=await cardRequest('manage',{nick,action,key:key.value,note:field.value});
 if(action==='read'){field.disabled=false;q('[data-note]').disabled=false;field.value=data.note||''}
 if(action==='pin'){key.value='';status.textContent=t('Новый пароль · ','New PIN · ')+data.pin;return}
 }
 status.textContent=t('Готово','Done')
 }catch{status.textContent=t('Проверьте доступ к серверу','Check server access')}finally{btn.disabled=false}
 }}
 const reset=q('[data-reset]');if(!reset)return;
 reset.onclick=async()=>{
 const keys=new Set([...panel.querySelectorAll('input[type=checkbox]:not(:checked)')].map(x=>x.value)),msg=q('[data-info]');
 if(!keys.size){msg.textContent=t('Снимите отметки с ненужных событий','Uncheck events to remove');return}
 if(!confirm(nick+' · '+t('Удалить результаты','Remove results')+' ('+keys.size+')?\n'+[...keys].map(k=>evName(boards.get(k).event)+' '+fmtDate(boards.get(k).date)).join('\n')))return;
 reset.disabled=true;
 try{
 const next=[];
 for(const k of keys){
 if(isDirty(k)||infoDrafts[k])throw Error();
 const b=boards.get(k);next.push({...b,updated:Date.now(),players:b.players.filter(p=>!dSame(p.nick,nick))})
 }
 if(localDemo){
 const s=localStorage.getItem(adminStoreKey);if(s&&s!==JSON.stringify(SNAP))throw Error();
 await db.collection('boards').bulk([],next)
 }else if(GH&&next.every(b=>!HIDDEN.has(b.event))){
 await ghCommit(data=>{for(const b of next){const i=data.boards.findIndex(x=>dKey(x)===dKey(b));if(i<0||JSON.stringify(data.boards[i])!==JSON.stringify(boards.get(dKey(b))))throw Error();data.boards[i]=b}},'JUS · reset player results');
 next.forEach(b=>GHS.boards.set(dKey(b),b))
 }else throw Error();
 next.forEach(b=>{allBoards.set(dKey(b),b);delete drafts[dKey(b)]});syncBoards();stash2();unitLog([[nick,5]]);render();openCard(nick)
 }catch{msg.textContent=t('Сброс отменён. Сохраните правки и проверьте доступ к данным.','Reset cancelled. Save pending edits and check access.');reset.disabled=false}
 }
}
function dProgress(e){
 const t=L2,checks=[[t('Профиль','Profile'),e.nick&&e.troops,'.profile-panel'],[t('Прайм-тайм','Prime time'),primeRanges(e).some(primeMask),'.time-panel'],[t('Отряды','Squads'),e.out||e.und===false&&!e.squads.length||e.squads.length&&e.squads.every(v=>v>0),'.squadHQ'],[t('Пробуждённые','Awakened'),e.awakened.length,'.awakeBlock',true],...ROLE_KEYS.map(k=>[roleLabel(k),e.roles[k].enabled&&e.roles[k].power&&e.roles[k].heroes.some(Boolean),'.role-'+k,!e.roles[k].enabled])];
 const req=checks.filter(x=>!x[3]);return {checks,pct:Math.round(100*req.filter(x=>x[1]).length/req.length)}
}
let dBase='',dDraftKey='',dDirty=false;
function dStart(){
 dDraftKey=adminStoreKey+'.draft.'+(playerSession?'self.':'admin.')+(cEdit.orig?cardId(cEdit.orig):'new');dBase=JSON.stringify(cEdit);dDirty=false;
 if(playerSession?.preview)return;
 try{
 const saved=JSON.parse(sessionStorage.getItem(dDraftKey)||'null');
 if(saved&&saved.version===(cards.get(cardId(cEdit.orig||''))?.updated||0)&&confirm(L2('Продолжить заполнение черновика?','Resume draft?'))){
 const x=saved.data;cEdit={...cEdit,...cleanCard(x),primeSlots:x.primeSlots,und:x.und,...(playerSession?{nick:cEdit.nick,rank:cEdit.rank,active:cEdit.active}:{})}
 }else sessionStorage.removeItem(dDraftKey)
 }catch{}
}
function dClear(){try{sessionStorage.removeItem(dDraftKey)}catch{}dDirty=false;dBase='';dDraftKey=''}
function dUpdate(){
 const box=$('#dEdit');if(!cEdit||!box||!dBase)return;
 const t=L2,{checks,pct}=dProgress(cEdit);dDirty=JSON.stringify(cEdit)!==dBase;
 let saved=false;
 if(!playerSession?.preview)try{if(dDirty){sessionStorage.setItem(dDraftKey,JSON.stringify({data:cEdit,version:cards.get(cardId(cEdit.orig||''))?.updated||0}));saved=true}else sessionStorage.removeItem(dDraftKey)}catch{}
 box.innerHTML='<strong>'+t('Карточка заполнена на ','Profile completion · ')+pct+'%</strong><progress max="100" value="'+pct+'"></progress><div>'+checks.map(([name,ok,sel,opt])=>'<button type="button" class="'+(ok?'done':'')+'" data-djump="'+sel+'">'+(ok?'✓ ':opt?'＋ ':'○ ')+name+'</button>').join('')+'</div><small>'+ (saved?t('Черновик сохранён в этой вкладке. ','Draft saved in this tab. '):'')+t('＋ Необязательно','＋ Optional')+'</small>';
 const clock=$('#dHours');if(clock)clock.innerHTML=dClock(cEdit)
}
$('#cEdit').addEventListener('click',e=>{const b=e.target.closest('[data-djump]');if(b){$('#cEdit '+b.dataset.djump)?.scrollIntoView({block:'center',behavior:'smooth'});return}queueMicrotask(dUpdate)});
for(const type of ['change','input'])$('#cEdit').addEventListener(type,()=>queueMicrotask(()=>{if(cEdit){readCardEdit();dUpdate()}}));
window.addEventListener('beforeunload',e=>{if(cEdit&&dDirty&&!playerSession?.preview){e.preventDefault();e.returnValue=''}});
function medals(h){
const l=h.at(-1),p=h.at(-2),wins=h.filter(x=>x.place===1).length;
$('#awards').innerHTML=[wins?ico2('rank')+L2('Побед','Wins')+' · '+wins:'',ico2('shield')+L2('Событий','Events')+' · '+h.length,ico2('target')+L2('КПД в норме','On target')+' · '+h.filter(x=>x.min!=null&&!x.fail).length].filter(Boolean).map(x=>'<span>'+x+'</span>').join('')
const winners=unitHonors(playerNicks().map(unitProfile).filter(p=>p.c.active)).filter(m=>m.people.some(p=>axKey(p.nick)===axKey(l.nick)));
for(const m of winners){
 const el=document.createElement('details');el.className='unitPrize';el.dataset.noTranslate='true';
 el.innerHTML='<summary>'+ico2(m.icon)+m.name+'</summary><small>'+m.rule+' · '+m.value+'</small>';
 $('#awards').append(el);
}
}
let versionStack=[];
function remember(s){
 versionStack.unshift({date:Date.now(),s:structuredClone(s)});versionStack.length=Math.min(8,versionStack.length)
}
function versions2(){
const d=document.createElement('dialog');d.className='backup2';d.innerHTML='<button class="x" style="float:right">×</button><h2>'+L2('История изменений','Edit history')+'</h2><p>'+L2('Локальные копии до последних восьми записей в этой вкладке. Восстановление заменит текущие данные и черновики.','Local snapshots before the last eight writes in this tab. Restoring replaces current data and drafts.')+'</p>'+versionStack.map((r,i)=>'<button class="btn" data-rev="'+i+'">'+L2('Восстановить','Restore')+' · '+new Date(r.date).toLocaleTimeString(LOC())+'</button>').join('')+(!versionStack.length?L2('Сохранённых изменений пока нет.','No changes saved yet.'):'');document.body.append(d);d.showModal();d.onclose=()=>d.remove();d.onclick=e=>{if(e.target.closest('.x'))d.close();const n=e.target.dataset.rev;if(n!=null&&confirm(L2('Вернуться к этой копии?','Restore this snapshot?'))){localStorage.setItem(adminStoreKey,JSON.stringify(versionStack[n].s));sessionStorage.removeItem('jus:pending');location.reload()}}
}
try{if(!playerView)Object.assign(drafts,JSON.parse(sessionStorage.getItem('jus:pending')||'{}'))}catch{}
function stash2(){if(playerView)return;try{sessionStorage.setItem('jus:pending',JSON.stringify(Object.fromEntries(Object.entries(drafts).filter(([k])=>isDirty(k)))))}catch{}}
window.addEventListener('pagehide',stash2);
$('#eb').addEventListener('input',()=>queueMicrotask(stash2));
window.addEventListener('beforeunload',e=>{if(cEdit||tEdit||Object.keys(drafts).some(isDirty)){e.preventDefault();e.returnValue=''}});
const ops={tab:0,weights:[30,20,15,10,10,10,5],mode:3,pins:new Map(),undo:null,pick:null,hour:null,stat:-1,search:'',type:'',min:0};
let missions={},opBusy=false;
const oid=p=>axKey(p.nick),opSum=(a,k)=>axSum(a,p=>p[k]),opTime=h=>String(h).padStart(2,'0')+':00';
function opRoster(key){
 const [event,date]=key.split('_'),past=[...boards.values()].filter(b=>boardFilled(b)&&(!event||b.event===event&&b.date<date)).sort((a,b)=>a.date.localeCompare(b.date)).slice(-5);
 const replies=missions[key]?.replies||[];
 return autoPool().pool.filter(p=>!(boards.get(key)?.skipped||[]).some(n=>nlc(n)===nlc(p.nick))).map(p=>{
 const h=past.map(b=>b.players.find(r=>oid(r)===oid(p))).filter(Boolean).map(cleanPlayer),c=cardOfNick(p.nick),reply=replies.find(r=>oid(r)===oid(p));
 return {...p,status:reply?.status||'wait',mask:reply?.slots?.length?primeRanges({primeSlots:reply.slots}).reduce((a,r)=>a|primeMask(r),0):p.mask,units:c.squads,awake:c.awakened.length,kpd:axSum(h,r=>calcKpd(r).kpd)/(h.length||1),freq:h.length/(past.length||1),forecast:opSum(h,'points')/(h.length||1),best:Math.max(0,...h.map(r=>r.points)),has:h.length}
 }).filter(p=>p.status!=='no')
}
function opScore(g,w,target){
 if(!g.length)return 0;
 const ratio=(k)=>opSum(g,k)/g.length,types=Math.max(...Object.keys(TROOPS).map(k=>g.filter(p=>p.type===k).length)),roles=countHQ(g.reduce((m,p)=>m|p.roles,0));
 return [1-(opSum(g,'power')/target-1)**2,countHQ(hoursHQ(g))/24,Math.min(1,ratio('kpd')/5),types/g.length,ratio('freq'),roles/2,ratio('awake')/20].reduce((s,v,i)=>s+w[i]*v,0)
}
function opBuild(pool,mode,locked,weights){
 const fixed=new Set(locked.flatMap(a=>a.map(oid))),free=pool.filter(p=>!fixed.has(oid(p)));
 if(!fixed.size&&mode<3)return assembleHQ(pool,mode);
 const groups=locked.map(g=>g.slice()),target=opSum(pool,'power')/Math.max(1,groups.length,Math.ceil(opSum(pool,'squads')/7),Math.ceil(pool.length/5))||1;
 const w=[[],[0,100,0,0,0,0,0],[0,0,0,100,0,0,0],weights,[100,0,0,0,0,0,0],[],[10,12,0,0,0,78,0]][mode];
 const valid=g=>g.length<=5&&opSum(g,'squads')<=7,score=g=>{
 if(!g.length)return 0;
 if(mode===0)return (opSum(g,'power')/target)**2;
 if(mode===5)return (opSum(g,'kpd')+opSum(g,'freq'))**2;
 return opScore(g,w,target)
 };
 for(const p of free.sort((a,b)=>b.squads-a.squads||b.power-a.power)){
 const gain=g=>score([...g,p])-score(g);
 let g=groups.filter(g=>valid([...g,p])&&(mode!==2||!g.length||g[0].type===p.type)).sort((a,b)=>gain(b)-gain(a))[0];
 if(!g)groups.push(g=[]);g.push(p)
 }
 for(let pass=0;pass<6;pass++){
 let changed=false;
 for(let i=0;i<groups.length;i++)for(let j=i+1;j<groups.length;j++){
 const a=groups[i],b=groups[j];let best=score(a)+score(b);
 for(const x of [null,...a])for(const y of [null,...b]){
 if(!x&&!y||x&&fixed.has(oid(x))||y&&fixed.has(oid(y)))continue;
 const u=a.filter(p=>p!==x),v=b.filter(p=>p!==y);if(x)v.push(x);if(y)u.push(y);
 if(!u.length||!v.length||!valid(u)||!valid(v)||mode===2&&[u,v].some(g=>new Set(g.map(p=>p.type)).size>1))continue;
 const s=score(u)+score(v);if(s>best+.00001){best=s;groups[i]=u;groups[j]=v;changed=true}
 }
 }
 if(!changed)break
 }
 return groups.filter(g=>g.length)
}
function opShot(key){
 const list=teamList(FINAL,key);
 return list.length?{date:Date.now(),list,pool:opRoster(key)}:null
}
async function opMeta(key,patch){
 if(!admin||!key||opBusy||!/^(island|archipelago)_\d{4}-\d{2}-\d{2}$/.test(key))return;
 opBusy=true;
 try{
 const merge=data=>{
 data.missions??={};const old=data.missions[key]||{};
 if(old.shot&&patch.shot)throw Error();
 data.missions[key]={...old,...patch};data.updated=Date.now();return data.missions
 };
 if(localDemo){
 const s=localStorage.getItem(adminStoreKey);if(s&&s!==JSON.stringify(SNAP))throw Error();
 const next=structuredClone(SNAP);merge(next);localStorage.setItem(adminStoreKey,JSON.stringify(next));remember(SNAP);SNAP=next;missions=next.missions
 }else if(GH){let fresh;await ghCommit(d=>{fresh=merge(d)},'JUS · Team preparation');missions=fresh}
 renderTeams()
 }catch(e){toast(L2('Не удалось сохранить. Обновите данные и проверьте доступ.','Save failed. Refresh and check access.'),true)}finally{opBusy=false}
}
// Keep numbered teams visually stable across renders. Custom names use unused slots.
function teamScenes(list){
 const taken=new Set();
 const slots=list.map(a=>{
   const n=teamNumber(a);
   if(!Number.isSafeInteger(n)||n<1||taken.has(n))return 0;
   taken.add(n);return n
 });
 let free=1;
 return slots.map(n=>{if(n)return n;while(taken.has(free))free++;return free++})
}
// Extra teams get a distinct tactical terrain illustration instead of recycling a banner.
function teamTerrain(n){
 let seed=n>>>0;
 const rand=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
 let art='<svg aria-hidden="true" viewBox="0 0 600 250" preserveAspectRatio="xMidYMid slice">';
 const x=300+rand()*200,y=50+rand()*50;
 art+='<circle cx="'+x+'" cy="'+y+'" r="49" fill="#db6953"/>';
 for(let layer=0;layer<5;layer++){
  let path='M0 260',h=100+layer*31;
  for(let i=0;i<=600;i+=15)path+=' L'+i+' '+Math.round(h-48*rand()+20*Math.sin(i/50+n+layer));
  art+='<path d="'+path+' L600 260Z" fill="'+['#845450','#573c40','#362f38','#22222c','#12131b'][layer]+'"/>';
 }
 return art+'</svg>'
}
function tactics(input){
 const t=L2,key=teamEvent,tab=admin?ops.tab:([0,4].includes(ops.tab)?ops.tab:0),draft=[1,2,4].includes(tab),builder=draft?tBuilder:FINAL,scope=key+'|'+builder;
 if(scope!==ops.scope){ops.scope=scope;ops.pick=null;ops.stat=-1;ops.hour=null}
 const m=missions[key]||{},shot=m.shot||boards.get(key)?.teamShot,arch=tab===0&&shot,grid=$('#tList'),pane=$('#tTeamsPane');
 $('#tactics').style.display='none';
 pane.dataset.page=tab;
 let bar=$('#opBar');
 if(!bar){pane.querySelector('.team-event-bar').insertAdjacentHTML('beforebegin','<div id="opBar" data-no-translate="true"></div>');bar=$('#opBar');grid.insertAdjacentHTML('beforebegin','<div id="opBody" data-no-translate="true"></div>')}
 const box=$('#opBody'),tabs=[t('Команды','Teams'),t('Формирование','Formation'),t('Автосборка','Auto-build'),t('Сравнение','Compare'),t('Прайм-тайм','Prime time')];
 const btn=(label,action,on=false)=>'<button type="button" class="opBtn" data-op="'+esc(action)+'" aria-pressed="'+on+'">'+label+'</button>',note=s=>'<p class="opNote">'+s+'</p>',block=(title,s)=>'<section class="opBlock"><h3>'+title+'</h3>'+s+'</section>',opt=(k,s)=>'<option value="'+esc(k)+'">'+esc(s)+'</option>',num=n=>n?fmtBig(Math.round(n)):'—';
 bar.innerHTML='<h2 id="opHeading"><svg aria-hidden="true" width="26" height="26" viewBox="0 0 28 28" fill="currentColor"><path d="M2 4l12 6 12-6v5l-12 6L2 9z"/><path d="M2 13l12 6 12-6v5l-12 6-12-6z" opacity=".7"/></svg>'+t('Штаб команд','Team HQ')+'</h2><nav aria-labelledby="opHeading" class="axNav" style="--tabs:'+(admin?tabs.length:2)+'">'+tabs.map((x,i)=>admin||[0,4].includes(i)?'<button data-op="tab:'+i+'" aria-pressed="'+(tab===i)+'"><i></i><span>'+x+'</span></button>':'').join('')+'</nav>';
 const list=arch?shot.list:draft?input:teamList(FINAL,key),pool=arch?shot.pool:opRoster(key),available=new Map(pool.map(p=>[oid(p),p])),results=new Map((boards.get(key)?.players||[]).filter(p=>p.nick).map(cleanPlayer).map(p=>[oid(p),{...p,...calcKpd(p)}]));
 const data=a=>a.members.map(r=>{const p=available.get(oid(r)),s=results.get(oid(r));return {...p,...r,mask:p?.mask||0,power:axSum(p?.units?.slice(0,r.squads)||[],v=>v),s,roles:p?.roles||0}});
 const groups=list.map(data),people=groups.flat(),used=new Set(people.map(oid)),free=pool.filter(p=>!used.has(oid(p))),slots=opSum(pool,'squads'),assigned=axSum(people,p=>Math.min(p.squads,available.get(oid(p))?.squads||0)),coverage=g=>countHQ(hoursHQ(g)),player=p=>'<button class="opNick" data-nick="'+esc(p.nick)+'" data-result-date="'+esc(key.split('_')[1]||'')+'">'+ddAv(p.nick,'miniHQ')+esc(p.nick)+'</button>';
 const points=g=>axSum(g,p=>p.s?.points),avg=g=>axSum(g,p=>p.s?.kpd)/(g.filter(p=>p.s).length||1);
 const pin=ops.pins.get(scope)||new Set();ops.pins.set(scope,pin);
 const locked=input.map(a=>a.members.filter(p=>pin.has(oid(p))&&available.has(oid(p))).map(p=>({...available.get(oid(p)),squads:p.squads,power:axSum(available.get(oid(p)).units.slice(0,p.squads),x=>x)}))).filter(g=>g.length);
 const auto=()=>opBuild(pool,ops.mode,locked,ops.weights),asList=gs=>{
 const taken=new Set(),out=gs.map(g=>{const x=input.find(a=>a.members.some(p=>pin.has(oid(p))&&g.some(q=>oid(q)===oid(p))));if(x)taken.add(x.name);return {name:x?.name,members:g.map(({nick,squads})=>({nick,squads}))}});
 let i=1;for(const a of out)if(!a.name){while(taken.has(teamName(i)))i++;a.name=teamName(i++)}return out.sort(compareTeams)
 };
 const stat=[[t('Команды','Teams'),list.length],[t('Игроки','Players'),pool.length-free.length+' / '+pool.length],[t('Отряды','Squads'),assigned+' / '+slots],[t('Боевая мощь','Combat power'),num(axSum(people,p=>p.s?.power))],[t('Мощь отрядов','Squad power'),num(opSum(people,'power'))],[t('Готовность','Readiness'),slots?Math.round(100*assigned/slots)+'%':'—']];
 let html=tab===0||tab===1?'<div class="opStats">'+stat.map(([k,v],i)=>btn('<small>'+k+'</small><b>'+v+'</b>','stat:'+i,ops.stat===i)).join('')+'</div>':'';
 if(html&&ops.stat!==-1)html+=block(stat[ops.stat][0],ops.stat===0?list.map((a,i)=>btn(esc(a.name),'jump:'+i)).join(''):ops.stat===1||ops.stat===5?note(t('Не распределены среди активных с отрядами','Unassigned eligible players')+' · '+free.length)+free.map(player).join('')+note(t('Готовность — доля распределённых отрядов среди доступных.','Readiness is the share of available squads assigned.')):people.map(p=>'<div class="opLine">'+player(p)+'<b>'+(ops.stat===2?p.squads:num(ops.stat===3?p.s?.power:p.power))+'</b></div>').join(''));
 if(tab===0&&people.some(p=>!available.has(oid(p))))html+=note(t('В составе на дату события','Dated roster')+' · '+people.length+' / '+t('из них сейчас недоступны','currently unavailable')+' · '+people.filter(p=>!available.has(oid(p))).length+'. '+t('В готовность входят только доступные отряды.','Readiness includes only eligible squads.'));
 if(tab===0)html+=note(arch?t('Состав и параметры отрядов зафиксированы. Очки берутся из рейтинга этой даты.','Roster and squads frozen. Scores use dated results.'):t('Мощь отрядов и расписание взяты из текущих карточек. Боевая мощь — из рейтинга выбранной даты.','Current squad power and hours. Combat power from dated rankings.'));
 const repaint=()=>renderTeams(),scopeOk=()=>key===teamEvent&&builder===tBuilder&&JSON.stringify(input)===JSON.stringify(teamList(builder,key));
 async function save(next,undo=false){
 if(!admin||!draft||opBusy||tEdit||!db||!scopeOk())return;
 const all=next.flatMap(a=>a.members),bad=next.find(a=>a.members.some(p=>(!available.has(oid(p))||p.squads>available.get(oid(p)).squads)&&!input.find(t=>t.id===a.id)?.members.some(q=>oid(p)===oid(q)&&p.squads===q.squads)));
 if(!undo&&(!next.length||bad||new Set(all.map(oid)).size!==all.length||next.some(a=>a.members.length>5||!a.members.length||teamSq(a)>7)))return toast(t('Проверьте доступность и лимиты игроков и отрядов. ','Check availability and limits. ')+(bad?.name||''),true);
 const [event='',date='']=key.split('_'),now=Date.now(),bodies=next.map((a,i)=>({...a,event,date,builder,id:a.id||'op'+now.toString(36)+'_'+i,updated:now,order:a.order||now+i}));
 if(!confirm(bLabel(builder)+' · '+(key||'—')+' · '+t('Сохранить составы?','Save rosters?')+' '+input.length+' → '+next.length))return;
 opBusy=true;
 try{
 const del=input.map(a=>a.id);
 if(localDemo){const cache=localStorage.getItem(adminStoreKey);if(cache&&cache!==JSON.stringify(SNAP))throw Error('stale')}
 await teamsBulk(del,bodies);del.forEach(id=>teams.delete(id));bodies.forEach(a=>teams.set(a.id,a));
 ops.undo=undo?null:{scope,prev:input,after:JSON.stringify(teamList(builder,key))};ops.pick=null;ops.tab=1;repaint();toast(t('Состав сохранён','Saved'))
 }catch(e){toast(errText(e),true)}finally{opBusy=false}
 }
 const move=(src,i,j,k=-1)=>{
 const next=structuredClone(input),a=next[src],b=next[j],p=src<0?free[i]:a?.members[i],q=b?.members[k];
 if(!p||!b||src===j||pin.has(oid(p))||q&&pin.has(oid(q)))return;
 if(a)a.members.splice(i,1,...(q?[q]:[]));
 if(q)b.members.splice(k,1);
 b.members.push({nick:p.nick,squads:p.squads});return save(next.filter(x=>x.members.length))
 };
 let plan,swap;
 if(shot&&(tab===1||tab===2)&&builder===FINAL)html+=note(t('Для этой даты есть снимок. Вкладка «Команды» показывает сохранённый состав, изменения здесь его не заменят.','Frozen roster available. Edits here do not replace the Teams view.'));
 if(tab===1||tab===2){
 const undo=ops.undo?.scope===scope&&ops.undo.after===JSON.stringify(input);
 html+=note(t('До 5 игроков и 7 отрядов. Закрепление действует до перезагрузки.','Up to 5 players and 7 squads. Pins last until reload.'))+(undo?btn(t('↶ Отменить перестановку','↶ Undo changes'),'undo'):'');
 if(input.length)html+='<details class="opBlock"><summary>'+t('Закрепить игроков','Pin players')+' · '+pin.size+'</summary>'+input.map((a,i)=>'<div class="opPins"><b>'+esc(a.name)+'</b>'+a.members.map((p,j)=>btn((pin.has(oid(p))?'✓ ':'+ ')+esc(p.nick),'pin:'+i+':'+j,pin.has(oid(p)))).join('')+'</div>').join('')+'</details>'
 }
 if(tab===1){
 const copy=teamEventOptions().filter(x=>x.key!==key&&teamList(FINAL,x.key).length);
 if(copy.length)html+='<div class="opTools"><select aria-label="'+t('Источник','Copy from')+'" id="opCopy">'+copy.map(x=>opt(x.key,x.label)).join('')+'</select>'+btn(t('Копировать итоговый состав','Copy final roster'),'copy')+'</div>';
 html+=block(t('Свободные игроки','Available players')+' · '+free.length,'<div class="opTools"><input id="opSearch" placeholder="'+t('Никнейм','Nickname')+'"><select id="opType">'+opt('',t('Все войска','All troops'))+Object.keys(TROOPS).map(k=>opt(k,T(TROOPS[k]))).join('')+'</select><input id="opPower" type="number" min="0" placeholder="'+t('Мощь от, млн','Min. power, M')+'"></div><div id="opFree"></div>');
 if(ops.pick){
 const [i,j]=ops.pick,p=i<0?free[j]:input[i]?.members[j];
 if(p){
 const targets=input.map((a,k)=>{
 if(i===k)return '';
 const canAdd=a.members.length<5&&teamSq(a)+p.squads<=7;
 const choices=i<0?'':a.members.map((q,r)=>pin.has(oid(q))||!available.has(oid(q))||teamSq(a)+p.squads-q.squads>7||teamSq(input[i])-p.squads+q.squads>7?'':btn('⇄ '+esc(q.nick),'move:'+k+':'+r)).join('');
 return canAdd||choices?'<div class="opPins">'+(canAdd?btn('→ '+esc(a.name),'move:'+k):'<b>'+esc(a.name)+'</b>')+choices+'</div>':''
 }).join('');
 html+='<div id="opTargets">'+block(esc(p.nick)+' · '+t('Переместить или обменять','Move or swap'),btn(t('Отмена','Cancel'),'cancel')+(targets||note(t('Нет вариантов в пределах лимитов','No valid moves'))))+'</div>'
 }
 }
 const target=opSum(people,'power')/(groups.length||1)||1,score=g=>opScore(g,ops.weights,target);
 let best=0;
 groups.forEach((g,i)=>groups.slice(i+1).forEach((h,y)=>g.forEach((p,j)=>h.forEach((q,k)=>{
 if(!available.has(oid(p))||!available.has(oid(q))||pin.has(oid(p))||pin.has(oid(q)))return;
 const a=g.map(r=>r===p?q:r),b=h.map(r=>r===q?p:r);
 if(opSum(a,'squads')>7||opSum(b,'squads')>7)return;
 const gain=score(a)+score(b)-score(g)-score(h);
 if(gain>best){best=gain;swap=[i,j,i+1+y,k,a,b]}
 }))));
 const tips=groups.map((g,i)=>{
 const items=[coverage(g)<24?t('Без покрытия','Uncovered')+' UTC '+timeRangeHQ(0xffffff^hoursHQ(g)):'',opSum(g,'power')<target*.8?t('Мощь ниже средней более чем на 20%','Power >20% below average'):'',g.some(p=>p.roles&1)?'':t('Нет гарнизона','No garrison'),g.some(p=>!available.has(oid(p)))?t('Есть недоступные игроки','Unavailable players'):''].filter(Boolean);
 return '<p><b>'+esc(list[i].name)+'</b> · '+(items.join(' · ')||t('Покрытие 24/7','24h coverage'))+'</p>'
 }).join('');
 const brief=g=>num(opSum(g,'power'))+' / '+coverage(g)+' '+t('ч','h');
 html+=tips?'<details class="opBlock"><summary>'+t('Рекомендации штаба','Recommendations')+'</summary>'+tips+(swap?'<b>'+esc(groups[swap[0]][swap[1]].nick)+' ⇄ '+esc(groups[swap[2]][swap[3]].nick)+'</b>'+[0,2].map((x,i)=>note(esc(list[swap[x]].name)+' · '+brief(groups[swap[x]])+' → '+brief(swap[4+i]))).join('')+btn(t('Предложить обмен','Review swap'),'swap'):note(t('Улучшающих обменов нет','No improving swap')) )+'</details>':''
 }
 if(tab===2){
 const modes=I18.lang==='en'?['Maximum power','Prime time','Troop type','Ultimate','Balanced','Efficiency','Tactical']:['Максимальная мощь','Прайм-тайм','Тип войск','Ультимативная','Равномерная','Эффективность','Тактическая'];
 const hints=I18.lang==='en'?['Strongest available teams first','Maximize scheduled hours','Group matching troops','Adjust the relative importance of each factor','Minimize differences in squad power','Group high KPD and attendance first','Distribute garrison and siege roles']:['Сначала самые мощные сочетания отрядов','Максимум часов с доступными игроками','Собрать вместе одинаковые типы войск','Настройте важность каждого параметра','Сократить разрыв в мощности отрядов','Сначала игроки с высоким КПД и посещаемостью','Распределить гарнизон и осаду между командами'];
 plan=asList(auto());
 const labels=I18.lang==='en'?['Power balance','Hours','KPD','Troops','Attendance','Roles','Heroes']:['Баланс мощи','Покрытие','КПД','Тип войск','Посещаемость','Гарнизон и осада','Пробуждения'];
 html+=block(t('Алгоритм сборки','Assembly mode'),modes.map((s,i)=>btn(s,'mode:'+i,ops.mode===i)).join('')+note(hints[ops.mode])+ (ops.mode===3?'<div class="opWeights">'+labels.map((s,i)=>'<label>'+s+' <output>'+ops.weights[i]+'</output><input type="range" min="0" max="100" value="'+ops.weights[i]+'" data-w="'+i+'"></label>').join('')+'</div>'+note(t('Относительные веса. КПД и посещаемость по последним пяти предыдущим событиям, без истории — 0.','Relative weights. KPD and attendance over the last five prior events, missing history counts as 0.')):'')+note(t('Активные с отрядами, кроме отказавшихся. Без подтверждения','Active players with squads, opt-outs excluded. Unconfirmed')+' · '+pool.filter(p=>p.status==='wait').length+' / '+pool.length)+btn(t('Сохранить в','Save to')+' · '+esc(bLabel(builder)),'build'));
 html+='<div class="opCards">'+plan.map(a=>block(esc(a.name),note(num(opSum(data(a),'power'))+' · '+coverage(data(a))+'/24 '+t('ч','h')+' · '+teamSq(a)+'/7')+a.members.map(p=>player(p)+' × '+p.squads+' ').join(''))).join('')+'</div>'
 }
 if(tab===3){
 const variants=[FINAL,...BUILDERS].map(b=>[bLabel(b),teamList(b,key)]).filter(x=>x[1].length);
 if(pool.length)variants.push([t('Автосборка','Auto-build'),asList(opBuild(pool,3,[],ops.weights))]);
 const labels=I18.lang==='en'?['Balance','Hours','Troops','Squads']:['Баланс','Время','Войска','Отряды'];
 html+=block(t('Варианты сборщиков','Builder comparison'),note(t('Итоговые составы, непустые черновики и ультимативная сборка. Нажмите на вариант для просмотра.','Final, available drafts and ultimate build. Expand for details.'))+'<details><summary>'+t('Как рассчитана оценка','Scoring method')+'</summary>'+note(t('Баланс — отношение минимальной мощи команды к максимальной. Время — среднее покрытие суток. Войска — средняя доля преобладающего типа. Отряды — доля доступных отрядов в составе. Итог — среднее четырёх процентов.','Balance = minimum / maximum power. Hours = mean daily coverage. Troops = mean dominant type share. Squads = assigned / available. Score averages all four.'))+'</details>');
 html+=variants.map(([name,a])=>{
 const gg=a.map(data),powers=gg.map(g=>opSum(g,'power')),values=[Math.min(...powers)/(Math.max(...powers)||1),axSum(gg,coverage)/gg.length/24,axSum(gg,g=>Math.max(...Object.keys(TROOPS).map(k=>g.filter(p=>p.type===k).length))/(g.length||1))/gg.length,axSum(pool,p=>Math.min(p.squads,axSum(gg.flat().filter(q=>oid(q)===oid(p)),q=>q.squads)))/(slots||1)];
 return [Math.round(axSum(values,x=>x)*25),name,values,a]
 }).sort((a,b)=>b[0]-a[0]).map(([score,name,values,a])=>'<details class="opBlock"><summary>'+esc(name)+' · '+score+'/100<div class="opCompare">'+values.map((v,i)=>'<div>'+labels[i]+' '+Math.round(v*100)+'%<i style="width:'+100*v+'%"></i></div>').join('')+'</div></summary>'+a.map(x=>note(esc(x.name)+' · '+x.members.map(p=>esc(p.nick)).join(', '))).join('')+'</details>').join('')
 }
 if(tab===4){
 html+=block(t('Карта активности · UTC','Availability · UTC'),note(t('По заявленному расписанию. Выберите час для просмотра игроков. Зелёный — 2 и более, жёлтый — 1, красный — 0, серый — неполные данные.','Declared hours. Select a cell for names. Green 2+, yellow 1, red 0, grey incomplete.'))+groups.map((g,i)=>'<h4>'+esc(list[i].name)+' · '+coverage(g)+'/24</h4><div class="opHours">'+Array.from({length:24},(_,j)=>{
 const n=g.filter(p=>p.mask&1<<j).length,shade=n>1?'green':n?'amber':g.some(p=>!p.mask)?'gray':'red';
 return '<button class="'+shade+'" data-op="hour:'+i+':'+j+'" aria-pressed="'+(ops.hour===i+'-'+j)+'">'+opTime(j).slice(0,2)+'<b>'+(shade==='gray'?'?':n)+'</b></button>'
 }).join('')+'</div><div id="opH'+i+'"></div>').join('')+(!groups.length?note(t('Составы ещё не созданы','No teams yet')):''))
 }
 if(tab===0&&results.size&&people.length){
 const played=groups.map((g,i)=>[g.filter(p=>p.s),list[i]]).filter(([g])=>g.length),winner=f=>esc(played.slice().sort((a,b)=>f(b[0])-f(a[0]))[0]?.[1].name||'—');
 const stable=g=>-axSum(g,p=>(p.s.kpd-avg(g))**2)/g.length;
 html+='<details class="opBlock"><summary>'+t('Отчёт по событию','Event report')+'</summary>'+note(t('Лидеры по очкам','Top points')+' · '+winner(points)+' &nbsp; / &nbsp; '+t('КПД','KPD')+' · '+winner(avg)+' &nbsp; / &nbsp; '+t('Минимальный разброс КПД (от двух игроков)','Lowest KPD variance (2+ players)')+' · '+(played.some(([g])=>g.length>1)?winner(g=>g.length>1?stable(g):-Infinity):'—'))+played.map(([g,a])=>'<h4>'+esc(a.name)+' · '+num(points(g))+' · '+t('Прогноз по истории','Historical estimate')+' '+num(opSum(g,'forecast'))+'</h4>'+g.sort((a,b)=>b.s.points-a.s.points).map((p,i)=>'<div class="opLine">'+player(p)+'<b>'+(i?'':'★ ')+num(p.s.points)+' · '+(points(g)?Math.round(p.s.points/points(g)*100)+'%':'—')+' · '+(p.s.min==null?'—':p.s.fail?t('Ниже нормы','Below target'):t('Норма','Target met'))+'</b></div>').join('')).join('')+'</details>'
 }
 box.innerHTML=html;
 grid.hidden=tab>1;
 if(tab<2){
 grid.innerHTML=list.length?list.map(a=>teamCard(a,new Map())).join(''):note(t('На эту дату команд пока нет.','No teams for this date.'));
 const scenes=teamScenes(list);
 grid.querySelectorAll('article').forEach((a,i)=>{
 const g=groups[i],roles=g.reduce((m,p)=>m|p.roles,0),scene=scenes[i],lead=g[0],played=g.filter(p=>p.s);
 const record=Math.max(0,...[...boards.values()].filter(b=>b.event===key.split('_')[0]&&b.date<=key.split('_')[1]&&g.every(p=>b.players.some(r=>oid(r)===oid(p)))).map(b=>axSum(b.players.filter(r=>g.some(p=>oid(r)===oid(p))),p=>p.points)));
 a.querySelector('.tmh').insertAdjacentHTML('beforebegin','<div class="opArt" data-scene="'+scene+'">'+(scene>16?teamTerrain(scene):'<i></i>')+'<div>'+esc(list[i].name)+'<small>'+t('Капитан','Captain')+' · '+esc(lead?.nick||'—')+'</small></div></div>');
 a.querySelector('.tmh h3').textContent=t('Состав','Roster')+' · '+g.length;
 a.querySelector('.tpowrow').innerHTML=teamPowerChip({sum:opSum(g,'power'),known:opSum(g,'squads'),all:opSum(g,'squads')})+teamPointsChip(g.map(p=>p.nick),key);
 a.querySelector('.tpowrow').insertAdjacentHTML('afterend','<div class="opBand">'+[t('КПД ','KPD ')+(played.length?fmtKpd(avg(g)):'—'),t('Пробуждения ','Awakened ')+opSum(g,'awake'),roles&1?t('Гарнизон','Garrison'):'',roles&2?t('Осада','Siege'):'',t('Лучший общий результат ','Best combined score ')+num(record)].filter(Boolean).map(s=>'<span>'+s+'</span>').join('')+'<div class="opMini" title="'+coverage(g)+'/24 UTC">'+Array.from({length:24},(_,h)=>'<i class="'+(hoursHQ(g)&1<<h?'lit':'')+'"></i>').join('')+'</div></div>');
 if(!tab)a.querySelector('.tmf')?.remove();
 a.querySelectorAll('.tmem li:not(.free)').forEach((li,j)=>{
 const p=g[j];if(!p)return;
 if(arch)li.querySelector('.mdet')?.remove();
 li.insertAdjacentHTML('beforeend','<div class="opMember">'+num(p.power)+(arch?' · '+(timeRangeHQ(p.mask)||'—')+' UTC':'')+(!available.has(oid(p))?t(' · Вне активного состава',' · Unavailable'):tab?btn(pin.has(oid(p))?'✓':t('Переместить','Move'),pin.has(oid(p))?'pin:'+i+':'+j:'pick:'+i+':'+j)+(j?btn(t('Капитан','Captain'),'lead:'+i+':'+j):''):'')+'</div>');
 if(tab&&available.has(oid(p))&&!pin.has(oid(p))){li.draggable=true;li.ondragstart=e=>{ops.drag=[i,j];e.dataTransfer.setData('text/plain',p.nick)};li.ondragend=()=>ops.drag=null}
 });
 if(tab){a.ondragover=e=>{if(ops.drag)e.preventDefault()};a.ondrop=e=>{e.preventDefault();if(ops.drag)move(...ops.drag,i);ops.drag=null}}
 })
 }
 if(tab===1){
 const filter=()=>{$('#opFree').innerHTML=free.map((p,i)=>oid(p).includes(axKey(ops.search))&&(!ops.type||p.type===ops.type)&&p.power>=ops.min*1e6?btn(esc(p.nick)+' · '+num(p.power),'pick:-1:'+i):'').join('')||note(t('Нет подходящих игроков','No matching players'))};
 for(const [id,k] of [['opSearch','search'],['opType','type'],['opPower','min']]){const e=$('#'+id);e.value=ops[k]||'';e.oninput=()=>{ops[k]=e.value;filter()}}
 filter()
 }
 box.querySelectorAll('[data-w]').forEach(e=>{e.oninput=()=>e.previousElementSibling.textContent=e.value;e.onchange=()=>{ops.weights[+e.dataset.w]=+e.value;repaint()}});
 if(tab===4&&ops.hour){const [i,h]=ops.hour.split('-').map(Number);if(groups[i]){const g=groups[i].filter(p=>p.mask&1<<h);$('#opH'+i).innerHTML=note(opTime(h)+' UTC · '+g.length+' · '+num(opSum(g,'power')))+g.map(player).join('')}}
 bar.onclick=box.onclick=grid.onclick=e=>{
 const b=e.target.closest('[data-op]');if(!b||opBusy||tEdit)return;
 const [action,x,y]=b.dataset.op.split(':'),i=+x,j=+y;
 if(action==='tab'){ops.tab=i;ops.pick=null;ops.stat=-1;bulkArm=null;repaint();return}
 if(action==='hour'){ops.hour=i+'-'+j;repaint();return}
 if(action==='stat'){ops.stat=ops.stat===i?-1:i;repaint();return}
 if(action==='jump')return grid.querySelectorAll('article')[i]?.scrollIntoView({block:'center'});
 if(!admin)return;
 if(action==='pin'){const k=oid(input[i].members[j]);pin.has(k)?pin.delete(k):pin.add(k);ops.pick=null}
 if(action==='lead'){const a=structuredClone(input),g=a[i].members;g.unshift(...g.splice(j,1));return save(a)}
 if(action==='mode')ops.mode=i;
 if(action==='build'&&plan.length)return save(plan);
 if(action==='copy')return save(teamList(FINAL,$('#opCopy').value).map(({name,members})=>({name,members:members.filter(p=>available.has(oid(p)))})).filter(a=>a.members.length));
 if(action==='undo')return save(ops.undo.prev,true);
 if(action==='pick')ops.pick=[i,j];
 if(action==='cancel')ops.pick=null;
 if(action==='move'&&ops.pick)return move(...ops.pick,i,y==null?-1:j);
 if(action==='swap'&&swap)return move(...swap.slice(0,4));
 repaint();if(action==='pick')$('#opTargets')?.scrollIntoView({block:'center'})
 }
}
function autoPool(){
 const pool=[],missing=[];
 for(const raw of cards.values()){
  const c=cleanCard(raw);
  if(!c.nick||!c.active||c.out||raw.out===true)continue;
  if(!c.squads.length){missing.push(c.nick);continue}
  const mask=c.primeSlots.reduce((hours,r)=>hours|primeMask(r),0);
  pool.push({nick:c.nick,squads:c.squads.length,power:c.squads.reduce((x,v)=>x+v,0),unknown:c.squads.includes(0),type:c.troops||ratingTroop(c.nick),mask,roles:Object.values(c.roles).reduce((m,r,i)=>m|(r.enabled?1<<i:0),0)})
 }
 return {pool,missing}
}
const hoursHQ=g=>g.reduce((m,p)=>m|p.mask,0);
function countHQ(m){let n=0;while(m){m&=m-1;n++}return n}
const sumHQ=(g,k)=>g.reduce((s,p)=>s+p[k],0);
function assembleHQ(pool,mode){
 const groups=[],power=g=>sumHQ(g,'power'),size=g=>sumHQ(g,'squads');
 function pack(input){
  let rest=input.slice().sort((a,b)=>b.squads-a.squads||b.power-a.power);
  while(rest.length){
   // Best feasible subset for the next team, keyed by slots and squads.
   const dp=new Map([[0,[]]]);
   for(const p of rest)for(const g of [...dp.values()]){
    const n=size(g)+p.squads;if(n>T_SQ_TOTAL||g.length>=T_SLOTS)continue;
    const k=n*(T_SLOTS+1)+g.length+1,old=dp.get(k);
    if(!old||power(old)<power(g)+p.power)dp.set(k,g.concat(p))
   }
   const ranked=[...dp.values()].filter(g=>g.length).sort((a,b)=>power(b)-power(a)||size(b)-size(a)||a.length-b.length);
   const best=ranked.find(g=>rest.length-g.length!==1)||ranked[0];
   if(!best.length)throw Error('Invalid squad count');
   groups.push(best);rest=rest.filter(p=>!best.includes(p))
  }
 }
 if(mode===2){
  for(const type of new Set(pool.map(p=>p.type)))pack(pool.filter(p=>p.type===type))
  return groups
 }
 if(mode===0){pack(pool);return groups}
 // Start with a compact partition, then improve by moving or exchanging whole players.
 const minimum=Math.max(Math.ceil(size(pool)/T_SQ_TOTAL),Math.ceil(pool.length/T_SLOTS));
 for(let i=0;i<minimum;i++)groups.push([]);
 for(const p of pool.slice().sort((a,b)=>b.squads-a.squads||b.power-a.power)){
  let g=groups.filter(g=>g.length<T_SLOTS&&size(g)+p.squads<=T_SQ_TOTAL).sort((a,b)=>(p.squads>1?size(a)-size(b):a.length-b.length)||size(a)-size(b)||power(a)-power(b))[0];
  if(!g)groups.push(g=[]);g.push(p)
 }
 const target=power(pool)/(groups.length||1)||1;
 function score(g){
  const h=countHQ(hoursHQ(g));
  if(mode===1)return (h===24?10000:0)+h*60+h*(48-h)-.05*(size(g)-6)**2;
  const types=new Set(g.map(p=>p.type).filter(Boolean));
  const cohesion=Math.max(0,g.filter(p=>p.type).length-types.size);
  return 3*h*(48-h)/24+5*cohesion+8*countHQ(g.reduce((m,p)=>m|p.roles,0))-65*(power(g)/target-1)**2-1.6*(size(g)-6)**2
 }
 for(let pass=0;pass<10;pass++){
  let changed=false;
  for(let i=0;i<groups.length;i++)for(let j=i+1;j<groups.length;j++){
   const a=groups[i],b=groups[j];let best=score(a)+score(b);
   for(let x=-1;x<a.length;x++)for(let y=-1;y<b.length;y++){
    if(x<0&&y<0)continue;
    const u=a.filter((_,k)=>k!==x),v=b.filter((_,k)=>k!==y);
    if(y>=0)u.push(b[y]);if(x>=0)v.push(a[x]);
    if(!u.length||!v.length||u.length>T_SLOTS||v.length>T_SLOTS||size(u)>T_SQ_TOTAL||size(v)>T_SQ_TOTAL)continue;
    const val=score(u)+score(v);
    if(val>best+1e-6){best=val;groups[i]=u;groups[j]=v;changed=true}
   }
  }
  if(!changed)break
 }
 return groups.sort((a,b)=>mode===1?countHQ(hoursHQ(b))-countHQ(hoursHQ(a)):power(b)-power(a))
}
function timeRangeHQ(mask){
 const pad=h=>String(h).padStart(2,'0')+':00',parts=[];
 for(let h=0;h<24;){if(!(mask&(1<<h))){h++;continue}const from=h;while(h<24&&(mask&(1<<h)))h++;parts.push(pad(from)+'–'+pad(h))}
 return parts.join(', ')
}
/* ---------- подключение к хранилищу ---------- */
/* смена языка: перерисовываем всё, что строится из кода */
I18.onChange(() => {
  render();
  const pc = $('#pcard');
  if (pc.open && card) { const y = pc.scrollTop; openCard(card.nick); pc.scrollTop = y; }
  if ($('#heroPick').open && hpCtx) hpRender();
  try { fitTable(); } catch (e) {}
});
route();

/* ---------- GitHub: хранилище данных вместо Claude ---------- */

const GH = document.documentElement.hasAttribute('data-gh');
const GHS = {boards:new Map(), teams:new Map(), cards:new Map(), cb:null, tcb:null, ccb:null};
const ghLS = {
  get(k){ try { return localStorage.getItem(k) || sessionStorage.getItem(k) || ''; } catch(e) { return ''; } },
  set(k,v,keep){ try { (keep ? localStorage : sessionStorage).setItem(k,v); (keep ? sessionStorage : localStorage).removeItem(k); } catch(e) {} },
  del(k){ try { localStorage.removeItem(k); sessionStorage.removeItem(k); } catch(e) {} }
};
function ghNormalizeRepo(value){
  return String(value || '').normalize('NFKC')
    .replace(/[\u200B-\u200F\u202A-\u202E\u2060-\u2069\uFEFF]/g, '')
    .replace(/[\u2010-\u2015\u2212]/g, '-')
    .replace(/[\u2044\u2215]/g, '/')
    .trim().replace(/^https?:\/\/github\.com\//i, '')
    .replace(/\s*\/\s*/g, '/').replace(/\/+$/, '');
}
function ghGuessRepo(){
  if (/^(?:www\.)?justicesurviving\.ru$/i.test(location.hostname)) return 'jus-alliance/jus-rating';
  const m = location.hostname.match(/^([^.]+)\.github\.io$/i); if (!m) return '';
  const part = location.pathname.split('/').filter(Boolean);
  const repo = part.length && !/\.html?$/i.test(part[0]) ? part[0] : m[1] + '.github.io';
  return m[1] + '/' + repo;
}
const ghRepo = () => { const stored = ghNormalizeRepo(ghLS.get('jus-gh-repo')); return /^[\w.-]+\/[\w.-]+$/.test(stored) ? stored : ghGuessRepo(); };
const ghTok = () => ghLS.get('jus-gh-token');
const b64enc = s => { const b = new TextEncoder().encode(s); let t = ''; for (let i = 0; i < b.length; i += 0x8000) t += String.fromCharCode.apply(null, b.subarray(i, i + 0x8000)); return btoa(t); };
const b64dec = s => new TextDecoder().decode(Uint8Array.from(atob(s.replace(/\s/g,'')), c => c.charCodeAt(0)));
async function ghApi(path, opt = {}){
  let r;
  try { r = await fetch('https://api.github.com/repos/' + ghRepo() + path, {...opt, headers:{'Authorization':'Bearer ' + ghTok(), 'Accept':'application/vnd.github+json', 'X-GitHub-Api-Version':'2022-11-28', ...(opt.headers || {})}}); }
  catch(e) { throw {code:'unavailable'}; }
  if (r.status === 401) throw {code:'gh_auth'};
  if (r.status === 403 || r.status === 404) { const e = {code:'gh_perm', status:r.status}; if (r.status === 404 && opt.method !== 'PUT') e.code = 'gh_none'; throw e; }
  if (r.status === 409 || r.status === 422) throw {code:'gh_conflict'};
  if (!r.ok) throw {code:'unavailable'};
  return r.json();
}
async function ghReadFile(){
  try { const j = await ghApi('/contents/data.json?t=' + Date.now()); return {sha:j.sha, data:JSON.parse(b64dec(j.content||(await ghApi('/git/blobs/'+j.sha)).content))}; }
  catch(e) { throw e; }
}
function ghAskToken(){
  return new Promise(res => {
    const d = $('#ghd'); $('#gherr').textContent = '';
    $('#ghr').value = ghRepo(); $('#ght2').value = ''; $('#ghforget').hidden = !ghTok();
    let done = false; const fin = v => { if (done) return; done = true; closeDlg(d); res(v); };
    $('#ghf').onsubmit = e => {
      e.preventDefault();
      const repo = ghNormalizeRepo($('#ghr').value), tok = $('#ght2').value.trim();
      if (!/^[\w.-]+\/[\w.-]+$/.test(repo)) { $('#gherr').textContent = 'Репозиторий пишется как логин/название, например ivan/jus-rating'; return; }
      if (tok.length < 20) { $('#gherr').textContent = 'Токен выглядит слишком коротким — скопируйте его целиком'; return; }
      const keep = $('#ghrem').checked; ghLS.set('jus-gh-repo', repo, true); ghLS.set('jus-gh-token', tok, keep); fin(true);
    };
    $('#ghc').onclick = () => fin(false);
    $('#ghforget').onclick = () => { ghLS.del('jus-gh-token'); fin(false); toast('Токен удалён с этого устройства'); };
    d.addEventListener('close', () => fin(false), {once:true});
    d.showModal(); $('#ght2').focus();
  });
}
function ghLocalHidden(){ try { return JSON.parse(localStorage.getItem('jus-hidden') || '{}'); } catch(e) { return {}; } }
function ghEmitT(){ if (GHS.tcb) GHS.tcb({docs:[...GHS.teams.values()].map(t => ({id:t.id, data:() => t})), metadata:{fromCache:false}}); }
function ghEmitC(){ if (GHS.ccb) GHS.ccb({docs:[...GHS.cards.entries()].map(([id, c]) => ({id, data:() => c})), metadata:{fromCache:false}}); }
function ghEmit(){ if (GHS.cb) GHS.cb({docs:[...GHS.boards.values()].map(b => ({data:() => b})), metadata:{fromCache:false}}); }
async function ghCommit(mutate, message){
  if (!ghTok() || !ghRepo()) { if (!(await ghAskToken())) throw {code:'gh_cancel'}; }
  for (let attempt = 0; attempt < 3; attempt++) {
    const cur = await ghReadFile();if(!cur.sha||!Array.isArray(cur.data?.boards))throw {code:'gh_invalid'};
    const data = {boards:[], teams:[], cards:[], ...cur.data};
    mutate(data);
    const text = JSON.stringify({...data, updated:Date.now()});
    try { await ghApi('/contents/data.json', {method:'PUT', body:JSON.stringify({message, content:b64enc(text), ...(cur.sha ? {sha:cur.sha} : {})})}); return; }
    catch(e) { if (e.code !== 'gh_conflict' || attempt === 2) throw e; }
  }
}
async function ghWrite(k, body){
  const ev = k.slice(0, k.indexOf('_'));
  if (HIDDEN.has(ev)) {       // скрытые события не уходят в открытый репозиторий — только в этом браузере
    const h = ghLocalHidden(); if (body) h[k] = body; else delete h[k];
    try { localStorage.setItem('jus-hidden', JSON.stringify(h)); } catch(e) { throw {code:'unavailable'}; }
    if (body) GHS.boards.set(k, body); else GHS.boards.delete(k);
    return;
  }
  await ghCommit(data => {
    const list = (data.boards || []).filter(b => b && b.event && b.date && keyOf(b.event, b.date) !== k && !HIDDEN.has(b.event));
    if (body) list.push({event:body.event, date:body.date, players:body.players, ...(body.info ? {info:body.info} : {}), updated:body.updated});
    list.sort((a,b) => parseD(a.date) - parseD(b.date) || a.event.localeCompare(b.event));
    data.boards = list;
  }, (body ? 'Рейтинг: ' : 'Удалена дата: ') + k);
  if (body) GHS.boards.set(k, body); else GHS.boards.delete(k);
}
async function ghWriteCard(id, body){
  await ghCommit(data => {
    const list = (data.cards || []).filter(c => c && c.nick && cardId(c.nick) !== id);
    if (body) list.push(body);
    list.sort((a,b) => String(a.nick).localeCompare(String(b.nick), 'ru'));
    data.cards = list;
  }, (body ? 'Карточка игрока: ' + body.nick : 'Очищена карточка ' + id));
  if (body) GHS.cards.set(id, body); else GHS.cards.delete(id);
}
async function ghWriteTeam(id, body){
  await ghCommit(data => {
    const list = (data.teams || []).filter(t => t && t.id !== id);
    if (body) list.push(body);
    list.sort((a,b) => (a.order || 0) - (b.order || 0));
    data.teams = list;
  }, (body ? 'Команда: ' + body.name : 'Удалена команда ' + id));
  if (body) GHS.teams.set(id, body); else GHS.teams.delete(id);
}
async function ghInit(){
  let pub = null;
  if (ghTok() && ghRepo()) { try { pub = (await ghReadFile()).data; } catch(e) { pub = null; } }   // свежие данные напрямую из репозитория
  if (!pub) { try { const r = await fetch('data.json?v=' + Date.now(), {cache:'no-store'}); if (r.ok) pub = await r.json(); } catch(e) {} }
  missions=pub?.missions||{};
  radioData=pub?.communications||{};inviteEnabled=pub?.collectCards===true;
  for (const b of (pub && pub.boards) || []) if (b && b.event && b.date && !HIDDEN.has(b.event)) GHS.boards.set(keyOf(b.event, b.date), b);
  for (const t of (pub && pub.teams) || []) if (t && t.id) GHS.teams.set(t.id, t);
  for (const c of (pub && pub.cards) || []) if (c && c.nick) GHS.cards.set(cardId(c.nick), c);
  for (const [k, b] of Object.entries(ghLocalHidden())) if (b && b.event && b.date) GHS.boards.set(k, b);
  return {collection: name => name === 'cards' ? ({
    onSnapshot(cb){ GHS.ccb = cb; ghEmitC(); },
    async setMany(items){
      await ghCommit(data => {
        const ids = new Set(items.map(i => i.id));
        const list = (data.cards || []).filter(c => c && c.nick && !ids.has(cardId(c.nick)));
        items.forEach(i => list.push(i.body));
        list.sort((a,b) => String(a.nick).localeCompare(String(b.nick), 'ru'));
        data.cards = list;
      }, 'Карточки новых игроков: ' + items.length);
      items.forEach(i => GHS.cards.set(i.id, i.body)); ghEmitC();
    },
    doc: id => ({ async set(body){ await ghWriteCard(id, body); ghEmitC(); }, async delete(){ await ghWriteCard(id, null); ghEmitC(); } })
  }) : name === 'teams' ? ({
    onSnapshot(cb){ GHS.tcb = cb; ghEmitT(); },
    async bulk(delIds, bodies){
      await ghCommit(data => {
        const drop = new Set([...delIds, ...bodies.map(b => b.id)]);
        for(const id of drop){
          const remote=(data.teams||[]).find(a=>a.id===id),local=teams.get(id);
          if(JSON.stringify(remote&&cleanTeam(remote))!==JSON.stringify(local&&cleanTeam(local)))throw {code:'gh_conflict'}
        }
        if(bodies.length&&delIds.length){
         const a=bodies[0];
         if(data.teams.some(x=>teamEventKey(x)===teamEventKey(a)&&bOf(x)===bOf(a)&&!drop.has(x.id)))throw {code:'gh_conflict'}
        }
        const list = (data.teams || []).filter(t => t && !drop.has(t.id));
        bodies.forEach(b => list.push(b));
        list.sort((a,b) => (a.order || 0) - (b.order || 0));
        data.teams = list;
      }, bodies.length ? 'Зафиксированы команды: ' + bodies.length : 'Удалены команды: ' + delIds.length);
      delIds.forEach(id => GHS.teams.delete(id)); bodies.forEach(b => GHS.teams.set(b.id, b)); ghEmitT();
    },
    doc: id => ({ async set(body){ await ghWriteTeam(id, body); ghEmitT(); }, async delete(){ await ghWriteTeam(id, null); ghEmitT(); } })
  }) : ({
    onSnapshot(cb){ GHS.cb = cb; ghEmit(); },
    doc: k => ({ async set(body){ await ghWrite(k, body); ghEmit(); }, async delete(){ await ghWrite(k, null); ghEmit(); } })
  })};
}
if (GH) $('#ghBtn').onclick = ghAskToken;
if (GH) { $('#ghBtn').hidden = false; $('#ghBtn').disabled = false; }

(async () => {
  if (STATIC) {
    try {
      const r=await fetch('data.json?v='+Date.now(),{cache:'no-store'});if(!r.ok)throw Error(r.status);SNAP=await r.json();
      inviteEnabled=SNAP.collectCards===true;
      missions=SNAP.missions||{};
      radioData=SNAP.communications||{};
      allBoards = new Map((SNAP.boards || []).filter(b => b && validEvent(b.event) && b.date).map(b => [keyOf(b.event, b.date), b])); syncBoards();
      teams = new Map((SNAP.teams || []).filter(t => t && (!t.event || validEvent(t.event)) && t.id && Array.isArray(t.members)).map(t => [t.id, t]));
      cards = new Map((SNAP.cards || []).filter(c => c && c.nick).map(c => [cardId(c.nick), c]));
      $('#status').textContent = 'Место считается по набранным очкам. Нажмите на заголовок столбца, чтобы отсортировать.' + (SNAP.updated ? ' Данные обновлены ' + new Date(SNAP.updated).toLocaleDateString(LOC(),{day:'numeric',month:'long',year:'numeric'}) + '.' : '');
    } catch(e) { $('#status').textContent = 'Не удалось загрузить данные рейтинга — обновите страницу позже.'; }
    loaded = true; render();
    if(localDemo&&new URLSearchParams(location.search).has('profile')){const name=new URLSearchParams(location.search).get('profile'),p=playerNicks().find(v=>dSame(v.nick,name));if(p)openCard(p.nick)}else if(localDemo&&location.search==='?snapshot=archipelago09'&&st.event==='roster')openCard('Bryansk');else if((inviteEnabled||localDemo&&location.search==="?invite")&&(!admin||localDemo)&&(!location.hash||location.hash==='#island'))inviteDialog(localDemo||playerView);else showBirthday();return;
  }
  const timer = setTimeout(() => { if (!loaded) { loaded = true; $('#status').textContent = 'Не удаётся получить данные — проверьте подключение к интернету.'; render(); } }, 10000);
  const cl = GH ? null : await new Promise(res => { let n = 0; const t = () => window.claude?.use ? res(window.claude) : ++n > 40 ? res(null) : setTimeout(t, 200); t(); });
  try { db = GH ? await ghInit() : cl ? await cl.use('db') : null; } catch(e) { db = null; }
  try { dlCap = cl ? await cl.use('downloads') : null; } catch(e) { dlCap = null; }
  try {
    const u = cl ? await cl.use('user') : null;
    if (u?.canEdit) { const v = await u.canEdit(); canSave = v === null || v === undefined ? null : !!v; }
  } catch(e) {}
  if (GH) canSave = true;
  if (!db) { clearTimeout(timer); loaded = true; $('#status').textContent = 'Чтобы увидеть рейтинг, откройте страницу, войдя в свой аккаунт Claude.'; render(); return; }
  db.collection('boards').onSnapshot(snap => {
    const m = new Map();
    for (const d of snap.docs) { const b = d.data(); if (b && validEvent(b.event) && b.date) m.set(keyOf(b.event, b.date), b); }
    allBoards = m; syncBoards();
    if (!snap.metadata.fromCache) { clearTimeout(timer); $('#status').textContent = 'Место считается по набранным очкам. Нажмите на заголовок столбца, чтобы отсортировать.'; }
    loaded = true; render();
  }, err => { clearTimeout(timer); loaded = true; $('#status').textContent = 'Рейтинг временно недоступен — обновите страницу позже.'; render(); });
  db.collection('teams').onSnapshot(snap => {
    const m = new Map();
    for (const d of snap.docs) { const t = d.data(); const id = t?.id || d.id; if (t && (!t.event || validEvent(t.event)) && id && Array.isArray(t.members)) m.set(id, {...t, id}); }
    teams = m; render();
  }, err => {});
  db.collection('cards').onSnapshot(snap => {
    const m = new Map();
    for (const d of snap.docs) { const c = d.data(); if (c && c.nick) m.set(cardId(c.nick), c); }
    cards = m; render(); showBirthday();
  }, err => {});
})();
}
