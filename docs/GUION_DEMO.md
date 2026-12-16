# Guion del video: Taskmaster

**Duración objetivo: 9:30.** El límite es de 10:00, así que quedan 30 segundos de margen. Si en el ensayo pasan de 9:45, usen la lista de recortes del final.

La demo cuenta una sola historia: la Scrum Master planea, el sistema automatiza, el desarrollador recibe el aviso y resuelve desde el teléfono, y el sprint se cierra.

| # | Bloque | Tiempo | Dura | Habla | Criterio que cubre |
|---|---|---|---|---|---|
| 1 | Portada | 0:00 – 0:25 | 25 s | 1 | Hoja de presentación |
| 2 | Equipo y problema | 0:25 – 1:10 | 45 s | Todos, 1 | Integrantes en cámara |
| 3 | Herramientas y nube | 1:10 – 1:45 | 35 s | 1 | Herramientas utilizadas |
| 4 | Web: backlog y sprints | 1:45 – 3:15 | 90 s | 2 | Interfaz (1) y módulo web (2) |
| 5 | Automatización | 3:15 – 4:50 | 95 s | 3 | Reglas de automatización (2) |
| 6 | Push en vivo | 4:50 – 6:05 | 75 s | 4 y 5 | Notificaciones push (2) |
| 7 | App móvil | 6:05 – 7:35 | 90 s | 5 | Módulo móvil (3) |
| 8 | Gráficas y cierre del sprint | 7:35 – 8:20 | 45 s | 4 | Módulo web (2) |
| 9 | Dificultades | 8:20 – 9:00 | 40 s | 2, 4 y 3 | Dificultades y soluciones |
| 10 | Librerías, referencias y cierre | 9:00 – 9:30 | 30 s | 1 y 2 | Librerías y links |

## Reparto entre los 5 integrantes

Escriban su nombre junto al número. Además de su parte, todos se presentan en el bloque 2 y salen a cuadro en el cierre.

| Integrante | Nombre | Su tema | Cuándo habla | Total | Qué maneja |
|---|---|---|---|---|---|
| **1** | [nombre] | Presentación y arquitectura | 0:00 – 0:25, 0:50 – 1:45, 9:00 – 9:15, 9:23 – 9:30 | 1:42 | Diapositivas y documentos |
| **2** | [nombre] | Backlog y sprints | 1:45 – 3:15, 8:20 – 8:33, 9:15 – 9:23 | 1:51 | Web, cuenta de Ana |
| **3** | [nombre] | Automatización | 3:15 – 4:50, 8:47 – 9:00 | 1:48 | Web, cuenta de Ana |
| **4** | [nombre] | Push desde la web, gráficas y cierre del sprint | 4:50 – 5:15, 5:32 – 5:50, 7:27 – 8:20, 8:33 – 8:47 | 1:50 | Web, cuenta de Ana |
| **5** | [nombre] | App móvil | 5:15 – 5:32, 5:50 – 7:27 | 1:54 | Teléfono, cuenta de Diego |

El 5 tiene la parte más práctica: conviene que sea quien más haya usado la app. El profesor hará preguntas a un integrante, así que cada quien debe poder explicar su tema sin leer:

- **1:** qué hace cada servicio en la nube y cómo se comunican la web, la API y la app.
- **2:** la diferencia entre backlog y sprint, y qué permisos tiene cada rol.
- **3:** las tres partes de una regla y cómo se evita que se repitan sin fin.
- **4:** cómo llega un push desde la web hasta el teléfono y qué significan el burndown y la velocidad.
- **5:** cómo cambia de estado un ticket y dónde se guardan las horas del cronómetro.

---

## Antes de grabar

Háganlo el mismo día de la grabación y en este orden.

1. **Trabajen con la última versión de `main`.** Ahí está la corrección de la asignación múltiple que se usa en el bloque 4.
2. **Renueven los datos de demostración** con `npm run db:seed`, dentro de `backend`. Las fechas se calculan desde el día en que se cargan; con datos viejos el sprint "activo" aparece terminado y el burndown sale vacío.
   - Solo renueva los proyectos `TM` y `SOP`. No toca las cuentas ni los proyectos reales del equipo.
   - **Producción ya se renovó el 15 de diciembre de 2026.** Repítanlo si graban otro día o si un ensayo cambió los datos. Hay que usar como `DATABASE_URL` la base del backend del video.
