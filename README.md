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

## Puesta en marcha (todo en la nube, sin descargar nada)

Cada cambio que entra a `main` se publica solo: **Firebase App Hosting** compila y despliega la app, y la **GitHub Action** `Migraciones Supabase` aplica los cambios de la base de datos.

Costos con el tráfico de una joyería: App Hosting pide el plan Blaze (pago por uso), pero el uso queda dentro de la cuota gratuita mensual (Cloud Run, Cloud Build, Secret Manager); se paga del orden de centavos de dólar por el almacenamiento de la imagen. `apphosting.yaml` deja `minInstances: 0` y `maxInstances: 2` para que el costo no se dispare. Supabase gratis: 500 MB de base de datos y el proyecto se pausa tras 7 días sin actividad (se reactiva desde el panel sin perder datos); con uso diario no se pausa.

Una sola vez:

1. **Supabase**: crea el proyecto en la región **East US (North Virginia)**, la más cercana a los servidores de la app. En *Authentication > Sign In / Providers* desactiva "Allow new users to sign up".
2. **GitHub** (*Settings > Secrets and variables > Actions*), crea tres secretos:
   - `SUPABASE_ACCESS_TOKEN`: token de supabase.com/dashboard/account/tokens
   - `SUPABASE_PROJECT_REF`: el id del proyecto (lo que va en `https://<id>.supabase.co`)
   - `SUPABASE_DB_PASSWORD`: la contraseña de la base de datos que elegiste al crear el proyecto
   Luego en *Actions > Migraciones Supabase > Run workflow* para crear las tablas la primera vez.
3. **Firebase**: en un proyecto con plan Blaze (pon una alerta de presupuesto de USD 1 en Google Cloud > Facturación), entra a *App Hosting > Comenzar*, conecta GitHub, elige `leanyis-pos`, rama `main`, carpeta raíz `/`, región `us-east4`, y activa los despliegues automáticos.
4. En *App Hosting > backend > Configuración > Entorno* agrega:
   - Variables: `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `NEXT_PUBLIC_APP_URL` (la URL `…hosted.app` del backend).
   - Secretos: `SUPABASE_SERVICE_ROLE_KEY` e `INSTALACION_CLAVE` (y las de Wompi cuando las tengas).
   Después lanza un nuevo despliegue para que las tome.
5. Abre `https://<tu-app>/instalar`, escribe la clave de instalación y crea tu cuenta de dueño.
6. En `/plataforma` da de alta a Leanyis Jewelry con su superadministradora. Ella crea la segunda sede y el equipo desde *Ajustes*.
7. En Wompi, configura la URL de eventos: `https://<tu-app>/api/webhooks/wompi`.

### Desarrollo local (opcional)

`supabase/seed.sql` carga datos de prueba (Leanyis y 2 sedes) y `scripts/crear-usuario.mjs` crea usuarios sin pasar por la app.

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
