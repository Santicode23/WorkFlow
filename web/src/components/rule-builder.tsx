'use client';

import { Plus, X } from 'lucide-react';
import { useState } from 'react';
import { toast } from 'sonner';
import { errorMessage, patch, post } from '@/lib/api';
import { PRIORITY_LABEL, PRIORITY_ORDER, STATUS_LABEL, STATUS_ORDER, TRIGGER_LABEL, TYPE_LABEL } from '@/lib/labels';
import type { Action, AutomationRule, Condition, IssueType, Member, Trigger } from '@/lib/types';
import { Button, Dialog, Field, Input, Select, Switch, Textarea } from './ui';

/*
 * Constructor visual de reglas: CUANDO (disparador) → SI (condiciones) →
 * ENTONCES (acciones). Genera el JSON que interpreta el motor del backend.
 */

const CONDITION_DEFS: Record<string, { label: string; ops: [string, string][]; value?: 'type' | 'priority' | 'status' | 'number' | 'text' }> = {
  type: { label: 'Tipo', ops: [['eq', 'es'], ['neq', 'no es']], value: 'type' },
  priority: { label: 'Prioridad', ops: [['eq', 'es'], ['neq', 'no es']], value: 'priority' },
  status: { label: 'Estado', ops: [['eq', 'es'], ['neq', 'no es']], value: 'status' },
  assignee: { label: 'Responsable', ops: [['empty', 'está vacío'], ['not_empty', 'está asignado']] },
  reviewer: { label: 'Revisor', ops: [['empty', 'está vacío'], ['not_empty', 'está asignado']] },
  sprint: { label: 'Sprint', ops: [['empty', 'está en backlog'], ['not_empty', 'está en un sprint']] },
  labels: { label: 'Etiquetas', ops: [['contains', 'contiene'], ['not_contains', 'no contiene']], value: 'text' },
  timeInStatusHours: { label: 'Horas en el estado actual', ops: [['gt', 'mayor que']], value: 'number' },
  dueInHours: { label: 'Vence en (horas)', ops: [['lte', 'menos de']], value: 'number' },
  storyPoints: { label: 'Story points', ops: [['gt', 'mayor que'], ['lt', 'menor que']], value: 'number' },
};

const ACTION_LABEL: Record<string, string> = {
  SET_STATUS: 'Cambiar estado',
  ASSIGN: 'Asignar responsable',
  ASSIGN_REVIEWER: 'Asignar revisor',
  SET_PRIORITY: 'Cambiar prioridad',
  MOVE_TO_ACTIVE_SPRINT: 'Mover al sprint activo',
  ADD_LABEL: 'Agregar etiqueta',
  ADD_COMMENT: 'Agregar comentario',
  NOTIFY: 'Enviar notificación (push + in-app)',
  TRANSITION_PARENT: 'Cambiar estado del padre',
};

const RECIPIENTS: [string, string][] = [
  ['assignee', 'Responsable'],
  ['reviewer', 'Revisor'],
  ['reporter', 'Reportador'],
  ['scrum_masters', 'Scrum Masters'],
  ['lead', 'Líder del proyecto'],
];

const defaultAction = (type: string): Action => {
  switch (type) {
    case 'SET_STATUS':
    case 'TRANSITION_PARENT':
      return { type, status: 'DONE' };
    case 'ASSIGN':
      return { type, to: 'lead' };
    case 'ASSIGN_REVIEWER':
      return { type, strategy: 'rotate' };
    case 'SET_PRIORITY':
      return { type, priority: 'HIGH' };
    case 'ADD_LABEL':
      return { type, label: 'automatico' };
    case 'ADD_COMMENT':
      return { type, body: 'Comentario automático en {{issue.key}}' };
    case 'NOTIFY':
      return { type, recipients: ['assignee'], title: 'Aviso sobre {{issue.key}}', body: '{{issue.title}}', critical: false };
    default:
      return { type };
  }
};

