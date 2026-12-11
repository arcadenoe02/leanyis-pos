# Leanyis POS

Sistema POS y tienda en línea para **Leanyis Jewelry** (oro, plata, esmeraldas y oro laminado, dos sedes).
Construido como SaaS multiempresa: cada joyería es una *empresa* que paga una mensualidad.

**Stack:** Next.js 16 (App Router, Server Actions) · Supabase (Postgres + Auth + RLS) · Tailwind CSS 4 · Wompi.

## Fases

| Fase | Qué incluye | Estado |
|---|---|---|
| 1. Base | Login, 4 roles, sedes, equipo, tema claro/oscuro (lámpara), mensualidad con bloqueo escalonado, panel de la plataforma, exportar datos | ✅ |
| 2. Vender e inventario | Piezas con código alfanumérico y QR, etiquetas, stock por sede, entradas y traslados, precio del metal, POS con lector/cámara, contado y plan separe con abonos, pagos mixtos, comprobante 80 mm, caja con cuadre | ✅ |
| 3. Equipo | Marcar entrada/salida al ingresar, horarios, descanso, jornada de 42 h configurable, horas extra con recargos (nocturno desde 7 p. m., dominical/festivo, festivos de Colombia), aprobación de extras, nómina en CSV | ✅ |
| 4. DIAN, clientes y taller | Facturación electrónica con proveedor autorizado, fidelización, órdenes de taller | ⏳ |
| 5. Tienda en línea | Catálogo público, WhatsApp, recordatorios de mensualidad por correo y WhatsApp | ⏳ |

## Roles

| Módulo | Superadmin | Admin | Asesor | Contador |
|---|:-:|:-:|:-:|:-:|
| Inicio, Equipo, Inventario | ✓ | ✓ | ✓ | ✓ |
| Vender, Separe, Taller | ✓ | ✓ | ✓ | |
| Clientes | ✓ | ✓ | ✓ | |
| Caja y DIAN | ✓ | ✓ | ✓ (su sede) | ✓ |
| Tienda en línea | ✓ | ✓ | | |
| Ajustes (empresa, sedes, equipo) | ✓ | | | |
| Mensualidad y exportar datos | ✓ | | | ✓ |

Los permisos se aplican **en la base de datos** (RLS), no solo en pantalla. Nadie puede subirse de rol.

## Mensualidad y bloqueo

El estado se calcula desde la fecha `pagado_hasta` (hora de Colombia), así que no depende de un cron:

1. **5 días antes:** aviso a la superadministradora.
2. **Días 1 a 7 después del vencimiento:** gracia, todo funciona con aviso visible.
3. **Día 8:** solo lectura. Se consulta y se exporta, pero la base de datos rechaza toda escritura.
4. **Al pagar** (Wompi o pago manual en `/plataforma`) se reactiva al instante.

El dueño de la plataforma (tú) puede registrar pagos, dar días extra, suspender o reactivar desde `/plataforma`.

## Puesta en marcha

1. Crea un proyecto en [Supabase](https://supabase.com) (región São Paulo es la más cercana).
2. Aplica la base de datos:
   ```bash
   npx supabase link --project-ref <tu-ref>
   npx supabase db push          # migraciones
   psql "<cadena de conexión>" -f supabase/seed.sql   # planes, Leanyis y sus 2 sedes
   ```
3. Copia `.env.example` a `.env.local` y llena las llaves (Supabase > Project Settings > API, y Wompi).
4. Crea tu usuario de dueño de la plataforma y el de la superadministradora de Leanyis:
   ```bash
   node --env-file=.env.local scripts/crear-usuario.mjs tu@correo.com '<clave>' 'Tu nombre' plataforma
   node --env-file=.env.local scripts/crear-usuario.mjs dueña@leanyis.com '<clave>' 'Nombre' superadmin
   ```
5. `npm install && npm run dev` y entra a http://localhost:3000.
6. En Wompi, configura la URL de eventos: `https://<tu-dominio>/api/webhooks/wompi`.

En Supabase > Authentication desactiva el registro público (los accesos los crea la superadministradora).

## Pruebas

```bash
supabase/tests/probar.sh      # 62 pruebas de permisos, bloqueo, inventario, ventas, separes, turnos y nómina sobre un Postgres local
npm run lint && npm run build
# Recorrido en navegador (con la app y Supabase corriendo):
CHROME_PATH=/usr/bin/google-chrome node e2e/recorrido.mjs
CHROME_PATH=/usr/bin/google-chrome node e2e/ventas.mjs     # inventario, venta mixta, separe, abono, caja
CHROME_PATH=/usr/bin/google-chrome node e2e/turnos.mjs     # marcar llegada, horario, corrección, extras, nómina
DATABASE_URL=... CHROME_PATH=... node e2e/bloqueo.mjs   # usa WOMPI_EVENTS_SECRET=test_events_local
```

## Estructura

```
src/app/(app)/        Pantallas con sesión (inicio, módulos, ajustes)
src/app/plataforma/   Panel del dueño del SaaS
src/app/api/          Exportar datos, pago con Wompi y webhook
src/lib/permisos.ts   Módulos y roles (fuente única para menú y accesos)
src/lib/sesion.ts     Sesión, perfil, empresa y estado de la mensualidad
supabase/migrations/  Esquema, RLS y funciones de suscripción
```
