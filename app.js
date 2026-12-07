{
const $ = (id) => document.getElementById(id);
const RAR = [{ n: 'Común', c: '#E8EEF8' }, { n: 'Raro', c: '#7FD3FF' }, { n: 'Épico', c: '#3DCB7A' }, { n: 'Legendario', c: '#FFC93C' }];
const GIFTS = {
  basico: { name: 'Regalo básico', price: 100, col: ['#E63946', '#A8202C', '#F25563', '#1F9D5A', '#3DCB7A', '#146B3D'], btn: ['var(--red)', 'var(--redD)', '#fff'], items: [[5, 50], [8, 40], [15, 7], [40, 3]] },
  epico: { name: 'Regalo épico', price: 300, col: ['#1F9D5A', '#146B3D', '#2DB86C', '#FFC93C', '#FFD86B', '#C9951A'], btn: ['var(--grn)', 'var(--grnD)', '#fff'], items: [[15, 60], [35, 28], [50, 10], [80, 2]] },
  legendario: { name: 'Regalo legendario', price: 1000, col: ['#FFC93C', '#C9951A', '#FFD86B', '#E63946', '#F25563', '#A8202C'], btn: ['var(--gold)', 'var(--goldD)', '#0E1A33'], items: [[70, 69], [125, 25], [160, 3.5], [250, 2.5]] }
};
const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
const fmt = (n) => n.toLocaleString('es-MX');
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const rand = () => { try { return crypto.getRandomValues(new Uint32Array(1))[0] / 4294967296; } catch (e) { return Math.random(); } };
/* Seguridad: la fecha viene del servidor de Vercel (encabezado Date) y avanza con un reloj
   que no cambia aunque modifiques la hora de la computadora. Zona horaria fija: Ciudad de México. */
let srvBase = 0, perfBase = 0, timeOk = false;
const syncTime = async () => {
  try {
    const r = await fetch('/?t=' + Date.now(), { method: 'HEAD', cache: 'no-store' });
    const t = Date.parse(r.headers.get('date') || '');
    if (Number.isFinite(t)) { srvBase = t; perfBase = performance.now(); timeOk = true; }
  } catch (e) {}
};
const nowSrv = () => new Date(srvBase + (performance.now() - perfBase));
const mx = () => {
  const p = new Intl.DateTimeFormat('en-US', { timeZone: 'America/Mexico_City', year: 'numeric', month: 'numeric', day: 'numeric' }).formatToParts(nowSrv());
  const g = (t) => +p.find((x) => x.type === t).value;
  return { y: g('year'), m: g('month'), d: g('day') };
};
const dayReward = (d) => (d === 25 ? 250 : Math.round((10 + (d - 1) * 40 / 23) / 5) * 5);

const DEF = { coins: 0, rbx: 0, claimed: [], hist: [], opened: 0, spent: 0, won: 0, best: null, muted: false, fast: false };
const isGift = (k) => typeof k === 'string' && Object.prototype.hasOwnProperty.call(GIFTS, k);
/* Seguridad: los datos guardados se validan y se firman para detectar cambios hechos a mano */
const KEY = 'rbxBoxes.v2';
const SALT = [117, 101, 127, 42, 101, 104, 127, 98, 116, 42, 105, 102, 125, 102, 99, 108, 102, 42, 125, 57].map((c) => String.fromCharCode(c ^ 7)).join('');
const sig = (str) => {
  let h1 = 0xdeadbeef ^ str.length, h2 = 0x41c6ce57 ^ str.length;
  for (let i = 0; i < str.length; i++) { const c = str.charCodeAt(i); h1 = Math.imul(h1 ^ c, 2654435761); h2 = Math.imul(h2 ^ c, 1597334677); }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return (4294967296 * (2097151 & h2) + (h1 >>> 0)).toString(36);
};
const num = (v, max) => (Number.isFinite(v) && v >= 0 && v <= max ? Math.floor(v) : 0);
const okHit = (h) => h && isGift(h.k) && [0, 1, 2, 3].includes(h.t);
const clean = (o) => {
  if (!o || typeof o !== 'object') return { ...DEF };
  const hist = (Array.isArray(o.hist) ? o.hist : []).filter(okHit).slice(0, 30).map((h) => ({ k: h.k, t: h.t, v: GIFTS[h.k].items[h.t][0] }));
  return {
    coins: num(o.coins, 1e7), rbx: num(o.rbx, 1e7), opened: num(o.opened, 1e6), spent: num(o.spent, 1e9), won: num(o.won, 1e9),
    claimed: (Array.isArray(o.claimed) ? o.claimed : []).filter((k) => typeof k === 'string' && /^\d{4}-([1-9]|1\d|2[0-5])$/.test(k)).slice(0, 200),
    hist, best: o.best && Number.isFinite(o.best.v) && [0, 1, 2, 3].includes(o.best.t) ? { v: num(o.best.v, 1000), t: o.best.t } : null,
    muted: o.muted === true, fast: o.fast === true
  };
};
let S = { ...DEF }, tampered = false;
try {
  localStorage.removeItem('rbxBoxes');
  const raw = localStorage.getItem(KEY);
  if (raw) {
    const o = JSON.parse(raw);
    if (o && typeof o.d === 'string' && o.s === sig(SALT + o.d)) S = clean(JSON.parse(o.d));
    else { tampered = true; S = { ...DEF }; }
  }
} catch (e) { S = { ...DEF }; }
const save = () => { try { const d = JSON.stringify(S); localStorage.setItem(KEY, JSON.stringify({ d, s: sig(SALT + d) })); } catch (e) {} };
if (tampered) save();

const giftSVG = (k, size, cls = '') => { const [b, band, lid, rib, bow, knot] = GIFTS[k].col; return `<svg class="${cls}" width="${size}" height="${size}" viewBox="0 0 120 120" aria-hidden="true"><g class="box"><rect x="16" y="52" width="88" height="60" rx="10" fill="${b}"/><rect x="16" y="52" width="88" height="10" fill="${band}"/><rect x="52" y="52" width="16" height="60" fill="${rib}"/><g class="lid"><rect x="10" y="38" width="100" height="20" rx="8" fill="${lid}"/><path d="M10 46c0-6 3-8 8-8h84c5 0 8 2 8 8-6 4-12-2-18 2s-12-3-20 1-14-3-22 1-14-3-20 0-12-3-20-4z" fill="#F5F9FF"/><rect x="52" y="38" width="16" height="20" fill="${rib}"/><path d="M60 38C50 20 28 18 32 32c2 7 16 7 28 6zM60 38c10-18 32-20 28-6-2 7-16 7-28 6z" fill="${bow}"/><circle cx="60" cy="37" r="7" fill="${knot}"/></g></g></svg>`; };
const gem = (c, s) => `<svg width="${s}" height="${s}" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2l8 6-8 14L4 8z" fill="${c}"/><path d="M4 8h16l-8 14z" fill="rgba(0,0,0,.22)"/><path d="M8 8l4-6 4 6z" fill="rgba(255,255,255,.5)"/></svg>`;
const capSVG = '<svg class="cap" aria-hidden="true" viewBox="0 0 300 20" preserveAspectRatio="none"><path d="M0 4h300v4c-14 10-26-2-40 6s-24-4-40 2-24-6-40 3-26-6-40 1-24-6-40 4-26-4-40 0-20-6-30-2z" fill="#F5F9FF"/></svg>';

/* ---------- sonido ---------- */
let ac;
const tone = (f, d, type = 'sine', v = 0.08, when = 0) => {
  if (S.muted) return;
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
const speaker = () => `<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="#F5F9FF" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 9v6h4l5 4V5L8 9z"/>${S.muted ? '<path d="M17 9l5 6M22 9l-5 6"/>' : '<path d="M16 9a4 4 0 0 1 0 6M19 6a8 8 0 0 1 0 12"/>'}</svg>`;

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
const renderBal = () => { $('coins').textContent = fmt(S.coins); $('rbx').textContent = fmt(S.rbx); };
const renderSound = () => { $('soundBtn').innerHTML = speaker(); $('soundBtn').setAttribute('aria-label', S.muted ? 'Activar sonido' : 'Silenciar sonido'); };
$('soundBtn').addEventListener('click', () => { S.muted = !S.muted; save(); renderSound(); if (!S.muted) tone(1175, 0.2); });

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
$('doors').addEventListener('click', (e) => {
  const b = e.target.closest('.door.open'); if (!b) return;
  const d = +b.dataset.d, r = dayReward(d);
  if (!timeOk || !canClaim(d, todayDec(), mx().y)) { renderDoors(); return; }
  const key = `${mx().y}-${d}`;
  if (S.claimed.includes(key)) return;
  S.claimed.push(key); S.coins += r; save();
  [1047, 1319, 1568].forEach((f, i) => tone(f, 0.35, 'sine', 0.08, i * 0.09));
  fly(b, $('coinChip'), 6, '<svg width="24" height="24" viewBox="0 0 28 28"><circle cx="14" cy="14" r="13" fill="#C9951A"/><circle cx="14" cy="13" r="12" fill="#FFC93C"/></svg>');
  burst(b, ['#FFC93C', '#fff'], 30);
  setTimeout(() => { countUp($('coins'), S.coins - r, S.coins); }, 500);
  renderDoors(); renderGifts();
});

/* ---------- regalos ---------- */
const renderGifts = () => {
  $('gifts').innerHTML = Object.entries(GIFTS).map(([k, g]) => {
    const [b, bd, t] = g.btn, ok = S.coins >= g.price;
    return `<article class="card gift${k === 'legendario' ? ' leg' : ''}">${capSVG}<span class="${k === 'legendario' ? 'glow' : ''}">${giftSVG(k, 150)}</span><h3${k === 'legendario' ? ' style="color:var(--gold)"' : ''}>${g.name}</h3>
      <div class="odds">${g.items.map(([v, p], i) => `<div><span style="color:${RAR[i].c}">${RAR[i].n} · ${v} Rbx</span><span>${p}%</span></div>`).join('')}</div>
      <a class="btn" href="#${k}" style="--b:${b};--bd:${bd};--t:${t}">${ok ? `Abrir · ${fmt(g.price)} monedas` : `Ver · ${fmt(g.price)} monedas`}</a></article>`;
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
  btn.textContent = busy ? 'Abriendo…' : `Abrir · ${fmt(g.price)} monedas`;
  btn.disabled = busy || !ok;
  $('needMore').hidden = ok || busy;
  $('needMore').textContent = `Te faltan ${fmt(g.price - S.coins)} monedas. Abre las puertas del calendario de adviento para conseguir más.`;
  $('fastBtn').setAttribute('aria-pressed', S.fast);
};
$('fastBtn').addEventListener('click', () => { S.fast = !S.fast; save(); updateOpenBtn(); });

const openGift = async () => {
  const k = cur;
  if (!isGift(k) || busy || !$('modal').hidden) return;
  const g = GIFTS[k];
  if (S.coins < g.price) return;
  busy = true; tone(660, 0.12, 'triangle', 0.05);
  S.coins -= g.price; S.spent += g.price; S.opened++; save();
  renderBal(); renderGifts(); updateOpenBtn();
  const win = pick(g); buildStrip(g, win); setStrip(-(START * STEP + 70), 0);
  const fast = S.fast || reduce, sg = $('stageGift');
  sg.classList.add('shake'); await wait(fast ? 200 : 700);
  sg.classList.remove('shake'); sg.classList.add('opened'); await wait(fast ? 120 : 320);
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
  reveal(k, win);
};
$('openBtn').addEventListener('click', openGift);

/* ---------- resultado ---------- */
const reveal = (k, t) => {
  const v = GIFTS[k].items[t][0], before = S.rbx;
  S.rbx += v; S.won += v; S.hist.unshift({ k, t, v }); S.hist = S.hist.slice(0, 30);
  if (!S.best || v > S.best.v) S.best = { v, t };
  save(); last = k;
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

/* ---------- reinicio ---------- */
$('resetBox').addEventListener('click', (e) => {
  const id = e.target.id;
  if (id === 'resetBtn') $('resetBox').innerHTML = '¿Seguro? Se borran tus monedas, Rbx e historial. Las puertas del calendario que ya abriste siguen abiertas. <button id="resetYes">Sí, reiniciar</button> <button id="resetNo">Cancelar</button>';
  if (id === 'resetYes') { S = { ...DEF, claimed: S.claimed, muted: S.muted, fast: S.fast }; save(); route(); renderAll(); }
  if (id === 'resetYes' || id === 'resetNo') $('resetBox').innerHTML = '<button id="resetBtn">Reiniciar progreso</button>';
});

/* ---------- rutas ---------- */
const route = () => {
  const k = location.hash.slice(1);
  if (isGift(k)) { cur = k; $('home').style.display = 'none'; $('openView').classList.add('on'); renderOpen(); scrollTo(0, 0); }
  else { if (busy) return; cur = null; $('openView').classList.remove('on'); $('home').style.display = ''; if (k) { const t = $(k); if (t) t.scrollIntoView(); } }
};
addEventListener('hashchange', route);
const renderAll = () => { countdown(); renderBal(); renderSound(); renderDoors(); renderGifts(); renderHist(); };
renderAll(); onResize(); route();
if (tampered) { save(); $('notice').hidden = false; }
syncTime().then(() => { countdown(); renderDoors(); });
setInterval(() => { if (timeOk) { countdown(); renderDoors(); } else syncTime().then(() => { countdown(); renderDoors(); }); }, 60000);
if (!reduce) requestAnimationFrame(drawSnow);
}
