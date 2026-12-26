{
const $ = (id) => document.getElementById(id);
const RAR = [{ n: 'Común', c: '#E8EEF8' }, { n: 'Raro', c: '#7FD3FF' }, { n: 'Épico', c: '#3DCB7A' }, { n: 'Legendario', c: '#FFC93C' }];
const GIFTS = {
  basico: { name: 'Regalo básico', price: 120, col: ['#E63946', '#A8202C', '#F25563', '#1F9D5A', '#3DCB7A', '#146B3D'], btn: ['var(--red)', 'var(--redD)', '#fff'], items: [[3, 66], [8, 28.5], [25, 5], [100, 0.5]] },
  epico: { name: 'Regalo épico', price: 360, col: ['#1F9D5A', '#146B3D', '#2DB86C', '#FFC93C', '#FFD86B', '#C9951A'], btn: ['var(--grn)', 'var(--grnD)', '#fff'], items: [[12, 56], [25, 38.5], [75, 5], [300, 0.5]] },
  legendario: { name: 'Regalo legendario', price: 1200, col: ['#FFC93C', '#C9951A', '#FFD86B', '#E63946', '#F25563', '#A8202C'], btn: ['var(--gold)', 'var(--goldD)', '#0E1A33'], items: [[50, 54.5], [100, 40.5], [250, 4.5], [1000, 0.5]] }
};
const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
const fmt = (n) => n.toLocaleString('es-MX');
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const rand = () => { try { return crypto.getRandomValues(new Uint32Array(1))[0] / 4294967296; } catch (e) { return Math.random(); } };
/* La cuenta, el saldo y los premios viven en el servidor (api/). Aquí solo se guardan
   preferencias del navegador (modo rápido). La fecha también viene del servidor. */
let srvBase = 0, perfBase = 0, timeOk = false;
const setTime = (t) => { if (Number.isFinite(t)) { srvBase = t; perfBase = performance.now(); timeOk = true; } };
const nowSrv = () => new Date(srvBase + (performance.now() - perfBase));
const mx = () => {
  const p = new Intl.DateTimeFormat('en-US', { timeZone: 'America/Mexico_City', year: 'numeric', month: 'numeric', day: 'numeric' }).formatToParts(nowSrv());
  const g = (t) => +p.find((x) => x.type === t).value;
  return { y: g('year'), m: g('month'), d: g('day') };
};
const dayReward = (d) => (d === 25 ? 250 : Math.round((10 + (d - 1) * 40 / 23) / 5) * 5);
/* ---------- Temporadas: la página cambia sola según la fecha de México ----------
   Navidad hasta el 25 de dic · Año Nuevo del 26 de dic al 6 de ene.
   Para ver un tema antes de tiempo: ?tema=anonuevo o ?tema=navidad (solo cambia el diseño). */
// Al abrir ?tema=anonuevo una vez, se queda guardado en ese dispositivo hasta que el tema llegue solo (?tema=auto lo quita).
let TEMA = (() => {
  const q = new URLSearchParams(location.search).get('tema');
  try {
    if (q === 'auto') { localStorage.removeItem('rbxBoxes.tema'); return null; }
    if (q === 'navidad') { localStorage.removeItem('rbxBoxes.tema'); return q; }
    if (q === 'anonuevo') { localStorage.setItem('rbxBoxes.tema', q); return q; }
    return localStorage.getItem('rbxBoxes.tema');
  } catch (e) { return q; }
})();
const mxLocal = () => { const p = new Intl.DateTimeFormat('en-US', { timeZone: 'America/Mexico_City', year: 'numeric', month: 'numeric', day: 'numeric' }).formatToParts(new Date()); const g = (t) => +p.find((x) => x.type === t).value; return { y: g('year'), m: g('month'), d: g('day') }; };
const seasonOf = (t) => ((t.m === 12 && t.d >= 26) || (t.m === 1 && t.d <= 6) ? 'ny' : 'xmas');
const season = () => (TEMA === 'anonuevo' && seasonOf(timeOk ? mx() : mxLocal()) === 'ny' ? (clearTema(), 'ny') : TEMA === 'anonuevo' ? 'ny' : TEMA === 'navidad' ? 'xmas' : seasonOf(timeOk ? mx() : mxLocal()));
// Temporada real según la fecha: manda en el calendario, para que cambiar el diseño no haga perder la puerta de hoy
const realSeason = () => seasonOf(timeOk ? mx() : mxLocal());
let SEASON = '';
function clearTema() { try { localStorage.removeItem('rbxBoxes.tema'); } catch (e) { /* nada */ } }
const NY = () => SEASON === 'ny';
// Calendario de Año Nuevo: 7 puertas del 26 de dic al 1 de ene (igual que en el servidor)
const NY_REWARDS = [10, 15, 15, 20, 25, 30, 150];
const NY_DAYS = ['26 dic', '27 dic', '28 dic', '29 dic', '30 dic', '31 dic', '1 ene'];
const nyDoor = (t) => (t.m === 12 && t.d >= 26 ? t.d - 25 : t.m === 1 && t.d === 1 ? 7 : 0);
const nyYear = (t) => (t.m === 12 ? t.y + 1 : t.y);
const isGift = (k) => typeof k === 'string' && Object.prototype.hasOwnProperty.call(GIFTS, k);
const esc = (v) => String(v).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

let P = { muted: false, fast: false };
try { localStorage.removeItem('rbxBoxes'); localStorage.removeItem('rbxBoxes.v2'); const p = JSON.parse(localStorage.getItem('rbxBoxes.prefs') || '{}'); P = { muted: false, fast: p.fast === true }; } catch (e) {}
const savePrefs = () => { try { localStorage.setItem('rbxBoxes.prefs', JSON.stringify(P)); } catch (e) {} };

let WMIN = 10, FMIN = 12, FFEE = 0.15, wFast = false;
const EMPTY = { withdrawn: 0, coins: 0, rbx: 0, claimed: [], hist: [], opened: 0, spent: 0, won: 0, best: null, invites: 0 };
let S = { ...EMPTY }, me = null, loaded = false;
const GIFT_COL = {
  xmas: { basico: GIFTS.basico.col, epico: GIFTS.epico.col, legendario: GIFTS.legendario.col, btn: { basico: GIFTS.basico.btn, epico: GIFTS.epico.btn, legendario: GIFTS.legendario.btn }, frost: '#F5F9FF' },
  // básico marfil con listón negro · épico negro con listón dorado · legendario dorado con listón marfil
  ny: { basico: ['#F4ECD8', '#CFC3A3', '#FFFDF6', '#2B261C', '#3A3427', '#F2C14E'], epico: ['#4A4233', '#2B261C', '#5E543F', '#F2C14E', '#FFDC82', '#A67A1E'], legendario: ['#F2C14E', '#A67A1E', '#FFDC82', '#FBF7EC', '#FFFFFF', '#CFC3A3'], btn: { basico: ['#FBF7EC', '#B8AC8E', '#17130A'], epico: ['#3A3427', '#A67A1E', '#FFDC82'], legendario: ['var(--gold)', 'var(--goldD)', '#17130A'] }, frost: 'none' }
};
const applyGifts = (g) => { for (const k of Object.keys(GIFTS)) if (g && g[k] && Array.isArray(g[k].items) && g[k].items.length === 4) { GIFTS[k].price = g[k].price; GIFTS[k].items = g[k].items; } };
const okHit = (h) => h && isGift(h.k) && [0, 1, 2, 3].includes(h.t);
const applyState = (j) => {
  if (!j || !j.user) { me = null; S = { ...EMPTY }; return; }
  me = j.user;
  S = { withdrawn: j.withdrawn | 0, coins: (j.coins | 0) - plBalls.reduce((a, b) => a + b.pay, 0), rbx: j.rbx | 0, claimed: Array.isArray(j.claimed) ? j.claimed : [], hist: (j.hist || []).filter(okHit), opened: j.opened | 0, spent: j.spent | 0, won: j.won | 0, best: j.best || null, invites: j.invites | 0 };
};
const api = async (path, body) => {
  try {
    const r = await fetch(path, body ? { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), credentials: 'same-origin' } : { credentials: 'same-origin', cache: 'no-store' });
    let j = {}; try { j = await r.json(); } catch (e) {}
    setTime(j.now); applyGifts(j.gifts); if (Number.isInteger(j.withdrawMin)) WMIN = j.withdrawMin; if (Number.isInteger(j.fastMin)) FMIN = j.fastMin; if (typeof j.fastFee === 'number') FFEE = j.fastFee; if (Number.isInteger(j.inviteReward)) invPromo(j.inviteReward, j.inviteX2Until);
    return { ok: r.ok, status: r.status, j };
  } catch (e) { return { ok: false, status: 0, j: { error: 'Sin conexión, revisa tu internet' } }; }
};
// Invites dobles por tiempo limitado: el texto de la sección de invites muestra el premio actual
let invT = 0;
const invPromo = (reward, until) => {
  const on = until > nowSrv().getTime();
  const hora = on ? new Date(until).toLocaleTimeString('es-MX', { hour: 'numeric', minute: '2-digit' }) : '';
  for (const b of document.querySelectorAll('.invAmt')) b.textContent = `${fmt(on ? reward : reward)} monedas${on ? ` ⚡ x2 hasta las ${hora}` : ''}`;
  clearTimeout(invT);
  if (on) invT = setTimeout(() => invPromo(Math.round(reward / 2), 0), until - nowSrv().getTime() + 500);
};
let toastT;
const toast = (msg) => { const t = $('toast'); t.textContent = msg; t.hidden = false; clearTimeout(toastT); toastT = setTimeout(() => { t.hidden = true; }, 4200); };
const login = () => { location.href = '/api/auth/login'; };

const giftSVG = (k, size, cls = '') => { const [b, band, lid, rib, bow, knot] = GIFTS[k].col; return `<svg class="${cls}" width="${size}" height="${size}" viewBox="0 0 120 120" aria-hidden="true"><g class="box"><rect x="16" y="52" width="88" height="60" rx="10" fill="${b}"/><rect x="16" y="52" width="88" height="10" fill="${band}"/><rect x="52" y="52" width="16" height="60" fill="${rib}"/><g class="lid"><rect x="10" y="38" width="100" height="20" rx="8" fill="${lid}"/><path d="M10 46c0-6 3-8 8-8h84c5 0 8 2 8 8-6 4-12-2-18 2s-12-3-20 1-14-3-22 1-14-3-20 0-12-3-20-4z" fill="${(GIFT_COL[SEASON] || GIFT_COL.xmas).frost}"/><rect x="52" y="38" width="16" height="20" fill="${rib}"/><path d="M60 38C50 20 28 18 32 32c2 7 16 7 28 6zM60 38c10-18 32-20 28-6-2 7-16 7-28 6z" fill="${bow}"/><circle cx="60" cy="37" r="7" fill="${knot}"/></g></g></svg>`; };
const gem = (c, s) => `<svg width="${s}" height="${s}" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2l8 6-8 14L4 8z" fill="${c}"/><path d="M4 8h16l-8 14z" fill="rgba(0,0,0,.22)"/><path d="M8 8l4-6 4 6z" fill="rgba(255,255,255,.5)"/></svg>`;
const capSVG = '<svg class="cap" aria-hidden="true" viewBox="0 0 300 20" preserveAspectRatio="none"><path d="M0 4h300v4c-14 10-26-2-40 6s-24-4-40 2-24-6-40 3-26-6-40 1-24-6-40 4-26-4-40 0-20-6-30-2z" fill="#F5F9FF"/></svg>';

/* ---------- sonido ---------- */
let ac;
const tone = (f, d, type = 'sine', v = 0.08, when = 0) => {
  try {
    ac = ac || new (window.AudioContext || window.webkitAudioContext)();
    const t = ac.currentTime + when, o = ac.createOscillator(), g = ac.createGain();
    o.type = type; o.frequency.value = f;
    g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(0.0001, t + d);
    o.connect(g).connect(ac.destination); o.start(t); o.stop(t + d + 0.02);
  } catch (e) {}
};
const tick = () => { tone(2400, 0.05, 'triangle', 0.035); tone(3600, 0.04, 'sine', 0.015); };
const jingle = (tier) => {
  const sets = [[784, 988], [784, 988, 1175], [784, 988, 1175, 1568], [784, 988, 1175, 1568, 1976, 2349]];
  sets[tier].forEach((f, i) => { tone(f, 0.5, 'sine', 0.09, i * 0.11); tone(f * 2, 0.3, 'triangle', 0.02, i * 0.11); });
};

/* ---------- cabecera y foquitos ---------- */
const renderLights = () => { const cols = NY() ? ['#F2C14E', '#FBF7EC', '#FFDC82', '#D9A531'] : ['#E63946', '#FFC93C', '#3DCB7A', '#7FD3FF']; $('lights').innerHTML = Array.from({ length: 30 }, (_, i) => `<span class="bl"><i></i><b style="--c:${cols[i % 4]};animation-delay:${(i % 4) * 0.4}s"></b></span>`).join(''); };
$('rbxIcon').innerHTML = gem('#3DCB7A', 24);
$('heroGift').innerHTML = giftSVG('legendario', 190);
const countdown = () => {
  if (!timeOk) { $('countdown').textContent = 'Verificando fecha…'; return; }
  const { y, m, d: dd } = mx(), t0 = Date.UTC(y, m - 1, dd);
  if (NY()) {
    const ny = Date.UTC(m === 12 ? y + 1 : y, 0, 1), d = Math.round((ny - t0) / 864e5);
    $('countdown').textContent = d > 0 ? `Faltan ${d} día${d === 1 ? '' : 's'} para ${m === 12 ? y + 1 : y}` : `¡Feliz ${m === 12 ? y + 1 : y}!`;
    return;
  }
  let x = Date.UTC(y, 11, 25); if (t0 > x) x = Date.UTC(y + 1, 11, 25);
  const d = Math.round((x - t0) / 864e5);
  $('countdown').textContent = d === 0 ? '¡Feliz Navidad!' : `Faltan ${d} día${d === 1 ? '' : 's'} para Navidad`;
};
let menuOpen = false;
const chevron = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" style="color:var(--mut)"><path d="M6 9l6 6 6-6"/></svg>';
const renderUser = () => {
  if (!me) menuOpen = false;
  $('userChip').innerHTML = me
    ? `<button class="me" id="meBtn" aria-haspopup="menu" aria-controls="menu" aria-expanded="${menuOpen}">${me.avatar ? `<img src="${esc(me.avatar)}" alt="">` : ''}<b>${esc(me.name)}</b>${chevron}</button>`
    : '<a class="btn dc" href="/api/auth/login">Entrar con Discord</a>';
  $('menu').hidden = !menuOpen; document.querySelector('header').classList.toggle('mopen', menuOpen);
  $('loginCard').hidden = !loaded || !!me;
  $('invCount').textContent = fmt(S.invites);
};
const renderBal = () => { $('coins').textContent = fmt(S.coins); $('rbx').textContent = fmt(S.rbx); };

/* ---------- calendario de adviento ---------- */
/* Regla: solo la puerta del día. Excepción única: del 1 al 6 de diciembre de 2026 (antes de este cambio) se pueden reclamar después. */
const canClaim = (d, td, y) => td > 0 && (d === td || (y === 2026 && d <= 6 && d <= td));
const todayDec = () => { if (!timeOk) return 0; const t = mx(); return t.m === 12 && t.d <= 25 ? t.d : 0; };
const renderNyDoors = () => {
  const t = timeOk ? mx() : null, td = t ? nyDoor(t) : 0, yr = t ? nyYear(t) : 0;
  const after = t && ((t.m === 1 && t.d > 1) || (t.m > 1 && t.m < 12));
  $('advNote').textContent = !timeOk ? 'Verificando la fecha… si no carga, revisa tu conexión' : td ? 'Cada puerta solo se abre en su día: si no la abres, se pierde' : after ? `¡Feliz ${yr}! El calendario de Año Nuevo ya terminó` : 'Se abre del 26 de diciembre al 1 de enero';
  $('doors').innerHTML = NY_DAYS.map((lbl, i) => {
    const d = i + 1, r = NY_REWARDS[i], key = `ny${yr}-${d}`, big = d === 7 ? ' xmas' : '';
    if (S.claimed.includes(key)) return `<button class="door done${big}" disabled aria-label="${lbl}, ya abierta: ${r} monedas"><small>${lbl}</small><span class="num" style="font-size:17px">+${r}</span></button>`;
    if (td && d < td || after) return `<button class="door miss${big}" disabled aria-label="${lbl}, perdida"><small>${lbl}</small><span style="font-size:13px;font-weight:600">Perdida</span></button>`;
    if (d === td) return `<button class="door open${big}" data-d="${d}" aria-label="Abrir ${lbl}: ${r} monedas"><span class="num" style="font-size:18px">${lbl}</span><small style="font-weight:700">+${r}</small></button>`;
    return `<button class="door lock${big}" disabled aria-label="${lbl}, bloqueada: ${r} monedas"><span class="num" style="font-size:18px">${d === 7 ? '1 ene ★' : lbl}</span><small>${r} monedas</small></button>`;
  }).join('');
};
const renderDoors = () => {
  const ny = realSeason() === 'ny'; $('calTitle').textContent = ny ? 'Calendario de Año Nuevo' : 'Calendario de adviento';
  if (ny) return renderNyDoors();
  const td = todayDec(), year = timeOk ? mx().y : 0;
  $('advNote').textContent = !timeOk ? 'Verificando la fecha… si no carga, revisa tu conexión' : td ? 'Desde el día 7, cada puerta solo se abre en su día: si no la abres, se pierde' : 'El calendario se abre del 1 al 25 de diciembre';
  $('doors').innerHTML = Array.from({ length: 25 }, (_, i) => {
    const d = i + 1, r = dayReward(d), key = `${year}-${d}`, xm = d === 25 ? ' xmas' : '';
    if (S.claimed.includes(key)) return `<button class="door done${xm}" disabled aria-label="Día ${d}, ya abierta: ${r} monedas"><small>Día ${d}</small><span class="num" style="font-size:17px">+${r}</span></button>`;
    if (d < td && !canClaim(d, td, year)) return `<button class="door miss${xm}" disabled aria-label="Día ${d}, perdida"><small>Día ${d}</small><span style="font-size:13px;font-weight:600">Perdida</span></button>`;
    if (canClaim(d, td, year)) return `<button class="door open${xm}" data-d="${d}" aria-label="Abrir día ${d}: ${r} monedas"><span class="num">${d}</span><small style="font-weight:700">+${r}</small></button>`;
    return `<button class="door lock${xm}" disabled aria-label="Día ${d}, bloqueada: ${r} monedas"><span class="num">${d === 25 ? '25 ★' : d}</span><small>${r} monedas</small></button>`;
  }).join('');
};
let claiming = false;
$('doors').addEventListener('click', async (e) => {
  const b = e.target.closest('.door.open'); if (!b || claiming) return;
  if (!me) return login();
  const d = +b.dataset.d, ny = realSeason() === 'ny';
  if (!timeOk || (ny ? d !== nyDoor(mx()) : !canClaim(d, todayDec(), mx().y))) { renderDoors(); return; }
  claiming = true; b.disabled = true;
  const before = S.coins, { ok, j } = await api('/api/claim', ny ? { cal: 'ny', day: d } : { day: d });
  claiming = false;
  if (!ok) { toast(j.error || 'No se pudo abrir la puerta'); if (j.user) applyState(j); renderAll(); return; }
  applyState(j);
  [1047, 1319, 1568].forEach((f, i) => tone(f, 0.35, 'sine', 0.08, i * 0.09));
  fly(b, $('coinChip'), 6, '<svg width="24" height="24" viewBox="0 0 28 28"><circle cx="14" cy="14" r="13" fill="#C9951A"/><circle cx="14" cy="13" r="12" fill="#FFC93C"/></svg>');
  burst(b, ['#FFC93C', '#fff'], 30);
  setTimeout(() => { countUp($('coins'), before, S.coins); }, 500);
  renderDoors(); renderGifts();
});

