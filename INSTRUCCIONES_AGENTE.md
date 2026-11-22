# Instrucciones para el agente de codificación — Proyecto Final "Workflow"

> **Asignatura:** Cómputo en la Nube
> **Proyecto:** Gestión Ágil y Automatización de Flujos (*Workflow Automation*)
> **Referencia de producto:** Jira (Atlassian) — se usa como **inspiración**, NO se debe copiar su marca, nombre, logotipos, textos ni apariencia.
> **Diseño visual:** se rige por `DESIGN.md` (raíz del repositorio) y las skills de diseño que el usuario indique. **No inventes paleta, tipografía ni estilos que contradigan `DESIGN.md`.**

---

## 0. Cómo debes trabajar (léelo primero)

1. **Este documento es la fuente de verdad funcional.** `DESIGN.md` es la fuente de verdad visual. Si algo choca entre ambos, pregunta.
2. **Pregunta antes de asumir** cuando necesites algo que solo el usuario puede dar (ver §12 "Lo que debes pedirle al usuario"). Nunca inventes credenciales, nunca subas secretos al repositorio y nunca crees cuentas en servicios externos por tu cuenta: pide al usuario que las cree y te pase las variables.
3. **Trabaja por fases** (§11). Al terminar cada fase: compila, ejecuta pruebas, haz un resumen de lo hecho y de lo pendiente, y espera confirmación antes de pasar a la siguiente si hubo decisiones abiertas.
4. **Prioriza la rúbrica** (§1). Todo lo que da puntos debe estar terminado, probado y demostrable antes de pulir extras.
5. **Código defendible:** el profesor interrogará a un integrante. Escribe código claro, con nombres en inglés y comentarios breves en español en las partes no obvias (motor de automatización, notificaciones, WebSockets, cálculo de gráficas). Evita "magia" innecesaria.
6. **Idioma de la interfaz:** español (México). Código, nombres de variables y commits: inglés.
7. Commits pequeños y descriptivos (Conventional Commits: `feat:`, `fix:`, `chore:`…).

---

## 1. Rúbrica oficial (10 puntos) y cómo se cubre

| # | Criterio del profesor | Pts | Dónde se cumple |
|---|---|---|---|
| 1 | Interfaz agradable, intuitiva, colores agradables | 1 | `DESIGN.md` + skills; consistencia web/móvil; estados vacíos, carga y error en todas las vistas |
| 2 | **Módulo Web (Scrum Master):** gestionar sprints, backlog, asignar historias de usuario y **gráficas de rendimiento** | 2 | §5.4 Backlog, §5.5 Sprints, §5.3 Incidencias, §5.9 Informes |
| 3 | **Web:** configurar y ejecutar **al menos dos reglas de automatización** (ej. cambiar estado automáticamente, alertas de tiempo) | 2 | §6 Motor de automatización (entregar **mínimo 4** reglas funcionando) |
| 4 | **Módulo Móvil (Desarrollador):** ver tareas activas, **registrar horas**, cambiar estados **To Do → Doing → Code Review → Done** de forma ágil y táctil | 3 | §8 App Flutter (el de más puntos: máxima calidad) |
| 5 | **Notificaciones push en tiempo real** al móvil cuando se asigne un **bug crítico** o se **requiera code review** de otro compañero | 2 | §7 Notificaciones (FCM + WebSocket) |

**Entregables del PDF (obligatorios):**
- Código fuente: **backend, front-end y Flutter**.
- Listado de **librerías** utilizadas (generar `LIBRERIAS.md`, ver §10).
- **APK** de release instalable en el teléfono del profesor (apuntando al backend en la nube, no a localhost).
- Video en YouTube (≤ 10 min) — el agente debe dejar preparado un **guion de demo** y datos semilla (§10).

---

## 2. Stack tecnológico (decidido)

### Monorepo
```
/backend   → NestJS (TypeScript)
/web       → Next.js (App Router, TypeScript)
/mobile    → Flutter (Dart)
/docs      → guion de demo, diagramas, capturas
DESIGN.md
INSTRUCCIONES_AGENTE.md
README.md
LIBRERIAS.md
docker-compose.yml  (PostgreSQL local para desarrollo)
```

