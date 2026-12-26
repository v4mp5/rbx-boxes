import { readSession, sameOrigin, send, redis, K, CHAT, CHAT_PUSH, chatBody, publicId } from './_lib.js';

// GET /api/chat?after=N → mensajes con número mayor a N (los últimos 50 como máximo).
// GET /api/chat?p=ID → estadísticas públicas de un jugador (al tocar su foto en el chat).
// POST /api/chat { text } → manda un mensaje (hay que tener sesión de Discord).
// Moderación: sin links, groserías tapadas con asteriscos, 1 mensaje cada 3 s y sin repetir el mismo mensaje.

const norm = (w) => w.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '')
  .replace(/[0@4]/g, (c) => ({ 0: 'o', '@': 'a', 4: 'a' })[c]).replace(/[1!|]/g, 'i').replace(/3/g, 'e').replace(/5|\$/g, 's').replace(/7/g, 't')
  .replace(/[^a-zñ]/g, '').replace(/(.)\1+/g, '$1');
// Palabras que se tapan si aparecen dentro de otra (raíces largas) o si son la palabra completa (cortas, para no tapar cosas como "cálculo").
const ROOTS = ['pendej', 'chinga', 'verga', 'culer', 'cabron', 'mierda', 'maricon', 'gilipoya', 'gilipolla', 'putit', 'putas', 'putos', 'hijueputa', 'putamadre', 'hdp', 'malparid', 'mamaguevo', 'cojud', 'pelotud', 'fuck', 'shit', 'bitch', 'nigg', 'nigga', 'niga', 'nigger', 'negrata', 'porno', 'semen', 'vagina', 'pene', 'chupal', 'mamad', 'ojete', 'nalgas', 'retrasad', 'subnormal', 'faggot', 'whore', 'pussy', 'dick', 'cock'];
const WORDS = new Set(['puta', 'puto', 'joto', 'jotos', 'perra', 'zorra', 'culo', 'pito', 'coño', 'cono', 'polla', 'marica', 'pinche', 'mamon', 'mamona', 'naco', 'idiota', 'estupido', 'estupida', 'imbecil', 'tarado', 'sexo', 'sex', 'nazi', 'kys', 'cum', 'ctm', 'csm', 'ptm', 'alv', 'vrg', 'pndj']);
// Las listas pasan por la misma limpieza que los mensajes (si no, "nigga" se volvía "niga" y ya no coincidía con "nigg")
const ROOTS_N = [...new Set(ROOTS.map(norm))], WORDS_N = new Set([...WORDS].map(norm));
const bad = (tok) => { const n = norm(tok); return n.length > 1 && (WORDS_N.has(n) || ROOTS_N.some((r) => n.includes(r))); };
export const clean = (text) => text.split(/(\s+)/).map((t) => (/\s/.test(t) || !bad(t) ? t : '*'.repeat(Math.min(8, [...t].length)))).join('');
const LINK = /(https?:\/\/|www\.|discord\.(gg|com\/invite)|\b[\w-]+\s?(\.|\(dot\)|punto)\s?(com|net|org|gg|xyz|io|me|ly|co|mx|es|link|site|store|app|dev|ru|tk|fun|shop|live|top|online|club|vip)\b)/i;

let cache = null;
const recent = async () => {
  if (cache && Date.now() - cache.at < 900) return cache.list;
  const raw = (await redis('LRANGE', CHAT.list, 0, CHAT.keep - 1)) || [];
  // El filtro también se aplica al mostrar, así los mensajes viejos quedan tapados si se agregan palabras nuevas a la lista
  const list = raw.map((x) => { try { const m = JSON.parse(x); if (!m.sys && m.text) m.text = clean(m.text); return m; } catch { return null; } }).filter(Boolean).reverse();
  // Foto actual de cada jugador (si cambió su foto de Discord, la guardada en el mensaje ya no existe)
  const pids = [...new Set(list.filter((m) => m.p).map((m) => m.p))];
  if (pids.length) {
    const avs = await redis('HMGET', CHAT.avatars, ...pids);
    const map = Object.fromEntries(pids.map((p, i) => [p, avs[i]]));
    for (const m of list) if (m.p && map[m.p] != null) m.avatar = map[m.p];
  }
  cache = { at: Date.now(), list };
  return list;
};

