'use client';

import { useQuery, useQueryClient } from '@tanstack/react-query';
import { formatDistanceToNow } from 'date-fns';
import { es } from 'date-fns/locale';
import { Clock, Pencil, Play, Plus, Trash2, Workflow, Zap } from 'lucide-react';
import { useParams } from 'next/navigation';
import { useState } from 'react';
import { toast } from 'sonner';
import { useConfirm } from '@/components/confirm';
import { RuleBuilder } from '@/components/rule-builder';
import { Button, EmptyState, ErrorState, SectionHeading, Skeleton, Switch, Tag, cn } from '@/components/ui';
import { del, errorMessage, get, patch, post } from '@/lib/api';
import { useIssuePanel, useProject } from '@/lib/hooks';
import { TRIGGER_LABEL, atLeast } from '@/lib/labels';
import type { AutomationLog, AutomationRule } from '@/lib/types';

interface Template {
  key: string;
  name: string;
  description: string;
  trigger: AutomationRule['trigger'];
}

export default function AutomationPage() {
  const { projectId } = useParams<{ projectId: string }>();
  const qc = useQueryClient();
  const confirm = useConfirm();
  const { data: project } = useProject(projectId);
  const { open } = useIssuePanel();
  const canManage = atLeast(project?.myRole, 'SCRUM_MASTER');
  const rules = useQuery({ queryKey: ['automation-rules', projectId], queryFn: () => get<AutomationRule[]>(`/projects/${projectId}/automation-rules`) });
  const logs = useQuery({ queryKey: ['automation-logs', projectId], queryFn: () => get<AutomationLog[]>(`/projects/${projectId}/automation-logs`) });
  const templates = useQuery({ queryKey: ['automation-templates'], queryFn: () => get<Template[]>('/automation/templates') });
  const [editing, setEditing] = useState<AutomationRule | 'new' | null>(null);
  const [running, setRunning] = useState<string | null>(null);

  const refresh = () => {
    qc.invalidateQueries({ queryKey: ['automation-rules', projectId] });
    qc.invalidateQueries({ queryKey: ['automation-logs', projectId] });
  };

  const toggle = async (r: AutomationRule, enabled: boolean) => {
    qc.setQueryData<AutomationRule[]>(['automation-rules', projectId], (l) => l?.map((x) => (x.id === r.id ? { ...x, enabled } : x)));
    try {
      await patch(`/automation-rules/${r.id}`, { enabled });
      toast.success(`${r.name}: ${enabled ? 'activada' : 'desactivada'}`);
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      refresh();
    }
  };

  const run = async (r: AutomationRule) => {
    setRunning(r.id);
    try {
      const res = await post<{ executed: number }>(`/automation-rules/${r.id}/run`);
      toast.success(res.executed ? `Regla ejecutada en ${res.executed} incidencia(s)` : 'Ninguna incidencia cumple las condiciones ahora');
      qc.invalidateQueries({ queryKey: ['issues', projectId] });
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setRunning(null);
      refresh();
    }
  };

  const remove = async (r: AutomationRule) => {
    if (!(await confirm({ title: '¿Eliminar esta regla?', description: `“${r.name}” dejará de ejecutarse y se borrará su registro de auditoría.`, confirmLabel: 'Eliminar regla' }))) return;
    try {
      await del(`/automation-rules/${r.id}`);
      refresh();
    } catch (e) {
      toast.error(errorMessage(e));
    }
  };

  const install = async (key: string) => {
    try {
      await post(`/projects/${projectId}/automation-rules/templates`, { keys: [key], enabled: true });
      toast.success('Plantilla activada');
      refresh();
    } catch (e) {
      toast.error(errorMessage(e));
    }
  };

  const installed = new Set((rules.data ?? []).map((r) => r.templateKey).filter(Boolean));
  const available = (templates.data ?? []).filter((t) => !installed.has(t.key));

  return (
    <>
      <SectionHeading
        title="Automatización"
        description="Reglas “cuando… si… entonces…” que mueven el trabajo por el equipo: cambios de estado automáticos, asignación de revisores y alertas de tiempo."
        action={
          canManage && (
            <Button onClick={() => setEditing('new')}>
              <Plus className="h-4 w-4" /> Crear regla
            </Button>
          )
        }
      />

      {rules.isError ? (
        <ErrorState message={errorMessage(rules.error)} onRetry={() => rules.refetch()} />
      ) : rules.isLoading ? (
        <div className="flex flex-col gap-3">
          {[0, 1, 2].map((i) => (
            <Skeleton key={i} className="h-24 rounded-card" />
          ))}
        </div>
      ) : rules.data?.length === 0 ? (
        <EmptyState
          icon={<Workflow className="h-10 w-10" />}
          title="Sin reglas todavía"
          description="Activa una plantilla de abajo o crea tu propia regla con el constructor."
        />
      ) : (
        <ul className="flex flex-col gap-3">
          {rules.data?.map((r) => (
            <li key={r.id} className={cn('rounded-card border p-5 transition-colors', r.enabled ? 'border-ink' : 'border-concrete')}>
              <div className="flex flex-wrap items-start gap-4">
                <span className={cn('flex h-10 w-10 shrink-0 items-center justify-center rounded-card', r.enabled ? 'bg-ink text-paper' : 'bg-ash text-stone')}>
                  {r.trigger === 'SCHEDULED' ? <Clock className="h-5 w-5" /> : <Zap className="h-5 w-5" />}
                </span>
                <div className="min-w-0 flex-1">
                  <p className={cn('text-body font-bold', !r.enabled && 'text-slate')}>{r.name}</p>
                  {r.description && <p className="mt-0.5 text-body-sm text-charcoal">{r.description}</p>}
                  <div className="mt-3 flex flex-wrap items-center gap-2">
                    <Tag active={r.enabled}>Cuando: {TRIGGER_LABEL[r.trigger]}</Tag>
                    {r.trigger === 'SCHEDULED' && <Tag>Cada {r.triggerConfig.everyMinutes ?? 60} min</Tag>}
                    <Tag>{r.conditions.length} condiciones</Tag>
                    <Tag>{r.actions.length} acciones</Tag>
                    <span className="text-caption text-slate">
                      {r.successCount ?? 0} ejecuciones
                      {r.lastRunAt && ` · última ${formatDistanceToNow(new Date(r.lastRunAt), { addSuffix: true, locale: es })}`}
                    </span>
                  </div>
                </div>
                {canManage && (
                  <div className="flex items-center gap-1">
                    <Button size="sm" variant="outline" loading={running === r.id} onClick={() => run(r)} title="Aplica la regla ahora a las incidencias que cumplen sus condiciones">
                      <Play className="h-3.5 w-3.5" /> Ejecutar ahora
                    </Button>
                    <Button variant="ghost" size="icon" aria-label={`Editar ${r.name}`} onClick={() => setEditing(r)}>
                      <Pencil className="h-4 w-4" />
                    </Button>
                    <Button variant="ghost" size="icon" aria-label={`Eliminar ${r.name}`} onClick={() => remove(r)}>
                      <Trash2 className="h-4 w-4" />
                    </Button>
                    <Switch checked={r.enabled} onChange={(v) => toggle(r, v)} label={`Activar ${r.name}`} />
                  </div>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}

      {canManage && available.length > 0 && (
        <section className="mt-10">
          <h2 className="mb-1 text-subheading font-bold">Plantillas</h2>
          <p className="mb-4 text-body-sm text-slate">Reglas listas para usar. Actívalas con un clic y ajústalas después.</p>
          <ul className="grid gap-3 md:grid-cols-2">
            {available.map((t) => (
              <li key={t.key} className="flex flex-col gap-3 rounded-card border border-dashed border-stone p-5">
                <p className="text-body-sm font-bold">{t.name}</p>
                <p className="text-caption text-slate">{t.description}</p>
                <Button size="sm" variant="outline" className="self-start" onClick={() => install(t.key)}>
                  Usar plantilla
                </Button>
              </li>
            ))}
          </ul>
        </section>
      )}

      {/* Registro de auditoría */}
      <section className="mt-10">
        <h2 className="mb-1 text-subheading font-bold">Registro de auditoría</h2>
        <p className="mb-4 text-body-sm text-slate">Cada ejecución de una regla queda registrada con su resultado. Se actualiza en tiempo real.</p>
        {logs.isLoading ? (
          <Skeleton className="h-48 rounded-card" />
        ) : logs.data?.length === 0 ? (
          <EmptyState title="Sin ejecuciones" description="Cuando una regla se dispare, aparecerá aquí." />
        ) : (
          <div className="overflow-x-auto rounded-card border border-concrete">
            <table className="w-full min-w-[720px] text-body-sm">
              <thead className="border-b border-ink bg-[#fafafa] text-left text-[11px] font-bold uppercase">
                <tr>
                  <th className="px-4 py-2.5">Cuándo</th>
                  <th className="px-4 py-2.5">Regla</th>
                  <th className="px-4 py-2.5">Incidencia</th>
                  <th className="px-4 py-2.5">Resultado</th>
                  <th className="px-4 py-2.5">Detalle</th>
                </tr>
              </thead>
              <tbody>
                {logs.data?.map((l) => (
                  <tr key={l.id} className="border-b border-ash last:border-0">
                    <td className="whitespace-nowrap px-4 py-2.5 text-caption text-slate">{formatDistanceToNow(new Date(l.executedAt), { addSuffix: true, locale: es })}</td>
                    <td className="px-4 py-2.5 font-bold">{l.rule.name}</td>
                    <td className="px-4 py-2.5">
                      {l.issue ? (
                        <button onClick={() => open(l.issue!.id)} className="cursor-pointer font-bold underline-offset-2 hover:underline">
                          {l.issue.key}
                        </button>
                      ) : (
                        '—'
                      )}
                    </td>
                    <td className="px-4 py-2.5">
                      <Tag active={l.status === 'SUCCESS'} className={l.status === 'FAILED' ? 'border-ink border-2' : ''}>
                        {l.status === 'SUCCESS' ? 'Éxito' : l.status === 'SKIPPED' ? 'Omitida' : 'Error'}
                      </Tag>
                    </td>
                    <td className="px-4 py-2.5 text-caption text-charcoal">{l.message}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {editing && (
        <RuleBuilder
          projectId={projectId}
          rule={editing === 'new' ? null : editing}
          members={project?.members ?? []}
          onClose={() => setEditing(null)}
          onSaved={() => {
            setEditing(null);
            refresh();
          }}
        />
      )}
    </>
  );
}
