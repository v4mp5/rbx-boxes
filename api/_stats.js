import { redis, K } from './_lib.js';

/* ---------- Estadísticas avanzadas (solo las ve el propio jugador) ----------
   rbx:st:<uid>  → récords y victorias por juego (m = Mines, c = Crash, p = Plinko): n jugadas, v ganadas, x mayor premio, y mejor multiplicador ×100;
                   s racha actual, S mejor racha, d0 primer día guardado
   rbx:std:<uid> → por día y juego: "20261226:mn" jugadas, "…b" apostado, "…w" recibido, "…v" ganadas (se guardan 31 días)
   rbx:stl:<uid> → últimas 50 jugadas: "juego|apostado|recibido|hora"
   Se guardan dentro del mismo script que paga cada juego, así que siempre cuadran con el saldo. */
export const STAT_LUA = `local function stIn(uid, day, g, bet)
  local d, t = 'rbx:std:' .. uid, 'rbx:st:' .. uid
  redis.call('HINCRBY', d, day .. ':' .. g .. 'n', 1) redis.call('HINCRBY', d, day .. ':' .. g .. 'b', bet)
  redis.call('HINCRBY', t, g .. 'n', 1) redis.call('HSETNX', t, 'd0', day)
end
local function stOut(uid, day, g, bet, pay, at)
  local d, t = 'rbx:std:' .. uid, 'rbx:st:' .. uid
  bet = tonumber(bet) pay = tonumber(pay)
  if pay > 0 then redis.call('HINCRBY', d, day .. ':' .. g .. 'w', pay) end
  if pay > bet then
    redis.call('HINCRBY', d, day .. ':' .. g .. 'v', 1) redis.call('HINCRBY', t, g .. 'v', 1)
    local s, y = redis.call('HINCRBY', t, 's', 1), math.floor(pay / bet * 100 + 0.5)
    if s > tonumber(redis.call('HGET', t, 'S') or '0') then redis.call('HSET', t, 'S', s) end
    if pay > tonumber(redis.call('HGET', t, g .. 'x') or '0') then redis.call('HSET', t, g .. 'x', pay) end
    if y > tonumber(redis.call('HGET', t, g .. 'y') or '0') then redis.call('HSET', t, g .. 'y', y) end
  elseif pay < bet then redis.call('HSET', t, 's', 0) end
  redis.call('LPUSH', 'rbx:stl:' .. uid, g .. '|' .. bet .. '|' .. pay .. '|' .. at) redis.call('LTRIM', 'rbx:stl:' .. uid, 0, 49)
end
`;
/** Día en hora de México, como 20261226. */
export const dayKey = (t = Date.now()) => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Mexico_City' }).format(new Date(t)).replace(/-/g, '');
// Apuestas de Crash que nadie cobró. ARGV: día, hora, y luego jugador, apuesta, jugador, apuesta…
const LOST = STAT_LUA + `for i = 3, #ARGV, 2 do stOut(ARGV[i], ARGV[1], 'c', ARGV[i + 1], 0, ARGV[2]) end return 1`;
export const statLost = (bets, at) => (bets.length ? redis('EVAL', LOST, 0, dayKey(at), at, ...bets.flatMap((b) => [b.uid, b.bet])) : 0);

const GAMES = ['m', 'c', 'p'];
export const readStats = async (uid) => {
  const [t, d, log, u] = await Promise.all([redis('HGETALL', `rbx:st:${uid}`), redis('HGETALL', `rbx:std:${uid}`), redis('LRANGE', `rbx:stl:${uid}`, 0, 49),
    redis('HMGET', K.user(uid), ...GAMES.flatMap((g) => [`${g}games`, `${g}bet`, `${g}won`]))]);
  const o = {}; for (let i = 0; i < (t || []).length; i += 2) o[t[i]] = t[i + 1];
  const n = (x) => parseInt(x || '0', 10) || 0, min = dayKey(Date.now() - 30 * 864e5), days = {}, old = [];
  for (let i = 0; i < (d || []).length; i += 2) {
    const [day, f] = d[i].split(':');
    if (day < min) { old.push(d[i]); continue; }
    ((days[day] ||= {})[f[0]] ||= [0, 0, 0, 0])['nbwv'.indexOf(f[1])] = n(d[i + 1]);
  }
  if (old.length) await redis('HDEL', `rbx:std:${uid}`, ...old.slice(0, 500)).catch(() => {}); // solo se guardan 31 días
  return {
    today: dayKey(), since: o.d0 || null, streak: n(o.s), best: n(o.S), days, // days[día][juego] = [jugadas, apostado, recibido, ganadas]
    games: Object.fromEntries(GAMES.map((g, i) => [g, { n: n(u[i * 3]), b: n(u[i * 3 + 1]), w: n(u[i * 3 + 2]), tn: n(o[`${g}n`]), v: n(o[`${g}v`]), x: n(o[`${g}x`]), y: n(o[`${g}y`]) / 100 }])),
    log: (log || []).map((x) => { const [g, b, w, at] = x.split('|'); return { g, b: n(b), w: n(w), at: n(at) }; })
  };
};