3. **Entren en el teléfono** como `diego@taskmaster.dev` y acepten las notificaciones. Si ya tenían la sesión abierta, no hace falta volver a entrar.
4. **Despierten el backend 5 minutos antes** abriendo `https://workflow-480k.onrender.com/api/health` hasta que responda `ok` (el plan gratuito de Render se duerme sin uso). Luego entren a la web como `ana@taskmaster.dev`. La contraseña de todos es `Demo1234!`.
5. **Teléfono:** permiso de notificaciones aceptado, sin "No molestar", sin ahorro de batería, con volumen y brillo altos.
6. **Pantalla de la PC en 1920×1080.** En 1366×768 se corta la columna "Hecho"; en ese caso bajen el zoom del navegador a 80 %.
7. **Ensayen los dos push del bloque 6 antes de grabar.** Es lo único que depende de Firebase, del teléfono y de la red a la vez.
8. Tengan abiertas `LIBRERIAS.md` y `docs/REFERENCIAS.md` para el bloque 10.

**Cómo grabar.** Pueden grabar bloque por bloque y unirlos. El bloque 6 debe ir en **una sola toma, con la PC y el teléfono visibles a la vez**, para que se vea que el aviso llega en tiempo real. Si un push tarda más de 10 segundos, repitan la toma.

---

## Guion

### 1. Portada · 0:00 – 0:25 · Integrante 1

Diapositiva fija. Completen los datos entre corchetes:

> **[Nombre de la escuela]** · [Carrera]
> Asignatura: Cómputo en la Nube
> **Taskmaster: Gestión Ágil y Automatización de Flujos**
> Integrantes: [nombres completos]
> Profesor: [nombre completo]
> [Ciudad], [fecha de lanzamiento de la aplicación]

| Tiempo | Quién | En pantalla | Se dice |
|---|---|---|---|
| 0:00 – 0:25 | **1** | Portada completa los 25 segundos | Buen día. Somos estudiantes de [carrera], de [escuela]. Presentamos Taskmaster, nuestro proyecto final de la asignatura Cómputo en la Nube, impartida por el profesor [nombre]: una plataforma de gestión ágil y automatización de flujos de trabajo. |

### 2. Equipo y problema · 0:25 – 1:10 · Todos en cámara

| Tiempo | Quién | En pantalla | Se dice |
|---|---|---|---|
| 0:25 – 0:50 | **Todos** | Los cinco a cuadro, con su nombre en texto. 5 segundos cada uno | (Cada quien, del 1 al 5, sin pausas) Soy [nombre] y estuve a cargo de [parte]. |
| 0:50 – 1:10 | **1** | Todos a cuadro | Los equipos de software pierden tiempo moviendo tickets a mano y recordando revisiones pendientes. Taskmaster lo resuelve con tres piezas: una web para el Scrum Master, una aplicación móvil para el desarrollador y reglas que mueven el trabajo automáticamente. |

### 3. Herramientas y nube · 1:10 – 1:45 · Integrante 1

| Tiempo | Quién | En pantalla | Se dice |
|---|---|---|---|
| 1:10 – 1:28 | **1** | Diagrama de arquitectura del `README.md` | La web está hecha con Next.js y la aplicación móvil con Flutter. Ambas consumen una misma API en NestJS, que también envía los cambios en tiempo real por WebSocket. |
| 1:28 – 1:45 | **1** | El mismo diagrama, señalando los servicios | En la nube usamos Supabase para la base de datos y los archivos, Firebase para las notificaciones push y Brevo para los correos. La web está publicada en Vercel y el backend en Render. |

### 4. Web: backlog y sprints · 1:45 – 3:15 · Integrante 2, con la cuenta de Ana

| Tiempo | Quién | En pantalla | Se dice |
|---|---|---|---|
| 1:45 – 2:05 | **2** | Proyecto **Taskmaster App** → **Resumen** | Este es el módulo web del Scrum Master. El resumen muestra el avance del sprint activo, los días restantes, los bugs críticos y las horas de la semana. La interfaz es de alto contraste, y cada estado se distingue por icono y texto. |
| 2:05 – 2:22 | **2** | Menú **Backlog**. Contraer **TM Sprint 4** con su flecha para ver todo junto | En el backlog están las historias pendientes y los sprints. El sprint cuatro está en curso y el cinco, en planeación. |
| 2:22 – 2:38 | **2** | Arrastrar **TM-47** (Búsqueda global) del Backlog a **TM Sprint 5**, tomándola de los seis puntos | Para planear, arrastramos una historia del backlog al siguiente sprint. Los puntos se recalculan al momento. |
| 2:38 – 2:58 | **2** | Marcar **TM-43**, **TM-45** y **TM-47**. En la barra de abajo: **Asignar a… → Luis Herrera** | También podemos asignar varias historias de usuario a la vez. Seleccionamos tres y se las asignamos a Luis, que recibe el aviso de inmediato. |
| 2:58 – 3:15 | **2** | Menú **Tablero**, recorrer las cuatro columnas con el cursor | En el tablero, el trabajo avanza por cuatro estados: por hacer, en curso, code review y hecho. Los cambios se ven al instante en todos los dispositivos. |