### Backend — `/backend`
- **NestJS** + TypeScript estricto.
- **PostgreSQL** con **Prisma ORM** (migraciones versionadas + `seed`).
- **Autenticación:** JWT (access token corto + refresh token), contraseñas con `bcrypt`/`argon2`. `@nestjs/passport`.
- **Validación:** `class-validator` / `class-transformer` en todos los DTO.
- **Tiempo real:** `@nestjs/websockets` + **Socket.IO** (rooms por proyecto y por usuario).
- **Push:** `firebase-admin` (Firebase Cloud Messaging).
- **Tareas programadas:** `@nestjs/schedule` (cron) para reglas de tiempo.
- **Eventos internos:** `@nestjs/event-emitter` (el motor de automatización escucha eventos de dominio).
- **Correo:** Resend (o SendGrid) para invitaciones.
- **Archivos adjuntos:** Supabase Storage (o Cloudinary) — URL firmadas.
- **Documentación API:** Swagger (`@nestjs/swagger`) en `/api/docs`.
- **Seguridad:** `helmet`, CORS configurado, rate limiting (`@nestjs/throttler`).
- **Pruebas:** Jest (unitarias del motor de automatización y servicios clave) + algunas e2e con Supertest.

### Web — `/web`
- **Next.js** (App Router) + TypeScript.
- Estilos/componentes según `DESIGN.md` y las skills del usuario (si DESIGN.md no lo especifica, usar Tailwind CSS + shadcn/ui).
- **Datos:** TanStack Query + cliente HTTP (axios o fetch tipado). Formularios con React Hook Form + Zod.
- **Drag & drop:** `@dnd-kit` (tablero Kanban y priorización del backlog).
- **Gráficas:** Recharts (o la librería que indique DESIGN.md).
- **Calendario / cronograma:** FullCalendar o implementación propia; cronograma tipo Gantt simple.
- **Tiempo real:** `socket.io-client`.
- **Editor de texto enriquecido** para descripciones/comentarios: Tiptap (con @menciones).

### Móvil — `/mobile`
- **Flutter** (Dart 3, null-safety), Material 3 adaptado a `DESIGN.md`.
- **Estado:** Riverpod. **Navegación:** go_router. **HTTP:** Dio con interceptor de refresh token.
- **Push:** `firebase_core`, `firebase_messaging`, `flutter_local_notifications` (para mostrar notificación en primer plano).
- **Tiempo real:** `socket_io_client`.
- **Almacenamiento seguro del token:** `flutter_secure_storage`.
- Gráficas pequeñas (opcional): `fl_chart`.
- Solo **Android** es obligatorio (APK). iOS no es necesario.

### Nube / despliegue (decidido)
- **Base de datos:** Neon o Supabase (PostgreSQL gestionado, plan gratuito).
- **Backend:** Render o Railway (Web Service con soporte de WebSockets).
- **Web:** Vercel.
- **Push:** Firebase Cloud Messaging.
- **Archivos:** Supabase Storage (o Cloudinary).
- **Correo:** Resend.
- ⚠️ Los planes gratuitos de Render "duermen" el servicio tras inactividad, lo que detiene los cron y retrasa la primera petición. Documenta esto y propón una solución (Railway, un ping externo tipo cron-job.org a `/api/health`, o despertar el servicio antes de la demo). Pregunta al usuario cuál prefiere.

---

## 3. Conceptos del dominio (inspirados en Jira)

- **Espacio de trabajo / Usuario:** una persona se registra e inicia sesión.
- **Proyecto:** contenedor de trabajo con nombre, **clave** corta (ej. `WF`) usada para numerar tickets (`WF-1`, `WF-2`…), descripción, ícono/color, metodología (**Scrum** o **Kanban**), líder.
- **Miembros y roles por proyecto:**
  - `ADMIN` (creador/dueño): todo, incluyendo eliminar proyecto y gestionar roles.
  - `SCRUM_MASTER`: gestiona backlog, sprints, automatizaciones, informes, asigna trabajo.
  - `DEVELOPER`: ve el proyecto, trabaja sus tickets, cambia estados, registra horas, comenta.
  - `VIEWER`: solo lectura.
- **Incidencia / Ticket (Issue):** tipos `EPIC`, `STORY` (historia de usuario), `TASK`, `BUG`, `SUBTASK`.
- **Prioridad:** `CRITICAL`, `HIGH`, `MEDIUM`, `LOW`, `LOWEST` (con ícono y color de DESIGN.md).
- **Estados del flujo (obligatorios por el PDF):** `TO_DO` → `DOING` → `CODE_REVIEW` → `DONE`. Mostrar en español: "Por hacer", "En curso", "Code Review", "Hecho". Permitir regresar de `CODE_REVIEW` a `DOING` (cambios solicitados).
- **Backlog:** lista priorizada de tickets que no están en un sprint.
- **Sprint:** periodo con nombre, objetivo, fecha inicio/fin; estados `PLANNED`, `ACTIVE`, `COMPLETED`. Solo **un sprint activo** por proyecto.
- **Story points** (estimación) y **estimación en horas**; **registro de horas (worklog)**.
- **Etiquetas**, **fecha de vencimiento**, **revisor** (para Code Review), **reportador**, **responsable**.
- **Vínculos entre tickets:** "bloquea / es bloqueado por", "relacionado con", "duplicado de" (gestión de dependencias).
- **Regla de automatización:** Disparador → Condiciones → Acciones (§6).