/* ---------- regalos ---------- */
const renderGifts = () => {
  $('gifts').innerHTML = Object.entries(GIFTS).map(([k, g]) => {
    const [b, bd, t] = g.btn, ok = S.coins >= g.price;
    return `<article class="card gift${k === 'legendario' ? ' leg' : ''}">${capSVG}<span class="${k === 'legendario' ? 'glow' : ''}">${giftSVG(k, 150)}</span><h3${k === 'legendario' ? ' style="color:var(--gold)"' : ''}>${g.name}</h3>
      <div class="odds">${g.items.map(([v, p], i) => `<div><span style="color:${RAR[i].c}">${RAR[i].n} · ${v} Rbx</span><span>${p}%</span></div>`).join('')}</div>
      <a class="btn" href="${me ? '#' + k : '/api/auth/login'}" style="--b:${b};--bd:${bd};--t:${t}">${!me ? 'Entra para abrir' : ok ? `Abrir · ${fmt(g.price)} monedas` : `Ver · ${fmt(g.price)} monedas`}</a></article>`;
  }).join('');
};

/* ---------- premios e historial ---------- */
const renderHist = () => {
  const best = S.best ? `${S.best.v} Rbx` : '—';
  $('stats').innerHTML = [['Regalos abiertos', fmt(S.opened)], ['Monedas gastadas', fmt(S.spent)], ['Rbx ganados', fmt(S.won)], ['Mejor premio', best]].map(([l, v]) => `<div class="stat"><small>${l}</small><span class="num">${v}</span></div>`).join('');
  const rows = S.hist.length ? S.hist.slice(0, 12).map((h) => `<div><span>${GIFTS[h.k].name}</span><b style="color:${RAR[h.t].c}">${h.v} Rbx · ${RAR[h.t].n}</b></div>`).join('') : '<p class="empty">Todavía no abres ningún regalo.</p>';
  $('histHome').innerHTML = rows; $('histOpen').innerHTML = rows;
};

/* ---------- vista de abrir ---------- */
let cur = null, busy = false, last = null;
const STEP = 150, WIN = 52, START = 3;
const pick = (g) => { let x = rand() * g.items.reduce((s, it) => s + it[1], 0); for (let i = 0; i < g.items.length; i++) { if ((x -= g.items[i][1]) < 0) return i; } return 0; };
const itemHTML = (g, t) => `<div class="it" style="--c:${RAR[t].c}">${gem(RAR[t].c, 44)}<span class="num">${g.items[t][0]} Rbx</span><small>${RAR[t].n}</small></div>`;
const buildStrip = (g, win) => { $('strip').innerHTML = Array.from({ length: WIN + 6 }, (_, i) => itemHTML(g, i === WIN ? win : pick(g))).join(''); };
const setStrip = (x, ms) => { const s = $('strip'); s.style.transition = ms ? `transform ${ms}ms cubic-bezier(.12,.8,.2,1)` : 'none'; s.style.transform = `translateX(${x}px)`; };
const renderOpen = () => {
  const g = GIFTS[cur];
  $('stageGift').className = ''; $('stageGift').innerHTML = giftSVG(cur, 110);
  $('stageName').textContent = g.name;
  $('stageInfo').textContent = `${fmt(g.price)} monedas · premios de ${g.items[0][0]} a ${g.items[3][0]} Rbx`;
  $('bars').innerHTML = g.items.map(([v, p], i) => `<div><div style="display:flex;justify-content:space-between"><span><b style="color:${RAR[i].c}">${RAR[i].n}</b> · ${v} Rbx</span><b>${p}%</b></div><div class="bar"><i style="--c:${RAR[i].c};width:${Math.max(2, p)}%"></i></div></div>`).join('');
  if (!busy) { buildStrip(g, pick(g)); setStrip(-(START * STEP + 70), 0); }
  updateOpenBtn();
};
const updateOpenBtn = () => {
  if (!cur) return;
  const g = GIFTS[cur], ok = S.coins >= g.price, [b, bd, t] = g.btn, btn = $('openBtn');
  btn.style.setProperty('--b', b); btn.style.setProperty('--bd', bd); btn.style.setProperty('--t', t);
  btn.textContent = !me ? 'Entrar con Discord' : busy ? 'Abriendo…' : `Abrir · ${fmt(g.price)} monedas`;
  btn.disabled = !!me && (busy || !ok);
  $('needMore').hidden = !me || ok || busy;
  $('needMore').textContent = `Te faltan ${fmt(g.price - S.coins)} monedas. Abre la puerta del calendario de hoy o invita amigos al Discord para conseguir más.`;
  $('fastBtn').setAttribute('aria-pressed', P.fast);
};
$('fastBtn').addEventListener('click', () => { P.fast = !P.fast; savePrefs(); updateOpenBtn(); });

let gProof = null; // prueba del regalo: se enseña hasta que termina la ruleta
const openGift = async () => {
  const k = cur;
  if (!isGift(k) || busy || !$('modal').hidden) return;
  if (!me) return login();
  const g = GIFTS[k];
  if (S.coins < g.price) return;
  busy = true; gProof = null; $('wFair').hidden = true; tone(660, 0.12, 'triangle', 0.05); updateOpenBtn();
  const beforeRbx = S.rbx, fast = P.fast || reduce, sg = $('stageGift');
  sg.classList.add('shake');
  const [{ ok, j }] = await Promise.all([fairPost('g', '/api/open', { gift: k }).then((r) => { gProof = r.ok ? [r.j.proof, r.seen] : null; return r; }), wait(fast ? 200 : 700)]);
  sg.classList.remove('shake');
  if (!ok || !j.result || ![0, 1, 2, 3].includes(j.result.tier)) {
    busy = false; if (j.user) applyState(j); toast(j.error || 'No se pudo abrir el regalo'); renderAll(); updateOpenBtn(); return;
  }
  applyState(j); renderBal(); renderGifts(); updateOpenBtn();
  const win = j.result.tier;
  buildStrip(g, win); setStrip(-(START * STEP + 70), 0);
  sg.classList.add('opened'); await wait(fast ? 120 : 320);
  void $('strip').offsetWidth;
  const ms = fast ? 1200 : 5600, jitter = (rand() - 0.5) * 110;
  setStrip(-(WIN * STEP + 70) + jitter, ms);
  let lastIdx = START, t0 = performance.now();
  const loop = () => {
    const m = new DOMMatrixReadOnly(getComputedStyle($('strip')).transform);
    const idx = Math.floor((-m.m41 + 70) / STEP);
    if (idx !== lastIdx) { lastIdx = idx; tick(); }
    if (performance.now() - t0 < ms) requestAnimationFrame(loop);
  };
  requestAnimationFrame(loop);
  await wait(ms + 120);
  reveal(k, win, beforeRbx);
  if (gProof) { const a = $('wFair'), f = await fairDone(...gProof); a.hidden = !f; if (f) { a.className = f.ok ? 'wfair' : 'wfair bad'; a.textContent = f.ok ? '✓ Comprobado · Ver prueba' : '✕ No coincide · Ver detalles'; a.href = `/verificar#${Fair.pack(f.p)}`; } }
};
$('openBtn').addEventListener('click', openGift);

/* ---------- resultado ---------- */
const reveal = (k, t, before) => {
  const v = GIFTS[k].items[t][0];
  last = k;
  const c = RAR[t].c, mc = $('mcard');
  mc.style.setProperty('--c', c); $('rays').style.setProperty('--rc', c);
  $('rays').style.display = t >= 2 ? 'block' : 'none';
  $('mTitle').textContent = `¡${RAR[t].n.toUpperCase()}!`;
  $('mArt').innerHTML = gem(c, 150);
  $('mSub').textContent = `${GIFTS[k].name} · probabilidad de ${GIFTS[k].items[t][1]}%`;
  $('mAgain').disabled = S.coins < GIFTS[k].price;
  $('mAgain').textContent = S.coins < GIFTS[k].price ? 'Sin monedas suficientes' : `Abrir otro · ${fmt(GIFTS[k].price)}`;
  $('modal').hidden = false; $('mClose').focus();
  countUp($('mAmt'), 0, v, '+');
  jingle(t);
  if (t >= 2) burst(mc, t === 3 ? ['#FFC93C', '#FFE9A8', '#fff', '#E63946'] : ['#3DCB7A', '#fff', '#E63946', '#FFC93C'], t === 3 ? 160 : 80);
  if (t === 3) { snowBoost = 1; document.body.classList.add('party'); setTimeout(() => document.body.classList.remove('party'), 3500); }
  setTimeout(() => { fly($('mArt'), $('rbxChip'), Math.min(10, 3 + t * 2), gem(c, 26)); setTimeout(() => countUp($('rbx'), before, S.rbx), 650); }, 600);
  renderHist();
};
const closeModal = () => { $('modal').hidden = true; busy = false; $('stageGift').className = ''; renderBal(); renderGifts(); updateOpenBtn(); $('openBtn').focus(); };
$('mClose').addEventListener('click', closeModal);
$('mAgain').addEventListener('click', () => { closeModal(); openGift(); });
$('modal').addEventListener('click', (e) => { if (e.target === $('modal')) closeModal(); });
document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !$('modal').hidden) closeModal(); });

/* ---------- animaciones: números, objetos volando, confeti y nieve ---------- */
const countUp = (el, a, b, pre = '') => {
  const d = reduce ? 1 : 700, t0 = performance.now();
  const f = (now) => { const p = Math.min(1, (now - t0) / d), e = 1 - (1 - p) ** 3; el.textContent = pre + fmt(Math.round(a + (b - a) * e)); if (p < 1) requestAnimationFrame(f); };
  requestAnimationFrame(f);
};
const fly = (from, to, n, html) => {
  if (reduce) return;
  const a = from.getBoundingClientRect(), b = to.getBoundingClientRect();
  for (let i = 0; i < n; i++) {
    const el = document.createElement('div'); el.className = 'fly'; el.innerHTML = html; document.body.appendChild(el);
    const sx = a.left + a.width / 2 + (rand() - 0.5) * 60, sy = a.top + a.height / 2 + (rand() - 0.5) * 40;
    el.animate([{ transform: `translate(${sx}px,${sy}px) scale(.6)`, opacity: 0 }, { transform: `translate(${sx + (rand() - 0.5) * 120}px,${sy - 80}px) scale(1.1)`, opacity: 1, offset: 0.35 }, { transform: `translate(${b.left + b.width / 3}px,${b.top + 4}px) scale(.7)`, opacity: 1 }], { duration: 750 + i * 70, easing: 'cubic-bezier(.5,0,.3,1)' }).onfinish = () => { el.remove(); if (i === n - 1) { to.animate([{ transform: 'scale(1)' }, { transform: 'scale(1.15)' }, { transform: 'scale(1)' }], 250); tone(1568, 0.15); } };
  }
};
const cv = $('confetti'), cx = cv.getContext('2d'); let parts = [];
const sizeCanvas = (c) => { const r = devicePixelRatio || 1; c.width = innerWidth * r; c.height = innerHeight * r; c.getContext('2d').setTransform(r, 0, 0, r, 0, 0); };
const burst = (el, colors, n) => {
  if (reduce) return;
  const r = el.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 3;
  for (let i = 0; i < n; i++) { const a = rand() * Math.PI * 2, s = 3 + rand() * 9; parts.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s - 5, c: colors[i % colors.length], s: 5 + rand() * 7, r: rand() * 6, vr: (rand() - 0.5) * 0.3, star: rand() < 0.35, life: 120 + rand() * 60 }); }
  if (parts.length === n) requestAnimationFrame(drawConfetti);
};
const starPath = (c, s) => { c.beginPath(); for (let i = 0; i < 10; i++) { const rr = i % 2 ? s / 2.4 : s, a = i * Math.PI / 5 - Math.PI / 2; c.lineTo(Math.cos(a) * rr, Math.sin(a) * rr); } c.closePath(); c.fill(); };
const drawConfetti = () => {
  cx.clearRect(0, 0, innerWidth, innerHeight);
  parts = parts.filter((p) => p.life-- > 0 && p.y < innerHeight + 40);
  for (const p of parts) { p.vy += 0.22; p.vx *= 0.99; p.x += p.vx; p.y += p.vy; p.r += p.vr; cx.save(); cx.translate(p.x, p.y); cx.rotate(p.r); cx.fillStyle = p.c; cx.globalAlpha = Math.min(1, p.life / 40); if (p.star) starPath(cx, p.s); else cx.fillRect(-p.s / 2, -p.s / 4, p.s, p.s / 2); cx.restore(); }
  if (parts.length) requestAnimationFrame(drawConfetti); else cx.clearRect(0, 0, innerWidth, innerHeight);
};
const sv = $('snow'), sx = sv.getContext('2d'); let flakes = [], snowBoost = 0;
const NY_PAL = ['#F2C14E', '#FFDC82', '#FBF7EC', '#D9A531', '#FFFFFF'];
const makeFlakes = () => { const n = Math.round(innerWidth * innerHeight / (NY() ? 14000 : 9000)); flakes = Array.from({ length: n }, () => ({ x: rand() * innerWidth, y: rand() * innerHeight, r: 1 + rand() * 3, s: 0.4 + rand() * 1.1, w: rand() * 6, c: NY_PAL[Math.floor(rand() * NY_PAL.length)], a: rand() * 6, va: (rand() - 0.5) * 0.08 })); };
// Fuegos artificiales de Año Nuevo: una explosión cada pocos segundos en la parte de arriba
let fws = [], fwNext = 0;
const drawFireworks = () => {
  const now = performance.now();
  if (now > fwNext) {
    fwNext = now + 1600 + rand() * 3000;
    const x = innerWidth * (0.1 + rand() * 0.8), y = innerHeight * (0.08 + rand() * 0.25), c1 = NY_PAL[Math.floor(rand() * NY_PAL.length)], c2 = NY_PAL[Math.floor(rand() * NY_PAL.length)], n = 44;
    for (let i = 0; i < n; i++) { const a = i / n * Math.PI * 2, v = 1.6 + rand() * 1.6; fws.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: 1, c: i % 3 ? c1 : c2 }); }
  }
  fws = fws.filter((p) => (p.life -= 0.011) > 0);
  for (const p of fws) { p.vy += 0.025; p.vx *= 0.985; p.vy *= 0.985; p.x += p.vx; p.y += p.vy; sx.globalAlpha = p.life * 0.9; sx.fillStyle = p.c; sx.beginPath(); sx.arc(p.x, p.y, 1.2 + p.life * 1.6, 0, 7); sx.fill(); }
};
const drawSnow = () => {
  sx.clearRect(0, 0, innerWidth, innerHeight);
  const boost = 1 + snowBoost * 3; snowBoost = Math.max(0, snowBoost - 0.004);
  for (const f of flakes) {
    if (!reduce) { f.y += f.s * boost; f.w += 0.01; f.x += Math.sin(f.w) * 0.4; if (f.y > innerHeight + 5) { f.y = -5; f.x = rand() * innerWidth; } }
    if (NY()) { // confeti que cae girando
      f.a += f.va * boost; sx.globalAlpha = 0.75; sx.fillStyle = f.c;
      sx.save(); sx.translate(f.x, f.y); sx.rotate(f.a); sx.fillRect(-f.r, -f.r * 0.45, f.r * 2, f.r * 0.9); sx.restore();
      continue;
    }
    sx.globalAlpha = 0.55 + f.r / 8; sx.fillStyle = snowBoost > 0.2 && f.r > 2.5 ? '#FFE08A' : '#fff';
    sx.beginPath(); sx.arc(f.x, f.y, f.r, 0, 7); sx.fill();
  }
  if (NY() && !reduce) drawFireworks();
  if (!reduce) requestAnimationFrame(drawSnow);
};
const onResize = () => { sizeCanvas(sv); sizeCanvas(cv); makeFlakes(); if (reduce) drawSnow(); };
addEventListener('resize', onResize);

