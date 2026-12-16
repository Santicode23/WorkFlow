/**
 * Datos de demostración para el video y la revisión del profesor.
 * Crea un equipo, un proyecto Scrum con 3 sprints completados (para que las
 * gráficas de velocidad/burndown tengan historia), un sprint activo, backlog,
 * horas registradas, comentarios y reglas de automatización activas.
 *
 * Ejecutar: npm run db:seed   (renueva solo los datos de demostración, con fechas de hoy)
 */
import { IssueStatus, IssueType, Prisma, PrismaClient, Priority } from '@prisma/client';
import * as bcrypt from 'bcryptjs';
import { RULE_TEMPLATES } from '../src/automation/automation-templates.service';

const prisma = new PrismaClient();
const DAY = 86_400_000;
const HOUR = 3_600_000;
const PASSWORD = 'Demo1234!';
const DEMO_DOMAIN = '@taskmaster.dev';
const DEMO_PROJECTS = ['TM', 'SOP'];

// PRNG determinista para que el seed siempre genere lo mismo
let seed = 42;
const rnd = () => {
  seed = (seed * 16807) % 2147483647;
  return (seed - 1) / 2147483646;
};
const pick = <T>(arr: T[]) => arr[Math.floor(rnd() * arr.length)];
const at = (base: Date, days: number, hours = 10) => new Date(startOfDay(base).getTime() + days * DAY + hours * HOUR);
function startOfDay(d: Date) {
  const x = new Date(d);
  x.setHours(0, 0, 0, 0);
  return x;
}