---

## 4. Modelo de datos (mínimo, Prisma)

Entidades sugeridas (ajusta nombres, pero conserva la idea):

- `User` (id, name, email único, passwordHash, avatarUrl, createdAt)
- `Project` (id, key único, name, description, methodology SCRUM|KANBAN, color/icon, leadId, issueCounter, createdAt, archivedAt?)
- `ProjectMember` (projectId, userId, role, joinedAt) — único (projectId, userId)
- `Invitation` (id, projectId, email, role, token único, status PENDING|ACCEPTED|EXPIRED|REVOKED, invitedById, expiresAt)
- `Sprint` (id, projectId, name, goal, startDate, endDate, status, completedAt)
- `Issue` (id, projectId, key `WF-12`, number, type, title, description (rich text/JSON), status, priority, storyPoints?, estimateHours?, dueDate?, startDate?, assigneeId?, reporterId, reviewerId?, parentId? (épica/padre), sprintId?, backlogRank (orden), labels[], statusChangedAt, createdAt, updatedAt, resolvedAt?)
- `IssueLink` (id, sourceIssueId, targetIssueId, type BLOCKS|RELATES|DUPLICATES)
- `Comment` (id, issueId, authorId, body, createdAt, editedAt) + `Mention` (commentId, userId)
- `Attachment` (id, issueId, uploaderId, fileName, mimeType, size, storageKey, createdAt)
- `WorkLog` (id, issueId, userId, hours (decimal) o minutes, date, note, createdAt)
- `IssueHistory` / `ActivityLog` (id, issueId?, projectId, actorId (null = automatización), field, oldValue, newValue, createdAt) — alimenta la pestaña "Actividad" y el **diagrama de flujo acumulado**.
- `AutomationRule` (id, projectId, name, description, enabled, trigger (enum + JSON config), conditions (JSON), actions (JSON), createdById, lastRunAt)
- `AutomationLog` (id, ruleId, issueId?, status SUCCESS|SKIPPED|FAILED, message, executedAt)
- `Notification` (id, userId, type, title, body, data JSON (issueId, projectId), readAt, createdAt)
- `DeviceToken` (id, userId, fcmToken único, platform, lastSeenAt)
- `SavedFilter` (opcional) (id, userId, projectId, name, query JSON)

Índices en: `Issue(projectId, status)`, `Issue(assigneeId)`, `Issue(sprintId)`, `WorkLog(issueId)`, `Notification(userId, readAt)`.

---

## 5. Módulo Web (Scrum Master / Administrador)

Todas las vistas deben tener: estado de carga (skeleton), estado vacío con llamada a la acción, manejo de errores, diseño responsive y accesible (teclado, contraste, `aria-*`).

### 5.1 Autenticación y cuenta
- Registro, inicio de sesión, cierre de sesión, refresh token.
- Perfil: nombre, avatar, cambiar contraseña.
- Rutas protegidas; redirección a login.

### 5.2 Proyectos
- Listado de mis proyectos (tarjetas o tabla) con búsqueda.
- **Crear proyecto** con asistente: nombre, clave (autogenerada editable), metodología (Scrum/Kanban), descripción, color/ícono.
  - **Plantillas** al crear: "Scrum de software" (crea sprint vacío + reglas de automatización sugeridas desactivadas) y "Kanban".
- Configuración del proyecto: datos generales, miembros, roles, etiquetas, automatizaciones, archivar/eliminar (con confirmación).

