import { readSession, sameOrigin, send, redis, K, userState, publicConfig, logEvent, chatSystem } from './_lib.js';
import { sha, newSeed, crashFrom, loadFair, betKey } from './_fair.js';
import { STAT_LUA, dayKey, statLost } from './_stats.js';

// Crash navideño: una sola ronda para todos. El trineo despega y el multiplicador sube hasta que se estrella.
// Punto de choque = 0.84 / U (U al azar entre 0 y 1), con tope de x100 → ventaja de la casa del 16 % en cualquier momento de cobro.
// Juego comprobable: al crear la ronda se sella una clave (su SHA-256 se ve desde que abren las apuestas). Al cerrar las apuestas,
// el choque se calcula con esa clave más las claves de los 3 primeros que apostaron: antes de eso no lo sabe nadie, ni el servidor.
// La clave y el choque no se mandan al navegador hasta que el trineo se estrella.
export const CRASH = { min: 25, max: 500, edge: 0.16, maxMult: 100, cap: 5000, betMs: 9000, pauseMs: 4000, k: 0.00008 };
const KEY = { cur: 'rbx:crash:cur', seq: 'rbx:crash:seq', hist: 'rbx:crash:hist', settle: 'rbx:crash:settle', fair: 'rbx:crash:fair', cs: (id) => `rbx:crash:cs:${id}`, bets: (id) => `rbx:crash:bets:${id}` };

/** Multiplicador a los t ms del despegue: crece de forma exponencial (x2 a los ~8.7 s, x10 a los ~29 s, x100 a los ~58 s). */
const multAt = (t) => (t <= 0 ? 1 : Math.floor(Math.exp(CRASH.k * t) * 100 + 1e-9) / 100);
const capMult = (bet) => Math.floor(CRASH.cap / bet * 100) / 100; // al llegar al pago máximo se cobra solo
const autoOf = (b) => Math.min(b.auto > 0 ? b.auto : Infinity, capMult(b.bet));
// Cada apuesta se guarda como "apuesta|cobro auto|multiplicador cobrado|pago|foto|nombre"
const parseBet = (uid, v) => {
  const [bet, auto, cm, pay, av, ...n] = String(v).split('|');
  const pic = /^https:\/\/cdn\.discordapp\.com\//.test(av || '') ? av : '';
  return { uid, bet: +bet, auto: +auto, cm: +cm, pay: +pay, avatar: pic, name: pic || av === '' ? n.join('|') : [av, ...n].join('|') };
};
const cleanAvatar = (u) => (/^https:\/\/cdn\.discordapp\.com\/avatars\/\d{17,20}\/(a_)?[0-9a-f]{32}\.png\?size=64$/.test(u || '') ? u : '');
const cleanName = (s) => String(s || 'Jugador').replace(/[|\r\n]/g, '').slice(0, 32) || 'Jugador';

