import { readSession, sameOrigin, send, redis, K, userState, publicConfig, logEvent, who, chatSystem } from './_lib.js';
import plinko from './_plinko.js';
import fair, { sha, newSeed, minesFrom, loadFair, betKey, publicFair, sealOf, FKEY, FAIR_LUA, SEAL_ERR } from './_fair.js';
import { STAT_LUA, dayKey } from './_stats.js';

// Mines: cuadrícula de 5×5 con 1 a 24 minas. Se apuesta con monedas.
// Pago al cobrar = apuesta × 0.84 × (probabilidad inversa de haber llegado hasta ahí), con tope de 5,000 monedas.
// Las minas salen de la clave sellada (ver _fair.js) y no se mandan al navegador, ni la clave, hasta que la partida termina.
export const MINES = { min: 10, max: 500, edge: 0.16, cap: 5000, size: 25 };
const GAME = (id) => `rbx:mines:${id}`;

// Multiplicador y pago (en Lua, para que todo pase en un solo paso en la base de datos)
const LUA_LIB = `local function mult(m, k)
  local p = 1
  for i = 0, k - 1 do p = p * (25 - i) / (25 - m - i) end
  return ${1 - MINES.edge} * p
end
local function payout(bet, m, k)
  local v = math.floor(bet * mult(m, k) + 1e-9)
  if v > ${MINES.cap} then v = ${MINES.cap} end
  return v
end
local function count(s) local n = 0 for _ in string.gmatch(s, '%d+') do n = n + 1 end return n end
`;
// KEYS: usuario, partida, claves · ARGV: apuesta, minas (",a,b,c,"), cantidad de minas, hora, clave, clave del jugador, número, clave siguiente
const START = LUA_LIB + FAIR_LUA + `if redis.call('HGET', KEYS[2], 'status') == 'on' then return -2 end
local coins = tonumber(redis.call('HGET', KEYS[1], 'coins') or '0')
local bet = tonumber(ARGV[1])
if coins < bet then return -1 end
if not fairOk(KEYS[3], 'm', ARGV[5], ARGV[7]) then return -6 end
fairNext(KEYS[3], 'm', ARGV[8])
redis.call('HINCRBY', KEYS[1], 'coins', -bet)
redis.call('HINCRBY', KEYS[1], 'mbet', bet)
redis.call('HINCRBY', KEYS[1], 'mgames', 1)
redis.call('DEL', KEYS[2])
redis.call('HSET', KEYS[2], 'bet', bet, 'm', ARGV[3], 'mines', ARGV[2], 'rev', ',', 'status', 'on', 'at', ARGV[4], 'fs', ARGV[5], 'fc', ARGV[6], 'fn', ARGV[7])
redis.call('EXPIRE', KEYS[2], 604800)
return 1`;
// KEYS: usuario, partida · ARGV: casilla, día, hora → {resultado, pago}: 1 = gema, 2 = gema y se cobró solo (ya no quedan casillas seguras), 0 = mina
const REVEAL = LUA_LIB + STAT_LUA + `local uid = string.sub(KEYS[1], 10)
if redis.call('HGET', KEYS[2], 'status') ~= 'on' then return {-1, 0} end
local rev = redis.call('HGET', KEYS[2], 'rev')
local tile = ',' .. ARGV[1] .. ','
if string.find(rev, tile, 1, true) then return {-3, 0} end
if string.find(redis.call('HGET', KEYS[2], 'mines'), tile, 1, true) then
  redis.call('HSET', KEYS[2], 'status', 'lost', 'hit', ARGV[1])
  local lb = redis.call('HGET', KEYS[2], 'bet')
  stIn(uid, ARGV[2], 'm', lb) stOut(uid, ARGV[2], 'm', lb, 0, ARGV[3])
  return {0, 0}
end
rev = rev .. ARGV[1] .. ','
redis.call('HSET', KEYS[2], 'rev', rev)
local bet = tonumber(redis.call('HGET', KEYS[2], 'bet'))
local m = tonumber(redis.call('HGET', KEYS[2], 'm'))
local k = count(rev)
if k >= 25 - m or payout(bet, m, k) >= ${MINES.cap} then
  local pay = payout(bet, m, k)
  redis.call('HINCRBY', KEYS[1], 'coins', pay)
  redis.call('HINCRBY', KEYS[1], 'mwon', pay)
  redis.call('HSET', KEYS[2], 'status', 'won', 'pay', pay)
  stIn(uid, ARGV[2], 'm', bet) stOut(uid, ARGV[2], 'm', bet, pay, ARGV[3])
  return {2, pay}
end
return {1, 0}`;
// KEYS: usuario, partida · ARGV: día, hora → pago, o -1 si no hay partida, -4 si todavía no abrió ninguna casilla
const CASHOUT = LUA_LIB + STAT_LUA + `if redis.call('HGET', KEYS[2], 'status') ~= 'on' then return -1 end
local k = count(redis.call('HGET', KEYS[2], 'rev'))
if k < 1 then return -4 end
local bet = tonumber(redis.call('HGET', KEYS[2], 'bet'))
local pay = payout(bet, tonumber(redis.call('HGET', KEYS[2], 'm')), k)
redis.call('HINCRBY', KEYS[1], 'coins', pay)
redis.call('HINCRBY', KEYS[1], 'mwon', pay)
redis.call('HSET', KEYS[2], 'status', 'won', 'pay', pay)
local uid = string.sub(KEYS[1], 10)
stIn(uid, ARGV[1], 'm', bet) stOut(uid, ARGV[1], 'm', bet, pay, ARGV[2])
return pay`;

