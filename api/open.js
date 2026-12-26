import { readSession, sameOrigin, send, redis, K, GIFTS, isGift, userState, publicConfig, logEvent, who, chatSystem } from './_lib.js';
import { sha, newSeed, rollFrom, tierFrom, loadFair, betKey, publicFair, sealOf, FKEY, FAIR_LUA, SEAL_ERR } from './_fair.js';
const GIFT_NAMES = { basico: 'Regalo básico', epico: 'Regalo épico', legendario: 'Regalo legendario' };

// POST /api/open { gift } → el premio sale de la clave sellada (ver _fair.js) y el saldo se actualiza de forma atómica.
const LUA = FAIR_LUA + `local c = tonumber(redis.call('HGET', KEYS[1], 'coins') or '0')
local price = tonumber(ARGV[1])
local v = tonumber(ARGV[2])
if c < price then return -1 end
if not fairOk(KEYS[3], 'g', ARGV[5], ARGV[6]) then return -6 end
fairNext(KEYS[3], 'g', ARGV[7])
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
  try {
    const f = await loadFair(s.id, true), { seed, nonce } = f.g, after = newSeed(), seen = req.body.hash, cs = betKey(req.body.cs, f.cs);
    if (seen && seen !== sha(seed)) return send(res, 409, { error: SEAL_ERR, fair: publicFair(f) }); // solo se abre con el sello que el jugador vio
    const items = GIFTS[gift].items, roll = rollFrom(seed, cs, nonce), tier = tierFrom(roll, items), value = items[tier][0];
    const r = await redis('EVAL', LUA, 3, K.user(s.id), K.hist(s.id), FKEY(s.id), GIFTS[gift].price, value, tier, JSON.stringify({ k: gift, t: tier, v: value, at: Date.now() }), seed, nonce, after);
    if (r === -6) return send(res, 409, { error: SEAL_ERR, fair: publicFair(await loadFair(s.id)) });
    if (r === -1) return send(res, 400, { error: 'No te alcanzan las monedas' });
    const st = await userState(s.id);
    const rare = ['', '', '✨ ', '🌟 '][tier] || '';
    await logEvent(`🎁 ${who(s.id, st.user.name)} abrió ${GIFT_NAMES[gift] || gift} (${GIFTS[gift].price} monedas) → ${rare}**${value} Rbx** (premio ${tier + 1} de 4)`);
    if (value >= 50 || tier === 3) await chatSystem(`🎁 ${st.user.name.slice(0, 32)} sacó ${value} Rbx en un ${GIFT_NAMES[gift] || 'regalo'}`);
    send(res, 200, { ...publicConfig(), result: { gift, tier, value }, next: sealOf(after, nonce + 1), proof: { g: 'g', s: seed, h: sha(seed), c: cs, n: nonce, k: gift, i: items, r: roll, w: value }, ...st });
  } catch (e) { send(res, 500, { error: 'No se pudo abrir el regalo, intenta de nuevo' }); }
}