// Mantiene viva la ronda: si la anterior ya terminó (choque + pausa), la guarda en el historial con su prueba y crea otra.
// Si ya es hora de despegar, cierra las apuestas y entrega las claves para calcular el choque.
// KEYS: actual, contador, historial, por liquidar, pruebas · ARGV: ahora, clave nueva, ms de apuestas, ms de pausa
const ENSURE = `local now = tonumber(ARGV[1])
local c = redis.call('HMGET', KEYS[1], 'id', 'start', 'crash', 'end', 'n', 'seed')
if (not c[1]) or (c[4] and now >= tonumber(c[4]) + tonumber(ARGV[4])) then
  if c[1] then
    redis.call('LPUSH', KEYS[3], c[3]) redis.call('LTRIM', KEYS[3], 0, 19)
    if tonumber(c[5] or '0') > 0 then redis.call('RPUSH', KEYS[4], c[1] .. ':' .. c[3]) end
    redis.call('LPUSH', KEYS[5], c[1] .. '|' .. (c[6] or '') .. '|' .. c[3] .. '|' .. table.concat(redis.call('LRANGE', 'rbx:crash:cs:' .. c[1], 0, 2), ','))
    redis.call('LTRIM', KEYS[5], 0, 19)
  end
  local id = redis.call('INCR', KEYS[2])
  local start = string.format('%d', now + tonumber(ARGV[3]))
  redis.call('DEL', KEYS[1])
  redis.call('HSET', KEYS[1], 'id', id, 'start', start, 'seed', ARGV[2], 'n', 0)
  c = {tostring(id), start, false, false, '0', ARGV[2]}
elseif not c[4] and now >= tonumber(c[2]) then
  redis.call('HSET', KEYS[1], 'closed', 1)
end
return {c[1], c[2], c[3] or '', c[4] or '', c[5], redis.call('LRANGE', KEYS[3], 0, 19), redis.call('LRANGE', KEYS[4], 0, 9), c[6] or '', redis.call('LRANGE', 'rbx:crash:cs:' .. c[1], 0, 2)}`;
// Guarda el choque ya calculado (siempre da lo mismo, así que no importa quién llegue primero). KEYS: actual · ARGV: ronda, choque, fin
const FIX = `if redis.call('HGET', KEYS[1], 'id') == ARGV[1] and redis.call('HEXISTS', KEYS[1], 'end') == 0 then redis.call('HSET', KEYS[1], 'crash', ARGV[2], 'end', ARGV[3]) end
return 1`;
// KEYS: usuario, apuestas, actual · ARGV: uid, apuesta, cobro automático, ahora, nombre, ronda, foto, clave del jugador, día
const BET = STAT_LUA + `local c = redis.call('HMGET', KEYS[3], 'id', 'start', 'closed')
if c[1] ~= ARGV[6] or c[3] or tonumber(ARGV[4]) >= tonumber(c[2]) then return -3 end
if redis.call('HEXISTS', KEYS[2], ARGV[1]) == 1 then return -2 end
local bet = tonumber(ARGV[2])
if tonumber(redis.call('HGET', KEYS[1], 'coins') or '0') < bet then return -1 end
redis.call('HINCRBY', KEYS[1], 'coins', -bet)
redis.call('HINCRBY', KEYS[1], 'cbet', bet)
redis.call('HINCRBY', KEYS[1], 'cgames', 1)
stIn(ARGV[1], ARGV[9], 'c', bet)
redis.call('HSET', KEYS[2], ARGV[1], ARGV[2] .. '|' .. ARGV[3] .. '|0|0|' .. ARGV[7] .. '|' .. ARGV[5])
redis.call('EXPIRE', KEYS[2], 86400)
redis.call('HINCRBY', KEYS[3], 'n', 1)
local ck = 'rbx:crash:cs:' .. ARGV[6]
if redis.call('LLEN', ck) < 3 then redis.call('RPUSH', ck, ARGV[8]) redis.call('EXPIRE', ck, 86400) end
return 1`;
// Cobra una apuesta una sola vez (si ya se cobró, no hace nada). KEYS: usuario, apuestas · ARGV: uid, multiplicador, tope, día, hora
const CASH = STAT_LUA + `local v = redis.call('HGET', KEYS[2], ARGV[1])
if not v then return -1 end
local bet, auto, cm, rest = string.match(v, '^(%d+)|([^|]*)|([^|]*)|%d+|(.*)$')
if not bet then return -1 end
if tonumber(cm) > 0 then return -2 end
local p = math.floor(tonumber(bet) * tonumber(ARGV[2]) + 1e-9)
if p > tonumber(ARGV[3]) then p = tonumber(ARGV[3]) end
redis.call('HSET', KEYS[2], ARGV[1], bet .. '|' .. auto .. '|' .. ARGV[2] .. '|' .. p .. '|' .. rest)
redis.call('HINCRBY', KEYS[1], 'coins', p)
redis.call('HINCRBY', KEYS[1], 'cwon', p)
stOut(ARGV[1], ARGV[4], 'c', bet, p, ARGV[5])
return p`;

