import { readSession, sameOrigin, send, redis, K, WITHDRAW_MIN, WITHDRAW_INVITES, FAST_MIN, FAST_FEE, userState, publicConfig, logEvent, who } from './_lib.js';
import { getWebhook, postWd } from './_wd.js';
import { listWithdrawals } from './_withdrawals.js';
import { wall } from './_wall.js';

// POST /api/withdraw { amount, roblox } → pide un retiro de Rbx.
// 1) Revisa que el usuario de Roblox exista.
// 2) Descuenta los Rbx y guarda la solicitud (todo de una vez, sin que se pueda pedir dos veces el mismo saldo).
// 3) Manda la solicitud al canal de retiros de Discord: con el webhook que crea el bot (lleva botones
//    Aceptar/Rechazar) o, si no hay, con el de la variable DISCORD_RETIROS_WEBHOOK (sin botones).
//    Si Discord falla, se devuelven los Rbx y la solicitud queda como "fallido".
// Para retirar hay que haber llegado a 3 invites válidas alguna vez, o tener ya un retiro aceptado de antes.
// Al cumplirse se guarda "wok" en el jugador, así no se pierde si después alguien se sale.
const GATE_LUA = `local function wdOk(user, list)
  if redis.call('HGET', user, 'wok') == '1' then return true end
  local ok = tonumber(redis.call('HGET', user, 'invites') or '0') >= ${WITHDRAW_INVITES}
  if not ok then
    for _, id in ipairs(redis.call('LRANGE', list, 0, -1)) do
      if redis.call('HGET', 'rbx:wd:' .. id, 'status') == 'aceptado' then ok = true break end
    end
  end
  if ok then redis.call('HSET', user, 'wok', 1) end
  return ok
end
`;
// KEYS: jugador, sus retiros → {1 si puede retirar, invites que lleva}
const GATE = GATE_LUA + `if redis.call('EXISTS', KEYS[1]) == 0 then return {0, 0} end
local ok = wdOk(KEYS[1], KEYS[2])
return {ok and 1 or 0, tonumber(redis.call('HGET', KEYS[1], 'invites') or '0')}`;
const needErr = `Necesitas ${WITHDRAW_INVITES} invites válidas para poder retirar`;
const CREATE = GATE_LUA + `local rbx = tonumber(redis.call('HGET', KEYS[1], 'rbx') or '0')
local amt = tonumber(ARGV[1])
if rbx < amt then return -1 end
if not wdOk(KEYS[1], KEYS[3]) then return -2 end
local id = redis.call('INCR', KEYS[2])
redis.call('HINCRBY', KEYS[1], 'rbx', -amt)
redis.call('HINCRBY', KEYS[1], 'withdrawn', amt)
redis.call('HSET', 'rbx:wd:' .. id, 'uid', ARGV[2], 'name', ARGV[3], 'roblox', ARGV[4], 'robloxId', ARGV[5], 'amount', amt, 'status', 'pendiente', 'at', ARGV[6], 'fast', ARGV[7], 'net', ARGV[8])
redis.call('LPUSH', KEYS[3], id)
redis.call('LPUSH', KEYS[4], id)
return id`;
const REFUND = `if redis.call('HGET', KEYS[2], 'status') ~= 'pendiente' then return 0 end
local amt = tonumber(redis.call('HGET', KEYS[2], 'amount'))
redis.call('HINCRBY', KEYS[1], 'rbx', amt)
redis.call('HINCRBY', KEYS[1], 'withdrawn', -amt)
redis.call('HSET', KEYS[2], 'status', 'fallido')
return 1`;

const USER_RE = /^(?=.{3,20}$)[A-Za-z0-9]+(?:_[A-Za-z0-9]+)?$/; // reglas de nombres de Roblox

// Busca el usuario en Roblox. Devuelve { id, name, displayName }, null si no existe, o undefined si Roblox no respondió.
const findRoblox = async (username) => {
  try {
    const r = await fetch('https://users.roblox.com/v1/usernames/users', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ usernames: [username], excludeBannedUsers: true }),
      signal: AbortSignal.timeout(4000)
    });
    if (!r.ok) return undefined;
    const j = await r.json();
    const u = j && Array.isArray(j.data) ? j.data[0] : null;
    return u ? { id: String(u.id), name: u.name, displayName: u.displayName } : null;
  } catch { return undefined; }
};