### 5.3 Incidencias (tickets)
- Crear rápido (título + tipo + Enter) desde backlog/tablero, y formulario completo en modal.
- **Vista detalle** (panel lateral o página): título editable en línea, descripción enriquecida, tipo, estado, prioridad, responsable, revisor, reportador, sprint, épica/padre, story points, estimación, fecha de vencimiento, etiquetas.
- **Subtareas** con barra de progreso.
- **Vínculos** entre tickets (bloquea/relacionado/duplicado).
- **Comentarios** con **@menciones** (notifican al mencionado).
- **Adjuntos** (subir, previsualizar imágenes, descargar, eliminar). Límite de tamaño razonable (ej. 10 MB) validado en backend.
- **Registro de horas** también desde web (tabla de worklogs: quién, cuánto, cuándo).
- Pestaña **Actividad/Historial** (incluye cambios hechos por automatizaciones, marcados como "Automatización").
- **Asignar historias de usuario** a miembros (criterio de la rúbrica): selector de responsable con avatar en detalle, backlog y tablero.

### 5.4 Backlog (solo proyectos Scrum)
- Secciones: sprints (planificados y activo) arriba, **Backlog** abajo.
- **Arrastrar y soltar** para priorizar y para mover tickets entre backlog y sprints.
- Totales por sección: número de tickets y suma de story points.
- Agrupar por épica / filtro por épica en un panel lateral.
- Selección múltiple para mover/asignar/cambiar prioridad en lote.

### 5.5 Sprints
- Crear, editar (nombre, objetivo, fechas), eliminar (si está vacío o planificado).
- **Iniciar sprint** (valida que no haya otro activo; pide fechas y objetivo).
- **Completar sprint:** muestra resumen (completados vs. pendientes) y permite mover los pendientes al backlog o al siguiente sprint.
- Historial de sprints completados (usado por la gráfica de velocidad).

### 5.6 Tablero (Board)
- Columnas: Por hacer / En curso / Code Review / Hecho.
- Scrum: muestra el sprint activo. Kanban: todo el trabajo no archivado.
- **Drag & drop** entre columnas, con actualización optimista y sincronización **en tiempo real** (Socket.IO) para otros usuarios conectados.
- Tarjeta: clave, título, tipo, prioridad, responsable, story points, contador de subtareas, indicador de vencido.
- Filtros rápidos: "Solo mis incidencias", por responsable (avatares), por tipo, por prioridad, por etiqueta, búsqueda por texto.
- **Límites WIP** opcionales por columna (Kanban) con aviso visual al excederse.
- Agrupar por responsable o por épica (swimlanes) — opcional.

### 5.7 Otras vistas (extra pedido por el usuario)
- **Lista:** tabla ordenable/filtrable con edición en línea de estado, prioridad y responsable.
- **Calendario:** tickets por fecha de vencimiento; arrastrar para cambiar fecha.
- **Cronograma (Timeline):** barras por épica/ticket usando `startDate`–`dueDate`; mostrar dependencias "bloquea" si es viable.

### 5.8 Búsqueda y filtros
- Búsqueda global (atajo `Ctrl+K`) por clave o texto.
- Filtros combinables (estado, tipo, prioridad, responsable, sprint, etiqueta, vencidos). Guardar filtros (opcional).

### 5.9 Informes y **gráficas de rendimiento** (criterio de la rúbrica)
Página "Informes" del proyecto con al menos:
1. **Burndown del sprint** (story points restantes vs. línea ideal, por día). Se calcula con `IssueHistory`.
2. **Velocidad** (story points comprometidos vs. completados en los últimos N sprints).
3. **Diagrama de flujo acumulado** (tickets por estado a lo largo del tiempo).
4. **Distribución** de tickets por estado, prioridad y tipo (dona/barras).
5. **Horas registradas por desarrollador** (y estimadas vs. reales).
6. **Tiempo de ciclo** promedio (DOING → DONE) y tickets en Code Review más antiguos.
- Selector de sprint / rango de fechas. Exportar a CSV (opcional).
- **Dashboard** de inicio del proyecto con tarjetas KPI: sprint activo, % completado, bugs críticos abiertos, tickets vencidos, horas de la semana.

### 5.10 Colaboradores e invitaciones (extra pedido por el usuario)
- Invitar por **correo** con rol; el correo trae enlace con token (expira en 7 días).
- Si el invitado no tiene cuenta, el enlace lo lleva a registrarse y luego se une al proyecto automáticamente.
- Ver invitaciones pendientes, reenviar, revocar.
- Cambiar rol y quitar miembros (solo ADMIN). No permitir quitar al último ADMIN.

### 5.11 Notificaciones en web
- Campana con contador de no leídas, lista desplegable, marcar como leída / todas leídas, clic navega al ticket.
- Recibe en tiempo real por Socket.IO.

---

## 6. Motor de automatización (criterio de 2 pts — hacerlo muy sólido)

