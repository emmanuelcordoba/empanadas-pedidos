# Empanadas por encargo · pedidos

Página pública para tomar pedidos y panel para gestionarlos. Next.js 16 (App Router, Server Actions) + Postgres (Neon) + Drizzle ORM + Tailwind 4.

## Qué hace

**Clientes (`/`)**
- Eligen cantidades por variedad, mezclando variedades. Mínimo media docena, siempre de a 6.
- Ven el total en vivo y la promo (desde 24 unidades, $14.000 la docena).
- Eligen retiro o delivery. En delivery, eligen el punto de retiro más cercano y cargan la dirección; el envío se cotiza después.
- Al enviar, reciben un link privado `/pedido/<token>` con el estado, los montos y cómo pagar la seña.
- Después de `ORDERS_CUTOFF`, el formulario se cierra solo.

**Stock (`/admin/stock`, solo admin)**
- Se cargan compras al proveedor y ajustes (+/−) por variedad, en unidades. Queda el historial con quién y cuándo.
- Disponible = cargado − unidades de pedidos confirmados/listos/entregados. No se guarda: se calcula (`src/lib/stock.ts`), así cancelar, editar o volver a «esperando seña» lo corrige solo.
- Solo descuentan los pedidos confirmados desde que existe el control (`orders.stock_counted`); los anteriores no.
- Avisos: la tarjeta de un pedido sin confirmar indica si no alcanza el stock (se puede confirmar igual: queda negativo) y la tabla por variedad muestra el disponible. La web pública no se limita por stock.

**Pedidos al proveedor (`/admin/proveedor`, solo admin)**
- Se registra lo encargado (en docenas, de a media docena, con botones ±; precio por docena, con precios sugeridos en `config.ts`), la entrega acordada y una nota.
- «Completar con lo que falta» arma el pedido con lo necesario para cubrir confirmados y pendientes, descontando lo ya encargado (redondeado a medias docenas).
- Al llegar: se ajusta lo que efectivamente vino y «Marcar recibido» lo suma al stock como compras vinculadas al pedido. «Deshacer recepción» las quita.
- En Stock se ve lo «Encargado» y cómo queda «Con lo encargado».
- «Para ofrecer» (en Stock y en el panel): semáforo por variedad, ya descontados confirmados y pendientes. Verde = disponible ahora; violeta = solo al llegar lo encargado; rojo = sin stock.

**Usuarios y roles**
- **Admin**: ve y gestiona todo, incluidos los usuarios (`/admin/usuarios`).
- **Cadete**: solo ve la hoja de ruta de su punto y marca entregas. Si entra a otra página, vuelve a su hoja.
- Primer acceso: mientras no existe ningún usuario, entrar con tu email y `ADMIN_PASSWORD` te crea como admin. Después esa contraseña deja de servir.
- Desactivar a alguien o cambiarle la contraseña cierra sus sesiones al instante (la sesión se revalida contra la base en cada request).
- Cada cambio de estado queda en `order_events` con el usuario que lo hizo.
- Cada uno cambia su propia contraseña en `/admin/cuenta`. No puede quedar el sistema sin un admin activo.

**Panel (`/admin`)**
- Resumen por variedad y por punto (activos vs. confirmados): son las cantidades para encargar por mayor.
- Caja: vendido, señas cobradas y saldo a cobrar.
- Filtros por estado y punto, y búsqueda por nombre, teléfono o número de pedido.
- Acciones: cotizar envío, registrar seña (confirma el pedido), **confirmar sin seña** (pedidos de confianza: seña $0), marcar **listo para entregar** (uno por uno, o todos los confirmados de una vez filtrando por «Confirmado»), marcar entregado, cancelar o reactivar.
- **Editar pedido** (`/admin/pedido/<id>`): cantidades, datos del cliente, entrega, pago, notas y envío. Recalcula precio y seña con las mismas reglas del formulario público (`src/lib/order-input.ts`), ajusta el estado si cambia la modalidad (`src/lib/order-edit.ts`), detecta si otra persona lo editó al mismo tiempo y deja el detalle del cambio en el historial.
- Botón de WhatsApp con un mensaje armado según el estado (cotización, confirmación).
- **Hoja de ruta por punto** (`/admin/hoja/sur`, `/admin/hoja/modelo`): qué llevar, a quién entregar y cuánto cobrar. Se imprime o se guarda como PDF para el cadete.

## Estados