const multJS = (m, k) => { let p = 1; for (let i = 0; i < k; i++) p = p * (25 - i) / (25 - m - i); return (1 - MINES.edge) * p; };
const payJS = (bet, m, k) => Math.min(MINES.cap, Math.floor(bet * multJS(m, k) + 1e-9));
const list = (s) => String(s || '').split(',').filter(Boolean).map(Number);

// Estado que ve el navegador: las minas solo se mandan cuando la partida ya terminó.
const readGame = async (id) => {
  const h = await redis('HGETALL', GAME(id));
  if (!h || !h.length) return null;
  const g = {}; for (let i = 0; i < h.length; i += 2) g[h[i]] = h[i + 1];
  const bet = Number(g.bet), m = Number(g.m), rev = list(g.rev), k = rev.length;
  const out = { status: g.status, bet, m, rev, k, mult: k ? multJS(m, k) : 0, payout: k ? payJS(bet, m, k) : 0, next: k < 25 - m ? multJS(m, k + 1) : null };
  if (g.fs) out.hash = sha(g.fs);
  if (g.status !== 'on' && g.fs) out.proof = { g: 'm', s: g.fs, h: out.hash, c: g.fc, n: Number(g.fn), m, r: list(g.mines) };
  if (g.status !== 'on') { out.mines = list(g.mines); out.hit = g.hit != null ? Number(g.hit) : null; out.pay = Number(g.pay || 0); }
  return out;
};

export default async function handler(req, res) {
  if (req.query && req.query.g === 'plinko') return plinko(req, res); // Plinko comparte esta función (límite de 12 en Vercel)
  if (req.query && req.query.g === 'fair') return fair(req, res); // claves y sellos del juego comprobable
  const s = readSession(req);
  if (req.method === 'GET') {
    if (!s) return send(res, 200, { game: null, config: MINES });
    try { return send(res, 200, { game: await readGame(s.id), config: MINES }); } catch { return send(res, 500, { error: 'No se pudo cargar la partida' }); }
  }
  if (req.method !== 'POST') return send(res, 405, { error: 'Método no permitido' });
  if (!sameOrigin(req)) return send(res, 403, { error: 'Origen no permitido' });
  if (!s) return send(res, 401, { error: 'Inicia sesión con Discord para jugar' });
  const b = req.body || {};
  let next; // sello de la siguiente partida
  try {
    if (b.action === 'start') {
      const bet = Number(b.bet), m = Number(b.mines);
      if (!Number.isInteger(bet) || bet < MINES.min || bet > MINES.max) return send(res, 400, { error: `La apuesta es de ${MINES.min} a ${MINES.max} monedas` });
      if (!Number.isInteger(m) || m < 1 || m > 24) return send(res, 400, { error: 'Elige de 1 a 24 minas' });
      const f = await loadFair(s.id, true), { seed, nonce } = f.m, cs = betKey(b.cs, f.cs), after = newSeed();
      if (b.hash && b.hash !== sha(seed)) return send(res, 409, { error: SEAL_ERR, fair: publicFair(f) }); // solo se juega con el sello que el jugador vio
      const r = await redis('EVAL', START, 3, K.user(s.id), GAME(s.id), FKEY(s.id), bet, `,${minesFrom(seed, cs, nonce, m).join(',')},`, m, Date.now(), seed, cs, nonce, after);
      if (r === -6) return send(res, 409, { error: SEAL_ERR, fair: publicFair(await loadFair(s.id)) });
      next = sealOf(after, nonce + 1);
      if (r === -2) return send(res, 409, { error: 'Ya tienes una partida en curso', game: await readGame(s.id) });
      if (r === -1) return send(res, 400, { error: 'No tienes suficientes monedas' });
    } else if (b.action === 'reveal') {
      const t = Number(b.tile);
      if (!Number.isInteger(t) || t < 0 || t > 24) return send(res, 400, { error: 'Casilla no válida' });
      const [r] = await redis('EVAL', REVEAL, 2, K.user(s.id), GAME(s.id), t, dayKey(), Date.now());
      if (r === -1) return send(res, 409, { error: 'No tienes una partida en curso', game: await readGame(s.id) });
    } else if (b.action === 'cashout') {
      const r = await redis('EVAL', CASHOUT, 2, K.user(s.id), GAME(s.id), dayKey(), Date.now());
      if (r === -4) return send(res, 400, { error: 'Abre al menos una casilla para cobrar' });
      if (r === -1) return send(res, 409, { error: 'No tienes una partida en curso', game: await readGame(s.id) });
    } else return send(res, 400, { error: 'Acción no válida' });
    const game = await readGame(s.id), st = await userState(s.id), u = who(s.id, st.user.name);
    if (b.action === 'start') await logEvent(`🎲 ${u} empezó Mines: apuesta ${game.bet}, ${game.m} mina${game.m === 1 ? '' : 's'}`);
    if (game && game.status === 'won' && game.pay >= 500) await chatSystem(`💎 ${st.user.name.slice(0, 32)} cobró ${game.pay.toLocaleString('es-MX')} monedas en Mines (x${(game.pay / game.bet).toFixed(2)})`);
    if (b.action === 'start') { /* ya se registró arriba */ } else if (game && game.status === 'won') await logEvent(`💎 ${u} cobró Mines: apostó ${game.bet} con ${game.m} minas, ${game.k} gema${game.k === 1 ? '' : 's'} → **${game.pay} monedas** (x${(game.pay / game.bet).toFixed(2)})`);
    else if (game && game.status === 'lost') await logEvent(`💣 ${u} perdió en Mines: ${game.bet} monedas con ${game.m} minas, después de ${game.k} gema${game.k === 1 ? '' : 's'}`);
    send(res, 200, { ...publicConfig(), game, config: MINES, next, ...st });
  } catch (e) { send(res, 500, { error: 'Algo falló, intenta de nuevo' }); }
}