/* ---------- rutas ---------- */
const route = () => {
  const k = location.hash.slice(1);
  if (isGift(k)) { cur = k; $('home').style.display = 'none'; $('openView').classList.add('on'); renderOpen(); scrollTo(0, 0); }
  else { if (busy) return; cur = null; $('openView').classList.remove('on'); $('home').style.display = ''; if (k) { const t = $(k); if (t) t.scrollIntoView(); } }
};
addEventListener('hashchange', route);
// Botón de edición: antes del 26 deja cambiar entre Navidad y Año Nuevo; cuando ya es Año Nuevo de verdad, solo dice la edición
const edUI = () => { const b = $('edBtn'), real = realSeason() === 'ny' && SEASON === 'ny'; b.disabled = real; b.textContent = real ? 'Edición Año Nuevo' : SEASON === 'ny' ? 'Cambiar a navidad' : 'Cambiar a año nuevo'; };
$('edBtn').addEventListener('click', () => {
  if (SEASON === 'ny') { TEMA = null; clearTema(); } else { TEMA = 'anonuevo'; try { localStorage.setItem('rbxBoxes.tema', TEMA); } catch (e) { /* solo dura esta visita */ } }
  if (location.search) history.replaceState(null, '', location.pathname + location.hash); // para que un ?tema= en el link no lo regrese al recargar
  applySeason(); renderAll();
});
const applySeason = () => {
  const s = season(); if (s === SEASON) { edUI(); return false; }
  SEASON = s;
  document.body.classList.toggle('t-ny', s === 'ny'); edUI();
  for (const el of document.querySelectorAll('[data-ny]')) { if (el.dataset.xm == null) el.dataset.xm = el.textContent; el.textContent = s === 'ny' ? el.dataset.ny : el.dataset.xm; }
  const pal = GIFT_COL[s]; for (const k of Object.keys(GIFTS)) { GIFTS[k].col = pal[k]; GIFTS[k].btn = pal.btn[k]; }
  renderLights(); $('heroGift').innerHTML = giftSVG('legendario', 190); paintTiles(); makeFlakes();
  try { crBgL = null; } catch (e) { /* el Crash todavía no carga */ }
  return true;
};
const renderAll = () => { applySeason(); countdown(); renderUser(); renderBal(); renderDoors(); renderGifts(); renderHist(); if (cur) updateOpenBtn(); };
/* ---------- aviso cuando llegan monedas por invites ---------- */
const invKey = () => `rbxBoxes.inv.${me.id}`;
const checkInvites = () => {
  if (!me) return;
  let seen = null;
  try { const v = localStorage.getItem(invKey()); seen = v === null ? null : parseInt(v, 10); } catch (e) {}
  try { localStorage.setItem(invKey(), String(S.invites)); } catch (e) {}
  if (seen === null || !Number.isFinite(seen) || S.invites === seen) return;
  const diff = S.invites - seen;
  if (diff < 0) { toast(`${-diff === 1 ? 'Una persona que invitaste se salió' : `${-diff} personas que invitaste se salieron`} antes de 3 días: -${fmt(-diff * 50)} monedas`); return; }
  $('iSub').textContent = `${diff === 1 ? '1 persona que invitaste entró' : `${diff} personas que invitaste entraron`} al servidor. Ya tienes ${fmt(S.invites)} invite${S.invites === 1 ? '' : 's'} válida${S.invites === 1 ? '' : 's'}.`;
  $('invModal').hidden = false; $('iClose').focus();
  countUp($('iAmt'), 0, diff * 100, '+');
  [784, 988, 1175, 1568].forEach((f, i) => tone(f, 0.45, 'sine', 0.08, i * 0.1));
  burst($('invModal').querySelector('.mcard'), ['#FFC93C', '#8B95FF', '#fff', '#3DCB7A'], 120);
};
const closeInv = () => {
  $('invModal').hidden = true;
  $('coinChip').animate([{ transform: 'scale(1)' }, { transform: 'scale(1.2)' }, { transform: 'scale(1)' }], 400);
};
$('iClose').addEventListener('click', closeInv);
$('invModal').addEventListener('click', (e) => { if (e.target === $('invModal')) closeInv(); });
document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !$('invModal').hidden) closeInv(); });

/* ---------- retiros: elige cuántos Rbx y tu usuario de Roblox; la solicitud llega al canal de retiros de Discord ---------- */
$('wGem').innerHTML = gem('#3DCB7A', 22);
let wdBusy = false;
const wdCheck = () => {
  const a = Number($('wAmt').value), u = $('wUser').value.trim(), min = wFast ? FMIN : WMIN;
  for (const b of document.querySelectorAll('.wtype button')) b.setAttribute('aria-checked', String((b.dataset.fast === '1') === wFast));
  $('wAmt').min = min; $('wAmt').placeholder = `Mínimo ${min}`;
  $('wNet').textContent = Number.isInteger(a) && a >= min ? (wFast ? `Recibirás ${fmt(Math.floor(a * (1 - FFEE)))} Rbx (comisión ${fmt(a - Math.floor(a * (1 - FFEE)))})` : `Recibirás ${fmt(a)} Rbx en 24–48 h`) : '';
  let err = '';
  if (S.rbx < min) err = `Necesitas al menos ${min} Rbx para ${wFast ? 'el retiro rápido' : 'retirar'}. ¡Abre regalos para ganar más!`;
  else if ($('wAmt').value !== '' && (!Number.isInteger(a) || a < min)) err = `El mínimo para ${wFast ? 'el retiro rápido' : 'retirar'} es ${min} Rbx`;
  else if (a > S.rbx) err = `Solo tienes ${fmt(S.rbx)} Rbx`;
  else if (u && !/^(?=.{3,20}$)[A-Za-z0-9]+(?:_[A-Za-z0-9]+)?$/.test(u)) err = 'Usa tu nombre de usuario de Roblox: 3 a 20 letras, números y como mucho un guion bajo';
  $('wErr').textContent = err;
  $('wSend').disabled = wdBusy || !!err || $('wAmt').value === '' || !u;
};
const openWd = () => {
  if (!me) { toast('Inicia sesión con Discord para retirar tus Rbx'); return; }
  $('wHave').textContent = fmt(S.rbx);
  $('wAmt').min = WMIN; $('wAmt').max = Math.max(WMIN, S.rbx); $('wAmt').placeholder = `Mínimo ${WMIN}`;
  $('wTitle').textContent = 'Retirar Rbx'; $('wForm').hidden = false; $('wDone').hidden = true; $('wSend').textContent = 'Enviar solicitud';
  $('wdModal').hidden = false; wdCheck();
  (S.rbx >= WMIN ? $('wAmt') : $('wCancel')).focus();
};
const closeWd = () => { if (wdBusy) return; $('wdModal').hidden = true; $('wdBtn').focus(); };
$('wdBtn').addEventListener('click', openWd);
$('wCancel').addEventListener('click', closeWd);
$('wOk').addEventListener('click', closeWd);
$('wdModal').addEventListener('click', (e) => { if (e.target === $('wdModal')) closeWd(); });
document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !$('wdModal').hidden) closeWd(); });
document.querySelector('.wtype').addEventListener('click', (e) => { const b = e.target.closest('[data-fast]'); if (!b) return; wFast = b.dataset.fast === '1'; wdCheck(); });
$('wAll').addEventListener('click', () => { $('wAmt').value = S.rbx; wdCheck(); $('wUser').focus(); });
$('wAmt').addEventListener('input', wdCheck);
$('wUser').addEventListener('input', wdCheck);
$('wForm').addEventListener('keydown', (e) => { if (e.key === 'Enter' && !$('wSend').disabled) $('wSend').click(); });
$('wSend').addEventListener('click', async () => {
  if (wdBusy) return;
  wdBusy = true; $('wSend').textContent = 'Enviando…'; wdCheck();
  const before = S.rbx;
  const { ok, j } = await api('/api/withdraw', { amount: Number($('wAmt').value), roblox: $('wUser').value.trim(), fast: wFast });
  wdBusy = false; $('wSend').textContent = 'Enviar solicitud';
  if (!ok) { if (j.user) { applyState(j); renderAll(); $('wHave').textContent = fmt(S.rbx); } wdCheck(); $('wErr').textContent = j.error || 'No se pudo enviar la solicitud'; return; }
  applyState(j); renderAll();
  countUp($('rbx'), before, S.rbx);
  const w = j.withdrawal;
  $('wDoneAmt').textContent = fmt(w.fast ? w.net : w.amount);
  $('wDoneSub').textContent = `${w.fast ? '⚡ Retiro rápido' : 'Solicitud'} #${w.id} enviada para ${w.roblox}${w.displayName && w.displayName !== w.roblox ? ` (${w.displayName})` : ''}.${w.fast ? '' : ' Tarda 24–48 h.'}`;
  $('wTitle').textContent = '¡Solicitud enviada!';
  $('wForm').hidden = true; $('wDone').hidden = false; $('wOk').focus();
  $('wAmt').value = ''; $('wUser').value = '';
  [784, 988, 1175].forEach((f, i) => tone(f, 0.4, 'sine', 0.08, i * 0.1));
  burst($('wdModal').querySelector('.mcard'), ['#3DCB7A', '#FFC93C', '#fff'], 90);
});