### 6.1 Diseño
Regla = **Disparador (trigger) → Condiciones (opcionales) → Acciones**. Se configura desde la web en *Proyecto → Configuración → Automatización* con un constructor visual paso a paso (sin escribir código) y **plantillas** prediseñadas que se activan con un clic.

**Disparadores (mínimo):**
- `ISSUE_CREATED`
- `ISSUE_STATUS_CHANGED` (de X a Y)
- `ISSUE_ASSIGNED`
- `FIELD_CHANGED` (prioridad, sprint…)
- `ALL_SUBTASKS_DONE`
- `SCHEDULED` (cron: cada hora / cada día a cierta hora) — para **alertas de tiempo**
- `SPRINT_STARTED` / `SPRINT_COMPLETED` (opcional)

**Condiciones (mínimo):** tipo de ticket, prioridad, estado, responsable vacío/no vacío, etiqueta contiene, tiempo en estado > N horas, fecha de vencimiento en ≤ N horas / vencida.

**Acciones (mínimo):** cambiar estado, asignar a usuario (o al reportador / al líder), asignar revisor, cambiar prioridad, mover al sprint activo, agregar etiqueta, agregar comentario, **enviar notificación (in-app + push)** a responsable/revisor/Scrum Master/usuario específico, enviar correo (opcional).

### 6.2 Implementación
- Servicios de dominio emiten eventos (`issue.created`, `issue.status_changed`, …) con `@nestjs/event-emitter`.
- `AutomationEngineService` escucha eventos, carga reglas habilitadas del proyecto, evalúa condiciones y ejecuta acciones.
- Reglas `SCHEDULED` las ejecuta un cron de `@nestjs/schedule`.
- **Evitar bucles:** las acciones de automatización llevan `actor = AUTOMATION` y una profundidad máxima (ej. 3) para que una regla no dispare cadenas infinitas.
- **Idempotencia en alertas de tiempo:** no notificar el mismo ticket por la misma regla más de una vez por ventana (guardar en `AutomationLog`).
- Cada ejecución se registra en `AutomationLog` y se muestra en la web ("Registro de auditoría": fecha, regla, ticket, resultado).
- Botón **"Ejecutar ahora"** para reglas programadas (indispensable para la demo del video).
- Pruebas unitarias del evaluador de condiciones y de cada acción.

### 6.3 Reglas que deben venir como plantillas y funcionar en la demo (mínimo 4; la rúbrica pide 2)
1. **Bug crítico → sprint activo + alerta:** cuando se crea un `BUG` con prioridad `CRITICAL`, moverlo al sprint activo y notificar (push) al responsable y al Scrum Master.
2. **Code Review automático:** cuando un ticket pasa a `CODE_REVIEW`, asignar como revisor a otro miembro (el definido o rotación entre desarrolladores distintos al responsable) y enviarle **push** "Se requiere tu revisión".
3. **Cierre del padre:** cuando todas las subtareas de un ticket están en `DONE`, mover el padre a `DONE` automáticamente (cambio de estado automático).
4. **Alerta de tiempo — vencimiento:** cada hora, tickets no `DONE` con fecha de vencimiento en las próximas 24 h (o vencidos) → notificar al responsable.
5. **Alerta de tiempo — atascado:** ticket en `CODE_REVIEW` (o `DOING`) por más de N horas → notificar al revisor/Scrum Master y agregar etiqueta `atascado`.
6. (Opcional) Al asignar un ticket en `TO_DO`, si el responsable comienza a registrar horas, moverlo a `DOING` automáticamente.

---

## 7. Notificaciones en tiempo real y push (criterio de 2 pts)

### 7.1 Arquitectura
- `NotificationsService.notify(userIds, payload)` hace tres cosas:
  1. Guarda `Notification` en BD.
  2. Emite por **Socket.IO** al room `user:{id}` (web y app abiertas).
  3. Envía **push FCM** a todos los `DeviceToken` del usuario (app en segundo plano o cerrada). Eliminar tokens inválidos que reporte FCM.
- La app registra/actualiza su token FCM al iniciar sesión y en `onTokenRefresh`; lo borra al cerrar sesión.

### 7.2 Eventos que DEBEN generar push (rúbrica)
- **Se te asignó un bug crítico** (`BUG` + `CRITICAL` asignado a ti, manual o por automatización).
- **Se requiere tu Code Review** (te asignan como revisor o el ticket entra a `CODE_REVIEW` contigo como revisor).

