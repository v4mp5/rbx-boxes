import crypto from 'node:crypto';
import { send, redis, logEvent, who } from '../_lib.js';
import { WEBHOOK_KEY, isWebhook, readWd, editWd } from '../_wd.js';

// POST /api/bot/withdrawal — solo para el bot de Discord (clave secreta BOT_API_KEY).
//  { action: "set_webhook", url }                          → guarda el webhook que creó el bot en el canal de retiros
//  { action: "accept", id, by, byName }                    → marca el retiro como aceptado
//  { action: "reject", id, by, byName, reason }            → lo rechaza y le devuelve los Rbx a la persona
// Solo se puede decidir un retiro que sigue "pendiente" (una sola vez).
const DECIDE = `local st = redis.call('HGET', KEYS[1], 'status')
if not st then return -2 end
if st ~= 'pendiente' then return -1 end
if ARGV[1] == 'reject' then
  local uid = redis.call('HGET', KEYS[1], 'uid')
  local amt = tonumber(redis.call('HGET', KEYS[1], 'amount') or '0')
  redis.call('HINCRBY', 'rbx:user:' .. uid, 'rbx', amt)
  redis.call('HINCRBY', 'rbx:user:' .. uid, 'withdrawn', -amt)
  redis.call('HSET', KEYS[1], 'status', 'rechazado', 'reason', ARGV[4])
else
  redis.call('HSET', KEYS[1], 'status', 'aceptado')
end
redis.call('HSET', KEYS[1], 'doneBy', ARGV[2], 'doneByName', ARGV[3], 'doneAt', ARGV[5])
return 1`;

const authorized = (req) => {
  const key = String(process.env.BOT_API_KEY || '').trim();
  const got = String(req.headers.authorization || '').replace(/^Bearer\s+/i, '');
  return key.length >= 32 && got.length === key.length && crypto.timingSafeEqual(Buffer.from(got), Buffer.from(key));
};
const snow = /^\d{17,20}$/;

export default async function handler(req, res) {
  if (req.method !== 'POST') return send(res, 405, { error: 'Método no permitido' });
  if (!authorized(req)) return send(res, 401, { error: 'No autorizado' });
  const b = req.body || {};
  try {
    if (b.action === 'set_webhook') {
      const url = String(b.url || '').trim();
      if (!isWebhook(url)) return send(res, 400, { error: 'Webhook no válido' });
      await redis('SET', WEBHOOK_KEY, url);
      return send(res, 200, { ok: true });
    }
    if (b.action !== 'accept' && b.action !== 'reject') return send(res, 400, { error: 'Acción no válida' });
    const id = Number(b.id);
    if (!Number.isInteger(id) || id < 1 || !snow.test(String(b.by || ''))) return send(res, 400, { error: 'Datos no válidos' });
    const reason = String(b.reason || '').trim().slice(0, 300);
    if (b.action === 'reject' && !reason) return send(res, 400, { error: 'Falta el motivo del rechazo' });
    const r = await redis('EVAL', DECIDE, 1, `rbx:wd:${id}`, b.action, String(b.by), String(b.byName || '').slice(0, 64), reason, Date.now());
    const w = await readWd(id);
    if (r === -2 || !w) return send(res, 404, { error: `No existe el retiro #${id}` });
    if (r === -1) return send(res, 409, { error: `El retiro #${id} ya estaba ${w.status}`, withdrawal: w });
    const edited = await editWd(w);
    await logEvent(b.action === 'accept'
      ? `✅ Retiro #${id} aceptado por ${who(String(b.by), b.byName)}: ${w.fast === '1' ? `⚡ ${w.net} Rbx (rápido)` : `${w.amount} Rbx`} de ${who(w.uid, w.name)} para ${w.roblox}`
      : `❌ Retiro #${id} rechazado por ${who(String(b.by), b.byName)}: ${w.amount} Rbx devueltos a ${who(w.uid, w.name)} · motivo: ${reason}`);
    send(res, 200, { ok: true, edited, withdrawal: w });
  } catch (e) { send(res, 500, { error: 'Error de base de datos' }); }
}
