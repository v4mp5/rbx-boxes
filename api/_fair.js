import crypto from 'node:crypto';
import { readSession, sameOrigin, send, redis } from './_lib.js';

/* ---------- Juego comprobable (provably fair) ----------
   1) ANTES de jugar, la página enseña el sello de la siguiente partida: SHA-256(clave del servidor).
   2) El resultado sale de HMAC-SHA256(clave del servidor, "clave del jugador:número de partida:bloque").
      En cada partida el navegador le agrega algo nuevo al azar a la clave del jugador, después de ver el sello,
      así que el servidor no puede elegir una clave que le convenga.
   3) AL TERMINAR se revela la clave del servidor, y cualquiera puede recalcular todo en /verificar o en su propia computadora.
   Cada clave se usa una sola vez. El mismo cálculo está en fair.js (navegador). La fórmula de cada juego está explicada en el README. */
export const sha = (s) => crypto.createHash('sha256').update(s).digest('hex');
export const newSeed = () => crypto.randomBytes(32).toString('hex');
const hmac = (seed, msg) => crypto.createHmac('sha256', seed).update(msg).digest();
/** n bytes: bloques de 32 con "clave:número:0", "clave:número:1"… */
const bytes = (seed, cs, nonce, n) => { const out = []; for (let i = 0; out.length < n; i++) out.push(...hmac(seed, `${cs}:${nonce}:${i}`)); return out; };
/** Cada 4 bytes forman un número de 0 a 1 (sin llegar a 1). */
const floats = (seed, cs, nonce, n) => { const b = bytes(seed, cs, nonce, n * 4); return Array.from({ length: n }, (_, i) => b[i * 4] / 256 + b[i * 4 + 1] / 256 ** 2 + b[i * 4 + 2] / 256 ** 3 + b[i * 4 + 3] / 256 ** 4); };

/** Mines: saca m casillas de una lista de 25, una por cada número. */
export const minesFrom = (seed, cs, nonce, m) => { const t = Array.from({ length: 25 }, (_, i) => i); return floats(seed, cs, nonce, m).map((f) => t.splice(Math.floor(f * t.length), 1)[0]); };
/** Plinko: los primeros 12 bytes; menos de 128 = izquierda, 128 o más = derecha. */
export const pathFrom = (seed, cs, nonce) => bytes(seed, cs, nonce, 12).slice(0, 12).map((b) => (b < 128 ? 0 : 1));
/** Regalos: número de 0 a 9999 que se reparte según las probabilidades publicadas. */
export const rollFrom = (seed, cs, nonce) => Math.floor(floats(seed, cs, nonce, 1)[0] * 10000);
export const tierFrom = (roll, items) => { let x = roll; for (let i = 0; i < items.length; i++) { x -= Math.round(items[i][1] * 100); if (x < 0) return i; } return 0; };
/** Crash: 52 bits de HMAC(clave, "claves de los 3 primeros:ronda") → u entre 0 y 1 → 0.84 / u, entre x1.00 y x100. */
export const crashFrom = (seed, seeds, round) => { const u = (parseInt(hmac(seed, `${seeds.join(',')}:${round}`).toString('hex').slice(0, 13), 16) + 1) / 2 ** 52; return Math.min(100, Math.max(1, Math.floor(84 / u) / 100)); };

// Por jugador: su clave (cs) y, por juego (m = Mines, p = Plinko, g = regalos), la clave sellada de la siguiente partida y su número.
export const FKEY = (uid) => `rbx:fair:${uid}`;
const GAMES = ['m', 'p', 'g'];
export const CS_RE = /^[A-Za-z0-9_-]{4,24}$/; // la que guarda el jugador
/** Clave que mandó el navegador para esta partida (la guardada + algo al azar), o la guardada si es una pestaña vieja. */
export const betKey = (cs, stored) => (/^[A-Za-z0-9_-]{4,40}$/.test(String(cs || '')) ? String(cs) : stored);
const LOAD = `for i, g in ipairs({'m', 'p', 'g'}) do
  redis.call('HSETNX', KEYS[1], g .. 's', ARGV[i])
  redis.call('HSETNX', KEYS[1], g .. 'n', 1)
end
if ARGV[4] ~= '' then redis.call('HSETNX', KEYS[1], 'cs', ARGV[4]) end
local v = redis.call('HMGET', KEYS[1], 'cs', 'ms', 'mn', 'ps', 'pn', 'gs', 'gn')
v[1] = v[1] or ''
return v`;
/** Claves actuales del jugador. needCs: si su navegador todavía no mandó una clave, se le pone una al azar para poder jugar. */
export const loadFair = async (uid, needCs) => {
  const v = await redis('EVAL', LOAD, 1, FKEY(uid), newSeed(), newSeed(), newSeed(), needCs ? crypto.randomBytes(8).toString('hex') : '');
  return { cs: v[0], m: { seed: v[1], nonce: Number(v[2]) }, p: { seed: v[3], nonce: Number(v[4]) }, g: { seed: v[5], nonce: Number(v[6]) } };
};
/** Lo que puede ver el navegador: solo los sellos, nunca las claves que todavía no se usan. */
export const publicFair = (f) => ({ cs: f.cs, ...Object.fromEntries(GAMES.map((g) => [g, { hash: sha(f[g].seed), nonce: f[g].nonce }])) });
export const sealOf = (seed, nonce) => ({ hash: sha(seed), nonce });
/* Para los scripts de cada juego: usa la clave sellada una sola vez y deja lista la siguiente, en el mismo paso en que se cobra la apuesta.
   Si la clave o el número ya cambiaron (otra pestaña), no se juega. */
export const FAIR_LUA = `local function fairOk(key, g, seed, nonce)
  local v = redis.call('HMGET', key, g .. 's', g .. 'n')
  return v[1] == seed and v[2] == nonce
end
local function fairNext(key, g, seed) redis.call('HSET', key, g .. 's', seed) redis.call('HINCRBY', key, g .. 'n', 1) end
`;
export const SEAL_ERR = 'El código de la partida cambió, intenta de nuevo';

/** /api/mines?g=fair · GET: sellos y clave del jugador · POST { cs }: cambia su clave. */
export default async function fair(req, res) {
  const s = readSession(req);
  if (!s) return send(res, 401, { error: 'Inicia sesión con Discord' });
  try {
    if (req.method === 'GET') return send(res, 200, { fair: publicFair(await loadFair(s.id)), now: Date.now() });
    if (req.method !== 'POST') return send(res, 405, { error: 'Método no permitido' });
    if (!sameOrigin(req)) return send(res, 403, { error: 'Origen no permitido' });
    const cs = String((req.body && req.body.cs) || '').trim();
    if (!CS_RE.test(cs)) return send(res, 400, { error: 'Tu clave lleva de 4 a 24 letras o números, sin espacios' });
    await redis('HSET', FKEY(s.id), 'cs', cs);
    send(res, 200, { fair: publicFair(await loadFair(s.id)), now: Date.now() });
  } catch { send(res, 500, { error: 'Algo falló, intenta de nuevo' }); }
}
