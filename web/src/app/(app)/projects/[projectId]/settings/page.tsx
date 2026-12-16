'use client';

import { useQuery, useQueryClient } from '@tanstack/react-query';
import { formatDistanceToNow } from 'date-fns';
import { es } from 'date-fns/locale';
import { Copy, Mail, RotateCw, Trash2, UserPlus, X } from 'lucide-react';
import { useParams, useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { useConfirm } from '@/components/confirm';
import { Avatar, Button, Field, Input, Select, SectionHeading, Skeleton, Tag, Textarea } from '@/components/ui';
import { del, errorMessage, get, patch, post } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { useProject } from '@/lib/hooks';
import { ROLE_LABEL, STATUS_LABEL, atLeast } from '@/lib/labels';
import type { Invitation, IssueStatus, Role } from '@/lib/types';

export default function SettingsPage() {
  const { projectId } = useParams<{ projectId: string }>();
  const { data: project, isLoading } = useProject(projectId);
  const canManage = atLeast(project?.myRole, 'SCRUM_MASTER');
  const isAdmin = project?.myRole === 'ADMIN';

  if (isLoading || !project) return <Skeleton className="h-96 rounded-card" />;

  return (
    <>
      <SectionHeading title="Ajustes del proyecto" description="Datos generales, colaboradores, roles e invitaciones." />
      <div className="flex max-w-4xl flex-col gap-8">
        <Members projectId={projectId} isAdmin={isAdmin} canManage={canManage} />
        {canManage && <Invitations projectId={projectId} isAdmin={isAdmin} />}
        {canManage && <General projectId={projectId} />}
        {canManage && <Labels projectId={projectId} />}
        {canManage && project.methodology === 'KANBAN' && <Wip projectId={projectId} />}
        {isAdmin && <Danger projectId={projectId} name={project.name} />}
      </div>
    </>
  );
}

function Card({ title, description, children }: { title: string; description?: string; children: React.ReactNode }) {
  return (
    <section className="rounded-card border border-concrete p-6">
      <h2 className="text-subheading font-bold">{title}</h2>
      {description && <p className="mb-5 mt-1 text-body-sm text-slate">{description}</p>}
      {!description && <div className="mb-5" />}
      {children}
    </section>
  );
}

function Members({ projectId, isAdmin, canManage }: { projectId: string; isAdmin: boolean; canManage: boolean }) {
  const { data: project } = useProject(projectId);
  const { user } = useAuth();
  const qc = useQueryClient();
  const router = useRouter();
  const confirm = useConfirm();
  const refresh = () => qc.invalidateQueries({ queryKey: ['project', projectId] });
  const changeRole = async (userId: string, role: Role) => {
    try {
      await patch(`/projects/${projectId}/members/${userId}`, { role });
      toast.success('Rol actualizado');
      refresh();
    } catch (e) {
      toast.error(errorMessage(e));
    }
  };
  const remove = async (userId: string, name: string) => {
    const self = userId === user?.id;
    const ok = await confirm({
      title: self ? '¿Salir del proyecto?' : `¿Quitar a ${name} del proyecto?`,
      description: self ? 'Dejarás de verlo y tus incidencias abiertas quedarán sin asignar.' : 'Sus incidencias abiertas quedarán sin asignar.',
      confirmLabel: self ? 'Salir' : 'Quitar',
    });
    if (!ok) return;
    try {
      await del(`/projects/${projectId}/members/${userId}`);
      if (self) router.replace('/projects');
      else refresh();
    } catch (e) {
      toast.error(errorMessage(e));
    }
  };
  return (
    <Card title="Colaboradores" description={canManage ? 'Asigna roles: el Scrum Master gestiona sprints y reglas; los desarrolladores trabajan sus tickets.' : undefined}>
      <ul className="divide-y divide-ash">
        {project?.members?.map((m) => (
          <li key={m.userId} className="flex flex-wrap items-center gap-3 py-3">
            <Avatar user={m.user} size={36} />
            <div className="min-w-0 flex-1">
              <p className="text-body-sm font-bold">
                {m.user.name} {m.userId === user?.id && <span className="font-normal text-slate">(tú)</span>}
                {project.leadId === m.userId && <Tag className="ml-2 h-5">Líder</Tag>}
              </p>
              <p className="text-caption text-slate">{m.user.email}</p>
            </div>
            {isAdmin ? (
              <Select aria-label={`Rol de ${m.user.name}`} value={m.role} onChange={(e) => changeRole(m.userId, e.target.value as Role)} className="w-44">
                {(Object.keys(ROLE_LABEL) as Role[]).map((r) => (
                  <option key={r} value={r}>
                    {ROLE_LABEL[r]}
                  </option>
                ))}
              </Select>
            ) : (
              <Tag active={m.role === 'ADMIN' || m.role === 'SCRUM_MASTER'}>{ROLE_LABEL[m.role]}</Tag>
            )}
            {(isAdmin || m.userId === user?.id) && (
              <Button variant="ghost" size="icon" aria-label={m.userId === user?.id ? 'Salir del proyecto' : `Quitar a ${m.user.name}`} onClick={() => remove(m.userId, m.user.name)}>
                <X className="h-4 w-4" />
              </Button>
            )}
          </li>
        ))}
      </ul>
    </Card>
  );
}

function Invitations({ projectId, isAdmin }: { projectId: string; isAdmin: boolean }) {
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ['invitations', projectId], queryFn: () => get<Invitation[]>(`/projects/${projectId}/invitations`) });
  const [email, setEmail] = useState('');
  const [role, setRole] = useState<Role>('DEVELOPER');
  const [busy, setBusy] = useState(false);
  const invite = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      const r = await post<Invitation & { emailSent: boolean }>(`/projects/${projectId}/invitations`, { email, role });
      if (r.emailSent) toast.success(`Invitación enviada a ${email}`);
      else {
        await navigator.clipboard?.writeText(r.link).catch(() => undefined);
        toast.warning('No se pudo enviar el correo; copiamos el enlace de invitación al portapapeles.');
      }
      setEmail('');
      qc.invalidateQueries({ queryKey: ['invitations', projectId] });
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };
  return (
    <Card title="Invitar colaboradores" description="Enviamos un correo con un enlace que vence en 7 días. Si la persona no tiene cuenta, podrá crearla desde ahí.">
      <form onSubmit={invite} className="flex flex-wrap items-end gap-3">
        <div className="min-w-60 flex-1">
          <Field label="Correo" htmlFor="invmail">
            <Input id="invmail" type="email" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder="nombre@correo.com" />
          </Field>
        </div>
        <div className="w-48">
          <Field label="Rol" htmlFor="invrole">
            <Select id="invrole" value={role} onChange={(e) => setRole(e.target.value as Role)}>
              {(Object.keys(ROLE_LABEL) as Role[])
                .filter((r) => isAdmin || r !== 'ADMIN')
                .map((r) => (
                  <option key={r} value={r}>
                    {ROLE_LABEL[r]}
                  </option>
                ))}
            </Select>
          </Field>
        </div>
        <Button type="submit" loading={busy}>
          <UserPlus className="h-4 w-4" /> Invitar
        </Button>
      </form>
      {q.data && q.data.length > 0 && (
        <div className="mt-6">
          <p className="mb-2 text-caption font-bold uppercase">Pendientes</p>
          <ul className="divide-y divide-ash">
            {q.data.map((i) => (
              <li key={i.id} className="flex flex-wrap items-center gap-3 py-2.5">
                <Mail className="h-4 w-4 text-slate" aria-hidden />
                <span className="min-w-0 flex-1 truncate text-body-sm">{i.email}</span>
                <Tag>{ROLE_LABEL[i.role]}</Tag>
                <span className="text-caption text-stone">vence {formatDistanceToNow(new Date(i.expiresAt), { addSuffix: true, locale: es })}</span>
                <Button
                  variant="ghost"
                  size="icon"
                  aria-label="Copiar enlace"
                  onClick={async () => {
                    await navigator.clipboard.writeText(i.link);
                    toast.success('Enlace copiado');
                  }}
                >
                  <Copy className="h-4 w-4" />
                </Button>
                <Button
                  variant="ghost"
                  size="icon"
                  aria-label="Reenviar"
                  onClick={async () => {
                    const r = await post<{ emailSent: boolean }>(`/invitations/${i.id}/resend`);
                    toast[r.emailSent ? 'success' : 'warning'](r.emailSent ? 'Invitación reenviada' : 'No se pudo enviar el correo');
                  }}
                >
                  <RotateCw className="h-4 w-4" />
                </Button>
                <Button
                  variant="ghost"
                  size="icon"
                  aria-label="Revocar invitación"
                  onClick={async () => {
                    await del(`/invitations/${i.id}`);
                    qc.invalidateQueries({ queryKey: ['invitations', projectId] });
                  }}
                >
                  <X className="h-4 w-4" />
                </Button>
              </li>
            ))}
          </ul>
        </div>
      )}
    </Card>
  );
}