/* ---------- menú de la cuenta (al tocar tu nombre o foto) ---------- */
const setMenu = (open, focusFirst) => {
  menuOpen = open && !!me;
  $('menu').hidden = !menuOpen; document.querySelector('header').classList.toggle('mopen', menuOpen);
  const b = $('meBtn'); if (b) b.setAttribute('aria-expanded', String(menuOpen));
  if (menuOpen) { const m = $('menu'); m.style.right = '0px'; const r = m.getBoundingClientRect(); if (r.left < 8) m.style.right = `${r.left - 8}px`; }
  if (menuOpen && focusFirst) $('menu').querySelector('[role=menuitem]').focus();
};
$('userChip').addEventListener('click', (e) => { if (e.target.closest('#meBtn')) setMenu(!menuOpen, e.detail === 0); });
document.addEventListener('click', (e) => { if (menuOpen && !e.target.closest('#userBox')) setMenu(false); });
$('menu').addEventListener('keydown', (e) => {
  const items = [...$('menu').querySelectorAll('[role=menuitem]')], i = items.indexOf(document.activeElement);
  if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); items[(i + (e.key === 'ArrowDown' ? 1 : items.length - 1)) % items.length].focus(); }
  if (e.key === 'Escape') { setMenu(false); $('meBtn')?.focus(); }
});
const openModal = (id) => { $(id).hidden = false; $(id).querySelector('[data-close]').focus(); };
const closeModal2 = (id) => { $(id).hidden = true; $('meBtn')?.focus(); };
for (const id of ['wdsModal', 'statsModal']) {
  $(id).addEventListener('click', (e) => { if (e.target === $(id) || e.target.closest('[data-close]')) closeModal2(id); });
}
document.addEventListener('keydown', (e) => { if (e.key !== 'Escape') return; for (const id of ['wdsModal', 'statsModal']) if (!$(id).hidden) closeModal2(id); });
const ST = { pendiente: ['⏳ Pendiente', '#3A3214', '#FFD86B'], aceptado: ['✅ Aceptado', '#123A24', '#7BE3A4'], rechazado: ['❌ Rechazado', '#3A1F24', '#FF9AA2'], fallido: ['↩ Devuelto', '#23304D', '#A9BDE0'] };
const fdate = (t) => new Date(t).toLocaleString('es-MX', { timeZone: 'America/Mexico_City', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });
const openWds = async () => {
  $('wdsList').innerHTML = '<p class="empty" style="text-align:center">Cargando…</p>';
  openModal('wdsModal');
  const { ok, j } = await api('/api/withdraw');
  if (!ok) { $('wdsList').innerHTML = `<p class="empty" style="text-align:center">${esc(j.error || 'No se pudieron cargar tus retiros')}</p>`; return; }
  $('wdsList').innerHTML = j.withdrawals.length ? j.withdrawals.map((w) => {
    const [t, bg, c] = ST[w.status] || [w.status, 'var(--line)', 'var(--ink)'];
    return `<div class="wrow"><b>${w.fast ? '⚡ ' : ''}${fmt(w.fast ? w.net : w.amount)} Rbx <small>#${w.id}${w.fast ? ` · rápido (pediste ${fmt(w.amount)})` : ''}</small></b><span class="badge" style="background:${bg};color:${c}">${t}</span><small>${w.roblox ? `${esc(w.roblox)} · ` : ''}${w.at ? fdate(w.at) : ''}</small>${w.reason ? `<small style="grid-column:1/-1;color:#FF9AA2">Motivo: ${esc(w.reason)} · se te devolvieron los Rbx</small>` : ''}</div>`;
  }).join('') : '<p class="empty" style="text-align:center">Todavía no has pedido ningún retiro.</p>';
};
/* ---------- Estadísticas avanzadas (menú de la cuenta). Los datos por día, rachas y récords vienen de /api/me?st=1 ---------- */
let SX = null, sxTab = 'gen', sxPer = 7, sxG = 'a';
const SXN = { c: 'Crash', m: 'Mines', p: 'Plinko' }, sgn = (n) => `${n > 0 ? '+' : n < 0 ? '−' : ''}${fmt(Math.abs(n))}`, dirCls = (n) => (n > 0 ? 'up' : n < 0 ? 'dn' : '');
const sxTile = (l, v, sub) => `<div class="stat"><small>${l}</small><span class="num">${v}</span>${sub ? `<em>${sub}</em>` : ''}</div>`;
const dkDate = (k) => new Date(+k.slice(0, 4), +k.slice(4, 6) - 1, +k.slice(6)), dkOf = (d) => `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}`;
const dkTxt = (k) => dkDate(k).toLocaleDateString('es-MX', { day: 'numeric', month: 'short' }).replace('.', '');
const sxDays = (n) => { const out = [], d = dkDate(SX.today); for (let i = 0; i < n; i++) { out.unshift(dkOf(d)); d.setDate(d.getDate() - 1); } return out; };
/** [jugadas, apostado, recibido, ganadas] de un juego en esos días */
const sxSum = (days, g) => days.reduce((a, k) => { const x = SX.days[k] && SX.days[k][g]; return x ? a.map((v, i) => v + x[i]) : a; }, [0, 0, 0, 0]);
const sxGet = (g) => { if (sxPer) { const [n, b, w, v] = sxSum(sxDays(sxPer), g); return { n, b, w, v, tn: n }; } return SX.games[g]; };
const sxList = () => (sxG === 'a' ? ['c', 'm', 'p'] : [sxG]);
const sxAll = (l) => l.map(sxGet).reduce((a, x) => ({ n: a.n + x.n, b: a.b + x.b, w: a.w + x.w, v: a.v + x.v, tn: a.tn + x.tn }), { n: 0, b: 0, w: 0, v: 0, tn: 0 });
const pct = (v, n) => (n ? `${Math.round(v / n * 100)}%` : '—');
const sxGen = () => {
  const l = SX ? ['c', 'm', 'p'].map((g) => ({ g, ...SX.games[g] })) : [], fav = [...l].sort((a, b) => b.n - a.n)[0], top = [...l].sort((a, b) => b.x - a.x)[0], mul = [...l].sort((a, b) => b.y - a.y)[0];
  $('sxGen').innerHTML = `<div class="stats">${[['Monedas', fmt(S.coins)], ['Rbx', fmt(S.rbx)], ['Rbx ganados', fmt(S.won), 'en regalos'], ['Rbx retirados', fmt(S.withdrawn)], ['Regalos abiertos', fmt(S.opened)], ['Monedas gastadas', fmt(S.spent), 'en regalos'], ['Mejor regalo', S.best ? `${fmt(S.best.v)} Rbx` : '—', S.best && RAR[S.best.t] ? RAR[S.best.t].n : ''], ['Invites válidas', fmt(S.invites)]].map((x) => sxTile(...x)).join('')}</div>
  <h3>Récords en juegos</h3>${SX ? `<div class="stats">${[['Juego favorito', fav.n ? SXN[fav.g] : '—', fav.n ? `${fmt(fav.n)} jugadas` : ''], ['Mayor premio', top.x ? fmt(top.x) : '—', top.x ? `monedas en ${SXN[top.g]}` : ''], ['Mejor multiplicador', mul.y ? `x${+mul.y.toFixed(2)}` : '—', mul.y ? `en ${SXN[mul.g]}` : ''], ['Mejor racha', SX.best ? `${fmt(SX.best)}` : '—', SX.best ? `ganada${SX.best === 1 ? '' : 's'} seguida${SX.best === 1 ? '' : 's'} · ahora ${fmt(SX.streak)}` : '']].map((x) => sxTile(...x)).join('')}</div>${SX.since ? `<p class="note">Rachas y récords desde el ${dkTxt(SX.since)}</p>` : '<p class="note">Juega para empezar a guardar tus récords.</p>'}` : '<p class="note">Cargando…</p>'}`;
};
const sxChart = (days) => {
  const box = $('sxChart'), W = box.clientWidth - 28, H = 190, l = sxList();
  const v = days.map((k) => { const t = l.map((g) => sxSum([k], g)).reduce((a, x) => a.map((y, i) => y + x[i])); return { k, n: t[0], b: t[1], w: t[2], net: t[2] - t[1] }; });
  const hi = Math.max(0, ...v.map((x) => x.net)), lo = Math.min(0, ...v.map((x) => x.net)), span = hi - lo || 1, T = 16, B = 24, L = 6, y = (n) => T + (hi - n) / span * (H - T - B), z = y(0), sw = (W - L) / v.length, bw = Math.min(26, sw - 2);
  const lab = v.length <= 7 ? v.map((_, i) => i) : [0, Math.floor((v.length - 1) / 2), v.length - 1];
  const bar = (x, i) => { const cx = L + sw * (i + 0.5), yy = y(x.net), h = Math.abs(yy - z), r = Math.min(4, h, bw / 2), a = cx - bw / 2, b = cx + bw / 2, up = x.net > 0; if (!x.net) return `<rect x="${a}" y="${z - 1}" width="${bw}" height="2" fill="var(--line)"/>`;
    return `<path fill="var(--${up ? 'win' : 'loss'})" d="${up ? `M${a} ${z}V${yy + r}Q${a} ${yy} ${a + r} ${yy}H${b - r}Q${b} ${yy} ${b} ${yy + r}V${z}Z` : `M${a} ${z}V${yy - r}Q${a} ${yy} ${a + r} ${yy}H${b - r}Q${b} ${yy} ${b} ${yy - r}V${z}Z`}"/>`; };
  box.querySelector('.plot').innerHTML = `<svg viewBox="0 0 ${W} ${H}" height="${H}" role="img" aria-label="Balance de monedas por día">${v.map(bar).join('')}<path d="M0 ${z}H${W}" stroke="var(--mut)" stroke-opacity=".45"/>${hi ? `<text x="0" y="11">+${fmt(hi)}</text>` : ''}${lo ? `<text x="0" y="${H - B + 6}" dy="-2">−${fmt(-lo)}</text>` : ''}${lab.map((i) => `<text x="${L + sw * (i + 0.5)}" y="${H - 3}" text-anchor="${v.length > 7 ? (i === 0 ? 'start' : i === v.length - 1 ? 'end' : 'middle') : 'middle'}">${v[i].k === SX.today ? 'Hoy' : dkTxt(v[i].k)}</text>`).join('')}${v.map((x, i) => `<rect class="hit" tabindex="0" data-i="${i}" x="${L + sw * i}" y="0" width="${sw}" height="${H - B}" aria-label="${dkTxt(x.k)}: ${sgn(x.net)} monedas, ${x.n} jugadas"/>`).join('')}</svg>`;
  const tip = box.querySelector('.tip'), show = (e) => { const t = e.target.closest('.hit'); if (!t) { tip.hidden = true; return; } const x = v[+t.dataset.i]; tip.innerHTML = `<b>${sgn(x.net)} monedas</b>${dkTxt(x.k)} · ${fmt(x.n)} jugada${x.n === 1 ? '' : 's'}`; tip.hidden = false; const w = tip.offsetWidth / 2, cx = 14 + L + sw * (+t.dataset.i + 0.5); tip.style.left = `${Math.max(w + 4, Math.min(box.clientWidth - w - 4, cx))}px`; tip.style.top = `${Math.max(tip.offsetHeight - 6, 14 + Math.min(y(x.net), z) - 8)}px`; };
  const pl = box.querySelector('.plot'); pl.onpointermove = pl.onclick = show; pl.onfocusin = show; pl.onpointerleave = pl.onfocusout = () => { tip.hidden = true; };
  box.querySelector('tbody').innerHTML = [...v].reverse().filter((x) => x.n || x.b || x.w).map((x) => `<tr><td>${dkTxt(x.k)}</td><td>${fmt(x.n)}</td><td>${fmt(x.b)}</td><td>${fmt(x.w)}</td><td>${sgn(x.net)}</td></tr>`).join('') || '<tr><td colspan="5">Sin jugadas</td></tr>';
};
const sxBody = () => {
  for (const b of $('sxPer').children) b.setAttribute('aria-pressed', String(+b.dataset.p === sxPer));
  for (const b of $('sxGame').children) b.setAttribute('aria-pressed', String(b.dataset.g === sxG));
  if (!SX) { $('sxBody').innerHTML = '<p class="note">Cargando…</p>'; return; }
  const l = sxList(), t = sxAll(l), net = t.w - t.b, days = sxPer === 1 ? null : sxDays(sxPer || 30), from = SX.since && sxPer && SX.since > sxDays(sxPer)[0];
  const log = SX.log.filter((x) => (sxG === 'a' || x.g === sxG) && (!sxPer || x.at >= dkDate(sxDays(sxPer)[0]).getTime())).slice(0, 20);
  $('sxBody').innerHTML = `<div class="hero2"><div><small>Balance</small><span class="num ${dirCls(net)}">${sgn(net)}</span></div><div><small>Jugadas</small><span class="num">${fmt(t.n)}</span></div><div><small>Apostado</small><span class="num">${fmt(t.b)}</span></div><div><small>Recibido</small><span class="num">${fmt(t.w)}</span></div><div><small>Ganadas</small><span class="num">${pct(t.v, t.tn)}</span></div></div>
  ${days ? `<h3>${sxPer ? 'Balance por día' : 'Balance por día, últimos 30'}</h3><div class="chart" id="sxChart"><div class="plot"></div><div class="tip" hidden></div><div class="lg"><span><i style="background:var(--win)"></i>Día con ganancia</span><span><i style="background:var(--loss)"></i>Día con pérdida</span></div><details><summary>Ver en tabla</summary><div class="tw"><table><thead><tr><th>Día</th><th>Jugadas</th><th>Apostado</th><th>Recibido</th><th>Balance</th></tr></thead><tbody></tbody></table></div></details></div>` : ''}
  ${from || (!sxPer && SX.since) ? `<p class="note">${sxPer ? 'Los datos por día' : 'Los totales cuentan todo. Los datos por día y el porcentaje de ganadas'} se guardan desde el ${dkTxt(SX.since)}</p>` : ''}
  ${sxG === 'a' ? `<h3>Por juego</h3><div class="tw"><table><thead><tr><th>Juego</th><th>Jugadas</th><th>Apostado</th><th>Ganadas</th><th>Balance</th></tr></thead><tbody>${l.map((g) => { const x = sxGet(g), n = x.w - x.b; return `<tr><td>${SXN[g]}</td><td>${fmt(x.n)}</td><td>${fmt(x.b)}</td><td>${pct(x.v, x.tn)}</td><td><span class="${dirCls(n)}">${sgn(n)}</span></td></tr>`; }).join('')}</tbody></table></div>` : `<h3>Récords en ${SXN[sxG]}</h3><div class="stats">${sxTile('Mayor premio', SX.games[sxG].x ? fmt(SX.games[sxG].x) : '—', SX.games[sxG].x ? 'monedas' : '')}${sxTile('Mejor multiplicador', SX.games[sxG].y ? `x${+SX.games[sxG].y.toFixed(2)}` : '—')}${sxTile('Apuesta promedio', t.n ? fmt(Math.round(t.b / t.n)) : '—', t.n ? 'monedas' : '')}</div>`}
  <h3>Últimas jugadas</h3><ul class="act">${log.map((x) => `<li><span>${SXN[x.g] || ''}<small>${chTime(x.at)} · apostaste ${fmt(x.b)}</small></span><b class="${dirCls(x.w - x.b)}">${sgn(x.w - x.b)}</b></li>`).join('') || '<li><span class="note">Sin jugadas en este periodo</span></li>'}</ul>`;
  if (days) sxChart(days);
};
const sxReg = () => {
  const h = S.hist, tot = h.reduce((a, x) => a + x.v, 0), cnt = RAR.map((_, t) => h.filter((x) => x.t === t).length);
  $('sxReg').innerHTML = `<div class="stats">${sxTile('Regalos abiertos', fmt(S.opened))}${sxTile('Rbx ganados', fmt(S.won))}${sxTile('Promedio por regalo', S.opened ? `${(S.won / S.opened).toFixed(1)}` : '—', S.opened ? 'Rbx' : '')}${sxTile('Mejor regalo', S.best ? `${fmt(S.best.v)} Rbx` : '—')}</div>
  <h3>${h.length ? `Tus últimos ${h.length} regalo${h.length === 1 ? '' : 's'}: ${fmt(tot)} Rbx` : 'Tus regalos'}</h3>${h.length ? `<div class="rar">${RAR.map((r, t) => `<span>${r.n}</span><div><i style="width:${cnt[t] / h.length * 100}%;background:${r.c}"></i></div><b>${cnt[t]} · ${pct(cnt[t], h.length)}</b>`).join('')}</div>
  <div class="tw"><table><thead><tr><th>Regalo</th><th>Abiertos</th><th>Rbx</th><th>Mejor</th></tr></thead><tbody>${Object.keys(GIFTS).map((k) => { const l = h.filter((x) => x.k === k); return `<tr><td>${esc(GIFTS[k].name)}</td><td>${l.length}</td><td>${fmt(l.reduce((a, x) => a + x.v, 0))}</td><td>${l.length ? fmt(Math.max(...l.map((x) => x.v))) : '—'}</td></tr>`; }).join('')}</tbody></table></div>
  <ul class="act">${h.map((x) => `<li><span>${esc(GIFTS[x.k].name)}<small>${x.at ? chTime(x.at) : ''}</small></span><b>${fmt(x.v)} Rbx · ${RAR[x.t].n}</b></li>`).join('')}</ul>` : '<p class="note">Todavía no abres ningún regalo.</p>'}`;
};
const sxShow = (t) => { sxTab = t; for (const b of $('sxTabs').children) { b.setAttribute('aria-selected', String(b.dataset.t === t)); b.tabIndex = b.dataset.t === t ? 0 : -1; } $('sxGen').hidden = t !== 'gen'; $('sxJue').hidden = t !== 'jue'; $('sxReg').hidden = t !== 'reg'; (t === 'gen' ? sxGen : t === 'jue' ? sxBody : sxReg)(); };
const openStats = async () => {
  if (!me) return login();
  $('stTitle').textContent = me.name || 'Estadísticas';
  $('sxAv').innerHTML = me.avatar ? `<img class="av" src="${esc(me.avatar)}" alt="">` : `<span class="av" style="background:${chColor(me.name || 'J')}">${esc(([...(me.name || 'J')][0]).toUpperCase())}</span>`;
  openModal('statsModal'); sxShow(sxTab);
  const { ok, j } = await api('/api/me?st=1');
  if (ok && j.stats) { SX = j.stats; if (!$('statsModal').hidden) sxShow(sxTab); } else if (!SX) toast(j.error || 'No se pudieron cargar tus estadísticas');
};
$('sxTabs').addEventListener('click', (e) => { const b = e.target.closest('[data-t]'); if (b) sxShow(b.dataset.t); });
$('sxTabs').addEventListener('keydown', (e) => { if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return; const L = ['gen', 'jue', 'reg'], n = L[(L.indexOf(sxTab) + (e.key === 'ArrowRight' ? 1 : 2)) % 3]; sxShow(n); $('sxTabs').querySelector(`[data-t="${n}"]`).focus(); });
$('sxPer').addEventListener('click', (e) => { const b = e.target.closest('[data-p]'); if (b) { sxPer = +b.dataset.p; sxBody(); } });
$('sxGame').addEventListener('click', (e) => { const b = e.target.closest('[data-g]'); if (b) { sxG = b.dataset.g; sxBody(); } });
addEventListener('resize', () => { if (!$('statsModal').hidden && sxTab === 'jue' && SX) sxBody(); });
$('menu').addEventListener('click', (e) => {
  const it = e.target.closest('[role=menuitem]'); if (!it) return;
  setMenu(false);
  const act = it.dataset.act;
  if (act === 'wd') openWd();
  else if (act === 'wds') openWds();
  else if (act === 'stats') openStats();
  else if (act === 'games') openGames();
  else if (act === 'inv') { if (location.hash === '#invites' && !cur) $('invites').scrollIntoView({ behavior: reduce ? 'auto' : 'smooth' }); else location.hash = 'invites'; }
});

/* ---------- Mines navideño: 5×5 regalos; gemas suben el multiplicador, el carbón te hace perder ---------- */
let MC = { min: 10, max: 500, edge: 0.16, cap: 5000 }, MG = null, mBusy = false;
const mMult = (m, k) => { let p = 1; for (let i = 0; i < k; i++) p = p * (25 - i) / (25 - m - i); return (1 - MC.edge) * p; };
const mxf = (v) => `x${v >= 100 ? fmt(Math.round(v)) : v.toFixed(2)}`;
const TILE_COLS = {
  xmas: [['#E63946', '#A8202C', '#FFC93C'], ['#1F9D5A', '#146B3D', '#FFD86B'], ['#2F6FD6', '#1D4C9C', '#F5F9FF'], ['#C9951A', '#8E6A10', '#E63946']],
  ny: [['#F2C14E', '#A67A1E', '#FBF7EC'], ['#332D21', '#0A0805', '#F2C14E'], ['#F4ECD8', '#B8AC8E', '#2B261C'], ['#B98A2C', '#6E4F12', '#17130A']]
};
const TILE_ORDER = [0, 1, 2, 3, 1, 2, 0, 3, 2, 0, 3, 1, 2, 0, 1, 3, 1, 3, 0, 2, 0, 2, 1, 3, 0];
const tileCol = (i) => (TILE_COLS[SEASON] || TILE_COLS.xmas)[TILE_ORDER[i]];
const paintTiles = () => { document.querySelectorAll('#mGrid .tile').forEach((t, i) => { const [c, d, r] = tileCol(i); t.style.setProperty('--tc', c); t.style.setProperty('--td', d); t.style.setProperty('--rb', r); }); };
const bombName = () => (NY() ? 'petardo' : 'carbón');
const coal = `<svg class="ic" viewBox="0 0 64 64" aria-hidden="true"><circle cx="32" cy="38" r="20" fill="#1B1B22"/><circle cx="25" cy="31" r="6" fill="#3A3A46"/><rect x="27" y="12" width="10" height="9" rx="2" fill="#8E8E9A"/><path d="M37 14c6-6 10-3 12 1" stroke="#C9951A" stroke-width="3" fill="none" stroke-linecap="round"/><circle cx="50" cy="15" r="4" fill="#FF7A3D"/><circle cx="50" cy="15" r="2" fill="#FFD86B"/></svg>`;
const mInit = () => {
  $('mGrid').innerHTML = Array.from({ length: 25 }, (_, i) => { const [c, d, r] = tileCol(i); return `<button class="tile" data-t="${i}" style="--tc:${c};--td:${d};--rb:${r}" aria-label="Regalo ${i + 1}"><span class="bow"></span></button>`; }).join('');
};
const mBetVal = () => Math.max(MC.min, Math.min(MC.max, Math.floor(Number($('mBet').value) || MC.min)));
const mMinesVal = () => Number($('mMines').value);
const mRender = () => {
  const on = MG && MG.status === 'on';
  $('mn').classList.toggle('idle', !on);
  const m = on ? MG.m : mMinesVal(), k = on ? MG.k : 0;
  if (on) { $('mBet').value = MG.bet; $('mMines').value = MG.m; }
  $('mMinesVal').textContent = m;
  for (const b of $('mChips').children) b.setAttribute('aria-pressed', String(Number(b.dataset.m) === m));
  for (const el of [$('mBet'), $('mHalf'), $('mDouble'), $('mMines'), $('mLess'), $('mMore'), ...$('mChips').children]) el.disabled = on;
  const rev = new Set(MG ? MG.rev : []), mines = new Set(MG && MG.mines ? MG.mines : []);
  for (const t of $('mGrid').children) {
    const i = Number(t.dataset.t), isRev = rev.has(i), isMine = mines.has(i), ended = MG && MG.status !== 'on';
    t.classList.toggle('open', isRev || (ended && (isMine || true)));
    t.classList.toggle('boom', ended && isMine);
    t.classList.toggle('ghost', ended && !isRev && !(MG.hit === i));
    t.innerHTML = isRev ? gem('#3DCB7A', 40).replace('<svg', '<svg class="ic"') : ended ? (isMine ? coal : gem('#7FD3FF', 40).replace('<svg', '<svg class="ic"')) : '<span class="bow"></span>';
    t.disabled = !on || isRev || mBusy;
    t.setAttribute('aria-label', isRev ? `Regalo ${i + 1}: gema` : ended ? `Regalo ${i + 1}: ${isMine ? bombName() : 'gema'}` : `Regalo ${i + 1}`);
  }
  if (on) {
    $('mNowLbl').textContent = k ? `${k} gema${k === 1 ? '' : 's'} · ganancia actual` : 'Elige un regalo';
    $('mNow').textContent = k ? `${mxf(MG.mult)} · ${fmt(MG.payout)}` : `Apuesta ${fmt(MG.bet)}`;
    $('mNext').textContent = MG.next ? `Siguiente: ${mxf(MG.next)}` : '¡Ya no quedan regalos seguros!';
    $('mMain').textContent = k ? `Cobrar ${fmt(MG.payout)}` : 'Elige un regalo';
    $('mMain').disabled = !k || mBusy;
    $('mMain').style.cssText = '--b:#3DCB7A;--bd:#1F9D5A;--t:#0E1A33';
    $('mRand').hidden = false; $('mRand').disabled = mBusy;
  } else {
    $('mNowLbl').textContent = 'Primera casilla';
    $('mNow').textContent = mxf(mMult(m, 1));
    $('mNext').textContent = `Gana hasta ${fmt(MC.cap)} monedas por partida`;
    $('mMain').textContent = me ? `Jugar ${fmt(mBetVal())}` : 'Entra con Discord para jugar';
    $('mMain').disabled = mBusy;
    $('mMain').style.cssText = '--b:var(--gold);--bd:var(--goldD);--t:#0E1A33';
    $('mRand').hidden = true;
  }
};
const mApply = (j) => { if (j.config) MC = { ...MC, ...j.config }; if ('game' in j) MG = j.game; if (j.user) { const before = S.coins; applyState(j); renderAll(); if (S.coins !== before) countUp($('coins'), before, S.coins); } mRender(); };
const mLoad = async () => { const { ok, j } = await api('/api/mines'); if (ok) { mApply(j); if (MG && MG.status === 'on' && MG.hash) mSeal = MG.hash; if (MG && MG.status !== 'on') { MG = null; mRender(); } } };
const mSend = async (body) => {
  if (mBusy) return null;
  mBusy = true; mRender();
  const start = body.action === 'start', r = start ? await fairPost('m', '/api/mines', body) : await api('/api/mines', body);
  mBusy = false;
  if (r.ok && start) { mSeal = r.seen; fairReset('m'); }
  if (r.ok && r.j.game && r.j.game.proof) fairDone(r.j.game.proof, mSeal);
  if (!r.ok) { $('mRes').textContent = r.j.error || 'Algo falló, intenta de nuevo'; $('mRes').style.color = '#FF9AA2'; if (r.j.game !== undefined) MG = r.j.game; mRender(); return null; }
  mApply(r.j); return r.j;
};
$('mMain').addEventListener('click', async () => {
  if (!me) { location.href = '/api/auth/login'; return; }
  $('mRes').textContent = '';
  if (MG && MG.status === 'on') {
    const j = await mSend({ action: 'cashout' });
    if (j) { $('mRes').style.color = '#3DCB7A'; $('mRes').textContent = `¡Cobraste ${fmt(j.game.pay)} monedas!`; [784, 988, 1319].forEach((f, i) => tone(f, 0.35, 'triangle', 0.08, i * 0.08)); burst($('mGrid'), ['#3DCB7A', '#FFC93C', '#fff', '#E63946'], 70); }
    return;
  }
  $('mBet').value = mBetVal();
  if (S.coins < mBetVal()) { $('mRes').style.color = '#FF9AA2'; $('mRes').textContent = 'No tienes suficientes monedas'; return; }
  const j = await mSend({ action: 'start', bet: mBetVal(), mines: mMinesVal() });
  if (j) tone(523, 0.15, 'triangle', 0.06);
});
const mPick = async (t) => {
  if (!MG || MG.status !== 'on') return;
  const j = await mSend({ action: 'reveal', tile: t });
  if (!j) return;
  if (j.game.status === 'lost') { $('mRes').style.color = '#FF9AA2'; $('mRes').textContent = NY() ? '¡Petardo! Perdiste la apuesta' : '¡Carbón! Perdiste la apuesta'; tone(110, 0.5, 'sawtooth', 0.09); tone(70, 0.6, 'square', 0.05, 0.05); }
  else if (j.game.status === 'won') { $('mRes').style.color = '#3DCB7A'; $('mRes').textContent = `¡Cobraste ${fmt(j.game.pay)} monedas!`; [784, 988, 1319].forEach((f, i) => tone(f, 0.35, 'triangle', 0.08, i * 0.08)); burst($('mGrid'), ['#3DCB7A', '#FFC93C', '#fff'], 90); }
  else tone(660 + j.game.k * 40, 0.12, 'sine', 0.07);
};
$('mGrid').addEventListener('click', (e) => { const t = e.target.closest('.tile'); if (t && !t.disabled) mPick(Number(t.dataset.t)); });
$('mRand').addEventListener('click', () => { if (!MG) return; const left = [...Array(25).keys()].filter((i) => !MG.rev.includes(i)); mPick(left[Math.floor(Math.random() * left.length)]); });
const mSetMines = (v) => { $('mMines').value = Math.max(1, Math.min(24, v)); mRender(); };
$('mMines').addEventListener('input', mRender);
$('mLess').addEventListener('click', () => mSetMines(mMinesVal() - 1));
$('mMore').addEventListener('click', () => mSetMines(mMinesVal() + 1));
$('mChips').addEventListener('click', (e) => { const b = e.target.closest('[data-m]'); if (b) mSetMines(Number(b.dataset.m)); });
$('mHalf').addEventListener('click', () => { $('mBet').value = Math.max(MC.min, Math.floor(mBetVal() / 2)); mRender(); });
$('mDouble').addEventListener('click', () => { $('mBet').value = Math.min(MC.max, mBetVal() * 2, Math.max(MC.min, S.coins)); mRender(); });
$('mBet').addEventListener('input', mRender);
$('mBet').addEventListener('change', () => { $('mBet').value = mBetVal(); mRender(); });
mInit(); mRender();