### 5. Automatización · 3:15 – 4:50 · Integrante 3, con la cuenta de Ana

| Tiempo | Quién | En pantalla | Se dice |
|---|---|---|---|
| 3:15 – 3:30 | **3** | Menú **Automatización**, lista de reglas | Aquí se configuran las reglas de automatización. Hay cinco activas, y cada una puede encenderse, editarse o ejecutarse desde la web. |
| 3:30 – 3:55 | **3** | Lápiz de **Alerta: atascada en Code Review**. Señalar los pasos 1, 2 y 3. Cambiar **60** por **30** minutos → **Guardar regla** | Cada regla tiene tres partes: cuándo se activa, qué condiciones debe cumplir y qué acciones realiza. Esta es una alerta de tiempo: si un ticket lleva más de veinticuatro horas en revisión, lo etiqueta y avisa. La configuramos para revisar cada treinta minutos. |
| 3:55 – 4:15 | **3** | **Ejecutar ahora** en esa regla. Bajar al **Registro de auditoría** | La ejecutamos en este momento. El sistema encontró los tickets atrasados y notificó al revisor y al Scrum Master. Todo queda en el registro de auditoría, con fecha y resultado. |
| 4:15 – 4:35 | **3** | **Tablero** → abrir **TM-32** (Constructor visual). Marcar la subtarea **TM-42**. El estado pasa solo a **Hecho** | La segunda regla cambia el estado de un ticket automáticamente. Esta historia está en code review y le falta una subtarea. Al completarla, la historia pasa sola a hecho. |
| 4:35 – 4:50 | **3** | En el mismo panel, pestaña **Historial** | En el historial se distingue quién hizo cada cambio: este lo realizó la automatización, no una persona. |

### 6. Push en vivo · 4:50 – 6:05 · Integrantes 4 (web) y 5 (teléfono) · una sola toma

PC y teléfono a cuadro. El teléfono, con la sesión de **Diego**, muestra la **pantalla de inicio de Android** (la app abierta en segundo plano).

| Tiempo | Quién | En pantalla | Se dice |
|---|---|---|---|
| 4:50 – 5:15 | **4** | Web: **Lista → Crear**. Título `La app falla al abrir una notificación`, tipo **Bug**, prioridad **Crítica**, responsable **Diego Morales**, sprint **Backlog** → **Crear** | Ahora, las notificaciones en tiempo real. Desde la web reporto un bug crítico y lo asigno a Diego. Lo dejo en el backlog a propósito, y la regla lo mueve sola al sprint activo. |
| 5:15 – 5:32 | **5** | Teléfono: llega **Bug crítico asignado: TM-51**. Tocar el aviso; se abre el detalle | En mi teléfono acaba de llegar la alerta del bug crítico. Al tocarla, la aplicación abre directamente el detalle del ticket. |
| 5:32 – 5:50 | **4** | Teléfono: volver a la pantalla de inicio. Web: **Tablero**, arrastrar **TM-33** a **Code Review** | El segundo caso es la revisión de código. Paso a code review una tarea de Sofía que no tiene revisor. El sistema elige a quien tiene menos revisiones pendientes. |
| 5:50 – 6:05 | **5** | Teléfono: llega **Code review requerido: TM-33** | Y me llega el aviso: Sofía solicita mi revisión. Nadie tuvo que escribirme. |

### 7. App móvil · 6:05 – 7:35 · Integrante 5, con la cuenta de Diego

| Tiempo | Quién | En pantalla | Se dice |
|---|---|---|---|
| 6:05 – 6:20 | **5** | Pestaña **Tareas** | Esta es la aplicación del desarrollador. Al entrar veo mis tareas activas del sprint, con prioridad, estado y fecha de vencimiento. |
| 6:20 – 6:38 | **5** | Deslizar **TM-51** a la derecha: pasa a **En curso**. Señalar **Deshacer** sin tocarlo | Para cambiar el estado solo deslizo la tarjeta. A la derecha avanza, de por hacer a en curso; a la izquierda regresa. Si me equivoco, puedo deshacerlo. |
| 6:38 – 7:00 | **5** | Abrir **TM-51**. **Cronómetro** → esperar 3 s → **Detener**. Luego **Registrar → 30 min → Guardar registro** | Aquí registro las horas invertidas. Puedo usar el cronómetro, que sigue corriendo aunque cierre la aplicación, o capturar el tiempo a mano. Registro treinta minutos. |
| 7:00 – 7:10 | **5** | En el detalle, tocar el botón **Code Review** | Termino la corrección y la envío a code review con un solo toque. |
| 7:10 – 7:27 | **5** | Pestaña **Revisar** → en **TM-33**, **Aprobar** | En revisar está la tarea de Sofía. Puedo solicitar cambios o aprobarla. La apruebo, y el ticket pasa a hecho. |
| 7:27 – 7:35 | **4** | Web: **Tablero** con **TM-33** ya en **Hecho** | El tablero web se actualizó solo, sin recargar la página. |

