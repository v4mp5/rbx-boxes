/* Juego comprobable: este archivo corre en TU navegador y vuelve a calcular cada partida sin preguntarle nada al servidor.
   Usa el SHA-256 y el HMAC que ya trae el navegador (WebCrypto). Es el mismo cálculo que hace el servidor en api/_fair.js. */
window.Fair = (() => {
  const enc = new TextEncoder(), hex = (b) => [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, '0')).join('');
  const sha = async (s) => hex(await crypto.subtle.digest('SHA-256', enc.encode(s)));
  const hmac = async (seed, msg) => { const k = await crypto.subtle.importKey('raw', enc.encode(seed), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']); return new Uint8Array(await crypto.subtle.sign('HMAC', k, enc.encode(msg))); };
  // Bloques de 32 bytes: HMAC(clave, "tu clave:número:0"), "…:1", "…:2"
  const bytes = async (p, n) => { const out = [], blocks = []; for (let i = 0; out.length < n; i++) { const b = await hmac(p.s, `${p.c}:${p.n}:${i}`); blocks.push(hex(b)); out.push(...b); } return { b: out, blocks }; };
  const floats = (b, n) => Array.from({ length: n }, (_, i) => b[i * 4] / 256 + b[i * 4 + 1] / 256 ** 2 + b[i * 4 + 2] / 256 ** 3 + b[i * 4 + 3] / 256 ** 4);
  const calc = async (p) => {
    if (p.g === 'c') {
      const h = hex(await hmac(p.s, `${p.c.join(',')}:${p.n}`)), u = (parseInt(h.slice(0, 13), 16) + 1) / 2 ** 52;
      return { r: Math.min(100, Math.max(1, Math.floor(84 / u) / 100)), blocks: [h], u };
    }
    if (p.g === 'p') { const { b, blocks } = await bytes(p, 12), r = b.slice(0, 12).map((x) => (x < 128 ? 0 : 1)); return { r, bin: r.reduce((a, x) => a + x, 0), b: b.slice(0, 12), blocks }; }
    if (p.g === 'm') { const { b, blocks } = await bytes(p, p.m * 4), t = Array.from({ length: 25 }, (_, i) => i); return { r: floats(b, p.m).map((f) => t.splice(Math.floor(f * t.length), 1)[0]), blocks }; }
    const { b, blocks } = await bytes(p, 4), r = Math.floor(floats(b, 1)[0] * 10000);
    let x = r, t = 0; for (let i = 0; i < p.i.length; i++) { x -= Math.round(p.i[i][1] * 100); if (x < 0) { t = i; break; } }
    return { r, tier: t, w: p.i[t][0], blocks };
  };
  const same = (p, c) => {
    if (p.g === 'c') return p.r === c.r;
    if (p.g === 'p') return p.r.join() === c.r.join() && p.w === Math.min(5000, Math.floor(p.b * Math.round(p.x * 10) / 10));
    if (p.g === 'm') { const o = (a) => [...a].sort((x, y) => x - y).join(); return p.r.length === p.m && o(p.r) === o(c.r); }
    return p.r === c.r && p.w === c.w;
  };
  /** Comprueba una partida. p.v = el sello que este navegador vio ANTES de jugar (si lo vio). */
  const check = async (p) => {
    const hash = await sha(p.s), c = await calc(p), seal = hash === p.h, seen = p.v ? p.v === hash : null, result = same(p, c);
    return { ok: seal && seen !== false && result, seal, seen, result, hash, calc: c };
  };
  // Para compartir una partida en un link: /verificar#…
  const pack = (p) => btoa(unescape(encodeURIComponent(JSON.stringify(p)))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  const HEX = /^[0-9a-f]{64}$/, int = (x, a, b) => Number.isInteger(x) && x >= a && x <= b, cs = (x) => typeof x === 'string' && /^[A-Za-z0-9_-]{4,40}$/.test(x);
  /** Revisa que los datos tengan la forma correcta antes de usarlos (el link lo puede escribir cualquiera). */
  const valid = (p) => !!p && typeof p === 'object' && typeof p.s === 'string' && p.s.length <= 200 && typeof p.h === 'string' && HEX.test(p.h) && (p.v == null || HEX.test(p.v)) && int(p.n, 1, 1e12) && (
    p.g === 'c' ? Array.isArray(p.c) && p.c.length <= 3 && p.c.every(cs) && typeof p.r === 'number'
      : cs(p.c) && (p.g === 'p' ? Array.isArray(p.r) && p.r.length === 12 && p.r.every((x) => x === 0 || x === 1) && [p.x, p.b, p.w].every((x) => typeof x === 'number')
        : p.g === 'm' ? int(p.m, 1, 24) && Array.isArray(p.r) && p.r.length <= 25 && p.r.every((x) => int(x, 0, 24))
          : p.g === 'g' && typeof p.r === 'number' && typeof p.w === 'number' && typeof p.k === 'string' && Array.isArray(p.i) && p.i.length > 0 && p.i.length <= 10 && p.i.every((x) => Array.isArray(x) && x.length === 2 && x.every((y) => typeof y === 'number'))));
  const unpack = (s) => { try { const p = JSON.parse(decodeURIComponent(escape(atob(s.replace(/-/g, '+').replace(/_/g, '/'))))); return valid(p) ? p : null; } catch (e) { return null; } };
  return { sha, calc, check, pack, unpack, valid };
})();
