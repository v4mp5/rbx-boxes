/* Página para verificar una partida. Todo se calcula aquí, en el dispositivo de quien la abre; al servidor solo se le piden los datos de las
   rondas de Crash del historial (/verificar#crash-123), nunca si la partida es correcta. */
const $ = (id) => document.getElementById(id);
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const fmt = (n) => Number(n).toLocaleString('es-MX');
const GAME = { m: 'Mines', p: 'Plinko', g: 'Regalo', c: 'Crash' }, GIFT = { basico: 'básico', epico: 'épico', legendario: 'legendario' };
const sumUp = (p) => (p.g === 'c' ? `x${p.r.toFixed(2)}` : p.g === 'p' ? `${fmt(p.w)} monedas` : p.g === 'm' ? `${p.m} mina${p.m === 1 ? '' : 's'}` : `${fmt(p.w)} Rbx`);
let P = null, run = 0;

const view = (p, c) => {
  if (p.g === 'c') return `<span class="num big">x${c.r.toFixed(2)}</span>`;
  if (p.g === 'g') return `<span class="num big">${fmt(c.w)} Rbx</span>`;
  if (p.g === 'm') return `<div class="mines">${Array.from({ length: 25 }, (_, i) => (c.r.includes(i) ? '<span class="m" aria-label="mina">✸</span>' : '<span aria-label="gema">◆</span>')).join('')}</div>`;
  return `<div class="path">${c.r.map((x, i) => `<span aria-label="${x ? 'derecha' : 'izquierda'}">${x ? '→' : '←'}<small>${c.b[i]}</small></span>`).join('')}</div>`;
};
const explain = (p, c) => {
  const h = c.blocks[0];
  if (p.g === 'c') return ['Los primeros 13 caracteres de la mezcla se vuelven un número entre 0 y 1. El choque es 0.84 dividido entre ese número, con mínimo x1.00 y máximo x100.', `0x<mark>${h.slice(0, 13)}</mark> → ${c.u.toFixed(10)}\n0.84 / ${c.u.toFixed(10)} = ${(0.84 / c.u).toFixed(4)}\nChoque: x${c.r.toFixed(2)}`];
  if (p.g === 'p') return ['Cada par de caracteres es un número de 0 a 255, uno por fila. Menos de 128 va a la izquierda; 128 o más, a la derecha.', `${c.b.join(' · ')}\nDerechas: ${c.bin} → casilla ${c.bin + 1} de 13\nMultiplicador: x${p.x} · apostó ${fmt(p.b)} → recibió ${fmt(p.w)}`];
  if (p.g === 'm') return ['Cada 8 caracteres de la mezcla escogen una casilla de las que quedan libres. Ahí va una mina. Las casillas se cuentan del 1 al 25, por renglones.', `Minas en: ${c.r.map((x) => x + 1).join(', ')}`];
  let a = 0; const rows = p.i.map(([v, pr], i) => { const f = a, t = (a += Math.round(pr * 100)) - 1; return `${i === c.tier ? '➜ ' : '   '}${f} a ${t} → ${fmt(v)} Rbx (${pr}%)`; });
  return ['Los primeros 8 caracteres de la mezcla se vuelven un número de 0 a 9999. Según las probabilidades publicadas, ese número decide el premio.', `Salió: ${c.r}\n${rows.join('\n')}`];
};
const python = (p) => {
  const q = JSON.stringify, head = `import hashlib, hmac\n\nclave = ${q(p.s)}\nsello = ${q(p.v || p.h)}  # lo que se vio antes de jugar\n\nprint("El sello coincide:", hashlib.sha256(clave.encode()).hexdigest() == sello)\n\n`;
  if (p.g === 'c') return `${head}jugadores = ${q(p.c.join(','))}  # claves de los primeros que apostaron\nronda = ${p.n}\n\nh = hmac.new(clave.encode(), f"{jugadores}:{ronda}".encode(), hashlib.sha256).hexdigest()\nu = (int(h[:13], 16) + 1) / 2**52\nprint("Choque: x%.2f" % min(100, max(1, int(84 / u) / 100)))\n`;
  const mix = `jugador = ${q(p.c)}\npartida = ${p.n}\n\ndef mezcla(n):\n    datos, i = b"", 0\n    while len(datos) < n:\n        datos += hmac.new(clave.encode(), f"{jugador}:{partida}:{i}".encode(), hashlib.sha256).digest()\n        i += 1\n    return datos\n\n`;
  if (p.g === 'p') return `${head}${mix}camino = [1 if b >= 128 else 0 for b in mezcla(12)[:12]]\nprint("Camino:", " ".join("derecha" if x else "izquierda" for x in camino))\nprint("Casilla:", sum(camino) + 1, "de 13")\n`;
  const fl = `def numero(b):  # 4 bytes -> de 0 a 1\n    return b[0] / 256 + b[1] / 256**2 + b[2] / 256**3 + b[3] / 256**4\n\n`;
  if (p.g === 'm') return `${head}${mix}${fl}minas, libres = ${p.m}, list(range(25))\ndatos = mezcla(minas * 4)\nsalen = [libres.pop(int(numero(datos[i * 4:i * 4 + 4]) * len(libres))) + 1 for i in range(minas)]\nprint("Minas en las casillas:", sorted(salen))\n`;
  return `${head}${mix}${fl}premios = [${p.i.map(([v, pr]) => `(${v}, ${pr})`).join(', ')}]  # Rbx, probabilidad en %\nsalio = int(numero(mezcla(4)) * 10000)\nprint("Salió:", salio)\nfor rbx, prob in premios:\n    salio -= round(prob * 100)\n    if salio < 0:\n        print("Premio:", rbx, "Rbx")\n        break\n`;
};