/* ---------- Ventana de juegos (Crash, Mines y Plinko). Mines sigue también en la pantalla principal:
   al abrir su pestaña, el mismo tablero se mueve a la ventana y al cerrar vuelve a su lugar. ---------- */
let gOpen = false, gTab = 'crash';
const setTab = (t) => {
  gTab = t;
  for (const b of document.querySelectorAll('.gtabs [role=tab]')) b.setAttribute('aria-selected', String(b.dataset.g === t));
  $('gCrash').hidden = t !== 'crash'; $('gMines').hidden = t !== 'mines'; $('gPlinko').hidden = t !== 'plinko';
  if (t === 'mines') { $('gMines').appendChild($('mn')); mRender(); } else $('mines').appendChild($('mn'));
  if (t === 'crash') crStart(); else crStop();
  if (t === 'plinko') plStart(); else plStop();
};
const openGames = (t) => { gOpen = true; $('gamesModal').hidden = false; setTab(t || gTab); $('gamesModal').querySelector(`[data-g="${gTab}"]`).focus(); };
const closeGames = () => { gOpen = false; crStop(); plStop(); $('mines').appendChild($('mn')); $('gamesModal').hidden = true; $('meBtn')?.focus(); };
document.querySelector('.gtabs').addEventListener('click', (e) => { const b = e.target.closest('[data-g]'); if (b) setTab(b.dataset.g); });
document.querySelector('.gtabs').addEventListener('keydown', (e) => { if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return; const L = ['crash', 'mines', 'plinko'], n = L[(L.indexOf(gTab) + (e.key === 'ArrowRight' ? 1 : 2)) % 3]; setTab(n); $('gamesModal').querySelector(`[data-g="${n}"]`).focus(); });
$('gamesModal').addEventListener('click', (e) => { if (e.target === $('gamesModal') || e.target.closest('[data-close]')) closeGames(); });
document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && gOpen) closeGames(); });

/* ---------- Crash navideño: una ronda para todos; el trineo despega y hay que cobrar antes de que se estrelle ---------- */
let CRC = { min: 25, max: 500, cap: 5000, k: 0.00008, maxMult: 100 }, CR = null, crBusy = false, crRun = false, crTimer = 0, crSeq = 0, crRaf = 0, crLastPhase = '', crLastId = '', crCashedSeen = '';
const crMult = (t) => (t <= 0 ? 1 : Math.floor(Math.exp(CRC.k * t) * 100 + 1e-9) / 100);
const crNow = () => nowSrv().getTime();
const crPhase = () => { if (!CR) return 'load'; const r = CR.round; if (r.phase === 'crashed') return 'crashed'; return crNow() < r.start ? 'bet' : 'fly'; };
const crBetVal = () => Math.max(CRC.min, Math.min(CRC.max, Math.floor(Number($('crBet').value) || CRC.min)));
const crAutoVal = () => { const v = Number($('crAuto').value); return $('crAuto').value === '' || !v ? 0 : Math.floor(v * 100) / 100; };
const crX = (v) => `x${v.toFixed(2)}`;
// Cada ronda del historial es un link a su prueba (con el sello que vio este navegador, si la alcanzó a ver)
const crHistHTML = (h) => h.map((v, i) => { const id = Number(CR.round.id) - 1 - i, s = crSeals[id]; return `<a href="/verificar#crash-${id}${s ? `-${s}` : ''}" target="_blank" rel="noopener" title="Ver prueba de la ronda ${id}" class="${v < 1.2 ? 'r' : v >= 10 ? 'y' : v >= 2 ? 'g' : ''}">${crX(v)}</a>`; }).join('');

