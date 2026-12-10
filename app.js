{
const $ = (id) => document.getElementById(id);
const RAR = [{ n: 'Común', c: '#E8EEF8' }, { n: 'Raro', c: '#7FD3FF' }, { n: 'Épico', c: '#3DCB7A' }, { n: 'Legendario', c: '#FFC93C' }];
const GIFTS = {
  basico: { name: 'Regalo básico', price: 120, col: ['#E63946', '#A8202C', '#F25563', '#1F9D5A', '#3DCB7A', '#146B3D'], btn: ['var(--red)', 'var(--redD)', '#fff'], items: [[5, 50], [8, 40], [15, 7], [40, 3]] },
  epico: { name: 'Regalo épico', price: 360, col: ['#1F9D5A', '#146B3D', '#2DB86C', '#FFC93C', '#FFD86B', '#C9951A'], btn: ['var(--grn)', 'var(--grnD)', '#fff'], items: [[15, 60], [35, 28], [50, 10], [80, 2]] },
  legendario: { name: 'Regalo legendario', price: 1200, col: ['#FFC93C', '#C9951A', '#FFD86B', '#E63946', '#F25563', '#A8202C'], btn: ['var(--gold)', 'var(--goldD)', '#0E1A33'], items: [[70, 69], [125, 25], [160, 3.5], [250, 2.5]] }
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
const isGift = (k) => typeof k === 'string' && Object.prototype.hasOwnProperty.call(GIFTS, k);
const esc = (v) => String(v).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

let P = { muted: false, fast: false };
try { localStorage.removeItem('rbxBoxes'); localStorage.removeItem('rbxBoxes.v2'); const p = JSON.parse(localStorage.getItem('rbxBoxes.prefs') || '{}'); P = { muted: false, fast: p.fast === true }; } catch (e) {}
const savePrefs = () => { try { localStorage.setItem('rbxBoxes.prefs', JSON.stringify(P)); } catch (e) {} };

let WMIN = 10, FMIN = 12, FFEE = 0.15, wFast = false;
const EMPTY = { withdrawn: 0, coins: 0, rbx: 0, claimed: [], hist: [], opened: 0, spent: 0, won: 0, best: null, invites: 0 };
let S = { ...EMPTY }, me = null, loaded = false;
const applyGifts = (g) => { for (const k of Object.keys(GIFTS)) if (g && g[k] && Array.isArray(g[k].items) && g[k].items.length === 4) { GIFTS[k].price = g[k].price; GIFTS[k].items = g[k].items; } };
const okHit = (h) => h && isGift(h.k) && [0, 1, 2, 3].includes(h.t);
const applyState = (j) => {
  if (!j || !j.user) { me = null; S = { ...EMPTY }; return; }
  me = j.user;
  S = { withdrawn: j.withdrawn | 0, coins: j.coins | 0, rbx: j.rbx | 0, claimed: Array.isArray(j.claimed) ? j.claimed : [], hist: (j.hist || []).filter(okHit), opened: j.opened | 0, spent: j.spent | 0, won: j.won | 0, best: j.best || null, invites: j.invites | 0 };
};
const api = async (path, body) => {
  try {
    const r = await fetch(path, body ? { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), credentials: 'same-origin' } : { credentials: 'same-origin', cache: 'no-store' });
    let j = {}; try { j = await r.json(); } catch (e) {}
    setTime(j.now); applyGifts(j.gifts); if (Number.isInteger(j.withdrawMin)) WMIN = j.withdrawMin; if (Number.isInteger(j.fastMin)) FMIN = j.fastMin; if (typeof j.fastFee === 'number') FFEE = j.fastFee;
    return { ok: r.ok, status: r.status, j };
  } catch (e) { return { ok: false, status: 0, j: { error: 'Sin conexión, revisa tu internet' } }; }
};
let toastT;
const toast = (msg) => { const t = $('toast'); t.textContent = msg; t.hidden = false; clearTimeout(toastT); toastT = setTimeout(() => { t.hidden = true; }, 4200); };
const login = () => { location.href = '/api/auth/login'; };

const giftSVG = (k, size, cls = '') => { const [b, band, lid, rib, bow, knot] = GIFTS[k].col; return `<svg class="${cls}" width="${size}" height="${size}" viewBox="0 0 120 120" aria-hidden="true"><g class="box"><rect x="16" y="52" width="88" height="60" rx="10" fill="${b}"/><rect x="16" y="52" width="88" height="10" fill="${band}"/><rect x="52" y="52" width="16" height="60" fill="${rib}"/><g class="lid"><rect x="10" y="38" width="100" height="20" rx="8" fill="${lid}"/><path d="M10 46c0-6 3-8 8-8h84c5 0 8 2 8 8-6 4-12-2-18 2s-12-3-20 1-14-3-22 1-14-3-20 0-12-3-20-4z" fill="#F5F9FF"/><rect x="52" y="38" width="16" height="20" fill="${rib}"/><path d="M60 38C50 20 28 18 32 32c2 7 16 7 28 6zM60 38c10-18 32-20 28-6-2 7-16 7-28 6z" fill="${bow}"/><circle cx="60" cy="37" r="7" fill="${knot}"/></g></g></svg>`; };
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
const cols = ['#E63946', '#FFC93C', '#3DCB7A', '#7FD3FF'];
$('lights').innerHTML = Array.from({ length: 30 }, (_, i) => `<span class="bl"><i></i><b style="--c:${cols[i % 4]};animation-delay:${(i % 4) * 0.4}s"></b></span>`).join('');
$('rbxIcon').innerHTML = gem('#3DCB7A', 24);
$('heroGift').innerHTML = giftSVG('legendario', 190);
const countdown = () => {
  if (!timeOk) { $('countdown').textContent = 'Verificando fecha…'; return; }
  const { y, m, d: dd } = mx(), t0 = Date.UTC(y, m - 1, dd);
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
const todayDec = () => { if (!timeOk) return 0; const t = mx(); return t.m === 12 ? Math.min(t.d, 25) : 0; };
const renderDoors = () => {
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
  const d = +b.dataset.d;
  if (!timeOk || !canClaim(d, todayDec(), mx().y)) { renderDoors(); return; }
  claiming = true; b.disabled = true;
  const before = S.coins, { ok, j } = await api('/api/claim', { day: d });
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

const openGift = async () => {
  const k = cur;
  if (!isGift(k) || busy || !$('modal').hidden) return;
  if (!me) return login();
  const g = GIFTS[k];
  if (S.coins < g.price) return;
  busy = true; tone(660, 0.12, 'triangle', 0.05); updateOpenBtn();
  const beforeRbx = S.rbx, fast = P.fast || reduce, sg = $('stageGift');
  sg.classList.add('shake');
  const [{ ok, j }] = await Promise.all([api('/api/open', { gift: k }), wait(fast ? 200 : 700)]);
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
const makeFlakes = () => { const n = Math.round(innerWidth * innerHeight / 9000); flakes = Array.from({ length: n }, () => ({ x: rand() * innerWidth, y: rand() * innerHeight, r: 1 + rand() * 3, s: 0.4 + rand() * 1.1, w: rand() * 6 })); };
const drawSnow = () => {
  sx.clearRect(0, 0, innerWidth, innerHeight);
  const boost = 1 + snowBoost * 3; snowBoost = Math.max(0, snowBoost - 0.004);
  for (const f of flakes) {
    if (!reduce) { f.y += f.s * boost; f.w += 0.01; f.x += Math.sin(f.w) * 0.4; if (f.y > innerHeight + 5) { f.y = -5; f.x = rand() * innerWidth; } }
    sx.globalAlpha = 0.55 + f.r / 8; sx.fillStyle = snowBoost > 0.2 && f.r > 2.5 ? '#FFE08A' : '#fff';
    sx.beginPath(); sx.arc(f.x, f.y, f.r, 0, 7); sx.fill();
  }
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
const renderAll = () => { countdown(); renderUser(); renderBal(); renderDoors(); renderGifts(); renderHist(); if (cur) updateOpenBtn(); };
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
  const { ok, j } = await api('/api/withdrawals');
  if (!ok) { $('wdsList').innerHTML = `<p class="empty" style="text-align:center">${esc(j.error || 'No se pudieron cargar tus retiros')}</p>`; return; }
  $('wdsList').innerHTML = j.withdrawals.length ? j.withdrawals.map((w) => {
    const [t, bg, c] = ST[w.status] || [w.status, 'var(--line)', 'var(--ink)'];
    return `<div class="wrow"><b>${w.fast ? '⚡ ' : ''}${fmt(w.fast ? w.net : w.amount)} Rbx <small>#${w.id}${w.fast ? ` · rápido (pediste ${fmt(w.amount)})` : ''}</small></b><span class="badge" style="background:${bg};color:${c}">${t}</span><small>${w.roblox ? `${esc(w.roblox)} · ` : ''}${w.at ? fdate(w.at) : ''}</small>${w.reason ? `<small style="grid-column:1/-1;color:#FF9AA2">Motivo: ${esc(w.reason)} · se te devolvieron los Rbx</small>` : ''}</div>`;
  }).join('') : '<p class="empty" style="text-align:center">Todavía no has pedido ningún retiro.</p>';
};
const openStats = () => {
  const best = S.best ? `${S.best.v} Rbx` : '—';
  $('statsAll').innerHTML = [['Monedas', fmt(S.coins)], ['Rbx', fmt(S.rbx)], ['Regalos abiertos', fmt(S.opened)], ['Monedas gastadas', fmt(S.spent)], ['Rbx ganados', fmt(S.won)], ['Mejor premio', best], ['Rbx retirados', fmt(S.withdrawn)], ['Invites válidas', fmt(S.invites)], ['Puertas abiertas', fmt(S.claimed.length)]]
    .map(([l, v]) => `<div class="stat"><small>${l}</small><span class="num">${v}</span></div>`).join('');
  openModal('statsModal');
};
$('menu').addEventListener('click', (e) => {
  const it = e.target.closest('[role=menuitem]'); if (!it) return;
  setMenu(false);
  const act = it.dataset.act;
  if (act === 'wd') openWd();
  else if (act === 'wds') openWds();
  else if (act === 'stats') openStats();
  else if (act === 'mines') $('mines').scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'start' });
  else if (act === 'inv') { if (location.hash === '#invites' && !cur) $('invites').scrollIntoView({ behavior: reduce ? 'auto' : 'smooth' }); else location.hash = 'invites'; }
});

/* ---------- Mines navideño: 5×5 regalos; gemas suben el multiplicador, el carbón te hace perder ---------- */
let MC = { min: 10, max: 500, edge: 0.16, cap: 5000 }, MG = null, mBusy = false;
const mMult = (m, k) => { let p = 1; for (let i = 0; i < k; i++) p = p * (25 - i) / (25 - m - i); return (1 - MC.edge) * p; };
const mxf = (v) => `x${v >= 100 ? fmt(Math.round(v)) : v.toFixed(2)}`;
const TILE_COL = [['#E63946', '#A8202C', '#FFC93C'], ['#1F9D5A', '#146B3D', '#FFD86B'], ['#2F6FD6', '#1D4C9C', '#F5F9FF'], ['#C9951A', '#8E6A10', '#E63946']];
const coal = `<svg class="ic" viewBox="0 0 64 64" aria-hidden="true"><circle cx="32" cy="38" r="20" fill="#1B1B22"/><circle cx="25" cy="31" r="6" fill="#3A3A46"/><rect x="27" y="12" width="10" height="9" rx="2" fill="#8E8E9A"/><path d="M37 14c6-6 10-3 12 1" stroke="#C9951A" stroke-width="3" fill="none" stroke-linecap="round"/><circle cx="50" cy="15" r="4" fill="#FF7A3D"/><circle cx="50" cy="15" r="2" fill="#FFD86B"/></svg>`;
const mInit = () => {
  $('mGrid').innerHTML = Array.from({ length: 25 }, (_, i) => { const [c, d, r] = TILE_COL[[0, 1, 2, 3, 1, 2, 0, 3, 2, 0, 3, 1, 2, 0, 1, 3, 1, 3, 0, 2, 0, 2, 1, 3, 0][i]]; return `<button class="tile" data-t="${i}" style="--tc:${c};--td:${d};--rb:${r}" aria-label="Regalo ${i + 1}"><span class="bow"></span></button>`; }).join('');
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
    t.setAttribute('aria-label', isRev ? `Regalo ${i + 1}: gema` : ended ? `Regalo ${i + 1}: ${isMine ? 'carbón' : 'gema'}` : `Regalo ${i + 1}`);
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
const mLoad = async () => { const { ok, j } = await api('/api/mines'); if (ok) { mApply(j); if (MG && MG.status !== 'on') { MG = null; mRender(); } } };
const mSend = async (body) => {
  if (mBusy) return null;
  mBusy = true; mRender();
  const r = await api('/api/mines', body);
  mBusy = false;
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
  if (j.game.status === 'lost') { $('mRes').style.color = '#FF9AA2'; $('mRes').textContent = '¡Carbón! Perdiste la apuesta'; tone(110, 0.5, 'sawtooth', 0.09); tone(70, 0.6, 'square', 0.05, 0.05); }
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
refresh().then(() => { renderAll(); if (cur) renderOpen(); mRender(); if (me) mLoad(); });
setInterval(() => { countdown(); renderDoors(); }, 60000);
/* ---------- monedas en vivo: revisa cada pocos segundos sin recargar la página ---------- */
let polling = false;
const poll = async () => {
  if (!me || busy || polling || document.hidden || !$('modal').hidden || !$('invModal').hidden || !$('wdModal').hidden) return;
  polling = true;
  try {
    const { ok, status, j } = await api('/api/poll');
    if (status === 401) { applyState(null); renderAll(); return; }
    if (!ok || busy || (j.coins === S.coins && j.invites === S.invites && j.rbx === S.rbx)) return;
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