const fmtN = (n) => Number(n).toLocaleString('es-MX');
const readBets = async (id) => {
  const h = await redis('HGETALL', KEY.bets(id));
  const out = []; for (let i = 0; i < (h || []).length; i += 2) out.push(parseBet(h[i], h[i + 1]));
  return out;
};
const cash = async (b, roundId, m) => {
  const p = await redis('EVAL', CASH, 2, K.user(b.uid), KEY.bets(roundId), b.uid, m.toFixed(2), CRASH.cap, dayKey(), Date.now());
  if (p >= 0) { b.cm = m; b.pay = p; if (p >= 500) await chatSystem(`🎉 ${b.name} cobró ${fmtN(p)} monedas en Crash (x${m.toFixed(2)})`); }
  return p;
};
/** Paga los cobros automáticos que ya se alcanzaron (seguro de repetir: cada apuesta se cobra una sola vez). */
const settleAuto = async (bets, roundId, m) => {
  for (const b of bets) { const a = autoOf(b); if (!(b.cm > 0) && a <= m) await cash(b, roundId, a); }
};
const roundLog = (id, crash, bets) => {
  const bet = bets.reduce((s, b) => s + b.bet, 0), paid = bets.reduce((s, b) => s + (b.pay || 0), 0);
  const lines = bets.sort((a, b) => b.bet - a.bet).slice(0, 25).map((b) => (b.cm > 0
    ? `✅ <@${b.uid}> (${b.name.replace(/[*_`~|>\\]/g, '')}) ${fmtN(b.bet)} → x${b.cm.toFixed(2)} = **${fmtN(b.pay)}**`
    : `💥 <@${b.uid}> (${b.name.replace(/[*_`~|>\\]/g, '')}) perdió ${fmtN(b.bet)}`));
  return `🛷 Crash #${id} se estrelló en **x${Number(crash).toFixed(2)}** · ${bets.length} jugador${bets.length === 1 ? '' : 'es'} · apostado ${fmtN(bet)} · pagado ${fmtN(paid)} · casa ${paid > bet ? '' : '+'}${fmtN(bet - paid)}\n${lines.join('\n')}`;
};

// Estado compartido de la ronda (se guarda medio segundo en memoria para no gastar la base de datos con muchos jugadores).
let cache = null;
const state = async (fresh) => {
  const now = Date.now();
  if (!fresh && cache && now - cache.at < 500) return cache;
  const ensure = () => redis('EVAL', ENSURE, 5, KEY.cur, KEY.seq, KEY.hist, KEY.settle, KEY.fair, now, newSeed(), CRASH.betMs, CRASH.pauseMs);
  let q = await ensure();
  if (!q[3] && now >= +q[1]) { // las apuestas acaban de cerrar: calcular el choque con la clave sellada y las claves de los jugadores
    const x = crashFrom(q[7], q[8] || [], q[0]), e = +q[1] + Math.ceil(Math.log(x) / CRASH.k);
    await redis('EVAL', FIX, 1, KEY.cur, q[0], x.toFixed(2), e);
    if (now >= e + CRASH.pauseMs) q = await ensure(); // nadie miraba y la ronda ya acabó: empieza otra
    else { q[2] = x.toFixed(2); q[3] = String(e); }
  }
  const [id, start, crash, end, n, hist, settle, seed, cs] = q;
  // Rondas anteriores: pagar cobros automáticos pendientes y mandar el resumen al canal de logs.
  for (const item of settle || []) {
    const [pid, pc] = item.split(':');
    try {
      const pb = await readBets(pid);
      await settleAuto(pb, pid, Number(pc));
      if (await redis('LREM', KEY.settle, 1, item) === 1 && pb.length) {
        try { await statLost(pb.filter((b) => !(b.cm > 0)), Date.now()); } catch { /* las estadísticas nunca detienen el juego */ }
        await logEvent(roundLog(pid, pc, pb));
      }
    } catch { /* se reintenta en la siguiente consulta */ }
  }
  const r = { id: String(id), start: +start, crash: +crash, end: +end, seed, cs: cs || [], hash: seed ? sha(seed) : '' };
  const phase = now < r.start ? 'bet' : now < r.end ? 'fly' : 'crashed';
  const bets = +n > 0 ? await readBets(r.id) : [];
  if (phase !== 'bet' && bets.length) await settleAuto(bets, r.id, phase === 'fly' ? Math.min(multAt(now - r.start), r.crash) : r.crash);
  cache = { at: now, r, phase, bets, hist: (hist || []).map(Number) };
  return cache;
};
const view = (st, uid) => {
  const { r, phase, bets } = st;
  const round = { id: r.id, phase, start: r.start, hash: r.hash };
  if (phase === 'crashed') { round.crash = r.crash; round.end = r.end; round.next = r.end + CRASH.pauseMs; if (r.seed) round.proof = { g: 'c', s: r.seed, h: r.hash, c: r.cs, n: Number(r.id), r: r.crash }; }
  const mine = uid ? bets.find((b) => b.uid === uid) : null;
  return {
    now: Date.now(), config: CRASH, round, hist: st.hist,
    players: [...bets].sort((a, b) => b.bet - a.bet).slice(0, 40).map((b) => ({ name: b.name, avatar: b.avatar, bet: b.bet, cm: b.cm || 0, pay: b.pay || 0, me: b.uid === uid })),
    count: bets.length,
    me: mine ? { bet: mine.bet, auto: mine.auto || 0, cm: mine.cm || 0, pay: mine.pay || 0 } : null
  };
};

export default async function handler(req, res) {
  const s = readSession(req);
  if (req.method === 'GET' && req.query && req.query.r === 'fair') { // pruebas de las últimas 20 rondas, en el mismo orden que el historial
    try {
      const l = (await redis('LRANGE', KEY.fair, 0, 19)) || [];
      return send(res, 200, { rounds: l.map((x) => { const [id, seed, crash, cs] = x.split('|'); return seed ? { g: 'c', s: seed, h: sha(seed), c: cs ? cs.split(',') : [], n: Number(id), r: Number(crash) } : null; }), now: Date.now() });
    } catch { return send(res, 500, { error: 'No se pudieron cargar las pruebas' }); }
  }
  if (req.method === 'GET') {
    try { return send(res, 200, view(await state(false), s && s.id)); } catch { return send(res, 500, { error: 'No se pudo cargar la ronda' }); }
  }
  if (req.method !== 'POST') return send(res, 405, { error: 'Método no permitido' });
  if (!sameOrigin(req)) return send(res, 403, { error: 'Origen no permitido' });
  if (!s) return send(res, 401, { error: 'Inicia sesión con Discord para jugar' });
  const b = req.body || {};
  try {
    let st = await state(true);
    if (b.action === 'bet') {
      const bet = Number(b.bet), auto = b.auto == null || b.auto === '' || Number(b.auto) === 0 ? 0 : Math.floor(Number(b.auto) * 100) / 100;
      if (!Number.isInteger(bet) || bet < CRASH.min || bet > CRASH.max) return send(res, 400, { error: `La apuesta es de ${CRASH.min} a ${CRASH.max} monedas` });
      if (auto !== 0 && !(auto >= 1.01 && auto <= CRASH.maxMult)) return send(res, 400, { error: `El cobro automático va de x1.01 a x${CRASH.maxMult}` });
      if (st.phase !== 'bet' || String(b.round) !== st.r.id) return send(res, 409, { error: 'Las apuestas de esta ronda ya cerraron, espera la siguiente', ...view(st, s.id) });
      const [u, f] = await Promise.all([userState(s.id), loadFair(s.id, true)]);
      const r = await redis('EVAL', BET, 3, K.user(s.id), KEY.bets(st.r.id), KEY.cur, s.id, bet, auto.toFixed(2), Date.now(), cleanName(u.user.name), st.r.id, cleanAvatar(u.user.avatar), betKey(b.cs, f.cs), dayKey());
      if (r === -3) return send(res, 409, { error: 'Las apuestas de esta ronda ya cerraron, espera la siguiente', ...view(await state(true), s.id) });
      if (r === -2) return send(res, 409, { error: 'Ya apostaste en esta ronda', ...view(st, s.id) });
      if (r === -1) return send(res, 400, { error: 'No tienes suficientes monedas' });
    } else if (b.action === 'cashout') {
      const mine = st.bets.find((x) => x.uid === s.id);
      if (String(b.round) !== st.r.id || !mine) return send(res, 409, { error: 'No tienes apuesta en esta ronda', ...view(st, s.id) });
      const now = Date.now();
      if (mine.cm > 0) { /* el cobro automático ya lo pagó */ } else {
      if (st.phase === 'bet') return send(res, 409, { error: 'El trineo todavía no despega', ...view(st, s.id) });
      if (now >= st.r.end) return send(res, 409, { error: `¡Se estrelló en x${st.r.crash.toFixed(2)}!`, ...view(await state(true), s.id) });
      const p = await cash(mine, st.r.id, Math.min(multAt(now - st.r.start), st.r.crash));
      if (p === -2) return send(res, 409, { error: 'Ya cobraste esta ronda', ...view(await state(true), s.id) });
      }
    } else return send(res, 400, { error: 'Acción no válida' });
    st = await state(true);
    send(res, 200, { ...publicConfig(), ...view(st, s.id), ...(await userState(s.id)) });
  } catch { send(res, 500, { error: 'Algo falló, intenta de nuevo' }); }
}