/* Dibujo: cielo de noche con luna, estrellas, montes nevados y pinos (se dibuja una vez), y encima la curva de bastón de caramelo con el trineo. */
const crCv = $('crCv'), crG = crCv.getContext('2d');
let crW = 0, crH = 0, crDpr = 1, crBgL = null, crFlakes = [], crSparks = [], crBooms = [];
const crSize = () => {
  const r = crCv.getBoundingClientRect(); if (!r.width) return;
  crDpr = Math.min(2, devicePixelRatio || 1); crW = r.width; crH = r.height;
  crCv.width = Math.round(crW * crDpr); crCv.height = Math.round(crH * crDpr); crBgL = null;
  crFlakes = Array.from({ length: reduce ? 0 : 55 }, () => ({ x: Math.random() * crW, y: Math.random() * crH, r: 1 + Math.random() * 2.2, v: 18 + Math.random() * 30, w: Math.random() * 6 }));
};
const drawBg = () => {
  const L = document.createElement('canvas'); L.width = crCv.width; L.height = crCv.height;
  const c = L.getContext('2d'); c.scale(crDpr, crDpr);
  const sky = c.createLinearGradient(0, 0, 0, crH); if (NY()) { sky.addColorStop(0, '#080705'); sky.addColorStop(0.7, '#1E190F'); sky.addColorStop(1, '#4A3A18'); } else { sky.addColorStop(0, '#0A1430'); sky.addColorStop(0.7, '#17306A'); sky.addColorStop(1, '#22437F'); }
  c.fillStyle = sky; c.fillRect(0, 0, crW, crH);
  let seed = 7; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  c.fillStyle = '#fff'; for (let i = 0; i < 70; i++) { c.globalAlpha = 0.3 + rnd() * 0.7; c.beginPath(); c.arc(rnd() * crW, rnd() * crH * 0.7, rnd() * 1.4 + 0.3, 0, 7); c.fill(); }
  c.globalAlpha = 1;
  // en pantallas chicas la luna es más pequeña y va en la esquina, para no tapar el multiplicador
  const mk = crW < 500 ? 0.6 : 1, mx = crW - 70 * mk, my = 58 * mk; const halo = c.createRadialGradient(mx, my, 10 * mk, mx, my, 90 * mk); halo.addColorStop(0, 'rgba(255,246,216,.35)'); halo.addColorStop(1, 'rgba(255,246,216,0)');
  c.fillStyle = halo; c.fillRect(mx - 90 * mk, my - 90 * mk, 180 * mk, 180 * mk); c.fillStyle = '#FFF6D8'; c.beginPath(); c.arc(mx, my, 26 * mk, 0, 7); c.fill();
  c.fillStyle = 'rgba(201,180,120,.35)'; for (const [a, b, r] of [[-8, -6, 5], [7, 5, 4], [-3, 10, 3]]) { c.beginPath(); c.arc(mx + a * mk, my + b * mk, r * mk, 0, 7); c.fill(); }
  const hill = (y0, amp, col, n) => { c.fillStyle = col; c.beginPath(); c.moveTo(0, crH); for (let x = 0; x <= crW + 20; x += 20) c.lineTo(x, y0 - Math.sin(x / crW * Math.PI * n + n) * amp - Math.sin(x / 57) * 4); c.lineTo(crW, crH); c.fill(); };
  if (NY()) { // ciudad de noche con ventanas encendidas
    let x = 0;
    while (x < crW) {
      const bw = 34 + rnd() * 50, bh = 30 + rnd() * Math.min(110, crH * 0.32), y = crH - bh;
      c.fillStyle = '#17130C'; c.fillRect(x, y, bw, bh);
      for (let wy = y + 8; wy < crH - 8; wy += 13) for (let wx = x + 6; wx < x + bw - 8; wx += 11) if (rnd() < 0.4) { c.fillStyle = rnd() < 0.6 ? 'rgba(255,216,107,.85)' : 'rgba(251,247,236,.6)'; c.fillRect(wx, wy, 5, 7); }
      x += bw + rnd() * 5;
    }
    crBgL = L; return;
  }
  hill(crH - 52, 16, '#2A4478', 2.2);
  const tree = (x, y, s) => { c.fillStyle = '#0F3D2B'; for (let i = 0; i < 3; i++) { c.beginPath(); c.moveTo(x, y - s * (1.25 - i * 0.32)); c.lineTo(x - s * (0.34 + i * 0.1), y - s * (0.55 - i * 0.28)); c.lineTo(x + s * (0.34 + i * 0.1), y - s * (0.55 - i * 0.28)); c.fill(); } c.fillStyle = '#EAF4FF'; c.beginPath(); c.moveTo(x, y - s * 1.25); c.lineTo(x - s * 0.12, y - s * 1.06); c.lineTo(x + s * 0.12, y - s * 1.06); c.fill(); };
  for (let i = 0; i < 14; i++) { const x = (i + 0.3 + rnd() * 0.5) * crW / 14; tree(x, crH - 34 - rnd() * 10, 26 + rnd() * 18); }
  hill(crH - 26, 8, '#E8F1FF', 3.1);
  c.fillStyle = 'rgba(169,189,224,.55)'; c.font = '600 12px Fredoka, sans-serif';
  crBgL = L;
};
// Cohete de Año Nuevo (apunta a la derecha), con llama
const rocket = (c, now) => {
  const fl = 10 + Math.sin(now / 40) * 4;
  c.fillStyle = '#FFC93C'; c.beginPath(); c.moveTo(-30, -6); c.lineTo(-30 - fl - 10, 0); c.lineTo(-30, 6); c.fill();
  c.fillStyle = '#FF7A3D'; c.beginPath(); c.moveTo(-30, -3.5); c.lineTo(-30 - fl, 0); c.lineTo(-30, 3.5); c.fill();
  c.fillStyle = '#F2C14E'; c.beginPath(); c.moveTo(-22, -9); c.lineTo(-34, -20); c.lineTo(-30, -9); c.fill(); c.beginPath(); c.moveTo(-22, 9); c.lineTo(-34, 20); c.lineTo(-30, 9); c.fill();
  c.fillStyle = '#FBF7EC'; c.beginPath(); c.moveTo(-30, -10); c.lineTo(14, -10); c.quadraticCurveTo(36, -8, 42, 0); c.quadraticCurveTo(36, 8, 14, 10); c.lineTo(-30, 10); c.closePath(); c.fill();
  c.fillStyle = '#F2C14E'; c.fillRect(-18, -10, 5, 20); c.fillRect(-4, -10, 5, 20);
  c.fillStyle = '#F2C14E'; c.beginPath(); c.arc(18, 0, 5, 0, 7); c.fill(); c.fillStyle = '#17130A'; c.beginPath(); c.arc(18, 0, 3, 0, 7); c.fill();
};
const sleigh = (c) => {
  c.lineCap = 'round'; c.lineJoin = 'round';
  c.strokeStyle = '#FFC93C'; c.lineWidth = 4; c.beginPath(); c.moveTo(-34, 14); c.lineTo(20, 14); c.quadraticCurveTo(32, 14, 30, 2); c.stroke();
  c.lineWidth = 3; c.beginPath(); c.moveTo(-20, 6); c.lineTo(-20, 14); c.moveTo(8, 6); c.lineTo(8, 14); c.stroke();
  c.fillStyle = '#E63946'; c.beginPath(); c.moveTo(-36, -12); c.quadraticCurveTo(-38, 8, -26, 8); c.lineTo(16, 8); c.quadraticCurveTo(26, 6, 26, -4); c.lineTo(16, -4); c.quadraticCurveTo(10, -4, 6, 2); c.lineTo(-24, 2); c.quadraticCurveTo(-28, -6, -36, -12); c.fill();
  c.fillStyle = '#A8202C'; c.fillRect(-26, 0, 32, 3);
  c.fillStyle = '#7A4A26'; c.beginPath(); c.ellipse(-16, -8, 14, 12, -0.2, 0, 7); c.fill();
  const box = (x, y, w, col, rib) => { c.fillStyle = col; c.fillRect(x, y, w, w); c.fillStyle = rib; c.fillRect(x + w / 2 - 1.5, y, 3, w); c.fillRect(x, y + w / 2 - 1.5, w, 3); };
  box(-26, -24, 11, '#1F9D5A', '#FFC93C'); box(-15, -28, 13, '#FFC93C', '#E63946'); box(-8, -18, 10, '#2F6FD6', '#fff');
  c.strokeStyle = '#5B3A1E'; c.lineWidth = 2; c.beginPath(); c.moveTo(26, -2); c.lineTo(44, -6); c.stroke();
  c.fillStyle = '#8A5A33'; c.beginPath(); c.ellipse(54, -8, 12, 6, 0, 0, 7); c.fill();
  c.strokeStyle = '#8A5A33'; c.lineWidth = 3; c.beginPath(); c.moveTo(48, -4); c.lineTo(45, 6); c.moveTo(60, -4); c.lineTo(63, 6); c.moveTo(64, -10); c.lineTo(70, -16); c.stroke();
  c.fillStyle = '#8A5A33'; c.beginPath(); c.ellipse(72, -18, 5, 4, 0.3, 0, 7); c.fill();
  c.strokeStyle = '#D9B98C'; c.lineWidth = 2; c.beginPath(); c.moveTo(70, -21); c.lineTo(66, -29); c.moveTo(67, -26); c.lineTo(63, -27); c.moveTo(73, -21); c.lineTo(75, -29); c.stroke();
  c.fillStyle = '#0A1428'; c.beginPath(); c.arc(74, -19, 1.2, 0, 7); c.fill();
};
let crPrevT = 0;
const crDraw = (ts) => {
  if (!crRun) return;
  crRaf = requestAnimationFrame(crDraw);
  const dt = Math.min(0.05, (ts - (crPrevT || ts)) / 1000); crPrevT = ts;
  if (!crW) crSize(); if (!crW) return;
  if (!crBgL) drawBg();
  const c = crG; c.setTransform(1, 0, 0, 1, 0, 0); c.drawImage(crBgL, 0, 0); c.setTransform(crDpr, 0, 0, crDpr, 0, 0);
  const ph = crPhase(), now = crNow(), r = CR && CR.round;
  const pl = 44, pr = 26, top = 26, base = crH - 46;
  let t = ph === 'fly' ? now - r.start : ph === 'crashed' ? r.end - r.start : 0;
  const m = ph === 'crashed' ? r.crash : ph === 'fly' ? Math.min(crMult(t), CRC.maxMult) : 1;
  const T = Math.max(9000, t * 1.15), M = Math.max(2, 1 + (m - 1) * 1.25);
  const X = (tt) => pl + tt / T * (crW - pl - pr), Y = (mm) => base - (mm - 1) / (M - 1) * (base - top);
  // marcas del eje
  c.font = '600 12px Fredoka, sans-serif'; c.textAlign = 'right'; c.textBaseline = 'middle';
  const step = M <= 2 ? 0.25 : M <= 4 ? 0.5 : M <= 12 ? 2 : M <= 30 ? 5 : 20;
  for (let v = 1; v <= M + 1e-9; v += step) { const y = Y(v); c.fillStyle = NY() ? 'rgba(221,211,188,.7)' : 'rgba(169,189,224,.7)'; c.fillText(`${+v.toFixed(2)}x`, pl - 8, y); c.fillStyle = 'rgba(169,189,224,.12)'; c.fillRect(pl, y, crW - pl - pr, 1); }
  let tipX = X(0), tipY = Y(1), ang = 0;
  if (ph === 'fly' || ph === 'crashed') {
    const pts = []; const N = 70; for (let i = 0; i <= N; i++) { const tt = t * i / N; pts.push([X(tt), Y(Math.min(Math.exp(CRC.k * tt), m))]); }
    const grad = c.createLinearGradient(0, base, 0, top); grad.addColorStop(0, ph === 'crashed' ? 'rgba(230,57,70,0)' : 'rgba(255,201,60,0)'); grad.addColorStop(1, ph === 'crashed' ? 'rgba(230,57,70,.35)' : 'rgba(255,201,60,.32)');
    c.beginPath(); c.moveTo(pts[0][0], base); for (const [x, y] of pts) c.lineTo(x, y); c.lineTo(pts[N][0], base); c.closePath(); c.fillStyle = grad; c.fill();
    c.beginPath(); for (const [x, y] of pts) c.lineTo(x, y);
    c.lineWidth = 7; c.strokeStyle = '#fff'; c.shadowColor = ph === 'crashed' ? 'rgba(230,57,70,.8)' : 'rgba(255,201,60,.8)'; c.shadowBlur = 14; c.stroke(); c.shadowBlur = 0;
    c.setLineDash([10, 10]); c.lineDashOffset = -now / 25; c.strokeStyle = ph === 'crashed' ? '#8E2A33' : NY() ? '#D9A531' : '#E63946'; c.stroke(); c.setLineDash([]);
    [tipX, tipY] = pts[N]; const [ax, ay] = pts[N - 2]; ang = Math.atan2(tipY - ay, tipX - ax);
  }
  // chispas detrás del trineo
  if (ph === 'fly' && !reduce && Math.random() < 0.9) crSparks.push({ x: tipX - 20, y: tipY + 4, vx: -40 - Math.random() * 60, vy: (Math.random() - 0.3) * 40, life: 1, col: ['#FFC93C', '#fff', NY() ? '#D9A531' : '#7FD3FF'][Math.floor(Math.random() * 3)] });
  crSparks = crSparks.filter((p) => (p.life -= dt * 1.6) > 0);
  for (const p of crSparks) { p.x += p.vx * dt; p.y += p.vy * dt; c.globalAlpha = p.life; c.fillStyle = p.col; c.beginPath(); c.arc(p.x, p.y, 2.4 * p.life + 0.6, 0, 7); c.fill(); }
  c.globalAlpha = 1;
  if (ph !== 'crashed') {
    c.save(); c.translate(ph === 'fly' ? tipX : pl + 40, ph === 'fly' ? tipY - 10 : base - 4);
    c.rotate(ph === 'fly' ? Math.max(-0.9, Math.min(0, ang)) : 0);
    const s = Math.max(0.7, Math.min(1.05, crW / 760)); c.scale(s, s);
    if (ph === 'bet') c.translate(0, Math.sin(now / 300) * 1.5);
    if (NY()) rocket(c, now); else sleigh(c);
    c.restore();
  }
  crBooms = crBooms.filter((p) => (p.life -= dt * 0.7) > 0);
  for (const p of crBooms) { p.vy += 260 * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.a += p.va * dt; c.globalAlpha = Math.min(1, p.life * 1.5); c.save(); c.translate(p.x, p.y); c.rotate(p.a); c.fillStyle = p.col; if (p.box) { c.fillRect(-p.s / 2, -p.s / 2, p.s, p.s); c.fillStyle = p.rib; c.fillRect(-1.5, -p.s / 2, 3, p.s); c.fillRect(-p.s / 2, -1.5, p.s, 3); } else { c.beginPath(); c.arc(0, 0, p.s / 2, 0, 7); c.fill(); } c.restore(); }
  c.globalAlpha = 1;
  // nieve
  c.fillStyle = NY() ? 'rgba(255,216,107,.75)' : 'rgba(255,255,255,.85)'; // nieve en Navidad, brillos dorados en Año Nuevo
  for (const f of crFlakes) { f.y += f.v * dt; f.x += Math.sin(now / 900 + f.w) * 8 * dt; if (f.y > crH) { f.y = -4; f.x = Math.random() * crW; } c.beginPath(); c.arc(f.x, f.y, f.r, 0, 7); c.fill(); }
  crHud(ph, m, tipX, tipY);
};
const crBoom = (x, y) => {
  if (NY()) { // explosión de fuegos artificiales
    for (let i = 0; i < (reduce ? 16 : 60); i++) { const a = Math.random() * Math.PI * 2, v = 90 + Math.random() * 200; crBooms.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, a: 0, va: 0, s: 3 + Math.random() * 4, col: NY_PAL[i % NY_PAL.length], box: false, life: 1.3 }); }
    return;
  }
  const cols = [['#E63946', '#FFC93C'], ['#1F9D5A', '#FFD86B'], ['#2F6FD6', '#fff'], ['#FFC93C', '#E63946']];
  for (let i = 0; i < (reduce ? 10 : 34); i++) { const a = Math.random() * Math.PI * 2, v = 80 + Math.random() * 220, box = i % 3 === 0, [col, rib] = cols[i % 4]; crBooms.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 120, a: 0, va: (Math.random() - 0.5) * 10, s: box ? 9 + Math.random() * 7 : 3 + Math.random() * 4, col: box ? col : '#fff', rib, box, life: 1.4 }); }
};
let crLastTip = [0, 0];
const crHud = (ph, m, tx, ty) => {
  crLastTip = [tx, ty];
  const big = $('crBig'), sub = $('crSub'), me = CR && CR.me, r = CR && CR.round;
  if (ph !== crLastPhase || (r && r.id !== crLastId)) crTransition(ph, crLastPhase);
  if (ph === 'bet') {
    const left = Math.max(0, (r.start - crNow()) / 1000);
    big.textContent = `${left.toFixed(1)}s`; big.className = 'crbig num';
    sub.textContent = me ? `Apostaste ${fmt(me.bet)}${me.auto ? ` · cobro automático en ${crX(me.auto)}` : ''}` : 'Despega pronto · ¡haz tu apuesta!';
    $('crBar').hidden = false; $('crBarI').style.transform = `scaleX(${Math.min(1, left / (CRC.betMs / 1000 || 9))})`;
  } else if (ph === 'fly') {
    $('crBar').hidden = true;
    big.textContent = crX(m); big.className = `crbig num${me && me.cm ? ' win' : ''}`;
    sub.textContent = me ? (me.cm ? `Cobraste ${fmt(me.pay)} monedas en ${crX(me.cm)}` : `Ganancia: ${fmt(Math.min(CRC.cap, Math.floor(me.bet * m + 1e-9)))} monedas`) : NY() ? '¡El cohete va volando!' : '¡El trineo va volando!';
  } else if (ph === 'crashed') {
    $('crBar').hidden = true;
    big.textContent = crX(r.crash); big.className = 'crbig num boom';
    sub.textContent = me ? (me.cm ? `¡Bien! Cobraste ${fmt(me.pay)} monedas` : `Se estrelló · perdiste ${fmt(me.bet)}`) : NY() ? '¡El cohete explotó!' : '¡El trineo se estrelló!';
  } else { big.textContent = 'x1.00'; sub.textContent = 'Cargando ronda…'; }
  crButtons(ph, m);
};
const crTransition = (ph, prev) => {
  const r = CR && CR.round, me = CR && CR.me;
  if (ph === 'fly' && prev === 'bet') { tone(330, 0.25, 'triangle', 0.05); tone(495, 0.25, 'triangle', 0.05, 0.12); }
  if (ph === 'crashed' && prev && prev !== 'load' && r.id === crLastId) {
    crBoom(crLastTip[0], crLastTip[1] - 10); tone(120, 0.5, 'sawtooth', 0.08); tone(70, 0.6, 'square', 0.04, 0.05);
    if (me && !me.cm) { $('crRes').style.color = '#FF9AA2'; $('crRes').textContent = `Se estrelló en ${crX(r.crash)} · perdiste ${fmt(me.bet)}`; }
  }
  if (ph === 'bet' && r && r.id !== crLastId) { $('crRes').textContent = ''; crBooms = []; }
  crLastPhase = ph; crLastId = r ? r.id : '';
};
const crButtons = (ph, m) => {
  const b = $('crMain'), mine = CR && CR.me;
  const lock = ph !== 'bet' || !!mine;
  for (const el of [$('crBet'), $('crHalf'), $('crDouble'), $('crAuto'), ...$('crChips').children]) el.disabled = lock;
  const A = crAutoVal();
  for (const c of $('crChips').children) c.setAttribute('aria-pressed', String(Number(c.dataset.a) === A));
  let txt, dis = crBusy, st = '--b:var(--gold);--bd:var(--goldD);--t:#0E1A33';
  if (!me) { txt = 'Entra con Discord para jugar'; dis = false; }
  else if (ph === 'bet') { if (mine) { txt = `Apostado ${fmt(mine.bet)} · espera`; dis = true; } else txt = `Apostar ${fmt(crBetVal())}`; }
  else if (ph === 'fly') { if (mine && !mine.cm) { txt = `Cobrar ${fmt(Math.min(CRC.cap, Math.floor(mine.bet * m + 1e-9)))}`; st = '--b:#3DCB7A;--bd:#1F9D5A;--t:#0E1A33'; } else { txt = mine ? `Cobraste ${fmt(mine.pay)}` : 'Espera la siguiente ronda'; dis = true; } }
  else { txt = 'Siguiente ronda…'; dis = true; }
  if (b.textContent !== txt) b.textContent = txt;
  b.disabled = dis; if (b.style.cssText !== st) b.style.cssText = st;
  const bet = mine ? mine.bet : crBetVal(), auto = mine ? mine.auto : A;
  $('crNowLbl').textContent = mine ? 'Tu apuesta' : 'Vas a apostar';
  $('crNow').textContent = `${fmt(bet)} monedas`;
  $('crNext').textContent = auto ? `Cobro automático en ${crX(auto)} → ${fmt(Math.min(CRC.cap, Math.floor(bet * auto + 1e-9)))}` : `Gana hasta ${fmt(CRC.cap)} monedas por ronda`;
};
let crPlHTML = '', crHH = '';
const crRenderLists = () => {
  if (!CR) return;
  const hh = crHistHTML(CR.hist || []); if (hh !== crHH) { crHH = hh; $('crHist').innerHTML = hh; }
  $('crCnt').textContent = fmt(CR.count || 0);
  const crashed = CR.round.phase === 'crashed';
  const html = CR.players.length ? CR.players.map((p) => `<div class="p${p.me ? ' me' : ''}">${p.avatar ? `<img class="av" src="${esc(p.avatar)}" alt="" loading="lazy">` : `<span class="av" style="background:${['#E63946', '#1F9D5A', '#2F6FD6', '#C9951A'][[...p.name].reduce((n, ch) => n + ch.charCodeAt(0), 0) % 4]}">${esc([...p.name][0] || '?').toUpperCase()}</span>`}<b>${esc(p.name)}</b><span>${fmt(p.bet)}</span><span class="st ${p.cm ? 'g' : crashed ? 'r' : ''}">${p.cm ? `${crX(p.cm)} · +${fmt(p.pay)}` : crashed ? 'perdió' : '…'}</span></div>`).join('') : '<p class="empty">Nadie ha apostado todavía. ¡Sé el primero!</p>';
  if (html !== crPlHTML) { crPlHTML = html; $('crPl').innerHTML = html; } // no se redibuja si nada cambió (así las fotos no parpadean)
};
let crProved = '';
const crApply = (j, seq) => {
  if (seq != null && seq < crSeq) return;
  if (j.config) CRC = { ...CRC, ...j.config };
  if (j.round) { CR = { round: j.round, hist: j.hist || [], players: j.players || [], count: j.count || 0, me: j.me || null }; }
  if (CR && j.round) {
    const r = CR.round; if (r.phase === 'bet' && r.hash) crSeals[r.id] = r.hash;
    if (r.proof && crProved !== r.id) { crProved = r.id; fairDone(r.proof, crSeals[r.id], !!CR.me); }
  }
  const me = CR && CR.me;
  if (me && me.cm && crCashedSeen !== CR.round.id) {
    crCashedSeen = CR.round.id;
    $('crRes').style.color = '#3DCB7A'; $('crRes').textContent = `¡Cobraste ${fmt(me.pay)} monedas en ${crX(me.cm)}!`;
    [784, 988, 1319].forEach((f, i) => tone(f, 0.35, 'triangle', 0.08, i * 0.08)); burst($('cr').querySelector('.crsky'), ['#3DCB7A', '#FFC93C', '#fff', '#E63946'], 70);
    if (!j.user) { const before = S.coins; S.coins += me.pay; renderAll(); countUp($('coins'), before, S.coins); }
  }
  if (j.user) { const before = S.coins; applyState(j); renderAll(); if (S.coins !== before) countUp($('coins'), before, S.coins); }
  crRenderLists();
};
const crPoll = async () => {
  clearTimeout(crTimer);
  if (!crRun) return;
  if (!document.hidden) { const seq = ++crSeq; const { ok, j } = await api('/api/crash'); if (ok && crRun) crApply(j, seq); }
  if (!crRun) return;
  const ph = crPhase();
  const next = ph === 'fly' ? 800 : ph === 'crashed' && CR ? Math.max(300, Math.min(2500, CR.round.next - crNow() + 150)) : 1500;
  crTimer = setTimeout(crPoll, next);
};
const crStart = () => { if (crRun) return; crRun = true; crSize(); crPrevT = 0; crRaf = requestAnimationFrame(crDraw); crPoll(); };
const crStop = () => { crRun = false; clearTimeout(crTimer); cancelAnimationFrame(crRaf); };
const crSend = async (body) => {
  if (crBusy) return null;
  crBusy = true; const seq = ++crSeq;
  if (body.action === 'bet' && FAIR) body = { ...body, cs: betCs() };
  const r = await api('/api/crash', body);
  crBusy = false;
  if (!r.ok) { $('crRes').style.color = '#FF9AA2'; $('crRes').textContent = r.j.error || 'Algo falló, intenta de nuevo'; if (r.j.round) crApply(r.j, seq); return null; }
  crApply(r.j, seq); return r.j;
};
$('crMain').addEventListener('click', async () => {
  if (!me) { location.href = '/api/auth/login'; return; }
  const ph = crPhase();
  if (ph === 'bet' && !CR.me) {
    $('crBet').value = crBetVal();
    const a = crAutoVal();
    if (a && (a < 1.01 || a > CRC.maxMult)) { $('crRes').style.color = '#FF9AA2'; $('crRes').textContent = `El cobro automático va de x1.01 a x${CRC.maxMult}`; return; }
    if (S.coins < crBetVal()) { $('crRes').style.color = '#FF9AA2'; $('crRes').textContent = 'No tienes suficientes monedas'; return; }
    $('crRes').textContent = '';
    if (await crSend({ action: 'bet', bet: crBetVal(), auto: a, round: CR.round.id })) tone(523, 0.15, 'triangle', 0.06);
  } else if (ph === 'fly' && CR.me && !CR.me.cm) await crSend({ action: 'cashout', round: CR.round.id });
});
$('crHalf').addEventListener('click', () => { $('crBet').value = Math.max(CRC.min, Math.floor(crBetVal() / 2)); });
$('crDouble').addEventListener('click', () => { $('crBet').value = Math.min(CRC.max, crBetVal() * 2, Math.max(CRC.min, S.coins)); });
$('crBet').addEventListener('change', () => { $('crBet').value = crBetVal(); });
$('crAuto').addEventListener('change', () => { const a = crAutoVal(); $('crAuto').value = a ? Math.min(CRC.maxMult, Math.max(1.01, a)).toFixed(2) : ''; });
$('crChips').addEventListener('click', (e) => { const b = e.target.closest('[data-a]'); if (!b) return; $('crAuto').value = Number(b.dataset.a) ? Number(b.dataset.a).toFixed(2) : ''; });
// si la foto de Discord no carga, se muestra la inicial del nombre
$('crPl').addEventListener('error', (e) => { const im = e.target; if (im.tagName !== 'IMG') return; const sp = document.createElement('span'); sp.className = 'av'; sp.style.background = '#2F6FD6'; sp.textContent = (im.parentElement.querySelector('b')?.textContent || '?')[0].toUpperCase(); im.replaceWith(sp); }, true);
addEventListener('resize', () => { if (crRun) crSize(); });
document.addEventListener('visibilitychange', () => { if (!document.hidden && crRun) crPoll(); });

/* ---------- Plinko: la bola (uva en Año Nuevo, bola de nieve en Navidad) rebota por 12 filas y cae en un multiplicador.
   El camino llega ya sorteado del servidor; aquí solo se dibuja. Las monedas del premio se muestran cuando la bola cae. ---------- */