async function main() {
  // Solo se renuevan los proyectos de demostración. Las cuentas y proyectos
  // reales del equipo no se tocan, así que es seguro ejecutarlo en producción.
  const previous = await prisma.project.findMany({ where: { key: { in: DEMO_PROJECTS } }, include: { lead: { select: { email: true } } } });
  const foreign = previous.filter((p) => !p.lead.email.endsWith(DEMO_DOMAIN));
  if (foreign.length) {
    throw new Error(`La clave ${foreign.map((p) => p.key).join(', ')} pertenece a un proyecto real; no se modificó nada.`);
  }
  console.log('Renovando datos de demostración…');
  // El borrado en cascada incluye sprints, incidencias, horas, reglas e historial
  await prisma.project.deleteMany({ where: { id: { in: previous.map((p) => p.id) } } });
  await prisma.notification.deleteMany({ where: { user: { email: { endsWith: DEMO_DOMAIN } } } });

  const hash = await bcrypt.hash(PASSWORD, 10);
  // Se conserva el id de cada usuario: sus sesiones y teléfonos registrados siguen funcionando
  const mk = (name: string, alias: string) =>
    prisma.user.upsert({
      where: { email: alias + DEMO_DOMAIN },
      create: { name, email: alias + DEMO_DOMAIN, passwordHash: hash },
      update: { name, passwordHash: hash },
    });
  const ana = await mk('Ana Ramírez', 'ana'); // Scrum Master / Admin
  const luis = await mk('Luis Herrera', 'luis');
  const sofia = await mk('Sofía Castro', 'sofia');
  const diego = await mk('Diego Morales', 'diego');
  const devs = [luis, sofia, diego];

  const now = new Date();
  // Sprints de 14 días: 3 completados + 1 activo (día 6 de 14)
  const activeStart = at(now, -6, 9);
  const sprintStarts = [-48, -34, -20].map((d) => at(now, d, 9));

  const project = await prisma.project.create({
    data: {
      name: 'Taskmaster App',
      key: 'TM',
      description: 'Plataforma de gestión ágil con automatización de flujos (web + móvil).',
      methodology: 'SCRUM',
      icon: 'layers',
      leadId: ana.id,
      createdAt: at(now, -55),
      members: {
        create: [
          { userId: ana.id, role: 'ADMIN', joinedAt: at(now, -55) },
          { userId: luis.id, role: 'DEVELOPER', joinedAt: at(now, -54) },
          { userId: sofia.id, role: 'DEVELOPER', joinedAt: at(now, -54) },
          { userId: diego.id, role: 'DEVELOPER', joinedAt: at(now, -50) },
        ],
      },
      labels: { create: ['frontend', 'backend', 'mobile', 'ux', 'api', 'devops'].map((name) => ({ name })) },
    },
  });

  let counter = 0;
  let rank = 0;
  const createIssue = async (d: {
    title: string;
    type: IssueType;
    priority?: Priority;
    points?: number | null;
    estimate?: number | null;
    assigneeId?: string | null;
    reviewerId?: string | null;
    parentId?: string | null;
    sprintId?: string | null;
    labels?: string[];
    description?: string;
    createdAt: Date;
    dueDate?: Date | null;
    startDate?: Date | null;
    /** Pasos de estado con su fecha. */
    steps?: { status: IssueStatus; at: Date; actorId: string }[];
  }) => {
    counter++;
    rank += 1024;
    const steps = d.steps ?? [];
    const final = steps.length ? steps[steps.length - 1] : null;
    const issue = await prisma.issue.create({
      data: {
        projectId: project.id,
        number: counter,
        key: `TM-${counter}`,
        type: d.type,
        title: d.title,
        description: d.description,
        status: final?.status ?? 'TO_DO',
        priority: d.priority ?? 'MEDIUM',
        storyPoints: d.points ?? null,
        estimateHours: d.estimate ?? null,
        assigneeId: d.assigneeId ?? null,
        reviewerId: d.reviewerId ?? null,
        reporterId: ana.id,
        parentId: d.parentId ?? null,
        sprintId: d.sprintId ?? null,
        labels: d.labels ?? [],
        backlogRank: rank,
        createdAt: d.createdAt,
        updatedAt: final?.at ?? d.createdAt,
        statusChangedAt: final?.at ?? d.createdAt,
        resolvedAt: final?.status === 'DONE' ? final.at : null,
        dueDate: d.dueDate ?? null,
        startDate: d.startDate ?? null,
      },
    });
    await prisma.activityLog.create({
      data: { projectId: project.id, issueId: issue.id, actorId: ana.id, action: 'issue.created', field: 'status', newValue: 'TO_DO', createdAt: d.createdAt },
    });
    let prev: IssueStatus = 'TO_DO';
    for (const s of steps) {
      await prisma.activityLog.create({
        data: {
          projectId: project.id,
          issueId: issue.id,
          actorId: s.actorId,
          action: 'issue.updated',
          field: 'status',
          oldValue: prev,
          newValue: s.status,
          createdAt: s.at,
        },
      });
      prev = s.status;
    }
    return issue;
  };

  // Épicas
  const epics = await Promise.all(
    [
      ['Autenticación y cuentas', ['backend']],
      ['Tablero y backlog', ['frontend']],
      ['App móvil del desarrollador', ['mobile']],
      ['Notificaciones y automatización', ['backend']],
    ].map(([title, labels], i) =>
      createIssue({
        title: title as string,
        type: 'EPIC',
        priority: 'HIGH',
        labels: labels as string[],
        createdAt: at(now, -55 + i),
        startDate: at(now, -48 + i * 10),
        dueDate: at(now, 10 + i * 8),
      }),
    ),
  );

  const catalog: { title: string; type: IssueType; epic: number; labels: string[] }[] = [
    { title: 'Registro e inicio de sesión con JWT', type: 'STORY', epic: 0, labels: ['backend', 'api'] },
    { title: 'Refresh token y cierre de sesión', type: 'TASK', epic: 0, labels: ['backend'] },
    { title: 'Pantalla de login web', type: 'STORY', epic: 0, labels: ['frontend', 'ux'] },
    { title: 'Invitar colaboradores por correo', type: 'STORY', epic: 0, labels: ['backend'] },
    { title: 'Roles por proyecto (Admin, Scrum Master, Dev)', type: 'STORY', epic: 0, labels: ['backend'] },
    { title: 'Error 500 al registrar correo duplicado', type: 'BUG', epic: 0, labels: ['backend'] },
    { title: 'Backlog con arrastrar y soltar', type: 'STORY', epic: 1, labels: ['frontend'] },
    { title: 'Crear, iniciar y completar sprints', type: 'STORY', epic: 1, labels: ['frontend', 'backend'] },
    { title: 'Tablero Kanban con 4 columnas', type: 'STORY', epic: 1, labels: ['frontend'] },
    { title: 'Filtros rápidos por responsable', type: 'TASK', epic: 1, labels: ['frontend'] },
    { title: 'Vista de calendario por vencimiento', type: 'STORY', epic: 1, labels: ['frontend'] },
    { title: 'Las tarjetas se duplican al arrastrar rápido', type: 'BUG', epic: 1, labels: ['frontend'] },
    { title: 'Gráfica burndown del sprint', type: 'STORY', epic: 1, labels: ['frontend'] },
    { title: 'Gráfica de velocidad del equipo', type: 'STORY', epic: 1, labels: ['frontend'] },
    { title: 'Lista "Mis tareas" en Flutter', type: 'STORY', epic: 2, labels: ['mobile'] },
    { title: 'Cambiar estado deslizando la tarjeta', type: 'STORY', epic: 2, labels: ['mobile', 'ux'] },
    { title: 'Cronómetro para registrar horas', type: 'STORY', epic: 2, labels: ['mobile'] },
    { title: 'Pantalla "Para revisar"', type: 'STORY', epic: 2, labels: ['mobile'] },
    { title: 'Detalle de incidencia con comentarios', type: 'TASK', epic: 2, labels: ['mobile'] },
    { title: 'La app se cierra al girar la pantalla', type: 'BUG', epic: 2, labels: ['mobile'] },
    { title: 'Integrar Firebase Cloud Messaging', type: 'STORY', epic: 3, labels: ['mobile', 'backend'] },
    { title: 'Motor de reglas de automatización', type: 'STORY', epic: 3, labels: ['backend'] },
    { title: 'Constructor visual de reglas', type: 'STORY', epic: 3, labels: ['frontend'] },
    { title: 'Alertas de vencimiento programadas', type: 'TASK', epic: 3, labels: ['backend'] },
    { title: 'Notificaciones en tiempo real con WebSocket', type: 'STORY', epic: 3, labels: ['backend', 'frontend'] },
    { title: 'Registro de auditoría de automatizaciones', type: 'TASK', epic: 3, labels: ['frontend'] },
    { title: 'Push duplicado al asignar revisor', type: 'BUG', epic: 3, labels: ['backend'] },
    { title: 'Despliegue en Render + Supabase', type: 'TASK', epic: 3, labels: ['devops'] },
  ];
  let ci = 0;
  const nextItem = () => catalog[ci++ % catalog.length];
  const pts = [1, 2, 3, 3, 5, 5, 8];

  const worklog = async (issueId: string, userId: string, date: Date, minutes: number, note?: string) =>
    prisma.workLog.create({ data: { issueId, userId, date, minutes, note, createdAt: date } });

  // ---------------- 3 sprints completados
  const committedPlan = [21, 26, 29];
  for (let s = 0; s < 3; s++) {
    const start = sprintStarts[s];
    const end = new Date(start.getTime() + 14 * DAY);
    const sprint = await prisma.sprint.create({
      data: {
        projectId: project.id,
        name: `TM Sprint ${s + 1}`,
        goal: ['Autenticación lista para pruebas', 'Tablero y backlog funcionales', 'Primer build de la app móvil'][s],
        startDate: start,
        endDate: end,
        status: 'COMPLETED',
        completedAt: end,
        createdAt: new Date(start.getTime() - 2 * DAY),
      },
    });
    let committed = 0;
    let n = 0;
    while (committed < committedPlan[s]) {
      const item = nextItem();
      const p = pick(pts);
      committed += p;
      const dev = devs[n % 3];
      const reviewer = devs[(n + 1) % 3];
      // ~85% se completa dentro del sprint
      const completes = rnd() < 0.85 || n < 3;
      const d1 = 1 + Math.floor(rnd() * 5);
      const d2 = d1 + 1 + Math.floor(rnd() * 4);
      const d3 = Math.min(13, d2 + 1 + Math.floor(rnd() * 3));
      const steps = completes
        ? [
            { status: 'DOING' as IssueStatus, at: at(start, d1, 10), actorId: dev.id },
            { status: 'CODE_REVIEW' as IssueStatus, at: at(start, d2, 16), actorId: dev.id },
            { status: 'DONE' as IssueStatus, at: at(start, d3, 12), actorId: reviewer.id },
          ]
        : [{ status: 'DOING' as IssueStatus, at: at(start, d1, 10), actorId: dev.id }];
      const issue = await createIssue({
        title: item.title,
        type: item.type,
        priority: item.type === 'BUG' ? pick(['HIGH', 'CRITICAL', 'MEDIUM'] as Priority[]) : pick(['HIGH', 'MEDIUM', 'MEDIUM', 'LOW'] as Priority[]),
        points: p,
        estimate: p * 2,
        assigneeId: dev.id,
        reviewerId: completes ? reviewer.id : null,
        parentId: epics[item.epic].id,
        sprintId: completes ? sprint.id : null,
        labels: item.labels,
        createdAt: new Date(start.getTime() - DAY),
        steps,
      });
      if (!completes) {
        // Quedó pendiente: al cerrar el sprint se movió al backlog
        await prisma.activityLog.create({
          data: { projectId: project.id, issueId: issue.id, actorId: ana.id, action: 'issue.updated', field: 'sprint', oldValue: sprint.name, newValue: null, createdAt: end },
        });
      }
      const spent = p * 2 * 60 * (0.7 + rnd() * 0.6);
      await worklog(issue.id, dev.id, at(start, d1, 18), Math.round(spent * 0.6), 'Implementación');
      await worklog(issue.id, dev.id, at(start, Math.min(13, d1 + 1), 18), Math.round(spent * 0.4), 'Ajustes y pruebas');
      n++;
    }
    await prisma.sprint.update({ where: { id: sprint.id }, data: { committedPoints: committed } });
    await prisma.activityLog.createMany({
      data: [
        { projectId: project.id, actorId: ana.id, action: 'sprint.started', newValue: sprint.name, createdAt: start },
        { projectId: project.id, actorId: ana.id, action: 'sprint.completed', newValue: sprint.name, createdAt: end },
      ],
    });
  }

  // ---------------- Sprint activo (día 6 de 14)
  const active = await prisma.sprint.create({
    data: {
      projectId: project.id,
      name: 'TM Sprint 4',
      goal: 'Notificaciones push y automatizaciones listas para la demo',
      startDate: activeStart,
      endDate: new Date(activeStart.getTime() + 14 * DAY),
      status: 'ACTIVE',
      createdAt: new Date(activeStart.getTime() - 2 * DAY),
    },
  });
  await prisma.activityLog.create({
    data: { projectId: project.id, actorId: ana.id, action: 'sprint.started', newValue: active.name, createdAt: activeStart },
  });

  type Plan = { title: string; type: IssueType; epic: number; labels: string[]; points: number; dev: number; reviewer?: number; prio?: Priority; flow: IssueStatus[]; due?: number };
  const activePlan: Plan[] = [
    { title: 'Integrar Firebase Cloud Messaging en Flutter', type: 'STORY', epic: 3, labels: ['mobile'], points: 8, dev: 0, reviewer: 1, flow: ['DOING', 'CODE_REVIEW', 'DONE'] },
    { title: 'Canal Android de alta prioridad para bugs críticos', type: 'TASK', epic: 3, labels: ['mobile'], points: 3, dev: 0, reviewer: 2, flow: ['DOING', 'CODE_REVIEW', 'DONE'] },
    { title: 'Constructor visual de reglas de automatización', type: 'STORY', epic: 3, labels: ['frontend'], points: 8, dev: 1, reviewer: 0, flow: ['DOING', 'CODE_REVIEW'], prio: 'HIGH' },
    { title: 'Botón "Ejecutar ahora" para reglas programadas', type: 'TASK', epic: 3, labels: ['frontend', 'backend'], points: 2, dev: 1, flow: ['DOING'], due: 1 },
    { title: 'Deep link desde la notificación al detalle', type: 'STORY', epic: 2, labels: ['mobile'], points: 5, dev: 2, flow: ['DOING'], due: 3 },
    { title: 'Resumen de horas de la semana en la app', type: 'STORY', epic: 2, labels: ['mobile', 'ux'], points: 3, dev: 2, flow: [] , due: 6 },
    { title: 'Diagrama de flujo acumulado', type: 'STORY', epic: 1, labels: ['frontend'], points: 5, dev: 1, flow: [], due: 7 },
    { title: 'El contador de notificaciones no se reinicia', type: 'BUG', epic: 3, labels: ['frontend'], points: 2, dev: 0, prio: 'HIGH', flow: [], due: 2 },
    { title: 'Token FCM no se elimina al cerrar sesión', type: 'BUG', epic: 3, labels: ['mobile', 'backend'], points: 3, dev: 2, reviewer: 0, prio: 'CRITICAL', flow: ['DOING', 'CODE_REVIEW'] },
    { title: 'Registro de auditoría de reglas', type: 'TASK', epic: 3, labels: ['frontend'], points: 3, dev: 0, reviewer: 1, flow: ['DOING', 'CODE_REVIEW', 'DONE'] },
  ];
  let committedActive = 0;
  const activeIssues: { id: string; dev: string }[] = [];
  for (const [i, p] of activePlan.entries()) {
    committedActive += p.points;
    const dev = devs[p.dev];
    const reviewer = p.reviewer !== undefined ? devs[p.reviewer] : null;
    const base = i % 3;
    const steps = p.flow.map((status, k) => ({
      status,
      at: at(activeStart, Math.min(5, base + k * 1 + (status === 'DONE' ? 1 : 0)), 11 + k),
      actorId: status === 'DONE' && reviewer ? reviewer.id : dev.id,
    }));
    const issue = await createIssue({
      title: p.title,
      type: p.type,
      priority: p.prio ?? 'MEDIUM',
      points: p.points,
      estimate: p.points * 2,
      assigneeId: dev.id,
      reviewerId: reviewer?.id ?? null,
      parentId: epics[p.epic].id,
      sprintId: active.id,
      labels: p.labels,
      createdAt: new Date(activeStart.getTime() - DAY),
      dueDate: p.due !== undefined ? at(now, p.due, 18) : null,
      steps,
    });
    activeIssues.push({ id: issue.id, dev: dev.id });
    if (p.flow.length) {
      await worklog(issue.id, dev.id, at(activeStart, base, 18), 60 + Math.round(rnd() * 180), 'Avance');
      await worklog(issue.id, dev.id, at(now, -1, 17), 30 + Math.round(rnd() * 120), 'Avance');
    }
  }
  await prisma.sprint.update({ where: { id: active.id }, data: { committedPoints: committedActive } });

  // Subtareas de la primera historia activa (para la regla "cerrar padre")
  const story = await prisma.issue.findFirstOrThrow({ where: { sprintId: active.id, title: { startsWith: 'Constructor visual' } } });
  for (const [k, t] of ['Selector de disparador', 'Editor de condiciones', 'Editor de acciones'].entries()) {
    await createIssue({
      title: t,
      type: 'SUBTASK',
      parentId: story.id,
      sprintId: active.id,
      assigneeId: luis.id,
      createdAt: at(activeStart, 0, 12),
      steps: k < 2 ? [{ status: 'DOING', at: at(activeStart, k + 1, 10), actorId: luis.id }, { status: 'DONE', at: at(activeStart, k + 2, 15), actorId: luis.id }] : [],
    });
  }

  // Dependencia de ejemplo
  await prisma.issueLink.create({ data: { sourceIssueId: activeIssues[0].id, targetIssueId: activeIssues[4].id, type: 'BLOCKS' } });

  // ---------------- Sprint planificado + backlog
  const planned = await prisma.sprint.create({
    data: { projectId: project.id, name: 'TM Sprint 5', goal: 'Pulido de UI y entrega final', status: 'PLANNED' },
  });
  const backlog: [string, IssueType, Priority, number | null, string[], string | null][] = [
    ['Modo sin conexión en la app', 'STORY', 'MEDIUM', 5, ['mobile'], planned.id],
    ['Exportar informes a CSV', 'TASK', 'LOW', 2, ['frontend'], planned.id],
    ['Cronograma con dependencias', 'STORY', 'MEDIUM', 8, ['frontend'], planned.id],
    ['Límites WIP configurables', 'TASK', 'LOW', 3, ['frontend'], null],
    ['Búsqueda global con Ctrl+K', 'STORY', 'MEDIUM', 3, ['frontend', 'ux'], null],
    ['Preferencias de notificación por tipo', 'STORY', 'LOWEST', 3, ['mobile'], null],
    ['Tiempo de respuesta lento en /reports', 'BUG', 'HIGH', 3, ['backend'], null],
    ['Plantillas de proyecto adicionales', 'TASK', 'LOW', null, ['backend'], null],
  ];
  for (const [title, type, priority, points, labels, sprintId] of backlog) {
    await createIssue({ title, type, priority, points, estimate: points ? points * 2 : null, labels, sprintId, createdAt: at(now, -3), parentId: epics[1].id });
  }

  // ---------------- Comentarios
  const reviewIssue = await prisma.issue.findFirstOrThrow({ where: { sprintId: active.id, status: 'CODE_REVIEW', type: 'STORY' } });
  await prisma.comment.createMany({
    data: [
      { issueId: reviewIssue.id, authorId: luis.id, body: 'Listo para revisión. Falta validar el caso de reglas sin condiciones.', createdAt: at(now, -1, 16) },
      { issueId: reviewIssue.id, authorId: ana.id, body: 'Gracias. Revisen que el registro de auditoría muestre el resultado.', createdAt: at(now, -1, 18) },
    ],
  });

  // ---------------- Reglas de automatización (activas)
  for (const t of RULE_TEMPLATES) {
    await prisma.automationRule.create({
      data: {
        projectId: project.id,
        name: t.name,
        description: t.description,
        enabled: t.key !== 'unassigned-critical',
        trigger: t.trigger,
        triggerConfig: t.triggerConfig as Prisma.InputJsonValue,
        conditions: t.conditions as unknown as Prisma.InputJsonValue,
        actions: t.actions as unknown as Prisma.InputJsonValue,
        templateKey: t.key,
        createdById: ana.id,
        createdAt: at(now, -30),
      },
    });
  }
  const rules = await prisma.automationRule.findMany({ where: { projectId: project.id } });
  const byKey = (k: string) => rules.find((r) => r.templateKey === k)!;
  const doneIssues = await prisma.issue.findMany({ where: { projectId: project.id, status: 'CODE_REVIEW' }, take: 3 });
  for (const [i, iss] of doneIssues.entries()) {
    await prisma.automationLog.create({
      data: { ruleId: byKey('auto-reviewer').id, issueId: iss.id, status: 'SUCCESS', message: 'Revisor asignado por rotación', executedAt: at(now, -i - 1, 15) },
    });
  }

  // ---------------- Proyecto Kanban de soporte
  const kanban = await prisma.project.create({
    data: {
      name: 'Soporte Plataforma',
      key: 'SOP',
      description: 'Incidencias reportadas por usuarios en producción.',
      methodology: 'KANBAN',
      icon: 'life-buoy',
      leadId: ana.id,
      wipLimits: { DOING: 3, CODE_REVIEW: 2 },
      members: { create: [{ userId: ana.id, role: 'ADMIN' }, { userId: sofia.id, role: 'DEVELOPER' }, { userId: diego.id, role: 'DEVELOPER' }] },
    },
  });
  const sop: [string, IssueType, Priority, IssueStatus, string | null][] = [
    ['No llegan correos de invitación a Outlook', 'BUG', 'HIGH', 'DOING', sofia.id],
    ['Agregar exportación a PDF', 'TASK', 'LOW', 'TO_DO', null],
    ['Ajustar textos de la pantalla de login', 'TASK', 'LOWEST', 'DONE', diego.id],
    ['Error al subir adjuntos de más de 5 MB', 'BUG', 'MEDIUM', 'CODE_REVIEW', diego.id],
  ];
  for (const [i, [title, type, priority, status, assigneeId]] of sop.entries()) {
    const n = i + 1;
    const iss = await prisma.issue.create({
      data: {
        projectId: kanban.id,
        number: n,
        key: `SOP-${n}`,
        title,
        type,
        priority,
        status,
        assigneeId,
        reviewerId: status === 'CODE_REVIEW' ? sofia.id : null,
        reporterId: ana.id,
        backlogRank: n * 1024,
        resolvedAt: status === 'DONE' ? at(now, -2) : null,
        createdAt: at(now, -10 + i),
      },
    });
    await prisma.activityLog.create({ data: { projectId: kanban.id, issueId: iss.id, actorId: ana.id, action: 'issue.created', field: 'status', newValue: status, createdAt: at(now, -10 + i) } });
  }
  await prisma.project.update({ where: { id: kanban.id }, data: { issueCounter: sop.length } });
  await prisma.project.update({ where: { id: project.id }, data: { issueCounter: counter } });

  // ---------------- Notificaciones de ejemplo
  await prisma.notification.createMany({
    data: [
      { userId: luis.id, type: 'REVIEW_REQUESTED', title: 'Code review requerido: TM-' + (counter - 5), body: 'Sofía Castro solicita tu revisión', createdAt: at(now, -1, 12) },
      { userId: ana.id, type: 'SPRINT', title: 'Inició TM Sprint 4', body: active.goal ?? '', createdAt: activeStart, readAt: activeStart },
    ],
  });

  console.log('\nSeed completado ✔');
  console.log(`Usuarios (contraseña "${PASSWORD}"):`);
  for (const u of [ana, ...devs]) console.log(`  · ${u.name.padEnd(14)} ${u.email}`);
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
