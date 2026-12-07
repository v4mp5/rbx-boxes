# Rbx Boxes 🎁

Mini app navideña para abrir regalos con moneda ficticia. Las monedas y los Rbx no tienen valor real ni se pueden retirar. No está afiliada a Roblox.

Sitio: https://rbx-boxes.vercel.app

## Archivos

- `index.html`: estructura y estilos de la página.
- `app.js`: toda la lógica (regalos y probabilidades, calendario de adviento, ruleta, sonidos, guardado).
- `vercel.json`: encabezados de seguridad del sitio.

## Cómo hacer cambios

1. Edita los archivos aquí en GitHub (o en tu computadora) y guarda el cambio con un commit en la rama principal.
2. Vercel publica el cambio automáticamente en unos segundos.

### Cosas que se cambian seguido (en `app.js`)

- **Precios y probabilidades:** el objeto `GIFTS` (`price` e `items`, cada premio es `[Rbx, porcentaje]`; los porcentajes deben sumar 100).
- **Recompensas del calendario:** la función `dayReward`.
- **Monedas al empezar:** `coins` dentro de `DEF`.

No pongas scripts dentro de `index.html`: la seguridad del sitio solo permite el código de `app.js`.
