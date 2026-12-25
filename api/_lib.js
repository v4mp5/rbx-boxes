// Funciones compartidas del servidor de Rbx Boxes.
// Los archivos que empiezan con "_" dentro de /api no son rutas públicas en Vercel.
import crypto from 'node:crypto';

/* ---------- configuración del juego (fuente oficial de precios y probabilidades) ---------- */
export const GIFTS = {
  basico: { price: 120, items: [[3, 66], [8, 28.5], [25, 5], [100, 0.5]] },
  epico: { price: 360, items: [[12, 56], [25, 38.5], [75, 5], [300, 0.5]] },
  legendario: { price: 1200, items: [[50, 54.5], [100, 40.5], [250, 4.5], [1000, 0.5]] }
};
export const INVITE_REWARD = 100;
export const EARLY_LEAVE_PENALTY = 50; // si la persona invitada se sale antes de 3 días
// Promoción: invites dobles (x2) hasta esta hora. Fuera de la promo todo vuelve solo a lo normal.
export const INVITE_X2_UNTIL = Date.parse('2026-12-13T03:40:00Z'); // sábado 12 de dic, 9:40 p. m. hora de México
export const inviteMult = (now = Date.now()) => (now < INVITE_X2_UNTIL ? 2 : 1);
export const WITHDRAW_MIN = 10; // mínimo de Rbx por solicitud de retiro
export const FAST_MIN = 12; // retiro rápido: mínimo de Rbx
export const FAST_FEE = 0.15; // retiro rápido: comisión (se recibe el 85 %)
export const isGift = (k) => typeof k === 'string' && Object.prototype.hasOwnProperty.call(GIFTS, k);
export const dayReward = (d) => (d === 25 ? 250 : Math.round((10 + (d - 1) * 40 / 23) / 5) * 5);
// Solo la puerta del día; las del 1 al 6 de dic. 2026 se pueden reclamar después (excepción única).
export const canClaim = (d, td, y) => td > 0 && (d === td || (y === 2026 && d <= 6 && d <= td));

/** Fecha actual en Ciudad de México, según el reloj del servidor. */
export const mxToday = () => {
  const p = new Intl.DateTimeFormat('en-US', { timeZone: 'America/Mexico_City', year: 'numeric', month: 'numeric', day: 'numeric' }).formatToParts(new Date());
  const g = (t) => +p.find((x) => x.type === t).value;
  const y = g('year'), m = g('month'), d = g('day');
  return { y, m, d, dec: m === 12 && d <= 25 ? d : 0 }; // la puerta 25 solo se abre el 25 (antes seguía abierta hasta el 31)
};

/* ---------- Calendario de Año Nuevo: del 26 de dic al 1 de ene (7 puertas), solo la puerta de hoy ---------- */
export const NY_REWARDS = [10, 15, 15, 20, 25, 30, 150];
/** Número de puerta de hoy (1 = 26 de dic … 7 = 1 de ene) o 0 si no hay calendario. */
export const nyDoor = (t) => (t.m === 12 && t.d >= 26 ? t.d - 25 : t.m === 1 && t.d === 1 ? 7 : 0);
/** Año que empieza (2027 para el calendario del 26 dic 2026 al 1 ene 2027). */
export const nyYear = (t) => (t.m === 12 ? t.y + 1 : t.y);

/** Elige un premio con números aleatorios criptográficos (en centésimas de %). */
export const pickTier = (gift) => {
  const items = GIFTS[gift].items;
  let x = crypto.randomInt(0, 10000);
  for (let i = 0; i < items.length; i++) { x -= Math.round(items[i][1] * 100); if (x < 0) return i; }
  return 0;
};

/* ---------- base de datos (Upstash Redis por REST) ---------- */
const RURL = process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL;
const RTOK = process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN;
export const redis = async (...cmd) => {
  if (!RURL || !RTOK) throw new Error('Falta configurar la base de datos');
  const r = await fetch(RURL, { method: 'POST', headers: { Authorization: `Bearer ${RTOK}`, 'Content-Type': 'application/json' }, body: JSON.stringify(cmd) });
  const j = await r.json();
  if (j.error) throw new Error(j.error);
  return j.result;
};
// Todas las claves llevan el prefijo "rbx:" para poder compartir la base de datos con otros proyectos.
export const K = {
  user: (id) => `rbx:user:${id}`,
  claimed: (id) => `rbx:user:${id}:claimed`,
  hist: (id) => `rbx:user:${id}:hist`,
  invite: (invitee) => `rbx:invite:${invitee}`,
  userWd: (id) => `rbx:user:${id}:wd`, // ids de los retiros de un jugador (el más nuevo primero)
  wd: (wid) => `rbx:wd:${wid}`, // datos de un retiro
  wdSeq: 'rbx:wd:seq', // contador para numerar los retiros
  wdAll: 'rbx:wd:all' // todos los retiros (para el futuro panel de retiros)
};