export default async function handler(req, res) {
  if (req.method === 'GET' && req.query && req.query.muro) return wall(req, res); // muro público de retiros
  if (req.method === 'GET' && req.query && req.query.puede) { // ¿ya puede retirar? (invites que lleva)
    const s = readSession(req);
    if (!s) return send(res, 401, { error: 'Inicia sesión con Discord' });
    try { const [ok, have] = await redis('EVAL', GATE, 2, K.user(s.id), K.userWd(s.id)); return send(res, 200, { gate: { ok: ok === 1, have: Math.max(0, have), need: WITHDRAW_INVITES }, now: Date.now() }); } catch { return send(res, 500, { error: 'No se pudo revisar tu cuenta' }); }
  }
  if (req.method === 'GET') return listWithdrawals(req, res); // "Mis retiros" (antes /api/withdrawals)
  if (req.method !== 'POST') return send(res, 405, { error: 'Método no permitido' });
  if (!sameOrigin(req)) return send(res, 403, { error: 'Origen no permitido' });
  const s = readSession(req);
  if (!s) return send(res, 401, { error: 'Inicia sesión con Discord para retirar' });
  const hook = await getWebhook();
  if (!hook) return send(res, 503, { error: 'Los retiros todavía no están activos, intenta más tarde' });

  const amount = Number(req.body && req.body.amount);
  const username = String((req.body && req.body.roblox) || '').trim();
  const fast = Boolean(req.body && req.body.fast);
  const min = fast ? FAST_MIN : WITHDRAW_MIN;
  if (!Number.isInteger(amount) || amount < min || amount > 1e6) return send(res, 400, { error: `El mínimo para ${fast ? 'el retiro rápido' : 'retirar'} es ${min} Rbx` });
  const net = fast ? Math.floor(amount * (1 - FAST_FEE)) : amount; // lo que se le manda a la persona
  if (!USER_RE.test(username)) return send(res, 400, { error: 'Ese no es un nombre de usuario de Roblox válido' });

  const found = await findRoblox(username);
  if (found === null) return send(res, 400, { error: `No existe ningún usuario de Roblox llamado "${username}"` });
  const roblox = found ? found.name : username;
  const robloxId = found ? found.id : '';

  try {
    const name = String((await redis('HGET', K.user(s.id), 'name')) || 'Jugador');
    const at = Date.now();
    const id = await redis('EVAL', CREATE, 4, K.user(s.id), K.wdSeq, K.userWd(s.id), K.wdAll, amount, s.id, name, roblox, robloxId, at, fast ? 1 : 0, net);
    if (id === -2) return send(res, 403, { error: needErr });
    if (id === -1) return send(res, 400, { error: 'No tienes suficientes Rbx' });
    try {
      const msg = await postWd(hook, { id, uid: s.id, name, roblox, robloxId, amount, at, status: 'pendiente', fast: fast ? '1' : '0', net });
      await redis('HSET', K.wd(id), 'msg', msg, 'hook', hook.src).catch(() => {});
    } catch (e) {
      await redis('EVAL', REFUND, 2, K.user(s.id), K.wd(id)).catch(() => {});
      return send(res, 502, { error: 'No se pudo enviar la solicitud a Discord. No se te descontó nada, intenta de nuevo.' });
    }
    await logEvent(fast
      ? `⚡ **RETIRO RÁPIDO #${id}** · ${who(s.id, name)} · enviar **${net} Rbx** al Roblox ${roblox}${robloxId ? '' : ' (sin verificar)'} (pidió ${amount}, comisión 15%: ${amount - net})`
      : `💸 ${who(s.id, name)} pidió el retiro #${id}: **${amount} Rbx** para el Roblox ${roblox}${robloxId ? '' : ' (sin verificar)'}`);
    send(res, 200, { ...publicConfig(), withdrawal: { id, amount, net, fast, roblox, displayName: found ? found.displayName : '' }, ...(await userState(s.id)) });
  } catch (e) { send(res, 500, { error: 'No se pudo hacer el retiro, intenta de nuevo' }); }
}