export default async function handler(req, res) {
  if (req.method === 'GET' && req.query && req.query.p) {
    const pid = String(req.query.p);
    if (!/^[\w-]{16}$/.test(pid)) return send(res, 400, { error: 'Jugador no válido' });
    try {
      const uid = await redis('GET', `rbx:pid:${pid}`);
      if (!uid) return send(res, 404, { error: 'No se encontró a este jugador' });
      const f = ['name', 'avatar', 'opened', 'won', 'best_v', 'invites', 'withdrawn', 'cgames', 'mgames', 'pgames'];
      const v = await redis('HMGET', K.user(uid), ...f);
      const o = Object.fromEntries(f.map((k, i) => [k, v[i]]));
      const n = (k) => parseInt(o[k] || '0', 10) || 0;
      return send(res, 200, { profile: { name: o.name || 'Jugador', avatar: o.avatar || '', opened: n('opened'), won: n('won'), best: n('best_v'), invites: n('invites'), withdrawn: n('withdrawn'), crash: n('cgames'), mines: n('mgames'), plinko: n('pgames') }, now: Date.now() });
    } catch { return send(res, 500, { error: 'No se pudieron cargar sus estadísticas' }); }
  }
  if (req.method === 'GET') {
    try {
      const after = Math.max(0, parseInt((req.query && req.query.after) || '0', 10) || 0);
      const list = await recent();
      const out = list.filter((m) => m.id > after).slice(-50);
      return send(res, 200, { messages: out, last: list.length ? list[list.length - 1].id : 0, now: Date.now() });
    } catch { return send(res, 500, { error: 'No se pudo cargar el chat' }); }
  }
  if (req.method !== 'POST') return send(res, 405, { error: 'Método no permitido' });
  if (!sameOrigin(req)) return send(res, 403, { error: 'Origen no permitido' });
  const s = readSession(req);
  if (!s) return send(res, 401, { error: 'Entra con Discord para escribir en el chat' });
  let text = String((req.body && req.body.text) || '').replace(/[\u0000-\u001f\u007f​-‏‪-‮⁦-⁩]/g, ' ').replace(/\s+/g, ' ').trim();
  if (!text) return send(res, 400, { error: 'Escribe un mensaje' });
  if ([...text].length > CHAT.max) return send(res, 400, { error: `Máximo ${CHAT.max} caracteres` });
  if (LINK.test(text)) return send(res, 400, { error: 'No se permiten links en el chat' });
  text = clean(text);
  try {
    const okRate = await redis('SET', `rbx:chat:rl:${s.id}`, '1', 'NX', 'PX', 3000);
    if (okRate !== 'OK') return send(res, 429, { error: 'Espera unos segundos antes de mandar otro mensaje' });
    const sig = norm(text).slice(0, 120) || text.slice(0, 120);
    const prev = await redis('SET', `rbx:chat:last:${s.id}`, sig, 'GET', 'EX', 120);
    if (prev === sig) return send(res, 429, { error: 'No repitas el mismo mensaje' });
    const [name, avatar] = await redis('HMGET', K.user(s.id), 'name', 'avatar');
    const av = /^https:\/\/cdn\.discordapp\.com\/avatars\/\d{17,20}\/(a_)?[0-9a-f]{32}\.png\?size=64$/.test(avatar || '') ? avatar : '';
    const nm = String(name || 'Jugador').slice(0, 32);
    const pid = publicId(s.id);
    await redis('SET', `rbx:pid:${pid}`, s.id, 'EX', 2592000);
    if (av) await redis('HSETNX', CHAT.avatars, pid, av);
    const id = await redis('EVAL', CHAT_PUSH, 2, CHAT.seq, CHAT.list, chatBody({ name: nm, avatar: av, p: pid, text }), CHAT.keep);
    cache = null;
    send(res, 200, { ok: true, id, messages: (await recent()).filter((m) => m.id > (parseInt(req.body.after, 10) || 0)).slice(-50), now: Date.now() });
  } catch { send(res, 500, { error: 'No se pudo mandar el mensaje' }); }
}