### 7.3 Eventos adicionales (in-app y push opcional)
- Te asignaron un ticket; te mencionaron en un comentario; comentaron en un ticket tuyo; ticket por vencer/vencido; tu ticket fue rechazado en review (regresó a `DOING`); sprint iniciado/completado; invitación a proyecto.

### 7.4 Comportamiento en la app
- Primer plano: mostrar notificación local (`flutter_local_notifications`) + actualizar contador.
- Segundo plano/cerrada: notificación del sistema; **al tocarla abre el detalle del ticket** (deep link con `issueId`).
- Canal Android de alta importancia para bugs críticos (sonido/vibración).
- Pedir permiso de notificaciones (Android 13+ `POST_NOTIFICATIONS`).
- Preferencias: el usuario puede silenciar tipos no críticos (opcional).

---

## 8. Módulo Móvil Flutter (Desarrollador) — criterio de 3 pts, máxima calidad

**Usuario objetivo:** desarrollador. Enfocado en rapidez y gestos táctiles.

### 8.1 Pantallas
1. **Splash / Login** (mismo backend, JWT con refresh). Opción "mantener sesión".
2. **Selector de proyecto** (si pertenece a varios) — recordar el último.
3. **Mis tareas activas** (pantalla principal):
   - Lista de tickets asignados a mí que no están en `DONE` (del sprint activo por defecto; filtro para ver todos).
   - Agrupación/pestañas por estado: Por hacer · En curso · Code Review · Hecho (recientes).
   - Tarjetas con clave, título, tipo, prioridad (color), story points, vencimiento.
   - **Pull-to-refresh** y actualización en tiempo real (Socket.IO).
   - **Cambio de estado táctil y ágil:** *swipe* a la derecha = avanzar al siguiente estado, *swipe* a la izquierda = regresar; además, vista **tablero horizontal** con drag & drop entre columnas, y botones grandes de estado en el detalle. Retroalimentación háptica y *snackbar* con "Deshacer".
4. **"Para revisar"**: tickets donde soy **revisor** en `CODE_REVIEW`, con acciones "Aprobar" (→ `DONE`) y "Solicitar cambios" (→ `DOING` + comentario obligatorio).
5. **Detalle del ticket:** descripción, subtareas (marcar como hechas), comentarios (leer y escribir con @menciones), adjuntos (ver), historial básico, cambio de estado, horas registradas vs. estimadas.
6. **Registrar horas** (criterio de la rúbrica):
   - **Cronómetro** iniciar/pausar/detener por ticket (persistente si se cierra la app; mostrar uno activo en la parte superior).
   - **Registro manual**: horas/minutos, fecha, nota.
   - Lista de mis registros, editar/eliminar los propios.
   - Resumen "Horas de hoy / de esta semana".
7. **Notificaciones:** lista, marcar leídas, tocar abre el ticket.
8. **Perfil:** datos, cerrar sesión, preferencias de notificación.
9. (Opcional) **Mini-dashboard**: mis horas por día (gráfica), mis tickets por estado.

### 8.2 Requisitos técnicos
- Manejo de sin conexión mínimo: mostrar último estado en caché y avisar que no hay red; reintentar.
- Validar permisos: un `DEVELOPER` solo cambia estados de tickets donde es responsable o revisor (el backend también lo valida).
- La URL del backend se define por `--dart-define=API_URL=...` (no hardcodear localhost en el APK).
- Íconos, nombre de la app y splash propios (sin marcas de terceros).
- **APK de release firmado** (`flutter build apk --release`), probado en un dispositivo real.

---

## 9. API REST (guía, ajustar según convenga)

Prefijo `/api`. Todas protegidas con JWT salvo auth e invitación pública.

