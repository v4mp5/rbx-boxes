import { readSession, sameOrigin, send, redis, K, logEvent, who, chatSystem } from './_lib.js';
import { sha, newSeed, pathFrom, loadFair, betKey, publicFair, sealOf, FKEY, FAIR_LUA, SEAL_ERR } from './_fair.js';
import { STAT_LUA, dayKey } from './_stats.js';

// Plinko: la bola cruza 12 filas de clavijas; en cada una va a la izquierda o a la derecha (50/50, sin trucos).
// La casilla donde cae = cuántas veces fue a la derecha (0 a 12). El camino sale de la clave sellada (ver _fair.js).
// Va dentro de /api/mines?g=plinko porque el plan gratis de Vercel permite máximo 12 funciones.
// Multiplicadores ×10 (enteros, para no perder decimales), de la orilla al centro. Los tres riesgos devuelven 87 % en promedio (casa 13 %).
// En bajo y medio se gana en el 39 % de las bolas; en alto, en el 15 %, pero con premios más grandes.
const HALF = {
  bajo: [100, 30, 18, 14, 12, 6, 5],
  medio: [300, 80, 30, 17, 11, 5, 3],
  alto: [500, 200, 50, 22, 7, 3, 2]
};
const mirror = (a) => [...a, ...a.slice(0, 6).reverse()];
export const PLINKO = { min: 10, max: 500, cap: 5000, rows: 12, edge: 0.13, mults: Object.fromEntries(Object.entries(HALF).map(([k, a]) => [k, mirror(a).map((x) => x / 10)])) };
const RISK = { bajo: 'bajo', medio: 'medio', alto: 'alto' };
export const payOf = (bet, risk, bin) => Math.min(PLINKO.cap, Math.floor(bet * mirror(HALF[risk])[bin] / 10));

// Cobra la apuesta y paga el premio en un solo paso. KEYS: usuario, candado, resumen, claves · ARGV: apuesta, pago, clave, número, clave siguiente, día, hora
// Devuelve {estado, monedas, nombre, bolas, apostado, pagado}; cada 10 bolas entrega el resumen para el canal de logs.
const DROP = FAIR_LUA + STAT_LUA + `if tonumber(redis.call('HGET', KEYS[1], 'coins') or '0') < tonumber(ARGV[1]) then return {-1} end
if not redis.call('SET', KEYS[2], '1', 'NX', 'PX', 250) then return {-5} end
if not fairOk(KEYS[4], 'p', ARGV[3], ARGV[4]) then redis.call('DEL', KEYS[2]) return {-6} end
fairNext(KEYS[4], 'p', ARGV[5])
local coins = redis.call('HINCRBY', KEYS[1], 'coins', tonumber(ARGV[2]) - tonumber(ARGV[1]))
redis.call('HINCRBY', KEYS[1], 'pbet', ARGV[1])
redis.call('HINCRBY', KEYS[1], 'pwon', ARGV[2])
redis.call('HINCRBY', KEYS[1], 'pgames', 1)
local uid = string.sub(KEYS[1], 10)
stIn(uid, ARGV[6], 'p', ARGV[1]) stOut(uid, ARGV[6], 'p', ARGV[1], ARGV[2], ARGV[7])
local n = redis.call('HINCRBY', KEYS[3], 'n', 1)
local b = redis.call('HINCRBY', KEYS[3], 'bet', ARGV[1])
local w = redis.call('HINCRBY', KEYS[3], 'won', ARGV[2])
if n >= 10 then redis.call('DEL', KEYS[3]) else redis.call('EXPIRE', KEYS[3], 604800) end
return {1, coins, redis.call('HGET', KEYS[1], 'name') or 'Jugador', n, b, w}`;

const fmt = (n) => Number(n).toLocaleString('es-MX');

export default async function plinko(req, res) {
  if (req.method === 'GET') return send(res, 200, { config: PLINKO, now: Date.now() });
  if (req.method !== 'POST') return send(res, 405, { error: 'Método no permitido' });
  if (!sameOrigin(req)) return send(res, 403, { error: 'Origen no permitido' });
  const s = readSession(req);
  if (!s) return send(res, 401, { error: 'Inicia sesión con Discord para jugar' });
  const b = req.body || {}, bet = Number(b.bet), risk = Object.hasOwn(RISK, b.risk) ? b.risk : null;
  if (!Number.isInteger(bet) || bet < PLINKO.min || bet > PLINKO.max) return send(res, 400, { error: `La apuesta es de ${PLINKO.min} a ${PLINKO.max} monedas` });
  if (!risk) return send(res, 400, { error: 'Elige el riesgo: bajo, medio o alto' });
  try {
    const f = await loadFair(s.id, true), { seed, nonce } = f.p, cs = betKey(b.cs, f.cs), after = newSeed();
    if (b.hash && b.hash !== sha(seed)) return send(res, 409, { error: SEAL_ERR, fair: publicFair(f) }); // solo se juega con el sello que el jugador vio
    const path = pathFrom(seed, cs, nonce), bin = path.reduce((a, x) => a + x, 0), pay = payOf(bet, risk, bin), mult = PLINKO.mults[risk][bin];
    const [r, coins, name, n, sb, sw] = await redis('EVAL', DROP, 4, K.user(s.id), `rbx:plinko:rl:${s.id}`, `rbx:plinko:sum:${s.id}`, FKEY(s.id), bet, pay, seed, nonce, after, dayKey(), Date.now());
    if (r === -6) return send(res, 409, { error: SEAL_ERR, fair: publicFair(await loadFair(s.id)) });
    if (r === -1) return send(res, 400, { error: 'No tienes suficientes monedas' });
    if (r === -5) return send(res, 429, { error: 'Vas muy rápido, espera un momento' });
    const u = who(s.id, name);
    // Premios grandes: aviso en el chat y log al momento. Lo demás va en un resumen cada 10 bolas para no llenar el canal.
    if (pay >= 500) await chatSystem(`🍇 ${String(name).slice(0, 32)} ganó ${fmt(pay)} monedas en Plinko (x${(pay / bet).toFixed(2)})`);
    if (pay >= 500 || (mult >= 5 && pay >= 100)) await logEvent(`🍇 ${u} ganó en Plinko: apostó ${fmt(bet)} (riesgo ${risk}) → **${fmt(pay)} monedas** (x${(pay / bet).toFixed(2)})`);
    if (n >= 10) await logEvent(`🍇 ${u} soltó 10 bolas en Plinko: apostó ${fmt(sb)}, le pagaron ${fmt(sw)} · casa ${sb >= sw ? '+' : ''}${fmt(sb - sw)}`);
    send(res, 200, { path, bin, pay, mult, bet, coins, next: sealOf(after, nonce + 1), proof: { g: 'p', s: seed, h: sha(seed), c: cs, n: nonce, r: path, x: mult, b: bet, w: pay }, now: Date.now() });
  } catch { send(res, 500, { error: 'Algo falló, intenta de nuevo' }); }
}
