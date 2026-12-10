// Funciones compartidas de los retiros: el mensaje de Discord y el webhook del canal de retiros.
import { redis } from './_lib.js';

export const WEBHOOK_KEY = 'rbx:cfg:retiros_webhook'; // webhook que crea el bot (permite botones)
export const isWebhook = (u) => /^https:\/\/(?:canary\.|ptb\.)?discord(?:app)?\.com\/api\/webhooks\/\d+\/[\w-]+$/.test(u);

// Webhook a usar: primero el del bot (con botones); si no hay, el de la variable de Vercel (sin botones).
export const getWebhook = async () => {
  const fromBot = String((await redis('GET', WEBHOOK_KEY).catch(() => null)) || '');
  if (isWebhook(fromBot)) return { url: fromBot, buttons: true, src: 'bot' };
  const env = String(process.env.DISCORD_RETIROS_WEBHOOK || '').trim();
  if (isWebhook(env)) return { url: env, buttons: false, src: 'env' };
  return null;
};
export const hookUrl = async (src) => {
  if (src === 'bot') { const u = String((await redis('GET', WEBHOOK_KEY).catch(() => null)) || ''); return isWebhook(u) ? u : null; }
  const env = String(process.env.DISCORD_RETIROS_WEBHOOK || '').trim();
  return isWebhook(env) ? env : null;
};

const fmt = (n) => Number(n).toLocaleString('es-MX');
const STATUS = {
  pendiente: { color: 0xFFC93C, text: () => '⏳ Pendiente' },
  aceptado: { color: 0x23A55A, text: (w) => `✅ Aceptado${w.doneBy ? ` por <@${w.doneBy}>` : ''}` },
  rechazado: { color: 0xF23F43, text: (w) => `❌ Rechazado${w.doneBy ? ` por <@${w.doneBy}>` : ''}` }
};

/** Mensaje completo (embed y, si está pendiente y el webhook lo permite, botones). */
export const wdMessage = (w, withButtons) => {
  const st = STATUS[w.status] || STATUS.pendiente;
  const roblox = w.robloxId ? `[${w.roblox}](https://www.roblox.com/users/${w.robloxId}/profile)` : `${w.roblox} (sin verificar)`;
  const fields = [
    { name: w.fast === '1' ? 'Enviar' : 'Cantidad', value: w.fast === '1' ? `**${fmt(w.net)} Rbx**\n(pidió ${fmt(w.amount)}, −15%)` : `**${fmt(w.amount)} Rbx**`, inline: true },
    { name: 'Roblox', value: roblox, inline: true },
    { name: 'Discord', value: `<@${w.uid}> (${w.name})`, inline: false },
    { name: 'Estado', value: st.text(w), inline: true }
  ];
  if (w.status === 'rechazado' && w.reason) fields.push({ name: 'Motivo', value: String(w.reason).slice(0, 1000), inline: false });
  const msg = {
    username: 'Rbx Boxes',
    allowed_mentions: { parse: [] },
    embeds: [{ title: w.fast === '1' ? `⚡ Retiro RÁPIDO #${w.id}` : `💸 Solicitud de retiro #${w.id}`, color: w.fast === '1' && w.status === 'pendiente' ? 0xFF7A3D : st.color, fields, timestamp: new Date(Number(w.at)).toISOString() }],
    components: []
  };
  if (withButtons && w.status === 'pendiente') {
    msg.components = [{ type: 1, components: [
      { type: 2, style: 3, label: 'Aceptar', emoji: { name: '✅' }, custom_id: `wd:ok:${w.id}` },
      { type: 2, style: 4, label: 'Rechazar', emoji: { name: '✖️' }, custom_id: `wd:no:${w.id}` }
    ] }];
  }
  return msg;
};

const discord = async (url, method, body) => {
  const r = await fetch(url, { method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), signal: AbortSignal.timeout(6000) });
  if (!r.ok) throw new Error(`Discord respondió ${r.status}`);
  return r.json();
};
/** Publica la solicitud. Devuelve el id del mensaje. */
export const postWd = async (hook, w) => {
  const m = await discord(`${hook.url}?wait=true${hook.buttons ? '&with_components=true' : ''}`, 'POST', wdMessage(w, hook.buttons));
  return String(m.id || '');
};
/** Actualiza el mensaje ya publicado (estado nuevo, sin botones). No falla si no se puede. */
export const editWd = async (w) => {
  if (!w.msg) return false;
  const url = await hookUrl(w.hook || 'env');
  if (!url) return false;
  try { await discord(`${url}/messages/${w.msg}${w.hook === 'bot' ? '?with_components=true' : ''}`, 'PATCH', wdMessage(w, false)); return true; } catch { return false; }
};

/** Lee un retiro completo. */
export const readWd = async (id) => {
  const h = await redis('HGETALL', `rbx:wd:${id}`);
  if (!h || !h.length) return null;
  const o = { id: Number(id) };
  for (let i = 0; i < h.length; i += 2) o[h[i]] = h[i + 1];
  return o;
};
