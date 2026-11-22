# Guion del video (máximo 10 minutos)

> Tono formal. Todos los integrantes deben aparecer en cámara. Ten el backend despierto (abre `/api/health`) y el teléfono con la app instalada y la sesión iniciada **antes** de grabar.

## 0:00 – 0:30 · Portada

Diapositiva fija con:

- **Escuela:** _[nombre de la escuela]_
- **Carrera:** _[carrera]_
- **Asignatura:** Cómputo en la Nube
- **Proyecto:** Taskmaster — Gestión Ágil y Automatización de Flujos
- **Integrantes:** _[nombres]_
- **Profesor:** _[nombre del profesor]_
- **Ciudad y fecha de lanzamiento:** _[ciudad], [fecha]_

## 0:30 – 1:15 · Presentación del equipo y del problema

- Cada integrante se presenta brevemente.
- El problema: los equipos de software pierden tiempo moviendo tickets y recordando revisiones. La solución: una plataforma en la nube con módulo web para el Scrum Master, una app móvil para el desarrollador y reglas que automatizan el flujo.

## 1:15 – 1:45 · Arquitectura en la nube

Muestra el diagrama del README: Next.js en Vercel, NestJS en Render/Railway, PostgreSQL y Storage en Supabase, Firebase Cloud Messaging y Brevo.

## 1:45 – 4:00 · Módulo web (Scrum Master), con Ana

1. Inicia sesión como **ana@taskmaster.dev**.
2. **Proyectos:** crea un proyecto nuevo con plantilla Scrum (se ve la clave autogenerada).
3. **Ajustes → Invitar colaboradores:** invita a un correo real y muestra el correo recibido.
4. **Backlog:** arrastra una historia del backlog al sprint planificado, asígnala a Luis y cambia su prioridad. Usa la selección múltiple.
5. **Sprints:** muestra “Iniciar sprint” (fechas y objetivo) y el diálogo de “Completar sprint” con el resumen.
6. **Tablero:** arrastra una tarjeta. En una segunda ventana se ve moverse **en tiempo real**.
7. **Lista, calendario y cronograma** (unos 10 segundos cada uno).
8. **Informes:** burndown, velocidad, flujo acumulado, horas por desarrollador y tiempo de ciclo.

## 4:00 – 6:00 · Automatización (criterio de 2 puntos)

1. **Automatización:** recorre las reglas activas y abre el constructor (Cuando → Si → Entonces).
2. **Regla 1, bug crítico:** crea un Bug con prioridad *Crítica* asignado a Luis. Muestra que se movió solo al sprint activo y quedó con la etiqueta `urgente` (pestaña Historial: “Automatización”).
3. **Regla 2, revisor automático:** mueve una tarjeta a *Code Review* sin revisor; el sistema asigna a otro desarrollador.
4. **Regla 3, cerrar el padre:** marca la última subtarea como hecha y la historia pasa sola a *Hecho*.
5. **Alerta de tiempo:** en “Alerta: atascada en Code Review” pulsa **Ejecutar ahora** y muestra el **registro de auditoría**.

## 6:00 – 8:30 · App móvil (desarrollador), con el teléfono en cámara

1. Inicia sesión como **luis@taskmaster.dev**.
2. **Push en vivo:** desde la web, Ana asigna un bug crítico a Luis y **llega la notificación** al teléfono. Al tocarla se abre el detalle.
3. **Cambio de estado táctil:** desliza una tarjeta a la derecha (To Do → Doing) y otra a la izquierda; usa “Deshacer”. Muestra la vista de tablero con arrastre.
4. **Registrar horas:** inicia el cronómetro, detenlo y registra 30 minutos a mano. Muestra la pantalla *Horas* con la gráfica semanal.
5. **Code review:** Luis mueve su tarea a *Code Review*; en el teléfono de otro compañero (o en la cuenta de Sofía) **llega el push** “Code review requerido”. En *Revisar*, aprueba o solicita cambios.

## 8:30 – 9:30 · Dificultades y soluciones

Toma ejemplos de `docs/BITACORA.md`. Por ejemplo:

- La conexión directa de Supabase es solo IPv6 → se usó el *Session pooler*.
- Evitar bucles infinitos entre reglas → límite de profundidad y actor “Automatización”.
- Alertas repetidas → ventana anti-duplicados por regla e incidencia.
- Push con la app abierta → notificaciones locales con un canal de alta prioridad.

## 9:30 – 10:00 · Herramientas, librerías y referencias

Muestra `LIBRERIAS.md` y `docs/REFERENCIAS.md` y cierra con una conclusión del equipo.
