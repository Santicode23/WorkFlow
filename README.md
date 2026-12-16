# Taskmaster — Gestión Ágil y Automatización de Flujos

Proyecto final de **Cómputo en la Nube**. Plataforma en la nube (web + móvil) para gestionar proyectos de software con **Scrum/Kanban** y **automatizar el flujo de trabajo** del equipo. Toma como referencia funcional a Jira, sin copiar su marca ni su diseño.

- **Web (Scrum Master):** proyectos, colaboradores e invitaciones, backlog con arrastrar y soltar, sprints, tablero en tiempo real, vistas de lista, calendario y cronograma, informes de rendimiento y constructor de reglas de automatización.
- **Móvil (Desarrollador, Flutter):** tareas activas, cambio de estado con gestos (deslizar o arrastrar), cronómetro y registro de horas, revisiones de código y **notificaciones push** en tiempo real.

## Cómo se cubre la rúbrica

| Criterio | Pts | Dónde verlo |
|---|---|---|
| Interfaz agradable e intuitiva | 1 | Sistema visual de `DESIGN.md` (monocromático, píldoras de 40px, Inter + Antonio) en web y móvil |
| Módulo Web: sprints, backlog, historias asignadas, gráficas | 2 | Web → *Backlog*, *Tablero*, *Informes* (burndown, velocidad, flujo acumulado, distribución, horas por desarrollador, tiempo de ciclo) |
| ≥ 2 reglas de automatización configurables y ejecutables | 2 | Web → *Automatización*: 6 plantillas, constructor visual, botón “Ejecutar ahora” y registro de auditoría |
| Módulo Móvil: tareas activas, registro de horas, estados To Do/Doing/Code Review/Done táctiles | 3 | App → *Tareas* (deslizar → / ←, vista tablero con arrastrar), *Detalle* (botones de estado, cronómetro), *Horas* |
| Push en tiempo real: bug crítico asignado y code review solicitado | 2 | FCM + Socket.IO; tocar la notificación abre el detalle |

## Arquitectura

```
┌──────────────┐   HTTPS/REST + WebSocket   ┌────────────────────────┐   SQL   ┌───────────────────┐
│ Web Next.js  │ ─────────────────────────▶ │  Backend NestJS        │ ──────▶ │ Supabase Postgres │
│ (Vercel)     │ ◀──── Socket.IO ────────── │  (Render / Railway)    │         └───────────────────┘
└──────────────┘                            │  · API REST /api       │  Storage ┌──────────────────┐
┌──────────────┐   HTTPS/REST + WebSocket   │  · Socket.IO           │ ───────▶ │ Supabase Storage │
│ App Flutter  │ ─────────────────────────▶ │  · Motor de reglas     │         └──────────────────┘
│ (APK Android)│ ◀──── Push FCM ─────────── │  · Cron (alertas)      │ ──▶ Firebase Cloud Messaging
└──────────────┘                            └────────────────────────┘ ──▶ Brevo (correos)
```

**Motor de automatización** (`backend/src/automation`): los servicios emiten eventos de dominio (`issue.created`, `issue.updated`…). El motor busca las reglas activas del proyecto con ese disparador, evalúa sus condiciones y ejecuta sus acciones como actor “Automatización”. Las reglas programadas las ejecuta un cron cada minuto. Tiene protección contra bucles (profundidad máxima de 3), una ventana para no repetir alertas y un registro de auditoría de cada ejecución.

**Notificaciones** (`backend/src/notifications`): `NotificationsService.notify()` guarda la notificación, la emite por WebSocket y envía push FCM a los dispositivos del usuario. Las alertas de *bug crítico asignado* y *code review requerido* siempre están activas y usan un canal Android de alta prioridad.

## Estructura

```
backend/   API NestJS + Prisma (schema, migraciones, seed)
web/       Front-end Next.js (módulo Scrum Master)
mobile/    App Flutter (módulo Desarrollador)
docs/      Guion del video, referencias y bitácora
DESIGN.md  Sistema de diseño (fuente de verdad visual)
INSTRUCCIONES_AGENTE.md  Especificación funcional
```