```
a_cotizar ──(costo de envío)──▶ esperando_sena ──(seña)──▶ confirmado ──(llegó del proveedor)──▶ listo ──▶ entregado
   (solo delivery)               (retiro arranca acá)
cualquiera activo ──▶ cancelado ──(reactivar)──▶ a_cotizar / esperando_sena
```

Las transiciones se validan en el servidor (`src/lib/status.ts`) y cada cambio queda en `order_events`.

## Reglas de precio

Están en `src/lib/config.ts` (precios, variedades, puntos) y `src/lib/pricing.ts`. El servidor recalcula todo y nunca confía en el total que manda el navegador.

| Unidades | Precio |
|---|---|
| 6 | $7.500 |
| 12 | $15.000 |
| 18 | $22.500 |
| 24 | $28.000 (promo) |
| 30 | $35.000 (promo) |

La seña es el 50% de las empanadas; el envío se cobra al entregar.

## Deploy en Vercel (unos 10 minutos)

1. **Subí el código a GitHub**: creá un repo vacío y, desde esta carpeta, ejecutá
   `git init && git add . && git commit -m "init" && git branch -M main && git remote add origin <url> && git push -u origin main`.
2. **Importá el proyecto en Vercel**: *Add New → Project →* elegí el repo. El framework se detecta solo.
3. **Creá la base**: en el proyecto, *Storage → Create Database → Neon (Postgres)*, conectala al proyecto. Eso crea `DATABASE_URL`.
4. **Cargá las variables** en *Settings → Environment Variables* (ver `.env.example`):
   - `ADMIN_PASSWORD`: una contraseña larga.
   - `AUTH_SECRET`: generala con `openssl rand -base64 32`.
   - `ORDERS_CUTOFF`: fecha ISO con zona, ej. `2026-12-19T15:00:00-03:00`.
   - `CUTOFF_LABEL`, `DELIVERY_DAY_LABEL`, `WHATSAPP_NUMBER` (formato `549381…`), `TRANSFER_ALIAS`, `TRANSFER_HOLDER`.
5. **Redeployá** (*Deployments → Redeploy*). El script `vercel-build` corre las migraciones (`drizzle-kit migrate`, idempotente) antes del build cuando existe `DATABASE_URL`, usando `DATABASE_URL_UNPOOLED` si está.

Para cambiar el cierre o la fecha de la próxima tanda, editá las variables y redeployá; no hace falta tocar código.

## Desarrollo local

```bash
cp .env.example .env.local   # completar DATABASE_URL (Postgres local o Neon)
npm install
npm run db:migrate
npm run dev
npm test                     # reglas de precio, teléfonos, estados y resúmenes
```

## Seguridad y límites (conocidos)

- Contraseñas con scrypt (sal por usuario, parámetros guardados en el hash). Login con demora fija ante error y verificación contra un hash de relleno cuando el email no existe, para no revelar qué emails están registrados.
- Sesión JWT en cookie `httpOnly` de 7 días con `sessionVersion`. `proxy.ts` filtra `/admin/*` por firma, y **cada página y Server Action revalida usuario, rol y versión contra la base**.
- Contra bots: honeypot y validación con zod. **Sin rate limiting**: si aparece spam, conviene activar el *Firewall* de Vercel (regla por IP sobre `POST /`) o usar Upstash Ratelimit.
- El link del cliente usa un token aleatorio de 96 bits y no es indexable. Quien tenga el link ve nombre, dirección y montos: no conviene publicarlo.
- El panel trae todos los pedidos y filtra en memoria, lo cual alcanza para cientos de pedidos. Si crece, mover filtros y agregados a SQL (los índices ya están).
- Variedades y puntos se guardan como texto validado: agregar una variedad es editar `config.ts`, sin migración. Si sacás una, los pedidos viejos la siguen mostrando.

## Estructura

```
src/
  app/
    page.tsx, order-form.tsx, actions.ts     # formulario público + Server Action
    pedido/[token]/page.tsx                  # seguimiento del cliente
    admin/login, admin/(panel)/…             # panel, hoja de ruta, acciones
  lib/
    config.ts pricing.ts status.ts           # reglas de negocio (puras, testeadas)
    orders.ts summary.ts phone.ts format.ts
    auth.ts session.ts env.ts queries.ts
    db/schema.ts db/index.ts
  proxy.ts
drizzle/                                     # migraciones SQL generadas
```
