import crypto from 'node:crypto';
import { send, redis, K, INVITE_REWARD } from '../_lib.js';

// POST /api/bot/invite — solo para el bot de Discord (clave secreta BOT_API_KEY).
// { action: "valid" | "revoke", inviterId, inviteeId }
//  valid  → +100 monedas al que invitó. Cada persona invitada cuenta UNA sola vez en la vida.
//  revoke → -100 si esa persona se salió del servidor.
const LUA = `local cur = redis.call('GET', KEYS[1])
if ARGV[1] == 'valid' then
  if cur then return 0 end
  redis.call('SET', KEYS[1], ARGV[2] .. '|1')
  redis.call('HINCRBY', KEYS[2], 'coins', tonumber(ARGV[3]))
  redis.call('HINCRBY', KEYS[2], 'invites', 1)
  return 1
end
if cur == ARGV[2] .. '|1' then
  redis.call('SET', KEYS[1], ARGV[2] .. '|0')
  redis.call('HINCRBY', KEYS[2], 'coins', -tonumber(ARGV[3]))
  redis.call('HINCRBY', KEYS[2], 'invites', -1)
  return 1
end
return 0`;

export default async function handler(req, res) {
  if (req.method !== 'POST') return send(res, 405, { error: 'Método no permitido' });
  const key = process.env.BOT_API_KEY || '';
  const got = String(req.headers.authorization || '').replace(/^Bearer\s+/i, '');
  if (key.length < 32 || got.length !== key.length || !crypto.timingSafeEqual(Buffer.from(got), Buffer.from(key))) return send(res, 401, { error: 'No autorizado' });
  const { action, inviterId, inviteeId } = req.body || {};
  const snow = /^\d{17,20}$/;
  if (!['valid', 'revoke'].includes(action) || !snow.test(inviterId) || !snow.test(inviteeId) || inviterId === inviteeId) return send(res, 400, { error: 'Datos no válidos' });
  try {
    const changed = await redis('EVAL', LUA, 2, K.invite(inviteeId), K.user(inviterId), action, inviterId, INVITE_REWARD);
    send(res, 200, { ok: true, changed: changed === 1 });
  } catch (e) { send(res, 500, { error: 'Error de base de datos' }); }
}
