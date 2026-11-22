# Librerías utilizadas

El proyecto consta de tres partes: **backend** (NestJS), **front-end web** (Next.js) y **app móvil** (Flutter). Las versiones exactas están fijadas en `backend/package-lock.json`, `web/package-lock.json` y `mobile/pubspec.lock`.

## Backend — `backend/` (Node.js 24 + TypeScript)

| Librería | Versión | Para qué se usa | Enlace |
|---|---|---|---|
| @nestjs/core, common, platform-express | 11 | Framework del servidor (módulos, controladores, inyección de dependencias) | https://docs.nestjs.com |
| @nestjs/config | 4 | Lectura de variables de entorno (`.env`) | https://docs.nestjs.com/techniques/configuration |
| prisma / @prisma/client | 6.19 | ORM, migraciones y seed de PostgreSQL | https://www.prisma.io/docs |
| @nestjs/jwt, @nestjs/passport, passport, passport-jwt | 11 / 0.7 / 4 | Autenticación con JWT (access + refresh token) | https://docs.nestjs.com/security/authentication |
| bcryptjs | 3 | Hash de contraseñas | https://github.com/dcodeIO/bcrypt.js |
| class-validator, class-transformer | 0.15 / 0.5 | Validación de los DTO de entrada | https://github.com/typestack/class-validator |
| @nestjs/websockets, @nestjs/platform-socket.io, socket.io | 11 / 4.8 | Tiempo real (tablero en vivo y notificaciones) | https://socket.io/docs/v4 |
| firebase-admin | 14 | Envío de notificaciones push (Firebase Cloud Messaging) | https://firebase.google.com/docs/cloud-messaging |
| @nestjs/event-emitter | 3 | Eventos de dominio que alimentan el motor de automatización | https://docs.nestjs.com/techniques/events |
| @nestjs/schedule | 6 | Cron de las reglas programadas (alertas de tiempo) | https://docs.nestjs.com/techniques/task-scheduling |
| @supabase/supabase-js | 2 | Subida de adjuntos a Supabase Storage y enlaces firmados | https://supabase.com/docs/reference/javascript |
| multer | 2 | Recepción de archivos (multipart/form-data) | https://github.com/expressjs/multer |
| @nestjs/swagger | 11 | Documentación interactiva de la API en `/api/docs` | https://docs.nestjs.com/openapi/introduction |
| @nestjs/throttler, helmet | 6 / 8 | Límite de peticiones y cabeceras de seguridad | https://docs.nestjs.com/security/rate-limiting |
| jest, ts-jest, supertest *(dev)* | 30 / 29 / 7 | Pruebas unitarias | https://jestjs.io |
| tsx *(dev)* | 4 | Ejecutar el seed en TypeScript | https://tsx.is |

Servicio externo: **Brevo** (API HTTP, sin librería) para los correos de invitación — https://developers.brevo.com

## Front-end web — `web/` (React 19 + TypeScript)

| Librería | Versión | Para qué se usa | Enlace |
|---|---|---|---|
| next | 15.5 | Framework React (App Router) | https://nextjs.org/docs |
| tailwindcss | 4 | Estilos con los tokens de `DESIGN.md` | https://tailwindcss.com |
| @tanstack/react-query | 5 | Caché de datos, actualizaciones optimistas | https://tanstack.com/query |
| axios | 1 | Cliente HTTP con refresco automático de token | https://axios-http.com |
| socket.io-client | 4.8 | Tiempo real (tablero y notificaciones) | https://socket.io/docs/v4/client-api |
| @dnd-kit/core, sortable, utilities | 6 / 10 / 3 | Arrastrar y soltar (tablero, backlog, calendario) | https://dndkit.com |
| recharts | 3 | Gráficas de rendimiento (burndown, velocidad, flujo acumulado…) | https://recharts.org |
| react-hook-form, zod, @hookform/resolvers | 7 / 4 / 7 | Formularios con validación | https://react-hook-form.com |
| @radix-ui/react-dialog, dropdown-menu, popover, tooltip | 1–2 | Componentes accesibles (diálogos, menús) | https://www.radix-ui.com |
| cmdk | 1 | Búsqueda global (Ctrl + K) | https://cmdk.paco.me |
| lucide-react | 1 | Iconos SVG | https://lucide.dev |
| date-fns | 4 | Fechas en español | https://date-fns.org |
| sonner | 2 | Avisos tipo toast | https://sonner.emilkowal.ski |
| clsx, tailwind-merge | 2 / 3 | Utilidades de clases CSS | https://github.com/dcastil/tailwind-merge |

Fuentes (Google Fonts vía `next/font`): **Inter** (sustituto de Favorit) y **Antonio** (sustituto de Foggy), según `DESIGN.md`.

## App móvil — `mobile/` (Flutter 3.47 / Dart 3.13)

| Paquete | Versión | Para qué se usa | Enlace |
|---|---|---|---|
| flutter_riverpod | 3.5 | Manejo de estado | https://riverpod.dev |
| go_router | 18 | Navegación y deep links desde notificaciones | https://pub.dev/packages/go_router |
| dio | 5 | Cliente HTTP con interceptor de refresh token | https://pub.dev/packages/dio |
| flutter_secure_storage | 11 | Guardar tokens en el Keystore de Android | https://pub.dev/packages/flutter_secure_storage |
| firebase_core, firebase_messaging | 5 / 17 | Notificaciones push (FCM) | https://firebase.flutter.dev |
| flutter_local_notifications | 23 | Mostrar push en primer plano y canal de alta prioridad | https://pub.dev/packages/flutter_local_notifications |
| socket_io_client | 3 | Tiempo real con el backend | https://pub.dev/packages/socket_io_client |
| google_fonts | 9 | Inter y Antonio (tipografía de `DESIGN.md`) | https://pub.dev/packages/google_fonts |
| fl_chart | 1.3 | Gráfica de horas de la semana | https://pub.dev/packages/fl_chart |
| intl | 0.20 | Formato de fechas en español | https://pub.dev/packages/intl |
| shared_preferences | 2.5 | Preferencias locales | https://pub.dev/packages/shared_preferences |

## Servicios en la nube

| Servicio | Uso |
|---|---|
| Supabase | PostgreSQL gestionado + Storage (bucket privado `adjuntos`) |
| Render / Railway | Hosting del backend (API + WebSocket + cron) |
| Vercel | Hosting del front-end web |
| Firebase Cloud Messaging | Notificaciones push a Android |
| Brevo | Correos transaccionales (invitaciones) |