## Correr en local

Requisitos: Node 20+ (probado con 24), Docker, Flutter 3.47+ y Android SDK.

```bash
docker compose up -d
```

```bash
cd backend && npm install && npx prisma migrate deploy && npm run db:seed && npm run start:dev
```

```bash
cd web && npm install && npm run dev
```

```bash
cd mobile && flutter pub get && flutter run --dart-define=API_URL=http://10.0.2.2:4000/api
```

- Web: http://localhost:3000 · API: http://localhost:4000/api · Swagger: http://localhost:4000/api/docs
- En un teléfono físico usa la IP de tu PC en la red local en lugar de `10.0.2.2`.

### Usuarios de demostración (seed)

Contraseña de todos: `Demo1234!`

| Usuario | Correo | Rol en "Taskmaster App" |
|---|---|---|
| Ana Ramírez | ana@taskmaster.dev | Administrador / Scrum Master |
| Luis Herrera | luis@taskmaster.dev | Desarrollador |
| Sofía Castro | sofia@taskmaster.dev | Desarrollador |
| Diego Morales | diego@taskmaster.dev | Desarrollador |

> `npm run db:seed` renueva los proyectos de demostración (`TM` y `SOP`) con fechas de hoy. Descarta lo que se haya cambiado en ellos, pero no toca otras cuentas ni proyectos.

## Variables de entorno

Los archivos reales (`.env`, `google-services.json`, `env.json`) **no se suben al repositorio** (`.gitignore`). Cada parte tiene su `.env.example`:

- `backend/.env.example`: `DATABASE_URL`, `SUPABASE_URL`, `SUPABASE_SECRET_KEY`, `SUPABASE_STORAGE_BUCKET`, `FIREBASE_SERVICE_ACCOUNT_JSON`, `BREVO_API_KEY`, `MAIL_FROM`, `MAIL_FROM_NAME`, `JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET`, `WEB_URL`, `CORS_ORIGINS`, `PORT`.
- `web/.env.example`: `NEXT_PUBLIC_API_URL`, `NEXT_PUBLIC_SOCKET_URL`.
- `mobile/`: la URL del backend se pasa con `--dart-define=API_URL=...`; `android/app/google-services.json` viene de Firebase.

## Despliegue en la nube

1. **Base de datos (Supabase):** usa la cadena *Session pooler* (Project Settings → Database → Connection string → Session pooler). La conexión directa `db.<ref>.supabase.co` solo funciona por IPv6.
2. **Backend (Render o Railway):** servicio web con raíz `backend/`. Build: `npm install && npm run build && npx prisma migrate deploy`. Start: `node dist/src/main.js`. Configura las variables del `.env`, con `WEB_URL` y `CORS_ORIGINS` apuntando a la URL de Vercel. Para que el cron de alertas no se duerma en el plan gratuito de Render, configura un ping a `/api/health` cada 10 minutos (por ejemplo con cron-job.org).
3. **Web (Vercel):** importa el repositorio con raíz `web/` y define `NEXT_PUBLIC_API_URL=https://<backend>/api` y `NEXT_PUBLIC_SOCKET_URL=https://<backend>`.
4. **APK:** genera el APK apuntando al backend en producción:

   ```bash
   cd mobile && flutter build apk --release --dart-define=API_URL=https://<backend>/api
   ```

   El archivo queda en `mobile/build/app/outputs/flutter-apk/app-release.apk`.

## Pruebas

```bash
cd backend && npx jest
```

```bash
cd mobile && flutter analyze
```

```bash
cd web && npx tsc --noEmit
```

Más documentación: [LIBRERIAS.md](LIBRERIAS.md), [docs/GUION_DEMO.md](docs/GUION_DEMO.md), [docs/REFERENCIAS.md](docs/REFERENCIAS.md), [docs/BITACORA.md](docs/BITACORA.md).
