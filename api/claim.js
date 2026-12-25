import { readSession, sameOrigin, send, redis, K, mxToday, canClaim, dayReward, NY_REWARDS, nyDoor, nyYear, userState, publicConfig, logEvent, who } from './_lib.js';

// POST /api/claim { day } → abre la puerta del calendario de adviento (una sola vez).
// POST /api/claim { cal: "ny", day } → abre la puerta del calendario de Año Nuevo (1 = 26 dic … 7 = 1 ene).
const LUA = `if redis.call('SADD', KEYS[1], ARGV[1]) == 1 then
  return redis.call('HINCRBY', KEYS[2], 'coins', tonumber(ARGV[2]))
end
return -1`;

export default async function handler(req, res) {
  if (req.method !== 'POST') return send(res, 405, { error: 'Método no permitido' });
  if (!sameOrigin(req)) return send(res, 403, { error: 'Origen no permitido' });
  const s = readSession(req);
  if (!s) return send(res, 401, { error: 'Inicia sesión con Discord' });
  const day = Number(req.body && req.body.day);
  const t = mxToday();
  if (req.body && req.body.cal === 'ny') {
    if (!Number.isInteger(day) || day < 1 || day > 7 || day !== nyDoor(t)) return send(res, 400, { error: 'Esta puerta no se puede abrir hoy' });
    const reward = NY_REWARDS[day - 1];
    try {
      const r = await redis('EVAL', LUA, 2, K.claimed(s.id), K.user(s.id), `ny${nyYear(t)}-${day}`, reward);
      if (r === -1) return send(res, 409, { error: 'Ya abriste esta puerta' });
      const st = await userState(s.id);
      await logEvent(`🎆 ${who(s.id, st.user.name)} abrió la puerta ${day} del calendario de Año Nuevo: +${reward} monedas (tiene ${st.coins})`);
      return send(res, 200, { ...publicConfig(), reward, ...st });
    } catch { return send(res, 500, { error: 'No se pudo abrir la puerta' }); }
  }
  if (!Number.isInteger(day) || day < 1 || day > 25 || !canClaim(day, t.dec, t.y)) return send(res, 400, { error: 'Esta puerta no se puede abrir hoy' });
  try {
    const r = await redis('EVAL', LUA, 2, K.claimed(s.id), K.user(s.id), `${t.y}-${day}`, dayReward(day));
    if (r === -1) return send(res, 409, { error: 'Ya abriste esta puerta' });
    const st = await userState(s.id);
    await logEvent(`📅 ${who(s.id, st.user.name)} abrió la puerta del día ${day}: +${dayReward(day)} monedas (tiene ${st.coins})`);
    send(res, 200, { ...publicConfig(), reward: dayReward(day), ...st });
  } catch (e) { send(res, 500, { error: 'No se pudo abrir la puerta, intenta de nuevo' }); }
}