let PLC = { min: 10, max: 500, cap: 5000, rows: 12, mults: { bajo: [10, 3, 1.8, 1.4, 1.2, 0.6, 0.5, 0.6, 1.2, 1.4, 1.8, 3, 10], medio: [30, 8, 3, 1.7, 1.1, 0.5, 0.3, 0.5, 1.1, 1.7, 3, 8, 30], alto: [50, 20, 5, 2.2, 0.7, 0.3, 0.2, 0.3, 0.7, 2.2, 5, 20, 50] } };
let plRun = false, plRaf = 0, plBusy = false, plRisk = 'medio', plBalls = [], plHits = [], plBinHit = [], plLast = [], plBg = null, plBgS = '', plPrev = 0, plLoaded = false;
const plCv = $('plCv'), plG = plCv.getContext('2d');
let plW = 0, plH = 0, plD = 1;
const plBetVal = () => Math.max(PLC.min, Math.min(PLC.max, Math.floor(Number($('plBet').value) || PLC.min)));
// Lo que de verdad paga cada casilla con esta apuesta (con el tope de 5,000 ya aplicado)
const plPay = (m) => Math.min(PLC.cap, Math.floor(plBetVal() * Math.round(m * 10) / 10));
const plMult = (m) => Math.min(m, PLC.cap / plBetVal());
const plTxt = (m) => String(+(m >= 10 ? m.toFixed(1) : m.toFixed(2)));
const plSize = () => { const r = plCv.getBoundingClientRect(); if (!r.width) return; plD = Math.min(2, devicePixelRatio || 1); plW = r.width; plH = r.height; plCv.width = Math.round(plW * plD); plCv.height = Math.round(plH * plD); plBg = null; };
const plGeo = () => { const s = plW / 14.4, top = plH * 0.13, bin = Math.max(24, plH * 0.075), bot = plH - bin - 16; return { s, top, bin, dy: (bot - top) / 12, cx: plW / 2, binY: plH - bin - 8 }; };
const plDrawBg = () => {
  const L = document.createElement('canvas'); L.width = plCv.width; L.height = plCv.height;
  const c = L.getContext('2d'); c.scale(plD, plD);
  const ny = NY(), g = plGeo(), sky = c.createLinearGradient(0, 0, 0, plH);
  if (ny) { sky.addColorStop(0, '#1E190F'); sky.addColorStop(0.5, '#0E0C08'); sky.addColorStop(1, '#17130B'); } else { sky.addColorStop(0, '#17306A'); sky.addColorStop(0.6, '#0B1736'); sky.addColorStop(1, '#13244A'); }
  c.fillStyle = sky; c.fillRect(0, 0, plW, plH);
  const h = c.createRadialGradient(g.cx, 0, 10, g.cx, 0, plH * 0.7); h.addColorStop(0, ny ? 'rgba(255,220,130,.28)' : 'rgba(180,210,255,.25)'); h.addColorStop(1, 'rgba(255,220,130,0)'); c.fillStyle = h; c.fillRect(0, 0, plW, plH);
  let seed = 11; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  // a los lados del triángulo: fuegos artificiales (Año Nuevo) o pinos con nieve (Navidad)
  if (ny) {
    for (const [fx, fy, r, c1, c2] of [[0.13, 0.2, 0.1, '#F2C14E', '#FBF7EC'], [0.87, 0.17, 0.115, '#FBF7EC', '#F2C14E'], [0.24, 0.09, 0.05, '#D9A531', '#FFDC82'], [0.75, 0.4, 0, '#fff', '#fff'], [0.06, 0.46, 0.05, '#FFDC82', '#D9A531'], [0.95, 0.47, 0.045, '#D9A531', '#FBF7EC']]) {
      const R = r * plW; c.lineWidth = Math.max(1, R * 0.045); c.lineCap = 'round'; c.globalAlpha = 0.55;
      for (let i = 0; R && i < 16; i++) { const a = i / 16 * Math.PI * 2, q = i % 2 ? R * 0.7 : R; c.strokeStyle = c.fillStyle = i % 2 ? c2 : c1; c.beginPath(); c.moveTo(fx * plW + Math.cos(a) * q * 0.4, fy * plH + Math.sin(a) * q * 0.4); c.lineTo(fx * plW + Math.cos(a) * q * 0.85, fy * plH + Math.sin(a) * q * 0.85); c.stroke(); c.beginPath(); c.arc(fx * plW + Math.cos(a) * q, fy * plH + Math.sin(a) * q, R * 0.05, 0, 7); c.fill(); }
    }
  } else {
    for (const [tx, ty, sz] of [[0.1, 0.5, 0.17], [0.2, 0.32, 0.1], [0.9, 0.5, 0.17], [0.8, 0.32, 0.1]]) { const x = tx * plW, y = ty * plH, z = sz * plW; for (let i = 0; i < 3; i++) { c.fillStyle = '#146B3D'; c.beginPath(); c.moveTo(x, y - z * (1.25 - i * 0.32)); c.lineTo(x - z * (0.34 + i * 0.1), y - z * (0.55 - i * 0.28)); c.lineTo(x + z * (0.34 + i * 0.1), y - z * (0.55 - i * 0.28)); c.fill(); } c.fillStyle = '#EAF4FF'; c.beginPath(); c.moveTo(x, y - z * 1.25); c.lineTo(x - z * 0.12, y - z * 1.06); c.lineTo(x + z * 0.12, y - z * 1.06); c.fill(); }
  }
  c.globalAlpha = 1; c.fillStyle = ny ? '#FFDC82' : '#fff';
  for (let i = 0; i < 60; i++) { c.globalAlpha = 0.15 + rnd() * 0.45; c.beginPath(); c.arc(rnd() * plW, rnd() * plH, 0.4 + rnd() * 1.2, 0, 7); c.fill(); }
  c.globalAlpha = 1;
  // regalo de arriba, de donde sale la bola
  const b = Math.min(g.s * 1.5, g.top * 0.75), y = 4; c.fillStyle = '#F2C14E'; c.beginPath(); c.roundRect(g.cx - b * 0.8, y + b * 0.28, b * 1.6, b * 0.5, b * 0.1); c.fill();
  c.fillStyle = '#A67A1E'; c.beginPath(); c.roundRect(g.cx - b * 0.92, y + b * 0.66, b * 1.84, b * 0.2, b * 0.08); c.fill();
  c.fillStyle = ny ? '#FBF7EC' : '#E63946'; c.fillRect(g.cx - b * 0.12, y + b * 0.28, b * 0.24, b * 0.58);
  c.beginPath(); c.ellipse(g.cx - b * 0.26, y + b * 0.16, b * 0.26, b * 0.14, 0.4, 0, 7); c.ellipse(g.cx + b * 0.26, y + b * 0.16, b * 0.26, b * 0.14, -0.4, 0, 7); c.fill();
  plBg = L; plBgS = SEASON;
};
const plBallDraw = (c, x, y, r, a) => {
  c.save(); c.translate(x, y);
  if (NY()) { // uva dorada con su hojita
    const gr = c.createRadialGradient(-r * 0.35, -r * 0.4, r * 0.1, 0, 0, r); gr.addColorStop(0, '#FFF6D8'); gr.addColorStop(0.45, '#F2C14E'); gr.addColorStop(1, '#B07C17');
    c.shadowColor = 'rgba(255,214,110,.9)'; c.shadowBlur = r * 1.3; c.fillStyle = gr; c.beginPath(); c.arc(0, 0, r, 0, 7); c.fill(); c.shadowBlur = 0;
    c.rotate(a); c.fillStyle = '#5FB878'; c.beginPath(); c.ellipse(r * 0.35, -r * 1.02, r * 0.45, r * 0.22, -0.5, 0, 7); c.fill();
  } else { const gr = c.createRadialGradient(-r * 0.35, -r * 0.4, r * 0.1, 0, 0, r); gr.addColorStop(0, '#fff'); gr.addColorStop(1, '#B9D3F5'); c.shadowColor = 'rgba(255,255,255,.8)'; c.shadowBlur = r; c.fillStyle = gr; c.beginPath(); c.arc(0, 0, r, 0, 7); c.fill(); }
  c.restore();
};
const plMix = (a, b, t) => `rgb(${a.map((v, i) => Math.round(v + (b[i] - v) * t)).join(',')})`;
const plDraw = (ts) => {
  if (!plRun) return;
  plRaf = requestAnimationFrame(plDraw);
  const dt = Math.min(50, ts - (plPrev || ts)); plPrev = ts;
  if (!plW) plSize(); if (!plW) return;
  if (!plBg || plBgS !== SEASON) plDrawBg();
  const c = plG, g = plGeo(), ny = NY(); c.setTransform(1, 0, 0, 1, 0, 0); c.drawImage(plBg, 0, 0); c.setTransform(plD, 0, 0, plD, 0, 0);
  // clavijas (brillan cuando la bola las toca)
  const pr = Math.max(2.2, g.s * 0.1), xm = ['#E63946', '#FFC93C', '#3DCB7A', '#7FD3FF'];
  for (let r = 0; r < 12; r++) for (let j = 0; j < r + 3; j++) {
    const x = g.cx + (j - (r + 2) / 2) * g.s, y = g.top + r * g.dy, k = r * 20 + j, h = plHits[k] || 0;
    if (h > 0) { plHits[k] = h - dt / 350; c.globalAlpha = h * 0.6; c.fillStyle = '#FFDC82'; c.beginPath(); c.arc(x, y, pr * (1.6 + (1 - h) * 2.4), 0, 7); c.fill(); c.globalAlpha = 1; }
    c.fillStyle = h > 0 ? '#fff' : ny ? ((r + j) % 3 ? '#F4E3B2' : '#F2C14E') : xm[(r + j) % 4]; c.beginPath(); c.arc(x, y, pr, 0, 7); c.fill();
  }
  // casillas: doradas en las orillas, oscuras en el centro
  const ms = PLC.mults[plRisk], fs = Math.max(9, Math.min(17, g.s * 0.36)); c.textAlign = 'center'; c.textBaseline = 'middle';
  for (let i = 0; i < 13; i++) {
    const t = Math.abs(i - 6) / 6, h = Math.max(0, plBinHit[i] || 0); if (h) plBinHit[i] = h - dt / 500;
    const x = g.cx + (i - 6) * g.s, w = g.s * 0.92, y = g.binY + Math.sin(h * Math.PI) * 6;
    c.fillStyle = ny ? plMix([58, 50, 34], [242, 193, 78], t) : plMix([36, 66, 128], [230, 57, 70], t); if (h) { c.shadowColor = '#FFDC82'; c.shadowBlur = 22 * h; }
    c.beginPath(); c.roundRect(x - w / 2, y, w, g.bin, Math.min(9, g.s * 0.2)); c.fill(); c.shadowBlur = 0;
    if (h) { c.globalAlpha = h * 0.55; c.fillStyle = '#fff'; c.fill(); c.globalAlpha = 1; }
    const tx = (plW > 520 ? 'x' : '') + plTxt(plMult(ms[i])); let f = fs; c.fillStyle = ny && t > 0.45 ? '#17130A' : '#FBF7EC'; c.font = `700 ${f}px Fredoka, sans-serif`;
    const tw = c.measureText(tx).width; if (tw > w - 3) c.font = `700 ${f * (w - 3) / tw}px Fredoka, sans-serif`; c.fillText(tx, x, y + g.bin / 2 + 1);
  }
  // bolas
  const STEP = reduce ? 45 : 165, R = Math.max(5, g.s * 0.27);
  for (const b of plBalls) {
    b.t += dt; const st = Math.min(12, Math.floor(b.t / STEP)), f = Math.min(1, b.t / STEP - st), off = (n) => { let k = 0; for (let i = 0; i < n; i++) k += b.path[i]; return (k - n / 2) * g.s; };
    if (st > b.st) { // tocó la clavija de la fila st-1
      const r = st - 1, k = b.path.slice(0, r).reduce((a, x) => a + x, 0); plHits[r * 20 + k + 1] = 1; b.st = st;
      tone(520 + r * 45, 0.05, 'triangle', 0.018);
    }
    // st = 0: cae del regalo a la primera clavija; después rebota de fila en fila; el último tramo termina en la casilla
    const rest = pr + R * 0.8, yOf = (n) => (n >= 12 ? g.binY + g.bin * 0.2 : g.top + n * g.dy - rest);
    let x, y;
    if (st === 0) { const y0 = g.top * 0.5; x = g.cx; y = y0 + (yOf(0) - y0) * f * f; } else { const n = st - 1, x0 = off(n), x1 = off(st); x = g.cx + x0 + (x1 - x0) * f; y = yOf(n) + (yOf(n + 1) - yOf(n)) * (1.9 * f * f - 0.9 * f); }
    if (b.t >= STEP * 13) { b.done = true; continue; }
    plBallDraw(c, x, y, R, b.t / 260);
  }
  for (const b of plBalls.filter((q) => q.done)) plLand(b, true);
};
// Resultado grande sobre el tablero: lo que recibiste y el multiplicador. Verde si ganaste, gris si salió igual, rojo si recibiste menos de lo apostado
let plPopT = 0;
const plPop = (b) => {
  const el = $('plPop'), win = b.pay > b.bet;
  el.style.setProperty('--c', win ? '#3DCB7A' : b.pay === b.bet ? '#D9D2C0' : '#FF8A93');
  el.querySelector('b').textContent = fmt(b.pay); el.querySelector('span').textContent = `moneda${b.pay === 1 ? '' : 's'} · x${plTxt(b.pay / b.bet)}`;
  el.hidden = true; void el.offsetWidth; el.hidden = false; // reinicia la animación si cae otra bola
  clearTimeout(plPopT); plPopT = setTimeout(() => { el.hidden = true; }, 1700);
};
const plLand = (b, show) => {
  if (show) plPop(b);
  fairDone(b.proof, b.seen);
  plBalls = plBalls.filter((q) => q !== b);
  const before = S.coins; S.coins += b.pay; renderAll(); if (b.pay) countUp($('coins'), before, S.coins);
  plBinHit[b.bin] = 1; const win = b.pay > b.bet, even = b.pay === b.bet, x = b.pay / b.bet;
  plLast.unshift({ x, win, big: x >= 5 }); plLast.length = Math.min(plLast.length, 14);
  $('plHist').innerHTML = plLast.map((h) => `<span class="${h.big ? 'y' : h.win ? 'g' : h.x < 1 ? 'r' : ''}">x${plTxt(h.x)}</span>`).join('');
  $('plRes').style.color = win ? '#3DCB7A' : even ? 'var(--ink)' : '#FF9AA2';
  $('plRes').textContent = `x${plTxt(x)} · ${win ? `¡Ganaste ${fmt(b.pay)} monedas!` : `Te regresa ${fmt(b.pay)} de ${fmt(b.bet)}`}`;
  if (show && win) { [659, 880].forEach((f, i) => tone(f, 0.2, 'triangle', 0.06, i * 0.07)); if (x >= 5) burst($('pl').querySelector('.plbd'), NY() ? NY_PAL : ['#3DCB7A', '#FFC93C', '#fff', '#E63946'], x >= 15 ? 140 : 70); } else if (show) tone(200, 0.12, 'sine', 0.04);
  plUI();
};
// Al salir de la pestaña o cerrar, las bolas que van en el aire terminan de una vez para que el saldo quede bien
const plFlush = () => { for (const b of [...plBalls]) plLand(b, false); };
const plUI = () => {
  const air = plBalls.length > 0 || plBusy, ms = PLC.mults[plRisk], bet = plBetVal();
  for (const el of [$('plBet'), $('plHalf'), $('plDouble'), ...$('plRisk').children]) el.disabled = air;
  for (const b of $('plRisk').children) b.setAttribute('aria-pressed', String(b.dataset.r === plRisk));
  $('plTop').textContent = `${fmt(plPay(ms[0]))} monedas`;
  // probabilidad real del premio máximo (con apuestas altas varias casillas llegan al tope)
  const ways = [1, 12, 66, 220, 495, 792, 924, 792, 495, 220, 66, 12, 1].reduce((t, w, i) => t + (plPay(ms[i]) === plPay(ms[0]) ? w : 0), 0);
  $('plOdds').textContent = `Sale 1 de cada ${fmt(Math.round(4096 / ways))} bolas`;
  const m = $('plMain'); m.textContent = me ? `Soltar ${fmt(bet)}` : 'Entra con Discord para jugar'; m.disabled = !!me && (plBusy || plBalls.length >= 5);
};
const plStart = () => {
  if (plRun) return; plRun = true; plSize(); plPrev = 0; plUI(); plRaf = requestAnimationFrame(plDraw);
  if (!plLoaded) api('/api/mines?g=plinko').then(({ ok, j }) => { if (ok && j.config && j.config.mults) { PLC = { ...PLC, ...j.config }; plLoaded = true; plUI(); } });
};
const plStop = () => { if (!plRun) return; plRun = false; cancelAnimationFrame(plRaf); $('plPop').hidden = true; plFlush(); };
$('plMain').addEventListener('click', async () => {
  if (!me) { location.href = '/api/auth/login'; return; }
  if (plBusy || plBalls.length >= 5) return;
  const bet = plBetVal(), err = (t) => { $('plRes').style.color = '#FF9AA2'; $('plRes').textContent = t; }; $('plBet').value = bet;
  if (S.coins < bet) { err('No tienes suficientes monedas'); return; }
  plBusy = true; plUI();
  const { ok, j, seen } = await fairPost('p', '/api/mines?g=plinko', { bet, risk: plRisk });
  plBusy = false;
  if (!ok) { err(j.error || 'Algo falló, intenta de nuevo'); plUI(); return; }
  const b = { path: j.path, bin: j.bin, pay: j.pay, bet, t: 0, st: 0, proof: j.proof, seen }; plBalls.push(b);
  // saldo real del servidor menos los premios de las bolas que todavía no caen
  S.coins = j.coins - plBalls.reduce((a, q) => a + q.pay, 0); renderAll(); plUI();
  if (!plRun) plFlush();
});
$('plRisk').addEventListener('click', (e) => { const b = e.target.closest('[data-r]'); if (b) { plRisk = b.dataset.r; plUI(); } });
$('plHalf').addEventListener('click', () => { $('plBet').value = Math.max(PLC.min, Math.floor(plBetVal() / 2)); plUI(); });
$('plDouble').addEventListener('click', () => { $('plBet').value = Math.min(PLC.max, plBetVal() * 2, Math.max(PLC.min, S.coins)); plUI(); });
$('plBet').addEventListener('input', plUI);
$('plBet').addEventListener('change', () => { $('plBet').value = plBetVal(); plUI(); });
addEventListener('resize', () => { if (plRun) plSize(); });
document.addEventListener('visibilitychange', () => { plPrev = 0; });