export function RuleBuilder({
  projectId,
  rule,
  members,
  onClose,
  onSaved,
}: {
  projectId: string;
  rule: AutomationRule | null;
  members: Member[];
  onClose: () => void;
  onSaved: () => void;
}) {
  const [name, setName] = useState(rule?.name ?? '');
  const [description, setDescription] = useState(rule?.description ?? '');
  const [enabled, setEnabled] = useState(rule?.enabled ?? true);
  const [trigger, setTrigger] = useState<Trigger>(rule?.trigger ?? 'ISSUE_STATUS_CHANGED');
  const [config, setConfig] = useState<AutomationRule['triggerConfig']>(rule?.triggerConfig ?? { to: 'CODE_REVIEW' });
  const [conditions, setConditions] = useState<Condition[]>(rule?.conditions ?? []);
  const [actions, setActions] = useState<Action[]>(rule?.actions ?? [defaultAction('NOTIFY')]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const save = async () => {
    if (name.trim().length < 3) return setError('Ponle un nombre a la regla (mínimo 3 caracteres)');
    if (actions.length === 0) return setError('Agrega al menos una acción');
    setBusy(true);
    setError(null);
    const body = { name, description: description || undefined, enabled, trigger, triggerConfig: config, conditions, actions };
    try {
      if (rule) await patch(`/automation-rules/${rule.id}`, body);
      else await post(`/projects/${projectId}/automation-rules`, body);
      toast.success(rule ? 'Regla actualizada' : 'Regla creada');
      onSaved();
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  const updCond = (i: number, c: Partial<Condition>) => setConditions((l) => l.map((x, j) => (j === i ? { ...x, ...c } : x)));
  const updAct = (i: number, a: Partial<Action>) => setActions((l) => l.map((x, j) => (j === i ? ({ ...x, ...a } as Action) : x)));

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()} title={rule ? 'Editar regla' : 'Nueva regla de automatización'} wide>
      <div className="flex flex-col gap-6">
        {error && (
          <p role="alert" className="rounded-card border border-ink px-4 py-3 text-body-sm font-bold">
            {error}
          </p>
        )}
        <div className="grid gap-4 sm:grid-cols-[1fr_auto]">
          <Field label="Nombre" htmlFor="rname">
            <Input id="rname" value={name} onChange={(e) => setName(e.target.value)} placeholder="Ej. Avisar bugs críticos al Scrum Master" />
          </Field>
          <div className="flex items-end gap-2 pb-2">
            <Switch checked={enabled} onChange={setEnabled} label="Regla activa" />
            <span className="text-caption font-bold uppercase">{enabled ? 'Activa' : 'Inactiva'}</span>
          </div>
        </div>
        <Field label="Descripción" htmlFor="rdesc">
          <Textarea id="rdesc" rows={2} value={description} onChange={(e) => setDescription(e.target.value)} />
        </Field>

        {/* CUANDO */}
        <Step n={1} title="Cuando">
          <div className="grid gap-3 sm:grid-cols-2">
            <Select
              aria-label="Disparador"
              value={trigger}
              onChange={(e) => {
                const t = e.target.value as Trigger;
                setTrigger(t);
                setConfig(t === 'SCHEDULED' ? { everyMinutes: 60, dedupeHours: 24 } : t === 'ISSUE_STATUS_CHANGED' ? { to: 'CODE_REVIEW' } : t === 'FIELD_CHANGED' ? { fields: ['priority'] } : {});
              }}
            >
              {(Object.keys(TRIGGER_LABEL) as Trigger[]).map((t) => (
                <option key={t} value={t}>
                  {TRIGGER_LABEL[t]}
                </option>
              ))}
            </Select>
            {trigger === 'ISSUE_STATUS_CHANGED' && (
              <div className="flex items-center gap-2">
                <Select aria-label="Desde" value={config.from ?? ''} onChange={(e) => setConfig({ ...config, from: (e.target.value || undefined) as never })}>
                  <option value="">Desde cualquiera</option>
                  {STATUS_ORDER.map((s) => (
                    <option key={s} value={s}>
                      {STATUS_LABEL[s]}
                    </option>
                  ))}
                </Select>
                <span aria-hidden>→</span>
                <Select aria-label="Hacia" value={config.to ?? ''} onChange={(e) => setConfig({ ...config, to: (e.target.value || undefined) as never })}>
                  <option value="">A cualquiera</option>
                  {STATUS_ORDER.map((s) => (
                    <option key={s} value={s}>
                      {STATUS_LABEL[s]}
                    </option>
                  ))}
                </Select>
              </div>
            )}
            {trigger === 'SCHEDULED' && (
              <div className="flex items-center gap-2">
                <span className="text-body-sm">Cada</span>
                <Input type="number" min={1} aria-label="Minutos" value={config.everyMinutes ?? 60} onChange={(e) => setConfig({ ...config, everyMinutes: Number(e.target.value) })} className="w-24" />
                <span className="text-body-sm">min · no repetir en</span>
                <Input type="number" min={1} aria-label="Horas sin repetir" value={config.dedupeHours ?? 24} onChange={(e) => setConfig({ ...config, dedupeHours: Number(e.target.value) })} className="w-20" />
                <span className="text-body-sm">h</span>
              </div>
            )}
            {trigger === 'FIELD_CHANGED' && (
              <Select aria-label="Campo" value={config.fields?.[0] ?? 'priority'} onChange={(e) => setConfig({ fields: [e.target.value] })}>
                <option value="priority">Prioridad</option>
                <option value="type">Tipo</option>
                <option value="sprintId">Sprint</option>
                <option value="dueDate">Vencimiento</option>
                <option value="labels">Etiquetas</option>
                <option value="storyPoints">Story points</option>
              </Select>
            )}
          </div>
        </Step>

        {/* SI */}
        <Step n={2} title="Si (todas se cumplen)">
          <ul className="flex flex-col gap-2">
            {conditions.map((c, i) => {
              const def = CONDITION_DEFS[c.field];
              return (
                <li key={i} className="flex flex-wrap items-center gap-2">
                  <Select aria-label="Campo" value={c.field} onChange={(e) => updCond(i, { field: e.target.value, op: CONDITION_DEFS[e.target.value].ops[0][0], value: undefined })} className="w-52">
                    {Object.entries(CONDITION_DEFS).map(([k, d]) => (
                      <option key={k} value={k}>
                        {d.label}
                      </option>
                    ))}
                  </Select>
                  <Select aria-label="Operador" value={c.op} onChange={(e) => updCond(i, { op: e.target.value })} className="w-40">
                    {def.ops.map(([v, l]) => (
                      <option key={v} value={v}>
                        {l}
                      </option>
                    ))}
                  </Select>
                  {def.value === 'type' && (
                    <Select aria-label="Valor" value={String(c.value ?? 'BUG')} onChange={(e) => updCond(i, { value: e.target.value })} className="w-40">
                      {(Object.keys(TYPE_LABEL) as IssueType[]).map((t) => (
                        <option key={t} value={t}>
                          {TYPE_LABEL[t]}
                        </option>
                      ))}
                    </Select>
                  )}
                  {def.value === 'priority' && (
                    <Select aria-label="Valor" value={String(c.value ?? 'CRITICAL')} onChange={(e) => updCond(i, { value: e.target.value })} className="w-40">
                      {PRIORITY_ORDER.map((p) => (
                        <option key={p} value={p}>
                          {PRIORITY_LABEL[p]}
                        </option>
                      ))}
                    </Select>
                  )}
                  {def.value === 'status' && (
                    <Select aria-label="Valor" value={String(c.value ?? 'DONE')} onChange={(e) => updCond(i, { value: e.target.value })} className="w-40">
                      {STATUS_ORDER.map((s) => (
                        <option key={s} value={s}>
                          {STATUS_LABEL[s]}
                        </option>
                      ))}
                    </Select>
                  )}
                  {def.value === 'number' && <Input type="number" aria-label="Valor" value={String(c.value ?? 24)} onChange={(e) => updCond(i, { value: Number(e.target.value) })} className="w-24" />}
                  {def.value === 'text' && <Input aria-label="Valor" value={String(c.value ?? '')} onChange={(e) => updCond(i, { value: e.target.value })} className="w-40" />}
                  <Button variant="ghost" size="icon" aria-label="Quitar condición" onClick={() => setConditions((l) => l.filter((_, j) => j !== i))}>
                    <X className="h-4 w-4" />
                  </Button>
                </li>
              );
            })}
          </ul>
          <Button
            variant="outline"
            size="sm"
            className="mt-2"
            onClick={() => setConditions((l) => [...l, { field: 'type', op: 'eq', value: 'BUG' }])}
          >
            <Plus className="h-3.5 w-3.5" /> Agregar condición
          </Button>
          {conditions.length === 0 && <p className="mt-2 text-caption text-slate">Sin condiciones: la regla aplica siempre que ocurra el disparador.</p>}
        </Step>

        {/* ENTONCES */}
        <Step n={3} title="Entonces">
          <ul className="flex flex-col gap-3">
            {actions.map((a, i) => (
              <li key={i} className="flex flex-col gap-2 rounded-card border border-concrete p-3">
                <div className="flex items-center gap-2">
                  <Select aria-label="Acción" value={a.type} onChange={(e) => setActions((l) => l.map((x, j) => (j === i ? defaultAction(e.target.value) : x)))} className="flex-1">
                    {Object.entries(ACTION_LABEL).map(([k, l]) => (
                      <option key={k} value={k}>
                        {l}
                      </option>
                    ))}
                  </Select>
                  <Button variant="ghost" size="icon" aria-label="Quitar acción" onClick={() => setActions((l) => l.filter((_, j) => j !== i))}>
                    <X className="h-4 w-4" />
                  </Button>
                </div>
                <ActionEditor action={a} members={members} onChange={(p) => updAct(i, p)} />
              </li>
            ))}
          </ul>
          <Button variant="outline" size="sm" className="mt-2" onClick={() => setActions((l) => [...l, defaultAction('SET_STATUS')])}>
            <Plus className="h-3.5 w-3.5" /> Agregar acción
          </Button>
          <p className="mt-2 text-caption text-slate">
            En los textos puedes usar <code>{'{{issue.key}}'}</code>, <code>{'{{issue.title}}'}</code> y <code>{'{{issue.priority}}'}</code>.
          </p>
        </Step>

        <div className="flex justify-end gap-2">
          <Button variant="outline" onClick={onClose}>
            Cancelar
          </Button>
          <Button onClick={save} loading={busy}>
            Guardar regla
          </Button>
        </div>
      </div>
    </Dialog>
  );
}

function Step({ n, title, children }: { n: number; title: string; children: React.ReactNode }) {
  return (
    <section className="flex gap-4">
      <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-ink text-body-sm font-bold text-paper">{n}</span>
      <div className="min-w-0 flex-1">
        <h3 className="mb-3 text-caption font-bold uppercase">{title}</h3>
        {children}
      </div>
    </section>
  );
}

function ActionEditor({ action: a, members, onChange }: { action: Action; members: Member[]; onChange: (p: Partial<Action>) => void }) {
  const users = members.filter((m) => m.role !== 'VIEWER');
  switch (a.type) {
    case 'SET_STATUS':
    case 'TRANSITION_PARENT':
      return (
        <Select aria-label="Nuevo estado" value={String(a.status)} onChange={(e) => onChange({ status: e.target.value })}>
          {STATUS_ORDER.map((s) => (
            <option key={s} value={s}>
              {STATUS_LABEL[s]}
            </option>
          ))}
        </Select>
      );
    case 'SET_PRIORITY':
      return (
        <Select aria-label="Nueva prioridad" value={String(a.priority)} onChange={(e) => onChange({ priority: e.target.value })}>
          {PRIORITY_ORDER.map((p) => (
            <option key={p} value={p}>
              {PRIORITY_LABEL[p]}
            </option>
          ))}
        </Select>
      );
    case 'ASSIGN':
      return (
        <div className="flex gap-2">
          <Select aria-label="Asignar a" value={String(a.to)} onChange={(e) => onChange({ to: e.target.value })}>
            <option value="lead">Líder del proyecto</option>
            <option value="reporter">Quien la reportó</option>
            <option value="user">Usuario específico</option>
            <option value="unassign">Quitar responsable</option>
          </Select>
          {a.to === 'user' && (
            <Select aria-label="Usuario" value={String(a.userId ?? '')} onChange={(e) => onChange({ userId: e.target.value })}>
              <option value="">Elige…</option>
              {users.map((m) => (
                <option key={m.userId} value={m.userId}>
                  {m.user.name}
                </option>
              ))}
            </Select>
          )}
        </div>
      );
    case 'ASSIGN_REVIEWER':
      return (
        <div className="flex gap-2">
          <Select aria-label="Estrategia" value={String(a.strategy)} onChange={(e) => onChange({ strategy: e.target.value })}>
            <option value="rotate">Rotación (quien tenga menos revisiones)</option>
            <option value="user">Usuario específico</option>
          </Select>
          {a.strategy === 'user' && (
            <Select aria-label="Revisor" value={String(a.userId ?? '')} onChange={(e) => onChange({ userId: e.target.value })}>
              <option value="">Elige…</option>
              {users.map((m) => (
                <option key={m.userId} value={m.userId}>
                  {m.user.name}
                </option>
              ))}
            </Select>
          )}
        </div>
      );
    case 'ADD_LABEL':
      return <Input aria-label="Etiqueta" value={String(a.label ?? '')} onChange={(e) => onChange({ label: e.target.value })} />;
    case 'ADD_COMMENT':
      return <Textarea aria-label="Comentario" rows={2} value={String(a.body ?? '')} onChange={(e) => onChange({ body: e.target.value })} />;
    case 'NOTIFY': {
      const rec = (a.recipients as string[]) ?? [];
      return (
        <div className="flex flex-col gap-2">
          <div className="flex flex-wrap gap-3" role="group" aria-label="Destinatarios">
            {RECIPIENTS.map(([k, l]) => (
              <label key={k} className="flex cursor-pointer items-center gap-1.5 text-body-sm">
                <input
                  type="checkbox"
                  className="h-4 w-4 accent-black"
                  checked={rec.includes(k)}
                  onChange={(e) => onChange({ recipients: e.target.checked ? [...rec, k] : rec.filter((r) => r !== k) })}
                />
                {l}
              </label>
            ))}
          </div>
          <Input aria-label="Título" value={String(a.title ?? '')} onChange={(e) => onChange({ title: e.target.value })} placeholder="Título" />
          <Input aria-label="Mensaje" value={String(a.body ?? '')} onChange={(e) => onChange({ body: e.target.value })} placeholder="Mensaje" />
          <label className="flex cursor-pointer items-center gap-2 text-body-sm">
            <input type="checkbox" className="h-4 w-4 accent-black" checked={!!a.critical} onChange={(e) => onChange({ critical: e.target.checked })} />
            Alta prioridad (sonido y vibración en el móvil)
          </label>
        </div>
      );
    }
    default:
      return null;
  }
}
