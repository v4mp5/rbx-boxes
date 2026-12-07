# Rbx Boxes

Mini app navideña para abrir regalos con moneda ficticia. Las monedas y los Rbx no tienen valor real ni se pueden retirar. No está afiliada a Roblox.

Sitio: https://rbx-boxes.vercel.app

## Cómo funciona

- Cada jugador entra con su cuenta de Discord.
- Las monedas, los Rbx, el calendario y el historial se guardan en el servidor (base de datos Upstash Redis), no en el navegador.
- El servidor decide el premio de cada regalo; la página solo muestra la animación.
- El bot del servidor de Discord avisa a la página cuando una invite es válida: **+100 monedas** al que invitó en cuanto la persona entra (y -50 si se sale antes de 3 días).

## Archivos

- `index.html`: estructura y estilos de la página.
- `app.js`: lógica de la página (animaciones, ruleta, sonidos, llamadas al servidor).
- `api/_lib.js`: **precios y probabilidades oficiales** (`GIFTS`), recompensas del calendario (`dayReward`), monedas por invite (`INVITE_REWARD`) y descuento si se sale antes de 3 días (`EARLY_LEAVE_PENALTY`), sesión y base de datos.
- `api/me.js`, `api/claim.js`, `api/open.js`: datos del jugador, calendario y abrir regalos.
- `api/auth/*`: entrar y salir con Discord.
- `api/bot/invite.js`: lo usa el bot de Discord (protegido con `BOT_API_KEY`).
- `vercel.json`: encabezados de seguridad.

## Variables de entorno en Vercel

| Variable | Qué es |
|---|---|
| `KV_REST_API_URL`, `KV_REST_API_TOKEN` | Base de datos (las crea Vercel al conectar Upstash) |
| `DISCORD_APP_ID` | ID de la aplicación de Discord (si no está, se usa `DISCORD_CLIENT_ID`) |
| `DISCORD_OAUTH_SECRET` | Secreto OAuth2 de la aplicación (nunca lo subas al código; si no está, se usa `DISCORD_CLIENT_SECRET`) |
| `SESSION_SECRET` | Opcional: texto aleatorio largo para firmar sesiones (si no está, se deriva de `BOT_API_KEY`) |
| `BOT_API_KEY` | Clave compartida con el bot (la misma que `RBX_API_KEY` en el `.env` del bot) |

## Cómo hacer cambios

1. Edita los archivos aquí en GitHub y guarda con un commit en `main`.
2. Vercel publica el cambio automáticamente.

Si cambias precios o probabilidades, hazlo en `api/_lib.js` (los porcentajes de cada regalo deben sumar 100). No pongas scripts dentro de `index.html`: la seguridad del sitio solo permite `app.js`.