function General({ projectId }: { projectId: string }) {
  const { data: project } = useProject(projectId);
  const qc = useQueryClient();
  const [f, setF] = useState({ name: '', description: '', leadId: '' });
  useEffect(() => {
    if (project) setF({ name: project.name, description: project.description ?? '', leadId: project.leadId });
  }, [project]);
  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await patch(`/projects/${projectId}`, f);
      toast.success('Proyecto actualizado');
      qc.invalidateQueries({ queryKey: ['project', projectId] });
      qc.invalidateQueries({ queryKey: ['projects'] });
    } catch (err) {
      toast.error(errorMessage(err));
    }
  };
  return (
    <Card title="General">
      <form onSubmit={save} className="grid gap-4 sm:grid-cols-2">
        <Field label="Nombre" htmlFor="gname">
          <Input id="gname" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} />
        </Field>
        <Field label="Clave" htmlFor="gkey" hint="La clave no se puede cambiar.">
          <Input id="gkey" value={project?.key ?? ''} disabled />
        </Field>
        <div className="sm:col-span-2">
          <Field label="Descripción" htmlFor="gdesc">
            <Textarea id="gdesc" rows={3} value={f.description} onChange={(e) => setF({ ...f, description: e.target.value })} />
          </Field>
        </div>
        <Field label="Líder del proyecto" htmlFor="glead">
          <Select id="glead" value={f.leadId} onChange={(e) => setF({ ...f, leadId: e.target.value })}>
            {project?.members?.map((m) => (
              <option key={m.userId} value={m.userId}>
                {m.user.name}
              </option>
            ))}
          </Select>
        </Field>
        <div className="flex items-end justify-end">
          <Button type="submit">Guardar cambios</Button>
        </div>
      </form>
    </Card>
  );
}

