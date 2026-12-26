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

## Juego comprobable

Cualquiera puede comprobar que un resultado no se cambió después de apostar. La página `/verificar` hace la cuenta en el dispositivo del jugador (`fair.js`) y da un programa en Python para repetirla sin la página. El servidor usa el mismo cálculo en `api/_fair.js`.

1. **Sello.** Antes de jugar se publica `SHA-256(clave)`. La clave tiene 32 bytes al azar, en hexadecimal, y se usa una sola vez.
2. **Mezcla.** `HMAC-SHA256(clave, "claveDelJugador:partida:bloque")`, con bloque 0, 1, 2… si hacen falta más de 32 bytes. En cada partida el navegador le agrega algo nuevo al azar a la clave del jugador, cuando el sello ya se publicó, así que el servidor no puede preparar una clave a su favor.
3. **Al terminar** se publica la clave.

| Juego | Cómo sale el resultado |
|---|---|
| Mines | Cada 4 bytes forman un número `f` de 0 a 1. Se saca la casilla `floor(f × casillas libres)` de la lista 0 a 24, una por mina |
| Plinko | Los primeros 12 bytes, uno por fila: menos de 128 izquierda, 128 o más derecha |
| Regalos | `floor(f × 10000)` y se reparte según las probabilidades publicadas |
| Crash | El mensaje es `"clave1,clave2,clave3:ronda"`, con las claves de los 3 primeros que apostaron. `u = (primeros 13 dígitos hex + 1) / 2^52`, choque = `0.84 / u`, entre x1.00 y x100 |

En Crash el choque se calcula cuando cierran las apuestas, no antes.