```
POST   /auth/register | /auth/login | /auth/refresh | /auth/logout
GET    /me                        PATCH /me
GET    /projects                  POST /projects
GET    /projects/:id              PATCH/DELETE /projects/:id
GET    /projects/:id/members      PATCH/DELETE /projects/:id/members/:userId
POST   /projects/:id/invitations  GET /projects/:id/invitations  DELETE /invitations/:id
GET    /invitations/:token        POST /invitations/:token/accept
GET    /projects/:id/issues?status=&assignee=&sprint=&type=&priority=&q=
POST   /projects/:id/issues       GET/PATCH/DELETE /issues/:id
PATCH  /issues/:id/status         PATCH /issues/:id/rank
POST   /issues/:id/comments       GET /issues/:id/comments
POST   /issues/:id/attachments    DELETE /attachments/:id
POST   /issues/:id/worklogs       GET /issues/:id/worklogs   PATCH/DELETE /worklogs/:id
POST   /issues/:id/links          DELETE /links/:id
GET    /issues/:id/history
GET    /projects/:id/sprints      POST /projects/:id/sprints
PATCH  /sprints/:id               POST /sprints/:id/start   POST /sprints/:id/complete
GET    /projects/:id/reports/burndown?sprintId=
GET    /projects/:id/reports/velocity
GET    /projects/:id/reports/cumulative-flow?from=&to=
GET    /projects/:id/reports/workload
GET    /projects/:id/automation-rules   POST ...   PATCH/DELETE /automation-rules/:id
POST   /automation-rules/:id/run        GET /projects/:id/automation-logs
GET    /me/issues?active=true     GET /me/reviews
GET    /notifications             PATCH /notifications/:id/read   POST /notifications/read-all
POST   /devices                   DELETE /devices/:token
GET    /health
```

WebSocket (Socket.IO, autenticado con JWT): eventos `issue.created`, `issue.updated`, `issue.moved`, `comment.created`, `sprint.updated`, `notification.new`.

**Autorización:** guard por rol de proyecto en cada endpoint. Nunca confiar en el cliente.

---

## 10. Entregables y documentación que debes generar

1. **`README.md`** raíz: descripción, arquitectura (diagrama), cómo correr en local (docker-compose para PostgreSQL), variables de entorno (sin valores reales), cómo desplegar, URLs de producción, usuarios demo.
2. **`.env.example`** en `backend`, `web` y `mobile` (documentar `--dart-define`).
3. **`LIBRERIAS.md`**: tabla por módulo (backend / web / móvil) con librería, versión, para qué se usa y enlace oficial. El PDF lo exige.
4. **`docs/REFERENCIAS.md`**: enlaces de documentación consultada (NestJS, Prisma, Next.js, Flutter, FCM, Socket.IO, Jira como referencia, etc.). El video lo pide.
5. **`docs/GUION_DEMO.md`**: guion paso a paso del video (≤ 10 min) — portada con: escuela, carrera, asignatura, integrantes, nombre del proyecto, profesor, ciudad y fecha de lanzamiento (dejar como placeholders para que el usuario los llene); recorrido por cada criterio de la rúbrica en orden; momentos para mostrar el push llegando al teléfono en vivo; sección "dificultades y cómo se resolvieron" (ir anotándolas en `docs/BITACORA.md` mientras desarrollas).
6. **Seed de datos demo** (`prisma db seed`): 1 proyecto Scrum con 3–4 usuarios (Scrum Master + desarrolladores), épicas, ~30 tickets variados, 2–3 sprints completados (para que velocidad y burndown se vean con datos), 1 sprint activo, worklogs, comentarios y las reglas de automatización de §6.3 activadas.
7. **APK** release en `/mobile/build/...` y copia en `/release/workflow.apk` (sin subir al repo si pesa mucho; indicarlo en README).
8. Documentación Swagger accesible en producción.

---

## 11. Plan de trabajo por fases (con criterios de aceptación)

**Fase 0 — Preparación**
- Leer `DESIGN.md`. Crear monorepo, linters (ESLint/Prettier, `flutter analyze`), docker-compose de PostgreSQL, `.env.example`.
- Pedir al usuario los datos de §12 que se necesiten para fases siguientes.
- ✅ Los tres proyectos arrancan en local "vacíos".

**Fase 1 — Backend base**
- Prisma schema + migraciones + seed; auth JWT; proyectos, miembros, roles; incidencias CRUD; sprints; worklogs; comentarios; historial; Swagger.
- ✅ Pruebas e2e de auth y de crear proyecto/ticket pasan.

