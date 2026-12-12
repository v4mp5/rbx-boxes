import { readSession, redis, K, send } from './_lib.js';

// GET /api/poll → solo monedas, Rbx e invites (1 consulta a la base de datos).
// La página lo llama cada pocos segundos para enterarse sin recargar de las monedas que manda el bot.
export default async function handler(req, res) {
  if (req.method !== 'GET') return send(res, 405, { error: 'Método no permitido' });
  const s = readSession(req);
  if (!s) return send(res, 401, { error: 'Sin sesión', now: Date.now() });
  try {
    const [[coins, rbx, invites], chat] = await Promise.all([redis('HMGET', K.user(s.id), 'coins', 'rbx', 'invites'), redis('GET', 'rbx:chat:seq')]);
    const n = (v) => parseInt(v || '0', 10) || 0;
    send(res, 200, { coins: n(coins), rbx: n(rbx), invites: n(invites), chat: n(chat), now: Date.now() });
  } catch (e) { send(res, 500, { error: 'No se pudo revisar tu cuenta', now: Date.now() }); }
}
