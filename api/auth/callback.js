import crypto from 'node:crypto';
import { SITE, cookie, getCookie, signSession, redis, K } from '../_lib.js';

// GET /api/auth/callback → Discord regresa aquí; se crea la cuenta (si no existe) y la sesión.
export default async function handler(req, res) {
  const back = (msg) => res.redirect(302, `${SITE}/${msg ? '?error=' + encodeURIComponent(msg) : ''}`);
  const { code, state } = req.query || {};
  const saved = getCookie(req, 'rbx_st');
  res.setHeader('Cache-Control', 'no-store');
  if (!code || !state || !saved || state.length !== saved.length || !crypto.timingSafeEqual(Buffer.from(state), Buffer.from(saved))) return back('login');
  try {
    const tok = await fetch('https://discord.com/api/oauth2/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ client_id: process.env.DISCORD_APP_ID || process.env.DISCORD_CLIENT_ID, client_secret: process.env.DISCORD_CLIENT_SECRET, grant_type: 'authorization_code', code: String(code), redirect_uri: `${SITE}/api/auth/callback` })
    }).then((r) => r.json());
    if (!tok.access_token) return back('login');
    const u = await fetch('https://discord.com/api/users/@me', { headers: { Authorization: `Bearer ${tok.access_token}` } }).then((r) => r.json());
    if (!u.id || !/^\d{17,20}$/.test(u.id)) return back('login');
    const name = String(u.global_name || u.username || 'Jugador').slice(0, 40);
    const avatar = u.avatar && /^(a_)?[0-9a-f]{32}$/.test(u.avatar) ? `https://cdn.discordapp.com/avatars/${u.id}/${u.avatar}.png?size=64` : '';
    await redis('HSET', K.user(u.id), 'name', name, 'avatar', avatar);
    await redis('HSETNX', K.user(u.id), 'coins', 0);
    res.setHeader('Set-Cookie', [cookie('rbx_s', signSession({ id: u.id }), 30 * 86400), cookie('rbx_st', '', 0)]);
    back('');
  } catch (e) { back('login'); }
}
