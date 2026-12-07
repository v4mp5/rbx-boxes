import { SITE, cookie } from '../_lib.js';

// GET /api/auth/logout → cierra la sesión.
export default function handler(req, res) {
  res.setHeader('Set-Cookie', cookie('rbx_s', '', 0));
  res.setHeader('Cache-Control', 'no-store');
  res.redirect(302, `${SITE}/`);
}