const paint = async (p, edited) => {
  const id = ++run; let k;
  try { k = await Fair.check(p); } catch (e) { $('vTitle').textContent = 'Este navegador no puede hacer la cuenta'; $('vText').textContent = 'Prueba con otro navegador más reciente.'; $('verdict').style.setProperty('--c', '#FF8A93'); return; }
  if (id !== run) return; // ya se editó otra vez
  const c = k.calc, mark = (el, ok, a, b) => { el.textContent = ok ? `✓ ${a}` : `✕ ${b}`; el.className = ok ? 'good' : 'bad'; };
  $('verdict').style.setProperty('--c', k.ok ? '#3DCB7A' : '#FF8A93');
  $('vIcon').setAttribute('d', k.ok ? 'M8 12l3 3 5-6' : 'M9 9l6 6M15 9l-6 6');
  $('vTitle').textContent = k.ok ? 'Todo coincide' : 'No coincide';
  $('vText').textContent = k.ok ? (p.v ? 'El resultado ya estaba sellado antes de jugar y nadie lo cambió.' : 'La clave corresponde al sello y el resultado sale de ella.') : edited ? 'Cambiaste un dato, y por eso la cuenta ya no da lo mismo.' : !k.seal || k.seen === false ? 'La clave no corresponde al sello.' : 'La clave da un resultado distinto al de la partida.';
  $('rTitle').textContent = p.g === 'g' ? `Regalo ${GIFT[p.k] || ''} · partida ${fmt(p.n)}` : `${GAME[p.g]} · ${p.g === 'c' ? 'ronda' : 'partida'} ${fmt(p.n)}`;
  $('rView').innerHTML = view(p, c);
  $('kSeed').textContent = p.s; $('kHash').textContent = k.hash; $('kSeal').textContent = p.v || p.h; mark($('s1'), k.seal && k.seen !== false, 'Coincide', 'No coincide');
  $('seenTxt').textContent = p.v ? 'Este sello lo guardó el navegador del jugador antes de apostar.' : 'El navegador no alcanzó a guardar el sello antes de esta partida, así que aquí se usa el que mandó la página.'; $('seenTxt').className = 'mut';
  $('mixTxt').textContent = p.g === 'c' ? (p.c.length ? 'Las claves de los primeros jugadores que apostaron se juntan con el número de ronda. Llegan cuando el sello ya se publicó, así que la página no puede escoger el choque.' : 'En esta ronda no apostó nadie, así que solo se usa el número de ronda.') : 'En cada partida, el navegador del jugador le agrega algo nuevo al azar a su clave, cuando el sello ya se publicó. Por eso la página no puede escoger el resultado.';
  $('kMsg').textContent = p.g === 'c' ? `${p.c.join(',')}:${p.n}` : c.blocks.map((_, i) => `${p.c}:${p.n}:${i}`).join('\n');
  $('kMsg').style.whiteSpace = $('kCalc').style.whiteSpace = $('kMac').style.whiteSpace = 'pre-wrap';
  const used = p.g === 'c' ? 13 : p.g === 'p' ? 24 : p.g === 'g' ? 8 : p.m * 8;
  $('kMac').innerHTML = c.blocks.map((b, i) => { const n = Math.max(0, Math.min(64, used - i * 64)); return `<mark>${esc(b.slice(0, n))}</mark>${esc(b.slice(n))}`; }).join('\n');
  const [t, calc] = explain(p, c); $('calcTxt').textContent = t; $('kCalc').innerHTML = calc; mark($('s3'), k.result, `Coincide: ${sumUp(p)}`, 'No coincide con la partida');
  $('py').textContent = python(p);
};
const fill = () => { $('eSeed').value = P.s; $('eCs').value = P.g === 'c' ? P.c.join(',') : P.c; $('eN').value = P.n; $('eCsLbl').textContent = P.g === 'c' ? 'Claves de los jugadores' : 'Clave del jugador'; };
const edit = () => { const p = { ...P, s: $('eSeed').value.trim(), c: P.g === 'c' ? $('eCs').value.split(',').map((x) => x.trim()).filter(Boolean) : $('eCs').value.trim(), n: Number($('eN').value) || 0 }; paint(p, p.s !== P.s || String(p.c) !== String(P.c) || p.n !== P.n); };
const open = (hash) => {
  const p = Fair.unpack(hash.replace(/^.*#/, ''));
  if (!p) return false;
  P = p; $('empty').hidden = true; $('proof').hidden = false; fill(); paint(P); scrollTo(0, 0); return true;
};
const showList = () => {
  $('proof').hidden = true; $('empty').hidden = false;
  let l = []; try { l = JSON.parse(localStorage.getItem('rbxBoxes.fair')) || []; } catch (e) { /* sin historial */ }
  l = l.filter((x) => Fair.valid(x)).slice(0, 20);
  $('list').innerHTML = l.length ? l.map((p) => `<li><a href="#${Fair.pack(p)}">${GAME[p.g]}${p.g === 'g' ? ` ${esc(GIFT[p.k] || '')}` : ''} · ${fmt(p.n)}<b>${esc(sumUp(p))}</b></a></li>`).join('') : '<li class="mut">Todavía no hay partidas en este dispositivo.</li>';
};
for (const id of ['eSeed', 'eCs', 'eN']) $(id).addEventListener('input', edit);
$('reset').addEventListener('click', () => { fill(); paint(P); });
$('paste').addEventListener('input', () => { const v = $('paste').value.trim(); $('pasteErr').textContent = ''; if (!v) return; const p = Fair.unpack(v.replace(/^.*#/, '')); if (p) { location.hash = Fair.pack(p); $('paste').value = ''; } else $('pasteErr').textContent = 'Ese link no tiene una partida válida'; });
const copy = async (btn, text) => { const t = btn.textContent; try { await navigator.clipboard.writeText(text); btn.textContent = '¡Copiado!'; } catch (e) { btn.textContent = 'No se pudo copiar'; } setTimeout(() => { btn.textContent = t; }, 1600); };
$('copyPy').addEventListener('click', () => copy($('copyPy'), $('py').textContent));
$('copyLink').addEventListener('click', () => copy($('copyLink'), `${location.origin}/verificar#${Fair.pack(P)}`));
const openCrash = async (id, seen) => {
  $('empty').hidden = false; $('proof').hidden = true; $('pasteErr').textContent = '';
  let p = null; try { const j = await (await fetch('/api/crash?r=fair', { cache: 'no-store' })).json(); p = (j.rounds || []).find((x) => x && x.n === id); } catch (e) { /* sin conexión */ }
  if (p) location.replace(`#${Fair.pack(seen ? { ...p, v: seen } : p)}`); else { showList(); $('pasteErr').textContent = `La ronda ${id} ya no está guardada. Solo se guardan las últimas 20.`; }
};
const route = () => {
  const m = /^#crash-(\d{1,12})(?:-([0-9a-f]{64}))?$/.exec(location.hash); if (m) { openCrash(Number(m[1]), m[2]); return; }
  if (!location.hash.slice(1) || !open(location.hash)) showList();
};
addEventListener('hashchange', route); route();
