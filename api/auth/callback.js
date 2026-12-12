import crypto from 'node:crypto';
import { SITE, cookie, getCookie, signSession, redis, K, logEvent, who, publicId, CHAT } from '../_lib.js';

const env = (k) => String(process.env[k] || '').trim().replace(/^["']|["']$/g, '');

// GET /api/auth/callback → Discord regresa aquí; se crea la cuenta (si no existe) y la sesión.
// Si algo falla, regresa a la página con ?error=login&motivo=<código> (nunca incluye secretos).
export default async function handler(req, res) {
  const back = (motivo, detalle) => {
    if (motivo) console.error(`[LOGIN] Falló: ${motivo}${detalle ? ` (${detalle})` : ''}`);
    res.redirect(302, `${SITE}/${motivo ? `?error=login&motivo=${encodeURIComponent(motivo)}` : ''}`);
  };
  const { code, state, error } = req.query || {};
  res.setHeader('Cache-Control', 'no-store');
  if (error) return back('cancelado', String(error).slice(0, 60));
  const saved = getCookie(req, 'rbx_st');
  if (!code || !state) return back('sin_codigo');
  if (!saved) return back('sin_cookie', `host=${req.headers.host}`);
  if (state.length !== saved.length || !crypto.timingSafeEqual(Buffer.from(state), Buffer.from(saved))) return back('estado');
  const clientId = env('DISCORD_APP_ID') || env('DISCORD_CLIENT_ID');
  const secret = env('DISCORD_OAUTH_SECRET') || env('DISCORD_CLIENT_SECRET');
  if (!clientId || !secret) return back('config', `id=${!!clientId} secret=${!!secret}`);
  let u;
  try {
    const r = await fetch('https://discord.com/api/oauth2/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ client_id: clientId, client_secret: secret, grant_type: 'authorization_code', code: String(code), redirect_uri: `${SITE}/api/auth/callback` })
    });
    const tok = await r.json().catch(() => ({}));
    if (!tok.access_token) return back(`discord_${String(tok.error || r.status).slice(0, 40)}`, String(tok.error_description || '').slice(0, 120));
    u = await fetch('https://discord.com/api/users/@me', { headers: { Authorization: `Bearer ${tok.access_token}` } }).then((x) => x.json());
    if (!u.id || !/^\d{17,20}$/.test(u.id)) return back('usuario');
  } catch (e) { return back('red', e.message); }
  try {
    const name = String(u.global_name || u.username || 'Jugador').slice(0, 40);
    const avatar = u.avatar && /^(a_)?[0-9a-f]{32}$/.test(u.avatar) ? `https://cdn.discordapp.com/avatars/${u.id}/${u.avatar}.png?size=64` : '';
    await redis('HSET', K.user(u.id), 'name', name, 'avatar', avatar);
    await redis('HSET', CHAT.avatars, publicId(u.id), avatar); // foto actual para los mensajes del chat
    // Solo para los admins (detectar join x join): país de la conexión (lo da Vercel) e idioma de su Discord. No se guarda la IP.
    const country = String(req.headers['x-vercel-ip-country'] || '').toUpperCase().replace(/[^A-Z]/g, '').slice(0, 2);
    const locale = String(u.locale || '').replace(/[^\w-]/g, '').slice(0, 10);
    const extra = [...(country ? ['country', country] : []), ...(locale ? ['locale', locale] : [])];
    if (extra.length) await redis('HSET', K.user(u.id), ...extra, 'seenAt', Date.now()).catch(() => {});
    await logEvent(`🔑 ${who(u.id, name)} entró a la página · país ${country || '?'} · Discord en ${locale || '?'}`);
    await redis('HSETNX', K.user(u.id), 'coins', 0);
  } catch (e) { return back('base_de_datos', e.message); }
  const sess = signSession({ id: u.id });
  if (!sess.includes('.') || !process.env.BOT_API_KEY && !process.env.SESSION_SECRET) return back('config_sesion');
  res.setHeader('Set-Cookie', [cookie('rbx_s', sess, 30 * 86400), cookie('rbx_st', '', 0)]);
  back('');
}
