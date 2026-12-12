import { readSession, sameOrigin, send, redis, K, GIFTS, isGift, pickTier, userState, publicConfig, logEvent, who, chatSystem } from './_lib.js';
const GIFT_NAMES = { basico: 'Regalo básico', epico: 'Regalo épico', legendario: 'Regalo legendario' };

// POST /api/open { gift } → el servidor elige el premio y actualiza el saldo de forma atómica.
const LUA = `local c = tonumber(redis.call('HGET', KEYS[1], 'coins') or '0')
local price = tonumber(ARGV[1])
local v = tonumber(ARGV[2])
if c < price then return -1 end
redis.call('HINCRBY', KEYS[1], 'coins', -price)
redis.call('HINCRBY', KEYS[1], 'spent', price)
redis.call('HINCRBY', KEYS[1], 'opened', 1)
redis.call('HINCRBY', KEYS[1], 'rbx', v)
redis.call('HINCRBY', KEYS[1], 'won', v)
local b = tonumber(redis.call('HGET', KEYS[1], 'best_v') or '0')
if v > b then redis.call('HSET', KEYS[1], 'best_v', v, 'best_t', ARGV[3]) end
redis.call('LPUSH', KEYS[2], ARGV[4])
redis.call('LTRIM', KEYS[2], 0, 29)
return 1`;

export default async function handler(req, res) {
  if (req.method !== 'POST') return send(res, 405, { error: 'Método no permitido' });
  if (!sameOrigin(req)) return send(res, 403, { error: 'Origen no permitido' });
  const s = readSession(req);
  if (!s) return send(res, 401, { error: 'Inicia sesión con Discord' });
  const gift = req.body && req.body.gift;
  if (!isGift(gift)) return send(res, 400, { error: 'Regalo no válido' });
  const tier = pickTier(gift), value = GIFTS[gift].items[tier][0];
  try {
    const r = await redis('EVAL', LUA, 2, K.user(s.id), K.hist(s.id), GIFTS[gift].price, value, tier, JSON.stringify({ k: gift, t: tier, v: value, at: Date.now() }));
    if (r === -1) return send(res, 400, { error: 'No te alcanzan las monedas' });
    const st = await userState(s.id);
    const rare = ['', '', '✨ ', '🌟 '][tier] || '';
    await logEvent(`🎁 ${who(s.id, st.user.name)} abrió ${GIFT_NAMES[gift] || gift} (${GIFTS[gift].price} monedas) → ${rare}**${value} Rbx** (premio ${tier + 1} de 4)`);
    if (value >= 50 || tier === 3) await chatSystem(`🎁 ${st.user.name.slice(0, 32)} sacó ${value} Rbx en un ${GIFT_NAMES[gift] || 'regalo'}`);
    send(res, 200, { ...publicConfig(), result: { gift, tier, value }, ...st });
  } catch (e) { send(res, 500, { error: 'No se pudo abrir el regalo, intenta de nuevo' }); }
}