**Fase 2 — Web núcleo (rúbrica #2)**
- Login/registro, proyectos, backlog con DnD, sprints (crear/iniciar/completar), tablero DnD, detalle de ticket, asignación.
- ✅ Un Scrum Master puede crear un proyecto, llenar backlog, planificar e iniciar un sprint y mover tickets en el tablero.

**Fase 3 — Tiempo real + notificaciones (rúbrica #5)**
- Socket.IO en backend y web; `NotificationsService`; campana; integración FCM en backend (requiere credenciales del usuario).

**Fase 4 — App Flutter (rúbrica #4)**
- Login, mis tareas, cambio de estado con swipe/DnD, detalle, registro de horas (cronómetro + manual), revisiones, notificaciones push con deep link.
- ✅ En un teléfono real: llega push al asignar bug crítico y al pedir code review; tocarla abre el ticket.

**Fase 5 — Automatización (rúbrica #3)**
- Motor, constructor visual, plantillas §6.3, registro de auditoría, "Ejecutar ahora", pruebas unitarias.
- ✅ Las 4+ reglas se demuestran de punta a punta (incluyendo push).

**Fase 6 — Informes (rúbrica #2)**
- Burndown, velocidad, flujo acumulado, distribución, horas por desarrollador, dashboard KPI.

**Fase 7 — Extras**
- Invitaciones por correo, adjuntos, @menciones, vistas lista/calendario/cronograma, búsqueda global, vínculos.

**Fase 8 — Nube y entrega**
- Desplegar BD, backend, web; configurar CORS/URLs; generar APK apuntando a producción; pruebas de humo en producción; README, LIBRERIAS.md, REFERENCIAS.md, GUION_DEMO.md.
- ✅ Checklist final de §13 completa.

**Fase 9 — Pulido de UI (rúbrica #1)**
- Revisión completa contra `DESIGN.md` con las skills de diseño; estados vacíos/carga/error; responsive; modo oscuro si DESIGN.md lo contempla; microinteracciones.

---

## 12. Lo que debes pedirle al usuario (no lo inventes)

Pregunta en el momento en que lo necesites, explicando para qué sirve y los pasos para obtenerlo:

| Necesidad | Qué pedir | Cuándo |
|---|---|---|
| Base de datos en la nube | `DATABASE_URL` de Neon o Supabase | Fase 8 (en local usar docker) |
| Firebase / FCM | Que cree un proyecto Firebase, registre la app Android (package name que tú propongas, ej. `mx.uas.workflow`) y entregue: `google-services.json` (móvil) y la **cuenta de servicio** JSON (backend, vía variable de entorno) | Fase 3/4 |
| Correo de invitaciones | API key de Resend (o SendGrid) y remitente verificado; si no hay dominio, usar el remitente de prueba y avisar sus límites | Fase 7 |
| Almacenamiento de adjuntos | URL + service key de Supabase Storage (o credenciales Cloudinary) y nombre del bucket | Fase 7 |
| Hosting backend | Cuenta de Render o Railway (el usuario la crea y conecta el repo); confirmar cuál y cómo evitar que el servicio duerma | Fase 8 |
| Hosting web | Cuenta de Vercel conectada al repo | Fase 8 |
| Firma del APK | Confirmar si generar un keystore nuevo (guardarlo fuera del repo) | Fase 8 |
| Identidad del producto | Nombre comercial de la app, logo/ícono (si no está en DESIGN.md) | Fase 0 |
| Datos de portada del video | Escuela, carrera, integrantes, profesor, ciudad, fecha (solo para el guion; usar placeholders) | Fase 8 |
| Repositorio | ¿GitHub? ¿público o privado? | Fase 0 |

Nunca guardes estas credenciales en el código ni en commits; usa `.env` (en `.gitignore`) y las variables de entorno del proveedor.

---

## 13. Checklist final antes de entregar

- [ ] Web: crear proyecto, invitar colaborador, asignar historias, backlog DnD, iniciar/completar sprint, tablero en tiempo real.
- [ ] Web: ≥ 2 reglas de automatización configurables y ejecutándose (entregadas 4+), con registro de auditoría.
- [ ] Web: gráficas de rendimiento (burndown, velocidad, flujo acumulado, horas) con datos reales del seed.
- [ ] Móvil: ver tareas activas, cambiar estados To Do / Doing / Code Review / Done con gestos, registrar horas (cronómetro y manual).
- [ ] Push en tiempo real al teléfono: bug crítico asignado y code review requerido; tocar abre el ticket.
- [ ] Todo desplegado en la nube; el APK funciona en un teléfono ajeno sin configuración extra.
- [ ] Usuarios demo documentados en README.
- [ ] `LIBRERIAS.md`, `docs/REFERENCIAS.md`, `docs/GUION_DEMO.md`, `docs/BITACORA.md` completos.
- [ ] Sin secretos en el repositorio; `.env.example` actualizados.
- [ ] `npm run lint`, `npm test`, `flutter analyze` sin errores.
- [ ] UI revisada contra `DESIGN.md`.

---

## 14. Fuera de alcance (no lo hagas salvo que el usuario lo pida)

- IA generativa / asistente con LLM.
- App iOS, SSO/SAML, multi-organización, facturación, marketplace de integraciones.
- Copiar la marca, textos o el diseño exacto de Jira.
