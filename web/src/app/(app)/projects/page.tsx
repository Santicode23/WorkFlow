'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowUpRight, FolderKanban, Plus, Users } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useMemo, useState } from 'react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { Button, Dialog, EmptyState, ErrorState, Field, Input, SectionHeading, Skeleton, Tag, Textarea, cn } from '@/components/ui';
import { errorMessage, get, post } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { ROLE_LABEL } from '@/lib/labels';
import type { Methodology, Project } from '@/lib/types';

export default function ProjectsPage() {
  const { user } = useAuth();
  const [creating, setCreating] = useState(false);
  const [filter, setFilter] = useState('');
  const q = useQuery({ queryKey: ['projects'], queryFn: () => get<Project[]>('/projects') });
  const list = useMemo(
    () => (q.data ?? []).filter((p) => `${p.name} ${p.key}`.toLowerCase().includes(filter.toLowerCase())),
    [q.data, filter],
  );

  return (
    <main className="mx-auto w-full max-w-[1200px] px-4 py-10 lg:px-6">
      {/* Banda de bienvenida: titular display de DESIGN.md */}
      <section className="on-dark mb-12 flex flex-col justify-between gap-8 rounded-card bg-ink px-6 py-10 text-paper lg:flex-row lg:items-end lg:px-12 lg:py-14">
        <h1 className="font-display text-[80px] uppercase leading-[0.83] lg:text-display">
          <span className="block">Hola,</span>
          <span className="block">{user?.name.split(' ')[0]}.</span>
        </h1>
        <div className="max-w-sm">
          <p className="text-subheading text-concrete">Elige un proyecto para planear el sprint, mover el tablero o revisar el rendimiento del equipo.</p>
          <Button variant="inverse" className="mt-6" onClick={() => setCreating(true)}>
            <Plus className="h-4 w-4" /> Nuevo proyecto
          </Button>
        </div>
      </section>

      <SectionHeading
        title="Mis proyectos"
        description="Proyectos en los que participas y tu rol en cada uno."
        action={
          <Input
            aria-label="Filtrar proyectos"
            placeholder="Filtrar por nombre o clave"
            value={filter}
            onChange={(e) => setFilter(e.target.value)}
            className="w-64"
          />
        }
      />

      {q.isLoading ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {[0, 1, 2].map((i) => (
            <Skeleton key={i} className="h-48 rounded-card" />
          ))}
        </div>
      ) : q.isError ? (
        <ErrorState message={errorMessage(q.error)} onRetry={() => q.refetch()} />
      ) : list.length === 0 ? (
        <EmptyState
          icon={<FolderKanban className="h-10 w-10" />}
          title={filter ? 'Ningún proyecto coincide' : 'Aún no tienes proyectos'}
          description={filter ? undefined : 'Crea tu primer proyecto Scrum o Kanban, o pide que te inviten a uno.'}
          action={!filter && <Button onClick={() => setCreating(true)}>Crear proyecto</Button>}
        />
      ) : (
        <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {list.map((p) => (
            <li key={p.id}>
              <Link
                href={`/projects/${p.id}`}
                className="group flex h-full flex-col rounded-card border border-concrete p-5 transition-colors duration-150 hover:border-ink"
              >
                <div className="flex items-start justify-between gap-3">
                  <span className="flex h-12 w-12 items-center justify-center rounded-card bg-ink text-body font-bold text-paper" style={{ letterSpacing: 0 }}>
                    {p.key}
                  </span>
                  <ArrowUpRight className="h-5 w-5 text-stone transition-transform duration-150 group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-ink" aria-hidden />
                </div>
                <p className="mt-4 text-subheading font-bold">{p.name}</p>
                <p className="mt-1 line-clamp-2 text-body-sm text-slate">{p.description || 'Sin descripción'}</p>
                <div className="mt-auto flex flex-wrap items-center gap-2 pt-5">
                  <Tag active>{p.methodology === 'SCRUM' ? 'Scrum' : 'Kanban'}</Tag>
                  <Tag>{ROLE_LABEL[p.myRole]}</Tag>
                  <span className="ml-auto flex items-center gap-1 text-caption text-slate">
                    <Users className="h-3.5 w-3.5" aria-hidden /> {p._count?.members}
                  </span>
                </div>
                <div className="mt-3 border-t border-ash pt-3 text-caption text-slate">
                  {p.activeSprint ? <>Sprint activo: <strong className="text-ink">{p.activeSprint.name}</strong></> : 'Sin sprint activo'} ·{' '}
                  {p.openIssues} abiertas
                </div>
              </Link>
            </li>
          ))}
        </ul>
      )}

      <CreateProjectDialog open={creating} onOpenChange={setCreating} />
    </main>
  );
}

