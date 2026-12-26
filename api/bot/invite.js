import crypto from 'node:crypto';
import { send, redis, K, WITHDRAW_INVITES, INVITE_REWARD, EARLY_LEAVE_PENALTY, inviteMult, logEvent, publicId, CHAT } from '../_lib.js';

// POST /api/bot/invite — solo para el bot de Discord (clave secreta BOT_API_KEY).
// { action: "valid" | "early_leave", inviterId, inviteeId }
//  valid       → +100 monedas al que invitó en cuanto la persona entra. Cada persona cuenta UNA sola vez en la vida.
//  early_leave → -50 si esa persona se salió antes de cumplir 3 días en el servidor (una sola vez).
// { action: "avatars", users: [{ id, avatar }] } → el bot manda las fotos actuales de Discord (cuando alguien cambia su foto
//  la vieja deja de existir); solo se actualizan jugadores que ya entraron a la página.
// Estado guardado por persona invitada: "<inviterId>|1" (cuenta) o "<inviterId>|e" (se salió antes de 3 días).
// Estado: "<inviterId>|<multiplicador>" (1 normal, 2 si fue durante invites dobles) o "<inviterId>|e" (se salió antes).
// Si se sale antes, se descuenta el castigo por el mismo multiplicador con el que se pagó. ("|1" de antes = x1)
const LUA = `local cur = redis.call('GET', KEYS[1])
if ARGV[1] == 'valid' then
  if cur then return 0 end
  local m = tonumber(ARGV[5])
  redis.call('SET', KEYS[1], ARGV[2] .. '|' .. m)
  redis.call('HINCRBY', KEYS[2], 'coins', tonumber(ARGV[3]) * m)
  if redis.call('HINCRBY', KEYS[2], 'invites', 1) >= ${WITHDRAW_INVITES} then redis.call('HSET', KEYS[2], 'wok', 1) end -- ya puede retirar
  return m
end
local m = 0
if cur == ARGV[2] .. '|1' then m = 1 elseif cur == ARGV[2] .. '|2' then m = 2 end
if m > 0 then
  redis.call('SET', KEYS[1], ARGV[2] .. '|e')
  redis.call('HINCRBY', KEYS[2], 'coins', -tonumber(ARGV[4]) * m)
  if redis.call('HINCRBY', KEYS[2], 'invites', -1) >= ${WITHDRAW_INVITES - 1} then redis.call('HSET', KEYS[2], 'wok', 1) end -- ya había llegado
  return m
end
return 0`;

// Cambia la foto solo de jugadores que existen y cuya foto es distinta. Devuelve 1 por cada uno que cambió.
const AV = `local out = {}
for i = 1, #KEYS do
  out[i] = 0
  if redis.call('EXISTS', KEYS[i]) == 1 and redis.call('HGET', KEYS[i], 'avatar') ~= ARGV[i] then
    redis.call('HSET', KEYS[i], 'avatar', ARGV[i]) out[i] = 1
  end
end
return out`;

export default async function handler(req, res) {
  if (req.method !== 'POST') return send(res, 405, { error: 'Método no permitido' });
  const key = String(process.env.BOT_API_KEY || '').trim();
  const got = String(req.headers.authorization || '').replace(/^Bearer\s+/i, '');
  if (key.length < 32 || got.length !== key.length || !crypto.timingSafeEqual(Buffer.from(got), Buffer.from(key))) return send(res, 401, { error: 'No autorizado' });
  if (req.body && req.body.action === 'avatars') {
    const list = (Array.isArray(req.body.users) ? req.body.users : []).slice(0, 200)
      .filter((u) => u && /^\d{17,20}$/.test(u.id) && (u.avatar === '' || /^(a_)?[0-9a-f]{32}$/.test(u.avatar)));
    if (!list.length) return send(res, 200, { ok: true, updated: 0 });
    try {
      const urls = list.map((u) => (u.avatar ? `https://cdn.discordapp.com/avatars/${u.id}/${u.avatar}.png?size=64` : ''));
      const done = await redis('EVAL', AV, list.length, ...list.map((u) => K.user(u.id)), ...urls);
      const pairs = []; done.forEach((d, i) => { if (d === 1) pairs.push(publicId(list[i].id), urls[i]); });
      if (pairs.length) await redis('HSET', CHAT.avatars, ...pairs);
      return send(res, 200, { ok: true, updated: pairs.length / 2 });
    } catch { return send(res, 500, { error: 'Error de base de datos' }); }
  }
  const { action, inviterId, inviteeId } = req.body || {};
  const snow = /^\d{17,20}$/;
  if (!['valid', 'early_leave'].includes(action) || !snow.test(inviterId) || !snow.test(inviteeId) || inviterId === inviteeId) return send(res, 400, { error: 'Datos no válidos' });
  try {
    const m = await redis('EVAL', LUA, 2, K.invite(inviteeId), K.user(inviterId), action, inviterId, INVITE_REWARD, EARLY_LEAVE_PENALTY, inviteMult());
    if (m > 0) await logEvent(action === 'valid'
      ? `👥 <@${inviterId}> ganó **+${INVITE_REWARD * m} monedas**${m > 1 ? ' (invites x2 ⚡)' : ''} por invitar a <@${inviteeId}>`
      : `🚪 <@${inviterId}> perdió **-${EARLY_LEAVE_PENALTY * m} monedas**: <@${inviteeId}> se salió antes de 3 días`);
    send(res, 200, { ok: true, changed: m > 0 });
  } catch (e) { send(res, 500, { error: 'Error de base de datos' }); }
}