/* ---------- sesión (cookie firmada, sin datos sensibles) ---------- */
// Si no hay SESSION_SECRET, se deriva una clave distinta a partir de BOT_API_KEY (así basta con una variable).
const BOTKEY = String(process.env.BOT_API_KEY || '').trim();
const SECRET = String(process.env.SESSION_SECRET || '').trim() || (BOTKEY.length >= 32 ? crypto.createHmac('sha256', BOTKEY).update('rbx-boxes-session').digest('hex') : '');
const b64u = (b) => Buffer.from(b).toString('base64url');
const hmac = (s) => crypto.createHmac('sha256', SECRET).update(s).digest('base64url');
/** Número público de un jugador para el chat (no deja ver su ID de Discord). */
export const publicId = (uid) => crypto.createHmac('sha256', SECRET || 'rbx').update(`pid:${uid}`).digest('base64url').slice(0, 16);
export const signSession = (data, days = 30) => {
  const body = b64u(JSON.stringify({ ...data, exp: Date.now() + days * 864e5 }));
  return `${body}.${hmac(body)}`;
};
export const readSession = (req) => {
  if (SECRET.length < 32) return null;
  const tok = getCookie(req, 'rbx_s');
  if (!tok || !tok.includes('.')) return null;
  const [body, sig] = tok.split('.');
  const good = hmac(body);
  if (sig.length !== good.length || !crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(good))) return null;
  try { const s = JSON.parse(Buffer.from(body, 'base64url').toString()); return s.exp > Date.now() && /^\d{17,20}$/.test(s.id) ? s : null; } catch { return null; }
};
export const getCookie = (req, name) => {
  const m = (req.headers.cookie || '').split(/;\s*/).find((c) => c.startsWith(name + '='));
  return m ? decodeURIComponent(m.slice(name.length + 1)) : null;
};
export const cookie = (name, val, maxAge) => `${name}=${encodeURIComponent(val)}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=${maxAge}`;

/* ---------- utilidades HTTP ---------- */
export const SITE = (process.env.PUBLIC_URL || 'https://rbx-boxes.vercel.app').replace(/\/$/, '');
export const send = (res, code, obj) => { res.status(code).setHeader('Cache-Control', 'no-store').json(obj); };
/** Las peticiones que cambian datos solo se aceptan desde la propia página. */
export const sameOrigin = (req) => {
  const o = req.headers.origin;
  return !o || o === SITE || o === `https://${req.headers.host}`;
};

/** Estado completo del jugador para la página. */
export const userState = async (id) => {
  const [h, claimed, hist] = await Promise.all([redis('HGETALL', K.user(id)), redis('SMEMBERS', K.claimed(id)), redis('LRANGE', K.hist(id), 0, 29)]);
  const o = {};
  for (let i = 0; i < (h || []).length; i += 2) o[h[i]] = h[i + 1];
  const n = (k) => parseInt(o[k] || '0', 10) || 0;
  return {
    user: { id, name: o.name || 'Jugador', avatar: o.avatar || '' },
    coins: n('coins'), rbx: n('rbx'), opened: n('opened'), spent: n('spent'), won: n('won'), invites: n('invites'), withdrawn: n('withdrawn'),
    best: o.best_v ? { v: n('best_v'), t: n('best_t') } : null,
    claimed: claimed || [],
    hist: (hist || []).map((x) => { try { return JSON.parse(x); } catch { return null; } }).filter(Boolean)
  };
};
export const publicConfig = () => ({ now: Date.now(), gifts: GIFTS, inviteReward: INVITE_REWARD * inviteMult(), inviteX2Until: inviteMult() > 1 ? INVITE_X2_UNTIL : 0, withdrawMin: WITHDRAW_MIN, fastMin: FAST_MIN, fastFee: FAST_FEE });

/* ---------- Logs para admins: cada evento importante se manda a un webhook de Discord ----------
   La URL va en la variable de Vercel DISCORD_LOGS_WEBHOOK (no en el código, porque el repo es público).
   Si no está puesta o Discord falla, no pasa nada: el juego sigue igual. */
const LOG_URL = () => { const u = String(process.env.DISCORD_LOGS_WEBHOOK || '').trim(); return /^https:\/\/(?:canary\.|ptb\.)?discord(?:app)?\.com\/api\/webhooks\/\d+\/[\w-]+$/.test(u) ? u : ''; };
export const who = (id, name) => `<@${id}> (${String(name || 'Jugador').replace(/[*_`~|>\\]/g, '').slice(0, 40)})`;
export const logEvent = async (text) => {
  const url = LOG_URL();
  if (!url) return;
  try {
    await fetch(url, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: 'Rbx Boxes · Logs', content: String(text).slice(0, 1900), allowed_mentions: { parse: [] } }),
      signal: AbortSignal.timeout(2500)
    });
  } catch { /* los logs nunca deben romper el juego */ }
};

/* ---------- Chat: los últimos 80 mensajes viven en una lista de Redis ---------- */
export const CHAT = { list: 'rbx:chat', seq: 'rbx:chat:seq', avatars: 'rbx:chat:av', keep: 80, max: 200 }; // avatars: foto actual de cada jugador del chat
// Guarda un mensaje con un número nuevo. KEYS: contador, lista · ARGV: resto del JSON (sin la llave inicial), cuántos guardar
export const CHAT_PUSH = `local id = redis.call('INCR', KEYS[1])
redis.call('LPUSH', KEYS[2], '{"id":' .. id .. ',' .. ARGV[1])
redis.call('LTRIM', KEYS[2], 0, tonumber(ARGV[2]) - 1)
return id`;
export const chatBody = (o) => JSON.stringify({ at: Date.now(), ...o }).slice(1);
/** Aviso automático del sistema (ganancias grandes). Si falla, el juego sigue igual. */
export const chatSystem = async (text) => {
  try { await redis('EVAL', CHAT_PUSH, 2, CHAT.seq, CHAT.list, chatBody({ sys: 1, text: String(text).slice(0, 200) }), CHAT.keep); } catch { /* nada */ }
};