const schema = z.object({
  name: z.string().trim().min(2, 'Mínimo 2 caracteres').max(80),
  key: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^([A-Z][A-Z0-9]{1,9})?$/, '2-10 letras/números, empezando con letra')
    .optional(),
  description: z.string().max(2000).optional(),
});

function CreateProjectDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (o: boolean) => void }) {
  const [methodology, setMethodology] = useState<Methodology>('SCRUM');
  const [error, setError] = useState<string | null>(null);
  const router = useRouter();
  const qc = useQueryClient();
  const {
    register,
    handleSubmit,
    watch,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<z.infer<typeof schema>>({ resolver: zodResolver(schema) });
  const name = watch('name') ?? '';
  const suggested =
    name
      .normalize('NFD')
      .replace(/[^A-Za-z0-9 ]/g, '')
      .toUpperCase()
      .split(/\s+/)
      .filter(Boolean)
      .map((w, _i, arr) => (arr.length > 1 ? w[0] : w.slice(0, 3)))
      .join('')
      .slice(0, 4) || 'KEY';

  const submit = handleSubmit(async (v) => {
    setError(null);
    try {
      const p = await post<Project>('/projects', {
        name: v.name,
        key: v.key || undefined,
        description: v.description || undefined,
        methodology,
      });
      qc.invalidateQueries({ queryKey: ['projects'] });
      reset();
      onOpenChange(false);
      router.push(`/projects/${p.id}`);
    } catch (e) {
      setError(errorMessage(e));
    }
  });

  return (
    <Dialog open={open} onOpenChange={onOpenChange} title="Nuevo proyecto" description="Elige una plantilla; puedes ajustar todo después.">
      <form onSubmit={submit} noValidate className="flex flex-col gap-5">
        <fieldset>
          <legend className="mb-2 text-caption font-bold uppercase">Plantilla</legend>
          <div className="grid grid-cols-2 gap-3">
            {(
              [
                ['SCRUM', 'Scrum de software', 'Backlog, sprints, burndown y reglas sugeridas.'],
                ['KANBAN', 'Kanban', 'Flujo continuo con límites WIP por columna.'],
              ] as const
            ).map(([m, title, desc]) => (
              <button
                type="button"
                key={m}
                onClick={() => setMethodology(m)}
                aria-pressed={methodology === m}
                className={cn(
                  'cursor-pointer rounded-card border p-4 text-left transition-colors duration-150',
                  methodology === m ? 'border-ink bg-ink text-paper' : 'border-concrete hover:border-ink',
                )}
              >
                <span className="block text-body-sm font-bold">{title}</span>
                <span className={cn('mt-1 block text-caption', methodology === m ? 'text-concrete' : 'text-slate')}>{desc}</span>
              </button>
            ))}
          </div>
        </fieldset>
        {error && (
          <p role="alert" className="rounded-card border border-ink px-4 py-3 text-body-sm font-bold">
            {error}
          </p>
        )}
        <Field label="Nombre" htmlFor="pname" error={errors.name?.message}>
          <Input id="pname" placeholder="Ej. App de reservas" aria-invalid={!!errors.name} {...register('name')} />
        </Field>
        <Field label="Clave" htmlFor="pkey" error={errors.key?.message} hint={`Prefijo de los tickets. Si la dejas vacía: ${suggested}`}>
          <Input id="pkey" placeholder={suggested} className="uppercase" maxLength={10} {...register('key')} />
        </Field>
        <Field label="Descripción" htmlFor="pdesc">
          <Textarea id="pdesc" rows={3} placeholder="¿Qué construirá el equipo?" {...register('description')} />
        </Field>
        <div className="flex justify-end gap-2">
          <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
            Cancelar
          </Button>
          <Button type="submit" loading={isSubmitting}>
            Crear proyecto
          </Button>
        </div>
      </form>
    </Dialog>
  );
}
