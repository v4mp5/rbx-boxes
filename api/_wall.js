import { send, redis, K } from './_lib.js';
import { clean } from './chat.js';

// GET /api/withdraw?muro=1 → muro público de retiros aceptados (lo puede ver cualquiera, sin sesión).
// Solo sale foto, nombre de Discord, cantidad enviada y fecha: nunca el usuario de Roblox ni el ID de Discord.
// No cuentan los retiros de quienes aceptan retiros (el staff), para que el muro solo muestre a jugadores de verdad.
const LUA = `local rows, staff = {}, {}
for _, id in ipairs(redis.call('LRANGE', KEYS[1], 0, 999)) do
  local v = redis.call('HMGET', 'rbx:wd:' .. id, 'uid', 'name', 'amount', 'net', 'status', 'doneBy', 'doneAt', 'at')
  if v[6] then staff[v[6]] = true end
  if v[5] == 'aceptado' and v[1] then rows[#rows + 1] = v end
end
local out, n, total = {}, 0, 0
table.sort(rows, function(a, b) return tonumber(a[7] or a[8] or '0') > tonumber(b[7] or b[8] or '0') end)
for _, v in ipairs(rows) do
  if not staff[v[1]] then
    local net = tonumber(v[4] or '') or tonumber(v[3] or '0')
    n = n + 1 total = total + net
    if n <= 12 then out[#out + 1] = { v[2] or 'Jugador', redis.call('HGET', 'rbx:user:' .. v[1], 'avatar') or '', net, v[7] or v[8] or '0' } end
  end
end
return { n, total, out }`;

let cache = null; // se guarda 60 s en memoria: es igual para todos
export async function wall(req, res) {
  try {
    if (!cache || Date.now() - cache.t > 60000) {
      const [count, total, rows] = await redis('EVAL', LUA, 1, K.wdAll);
      cache = { t: Date.now(), count, total, list: rows.map(([name, avatar, amount, at]) => ({ name: clean(String(name)).slice(0, 32), avatar: /^https:\/\/cdn\.discordapp\.com\//.test(avatar) ? avatar : '', amount: Number(amount) || 0, at: Number(at) || 0 })) };
    }
    send(res, 200, { count: cache.count, total: cache.total, list: cache.list, now: Date.now() });
  } catch { send(res, 500, { error: 'No se pudo cargar el muro' }); }
}