function Labels({ projectId }: { projectId: string }) {
  const { data: project } = useProject(projectId);
  const qc = useQueryClient();
  const [name, setName] = useState('');
  const refresh = () => qc.invalidateQueries({ queryKey: ['project', projectId] });
  return (
    <Card title="Etiquetas" description="Etiquetas disponibles para clasificar incidencias.">
      <div className="mb-4 flex flex-wrap gap-2">
        {project?.labels?.map((l) => (
          <Tag key={l.id}>
            {l.name}
            <button
              aria-label={`Eliminar etiqueta ${l.name}`}
              className="cursor-pointer"
              onClick={async () => {
                await del(`/projects/${projectId}/labels/${l.id}`);
                refresh();
              }}
            >
              <X className="h-3 w-3" />
            </button>
          </Tag>
        ))}
      </div>
      <form
        className="flex gap-2"
        onSubmit={async (e) => {
          e.preventDefault();
          if (!name.trim()) return;
          await post(`/projects/${projectId}/labels`, { name });
          setName('');
          refresh();
        }}
      >
        <Input aria-label="Nueva etiqueta" value={name} onChange={(e) => setName(e.target.value)} placeholder="Nueva etiqueta" className="max-w-xs" />
        <Button type="submit" variant="outline">
          Agregar
        </Button>
      </form>
    </Card>
  );
}

function Wip({ projectId }: { projectId: string }) {
  const { data: project } = useProject(projectId);
  const qc = useQueryClient();
  const [limits, setLimits] = useState<Record<string, string>>({});
  useEffect(() => {
    if (project) setLimits(Object.fromEntries(Object.entries(project.wipLimits ?? {}).map(([k, v]) => [k, String(v)])));
  }, [project]);
  const save = async () => {
    const wipLimits = Object.fromEntries(Object.entries(limits).filter(([, v]) => v !== '').map(([k, v]) => [k, Number(v)]));
    await patch(`/projects/${projectId}`, { wipLimits });
    toast.success('Límites WIP guardados');
    qc.invalidateQueries({ queryKey: ['project', projectId] });
  };
  return (
    <Card title="Límites WIP" description="Máximo de tarjetas por columna. El tablero avisa cuando se supera.">
      <div className="flex flex-wrap items-end gap-4">
        {(['DOING', 'CODE_REVIEW'] as IssueStatus[]).map((s) => (
          <Field key={s} label={STATUS_LABEL[s]} htmlFor={`wip-${s}`}>
            <Input id={`wip-${s}`} type="number" min={1} className="w-28" value={limits[s] ?? ''} onChange={(e) => setLimits({ ...limits, [s]: e.target.value })} />
          </Field>
        ))}
        <Button onClick={save}>Guardar</Button>
      </div>
    </Card>
  );
}

function Danger({ projectId, name }: { projectId: string; name: string }) {
  const router = useRouter();
  const qc = useQueryClient();
  const confirm = useConfirm();
  const leave = async (action: () => Promise<unknown>, done: string) => {
    try {
      await action();
      toast.success(done);
      qc.invalidateQueries({ queryKey: ['projects'] });
      router.replace('/projects');
    } catch (e) {
      toast.error(errorMessage(e));
    }
  };
  return (
    <section className="rounded-card border-2 border-ink p-6">
      <h2 className="text-subheading font-bold">Zona de peligro</h2>
      <p className="mb-4 mt-1 text-body-sm text-slate">Archivar oculta el proyecto; eliminar borra todo su contenido de forma permanente.</p>
      <div className="flex flex-wrap gap-2">
        <Button
          variant="outline"
          onClick={async () => {
            const ok = await confirm({ title: `¿Archivar ${name}?`, description: 'Dejará de aparecer en la lista de proyectos de todo el equipo.', confirmLabel: 'Archivar' });
            if (ok) await leave(() => post(`/projects/${projectId}/archive`), 'Proyecto archivado');
          }}
        >
          Archivar proyecto
        </Button>
        <Button
          variant="danger"
          onClick={async () => {
            const ok = await confirm({
              title: `¿Eliminar ${name}?`,
              description: 'Se borrará todo su contenido de forma permanente. Esta acción no se puede deshacer.',
              confirmLabel: 'Eliminar proyecto',
              requireText: name,
            });
            if (ok) await leave(() => del(`/projects/${projectId}`), 'Proyecto eliminado');
          }}
        >
          <Trash2 className="h-4 w-4" /> Eliminar proyecto
        </Button>
      </div>
    </section>
  );
}
