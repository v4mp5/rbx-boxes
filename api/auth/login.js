import crypto from 'node:crypto';
import { SITE, cookie } from '../_lib.js';

// GET /api/auth/login → manda a Discord para iniciar sesión (solo pide el permiso "identify").
// GET /api/auth/logout (vercel.json lo manda aquí con ?out=1) → cierra la sesión.
// Van en una sola función porque el plan gratis de Vercel permite máximo 12.
export default function handler(req, res) {
  if (req.query && req.query.out === '1') {
    res.setHeader('Set-Cookie', cookie('rbx_s', '', 0));
    res.setHeader('Cache-Control', 'no-store');
    return res.redirect(302, `${SITE}/`);
  }
  const clean = (v) => String(v || '').trim().replace(/^["']|["']$/g, '');
  const id = clean(process.env.DISCORD_APP_ID) || clean(process.env.DISCORD_CLIENT_ID);
  if (!id) return res.status(500).send('Falta configurar DISCORD_APP_ID');
  const state = crypto.randomBytes(16).toString('hex');
  const url = new URL('https://discord.com/oauth2/authorize');
  url.search = new URLSearchParams({ client_id: id, response_type: 'code', redirect_uri: `${SITE}/api/auth/callback`, scope: 'identify', state, prompt: 'none' }).toString();
  res.setHeader('Set-Cookie', cookie('rbx_st', state, 600));
  res.setHeader('Cache-Control', 'no-store');
  res.redirect(302, url.toString());
}
