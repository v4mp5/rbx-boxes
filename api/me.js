import { readSession, userState, publicConfig, send } from './_lib.js';
import { readStats } from './_stats.js';

// GET /api/me → configuración del juego y, si hay sesión, el estado del jugador.
export default async function handler(req, res) {
  if (req.method !== 'GET') return send(res, 405, { error: 'Método no permitido' });
  const s = readSession(req);
  if (!s) return send(res, 401, { ...publicConfig(), error: 'Sin sesión' });
  if (req.query && req.query.st) { // GET /api/me?st=1 → tus estadísticas avanzadas
    try { return send(res, 200, { stats: await readStats(s.id), now: Date.now() }); } catch { return send(res, 500, { error: 'No se pudieron cargar tus estadísticas' }); }
  }
  try { send(res, 200, { ...publicConfig(), ...(await userState(s.id)) }); }
  catch (e) { send(res, 500, { ...publicConfig(), error: 'No se pudo cargar tu cuenta' }); }
}
