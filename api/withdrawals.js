import { readSession, send, redis, K } from './_lib.js';

// GET /api/withdrawals → tus últimos 30 retiros (el más nuevo primero), con su estado.
// Se leen todos en una sola consulta a la base de datos.
const LUA = `local ids = redis.call('LRANGE', KEYS[1], 0, 29)
local out = {}
for _, id in ipairs(ids) do
  local v = redis.call('HMGET', 'rbx:wd:' .. id, 'amount', 'roblox', 'status', 'at', 'reason', 'fast', 'net')
  out[#out + 1] = { id, v[1] or '0', v[2] or '', v[3] or 'pendiente', v[4] or '0', v[5] or '', v[6] or '0', v[7] or '' }
end
return out`;

export default async function handler(req, res) {
  if (req.method !== 'GET') return send(res, 405, { error: 'Método no permitido' });
  const s = readSession(req);
  if (!s) return send(res, 401, { error: 'Inicia sesión con Discord' });
  try {
    const rows = (await redis('EVAL', LUA, 1, K.userWd(s.id))) || [];
    const list = rows.map(([id, amount, roblox, status, at, reason, fast, net]) => ({ id: Number(id), amount: Number(amount) || 0, net: Number(net) || Number(amount) || 0, fast: fast === '1', roblox, status, at: Number(at) || 0, reason: status === 'rechazado' ? reason : '' }));
    send(res, 200, { withdrawals: list, now: Date.now() });
  } catch (e) { send(res, 500, { error: 'No se pudieron cargar tus retiros' }); }
}
