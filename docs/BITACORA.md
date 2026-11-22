# Bitácora de dificultades y soluciones

Úsala para la sección "dificultades" del video y agrega las que surjan.

| # | Dificultad | Solución |
|---|---|---|
| 1 | La conexión directa de Supabase (`db.<ref>.supabase.co:5432`) solo resuelve a IPv6 y no responde desde redes sin IPv6 (error Prisma P1001). | En desarrollo se usa PostgreSQL local con Docker. En producción se usa el *Session pooler* de Supabase, que funciona con IPv4. |
| 2 | Una regla podía disparar a otra indefinidamente (por ejemplo, cambiar estado → otra regla cambia estado → …). | Cada acción automática lleva un actor "Automatización" con `depth`; el motor no procesa eventos con profundidad ≥ 3. |
| 3 | Las alertas programadas se repetirían cada hora para la misma incidencia. | Ventana anti-duplicados (`dedupeHours`) usando el `AutomationLog`. "Ejecutar ahora" la ignora para la demo. |
| 4 | FCM no muestra la notificación si la app está abierta. | Se muestra con `flutter_local_notifications` en un canal "critical" de máxima importancia. |
| 5 | DESIGN.md prohíbe colores en la interfaz, pero prioridades y estados necesitan distinguirse. | Se distinguen por relleno (vacío → gris → negro), iconos y texto. También es mejor para la accesibilidad, porque no depende del color. |
| 6 | Arrastrar y soltar no es accesible para todos (WCAG 2.5.7). | Alternativas sin arrastre: selector de estado en el detalle y en la vista de lista, botones grandes en el móvil y teclado (espacio + flechas) en el tablero. |
| 7 | El cronómetro debía sobrevivir al cierre de la app. | El cronómetro activo vive en el backend (`ActiveTimer`); al detenerlo se crea el registro de horas. |
| 8 | Las gráficas de burndown y flujo acumulado necesitan historia. | Cada cambio de estado se guarda en `ActivityLog`; los informes reconstruyen el estado por día. El seed genera 3 sprints de historia. |
| 9 | ValidationPipe con `whitelist` descartaba los filtros de la query string. | Se decoró la clase `IssueQuery` con `class-validator`. |