/* ---------- Chat (burbuja flotante). Revisa mensajes nuevos cada 2.5 s solo mientras está abierto;
   cerrado, el aviso de no leídos llega con la consulta normal de monedas. ---------- */
let chOpen = false, chLast = 0, chTimer = 0, chBusy = false, chSeen = 0, chLoaded = false;
try { chSeen = Number(localStorage.getItem('rbxBoxes.chatSeen')) || 0; } catch (e) {}
const chSaveSeen = (n) => { chSeen = Math.max(chSeen, n); try { localStorage.setItem('rbxBoxes.chatSeen', String(chSeen)); } catch (e) {} };
const chBadge = (latest) => { const n = Math.max(0, latest - chSeen); $('chatDot').hidden = chOpen || n <= 0; $('chatDot').textContent = n > 9 ? '9+' : String(n); };
// Día y hora del mensaje: "Hoy, 5:47 p.m.", "Ayer, 5:47 p.m." o "23 dic, 5:47 p.m." (con el año solo si no es de este año)
const chTime = (t) => {
  const d = new Date(t), n = nowSrv(), day = (x) => Date.UTC(x.getFullYear(), x.getMonth(), x.getDate()) / 864e5, ago = day(n) - day(d);
  const o = { day: 'numeric', month: 'short' }; if (d.getFullYear() !== n.getFullYear()) o.year = 'numeric';
  const label = ago === 0 ? 'Hoy' : ago === 1 ? 'Ayer' : d.toLocaleDateString('es-MX', o).replace('.', '');
  return `${label}, ${d.toLocaleTimeString('es-MX', { hour: 'numeric', minute: '2-digit' })}`;
};
// Con el chat abierto a medianoche, "Hoy" pasa a "Ayer" solo
setInterval(() => { for (const el of document.querySelectorAll('#chatList time[data-at]')) { const x = chTime(+el.dataset.at); if (el.textContent !== x) el.textContent = x; } }, 60000);
const chColor = (name) => ['#E63946', '#1F9D5A', '#2F6FD6', '#C9951A'][[...name].reduce((n, ch) => n + ch.charCodeAt(0), 0) % 4];
const chMsg = (m) => {
  if (m.sys) return `<div class="cm sys"><p>${esc(m.text)}</p></div>`;
  const nm = m.name || 'Jugador', mine = me && me.name === nm && me.avatar === (m.avatar || '');
  const av = m.avatar ? `<img class="av" src="${esc(m.avatar)}" alt="" loading="lazy">` : `<span class="av" style="background:${chColor(nm)}">${esc(([...nm][0] || '?').toUpperCase())}</span>`;
  const who = m.p ? `<button class="cav" data-p="${esc(m.p)}" aria-label="Ver estadísticas de ${esc(nm)}">${av}</button>` : av;
  return `<div class="cm${mine ? ' mine' : ''}">${who}<div class="bb"><b${m.p ? ` class="cname" data-p="${esc(m.p)}"` : ''}>${esc(nm)}</b><time data-at="${+m.at || 0}">${chTime(m.at)}</time><p>${esc(m.text)}</p></div></div>`;
};
const chAdd = (list) => {
  const box = $('chatList'), atBottom = box.scrollHeight - box.scrollTop - box.clientHeight < 60;
  const fresh = (list || []).filter((m) => m.id > chLast);
  if (!chLoaded && !fresh.length) box.innerHTML = '<div class="cm sys" id="chWelcome"><p>¡Bienvenido! Sé el primero en escribir ' + (NY() ? '🎆' : '🎄') + '</p></div>';
  if (fresh.length) { if (!chLoaded) box.innerHTML = ''; $('chWelcome')?.remove(); box.insertAdjacentHTML('beforeend', fresh.map(chMsg).join('')); chLast = fresh[fresh.length - 1].id; }
  chLoaded = true;
  while (box.children.length > 120) box.firstElementChild.remove();
  if (atBottom || fresh.some((m) => !m.sys && me && m.name === me.name)) box.scrollTop = box.scrollHeight;
  if (chOpen) chSaveSeen(chLast);
};
const chPoll = async () => {
  clearTimeout(chTimer);
  if (!chOpen) return;
  if (!document.hidden) { const { ok, j } = await api(`/api/chat?after=${chLast}`); if (ok && chOpen) chAdd(j.messages); }
  if (chOpen) chTimer = setTimeout(chPoll, 2500);
};
const chUI = () => { $('chatForm').hidden = !me; $('chatLogin').hidden = !!me; };
const chSet = (open) => {
  chOpen = open; $('chat').hidden = !open; $('chatBtn').setAttribute('aria-expanded', String(open)); $('chatBtn').setAttribute('aria-label', open ? 'Cerrar chat' : 'Abrir chat');
  if (open) { chUI(); chBadge(chSeen); chPoll().then(() => { $('chatList').scrollTop = $('chatList').scrollHeight; }); if (me && matchMedia('(pointer:fine)').matches) $('chatIn').focus(); }
  else clearTimeout(chTimer);
};
$('chatBtn').addEventListener('click', () => chSet(!chOpen));
$('chatX').addEventListener('click', () => { chSet(false); $('chatBtn').focus(); });
document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && chOpen && $('chat').contains(document.activeElement)) { chSet(false); $('chatBtn').focus(); } });
$('chatList').addEventListener('error', (e) => { const im = e.target; if (im.tagName !== 'IMG') return; const sp = document.createElement('span'); sp.className = 'av'; const nm = im.closest('.cm')?.querySelector('.bb b')?.textContent || '?'; sp.style.background = chColor(nm); sp.textContent = nm[0].toUpperCase(); im.replaceWith(sp); }, true);
const openProfile = async (pid) => {
  $('pfName').textContent = 'Cargando…'; $('pfAv').innerHTML = ''; $('pfStats').innerHTML = '';
  $('pfModal').hidden = false; $('pfModal').querySelector('[data-close]').focus();
  const { ok, j } = await api(`/api/chat?p=${encodeURIComponent(pid)}`);
  if (!ok) { $('pfName').textContent = j.error || 'No se pudieron cargar sus estadísticas'; return; }
  const p = j.profile;
  $('pfName').textContent = p.name;
  $('pfAv').innerHTML = p.avatar ? `<img src="${esc(p.avatar.replace('size=64', 'size=128'))}" alt="">` : `<span style="background:${chColor(p.name)}">${esc(([...p.name][0] || '?').toUpperCase())}</span>`;
  $('pfStats').innerHTML = [['Regalos abiertos', fmt(p.opened)], ['Rbx ganados', fmt(p.won)], ['Mejor premio', p.best ? `${fmt(p.best)} Rbx` : '—'], ['Rbx retirados', fmt(p.withdrawn)], ['Rondas de Crash', fmt(p.crash)], ['Partidas de Mines', fmt(p.mines)], ['Bolas de Plinko', fmt(p.plinko || 0)], ['Invites válidas', fmt(p.invites)]]
    .map(([l, v]) => `<div class="stat"><small>${l}</small><span class="num">${v}</span></div>`).join('');
};
$('chatList').addEventListener('click', (e) => { const b = e.target.closest('[data-p]'); if (b) openProfile(b.dataset.p); });
$('pfModal').addEventListener('click', (e) => { if (e.target === $('pfModal') || e.target.closest('[data-close]')) $('pfModal').hidden = true; });
document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !$('pfModal').hidden) { $('pfModal').hidden = true; e.stopPropagation(); } }, true);
$('chatIn').addEventListener('input', () => { $('chatErr').textContent = ''; });
$('chatForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const text = $('chatIn').value.trim();
  if (!text || chBusy) return;
  chBusy = true; $('chatSend').disabled = true;
  const { ok, j } = await api('/api/chat', { text, after: chLast });
  chBusy = false; $('chatSend').disabled = false;
  if (!ok) { $('chatErr').textContent = j.error || 'No se pudo mandar el mensaje'; return; }
  $('chatIn').value = ''; $('chatErr').textContent = ''; chAdd(j.messages); $('chatList').scrollTop = $('chatList').scrollHeight; $('chatIn').focus();
});

/* ---------- Juego comprobable: guarda el sello ANTES de jugar y, al terminar, recalcula la partida en este dispositivo (fair.js) ---------- */
let FAIR = null, fairP = null, fGame = 'c', mSeal = '';
const crSeals = {}, FNAME = { c: 'Crash', m: 'Mines', p: 'Plinko', g: 'Regalo' };
const rndKey = () => [...crypto.getRandomValues(new Uint8Array(8))].map((x) => x.toString(16).padStart(2, '0')).join('');
const fairReady = () => {
  if (!me || FAIR) return Promise.resolve();
  fairP = fairP || (async () => {
    let { ok, j } = await api('/api/mines?g=fair');
    if (ok && j.fair && !j.fair.cs) ({ ok, j } = await api('/api/mines?g=fair', { cs: rndKey() })); // la clave del jugador se crea aquí, ya con los sellos publicados
    if (ok && j.fair) FAIR = j.fair;
    fairP = null; if (!$('fairModal').hidden) fRender();
  })();
  return fairP;
};
/** Clave para una partida: la del jugador más 12 caracteres nuevos al azar, creados cuando el sello ya está a la vista. */
const betCs = () => `${FAIR.cs}-${rndKey().slice(0, 12)}`;
/** Manda una jugada junto con el sello que se vio. Si el sello cambió (otra pestaña), pide el nuevo y lo intenta una vez más. */
const fairPost = async (g, path, body) => {
  await fairReady();
  const go = async () => { const seen = FAIR ? FAIR[g].hash : ''; return { ...(await api(path, seen ? { ...body, hash: seen, cs: betCs() } : body)), seen }; };
  let r = await go();
  if (r.status === 409 && r.j.fair) { FAIR = r.j.fair; r = await go(); }
  if (r.ok && r.j.next && FAIR) FAIR[g] = r.j.next;
  return r;
};
const fairList = () => { try { return (JSON.parse(localStorage.getItem('rbxBoxes.fair')) || []).filter((p) => Fair.valid(p)); } catch (e) { return []; } };
const fairSum = (p) => (p.g === 'c' ? `x${p.r.toFixed(2)}` : p.g === 'm' ? `${p.m} mina${p.m === 1 ? '' : 's'}` : `${fmt(p.w)} ${p.g === 'g' ? 'Rbx' : 'monedas'}`);
/** Al terminar una partida: la recalcula, actualiza el escudito y la guarda en este dispositivo. */
const fairDone = async (proof, seen, save = true) => {
  if (!proof || !window.Fair) return null;
  const p = seen ? { ...proof, v: seen } : proof; let k;
  try { k = await Fair.check(p); } catch (e) { return null; } // navegador sin WebCrypto
  for (const b of document.querySelectorAll(`.fairb[data-fair="${p.g}"]`)) { b.className = `fairb ${k.ok ? 'ok' : 'bad'}`; b.querySelector('span').textContent = k.ok ? 'Comprobado' : 'No coincide'; }
  if (save) { const l = fairList(); if (!l.some((x) => x.h === p.h)) { l.unshift({ ...p, ok: k.ok }); try { localStorage.setItem('rbxBoxes.fair', JSON.stringify(l.slice(0, 40))); } catch (e) { /* sin espacio */ } } }
  if (!$('fairModal').hidden) fRender();
  return { ...k, p };
};
const fairReset = (g) => { for (const b of document.querySelectorAll(`.fairb[data-fair="${g}"]`)) { b.className = 'fairb'; b.querySelector('span').textContent = 'Juego comprobable'; } };
const fRender = () => {
  for (const b of $('fGames').children) b.setAttribute('aria-pressed', String(b.dataset.g === fGame));
  const mines = fGame === 'm' && MG && MG.status === 'on' && MG.hash, cr = fGame === 'c';
  $('fSealLbl').textContent = cr ? 'Sello de esta ronda' : mines ? 'Sello de tu partida en curso' : 'Sello de tu siguiente partida';
  $('fSeal').textContent = cr ? (CR && CR.round.hash ? CR.round.hash : 'Abre Crash para ver el sello de la ronda') : mines ? MG.hash : FAIR ? FAIR[fGame].hash : me ? '…' : 'Entra con Discord para ver tu sello';
  $('fForm').hidden = !me; if (FAIR && document.activeElement !== $('fCs')) $('fCs').value = FAIR.cs;
  const l = fairList().filter((p) => p.g === fGame).slice(0, 8);
  $('fList').innerHTML = l.length ? l.map((p) => { const { ok, ...q } = p; return `<li><a href="/verificar#${Fair.pack(q)}" target="_blank" rel="noopener"><i class="${ok ? '' : 'bad'}" aria-label="${ok ? 'Coincide' : 'No coincide'}">${ok ? '✓' : '✕'}</i><span>${FNAME[p.g]} ${fmt(p.n)}</span><b>${esc(fairSum(p))}</b></a></li>`; }).join('') : '<li><p>Todavía no juegas a este en este dispositivo.</p></li>';
};
const openFair = (g) => { if (g) fGame = g; $('fMsg').textContent = ''; $('fairModal').hidden = false; fRender(); fairReady(); $('fairModal').querySelector('[data-close]').focus(); };
document.addEventListener('click', (e) => { const b = e.target.closest('.fairb'); if (b) openFair(b.dataset.fair); });
$('fGames').addEventListener('click', (e) => { const b = e.target.closest('[data-g]'); if (b) { fGame = b.dataset.g; fRender(); } });
$('fairModal').addEventListener('click', (e) => { if (e.target === $('fairModal') || e.target.closest('[data-close]')) $('fairModal').hidden = true; });
document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !$('fairModal').hidden) { $('fairModal').hidden = true; e.stopPropagation(); } }, true);
$('fRand').addEventListener('click', () => { $('fCs').value = rndKey(); });
$('fForm').addEventListener('submit', async (e) => {
  e.preventDefault(); $('fSave').disabled = true;
  const { ok, j } = await api('/api/mines?g=fair', { cs: $('fCs').value.trim() });
  $('fSave').disabled = false; if (ok) FAIR = j.fair;
  $('fMsg').style.color = ok ? '#3DCB7A' : '#FF8A93'; $('fMsg').textContent = ok ? 'Listo, tu clave se usará desde la siguiente partida' : j.error || 'No se pudo guardar'; $('fSave').focus(); fRender();
});

/* ---------- Muro de retiros aceptados (público). Se actualiza cada 2 minutos mientras la página está visible ---------- */
const loadWall = async () => {
  const { ok, j } = await api('/api/withdraw?muro=1');
  if (!ok || !Array.isArray(j.list)) return;
  $('muro').hidden = !j.list.length;
  $('wallSum').innerHTML = `<b style="color:var(--gold)">${fmt(j.total)} Rbx</b> en ${fmt(j.count)} retiro${j.count === 1 ? '' : 's'} aceptado${j.count === 1 ? '' : 's'}`;
  $('wallList').innerHTML = j.list.map((w) => `<div>${w.avatar ? `<img class="av" src="${esc(w.avatar)}" alt="" loading="lazy">` : `<span class="av" style="background:${chColor(w.name)}">${esc(([...w.name][0] || '?').toUpperCase())}</span>`}<p>${esc(w.name)}<small>${chTime(w.at)}</small></p><b class="num">${fmt(w.amount)} Rbx</b></div>`).join('');
};
$('wallList').addEventListener('error', (e) => { const im = e.target; if (im.tagName !== 'IMG') return; const sp = document.createElement('span'); sp.className = 'av'; const nm = im.parentElement.querySelector('p')?.textContent || '?'; sp.style.background = chColor(nm); sp.textContent = ([...nm][0] || '?').toUpperCase(); im.replaceWith(sp); }, true);
setInterval(() => { if (!document.hidden && $('gamesModal').hidden) loadWall(); }, 120000);

const refresh = async () => {
  const { ok, status, j } = await api('/api/me');
  if (ok) applyState(j); else if (status === 401) applyState(null); else if (!loaded) toast(j.error || 'No se pudo cargar tu cuenta');
  loaded = true;
  checkInvites();
};
renderAll(); onResize(); route();
{ const q = new URLSearchParams(location.search);
  if (q.get('error') === 'login') {
    const m = (q.get('motivo') || '').replace(/[^\w-]/g, '').slice(0, 40);
    toast(m === 'cancelado' ? 'Cancelaste el inicio de sesión con Discord' : `No se pudo iniciar sesión con Discord, intenta de nuevo${m ? ` (código: ${m})` : ''}`);
    history.replaceState(null, '', location.pathname + location.hash);
  } }
loadWall();
refresh().then(() => { fairReady(); chUI(); renderAll(); if (cur) renderOpen(); mRender(); if (me) mLoad(); });
setInterval(() => { if (applySeason()) renderAll(); else { countdown(); renderDoors(); } }, 60000); // a medianoche cambia de temporada sola
/* ---------- monedas en vivo: revisa cada pocos segundos sin recargar la página ---------- */
let polling = false;
const poll = async () => {
  if (!me || busy || polling || plBusy || plBalls.length || document.hidden || !$('modal').hidden || !$('invModal').hidden || !$('wdModal').hidden) return;
  polling = true;
  try {
    const { ok, status, j } = await api('/api/poll');
    if (status === 401) { applyState(null); renderAll(); return; }
    if (ok && Number.isInteger(j.chat)) chBadge(j.chat);
    if (!ok || busy || plBusy || plBalls.length || (j.coins === S.coins && j.invites === S.invites && j.rbx === S.rbx)) return;
    const before = S.coins;
    await refresh();
    if (busy) return;
    renderAll(); if (cur) updateOpenBtn();
    if (S.coins !== before) {
      countUp($('coins'), before, S.coins);
      if (S.coins > before) $('coinChip').animate([{ transform: 'scale(1)' }, { transform: 'scale(1.2)' }, { transform: 'scale(1)' }], 500);
    }
  } finally { polling = false; }
};
setInterval(poll, 8000);
document.addEventListener('visibilitychange', () => { if (!document.hidden) poll(); });
addEventListener('focus', poll);
if (!reduce) requestAnimationFrame(drawSnow);
}