### 8. Gráficas y cierre del sprint · 7:35 – 8:20 · Integrante 4, con la cuenta de Ana

| Tiempo | Quién | En pantalla | Se dice |
|---|---|---|---|
| 7:35 – 8:00 | **4** | Menú **Informes**. Esperar a que carguen las gráficas y bajar despacio | Con ese trabajo se generan las gráficas de rendimiento: el burndown compara el avance real contra el ideal, la velocidad compara lo comprometido con lo entregado, y también vemos el flujo acumulado y las horas por desarrollador. |
| 8:00 – 8:20 | **4** | **Backlog → Completar sprint** en TM Sprint 4. Mover las pendientes a **TM Sprint 5** → **Completar sprint**. Confirmación verde | Al terminar, cerramos el sprint. El sistema resume lo completado y pasa lo pendiente al siguiente. Con esto concluye el ciclo. |

### 9. Dificultades y soluciones · 8:20 – 9:00 · Integrantes 2, 4 y 3 en cámara

| Tiempo | Quién | En pantalla | Se dice |
|---|---|---|---|
| 8:20 – 8:33 | **2** | Integrante 2 a cuadro. Texto: *Conexión a la base de datos* | Primera dificultad: la conexión directa a Supabase usaba IPv6 y fallaba en nuestra red. Lo resolvimos con su conexión compartida, que funciona con IPv4. |
| 8:33 – 8:47 | **4** | Integrante 4 a cuadro. Texto: *Error al asignar varias tareas* | Segunda: en las pruebas, asignar varias tareas a la vez daba error. El servidor descartaba los datos por falta de validación; la agregamos con pruebas automáticas. |
| 8:47 – 9:00 | **3** | Integrante 3 a cuadro. Texto: *Reglas en bucle* | Tercera: una regla podía activar otra sin fin. Pusimos un límite de tres niveles y evitamos repetir la misma alerta. |

### 10. Librerías, referencias y cierre · 9:00 – 9:30 · Integrantes 1 y 2, y todos en el cierre

| Tiempo | Quién | En pantalla | Se dice |
|---|---|---|---|
| 9:00 – 9:15 | **1** | `LIBRERIAS.md`, bajando despacio | Entre las librerías principales están Prisma, Socket.IO, TanStack Query, dnd-kit y Recharts; en Flutter, Riverpod, Dio y Firebase Messaging. |
| 9:15 – 9:23 | **2** | `docs/REFERENCIAS.md`, con los enlaces visibles | Consultamos la documentación oficial de cada herramienta y tomamos a Jira como referencia funcional. |
| 9:23 – 9:30 | **1** | Todos a cuadro | Esto fue Taskmaster. Agradecemos su atención, profesor. |

---

## Si se pasan de tiempo

Recorten en este orden. Ninguno de estos cortes quita un criterio de la rúbrica.

1. Pestaña **Historial** del bloque 5 (ahorra 15 s).
2. Cronómetro del bloque 7; dejen solo el registro manual (ahorra unos 10 s).
3. Tercera dificultad del bloque 9 (ahorra 13 s).

No recorten los dos push, los cuatro estados en el móvil, las dos reglas, las gráficas, la portada ni los enlaces: todo eso lo pide el documento.

## Revisión final del video

- [ ] Dura menos de 10:00, ya editado.
- [ ] La portada muestra escuela, carrera, asignatura, integrantes, proyecto, profesor, ciudad y fecha de lanzamiento.
- [ ] Todos los integrantes aparecen en cámara y hablan.
- [ ] Se ve llegar el push del bug crítico y el de code review.
- [ ] Se ven al menos dos reglas configuradas y ejecutadas.
- [ ] En el móvil se ven las tareas activas, el registro de horas y los cuatro estados.
- [ ] Se ven el backlog, los sprints, la asignación de historias y las gráficas.
- [ ] Se mencionan dificultades, soluciones, herramientas, librerías y enlaces.
- [ ] No aparecen contraseñas, llaves ni archivos `.env` en pantalla.
- [ ] El enlace de YouTube abre sin iniciar sesión (público u "oculto", no "privado").
