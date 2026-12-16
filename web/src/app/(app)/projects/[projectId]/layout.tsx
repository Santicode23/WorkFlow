'use client';

import {
  BarChart3,
  CalendarDays,
  FolderKanban,
  GanttChart,
  LayoutDashboard,
  ListChecks,
  ListTodo,
  Settings,
  SquareKanban,
  Workflow,
} from 'lucide-react';
import Link from 'next/link';
import { useParams, usePathname } from 'next/navigation';
import { Suspense } from 'react';
import { IssuePanel } from '@/components/issue-panel';
import { ErrorState, Skeleton, cn } from '@/components/ui';
import { errorMessage } from '@/lib/api';
import { useProject } from '@/lib/hooks';
import { ROLE_LABEL } from '@/lib/labels';
import { useProjectRealtime } from '@/lib/socket';

export default function ProjectLayout({ children }: { children: React.ReactNode }) {
  const { projectId } = useParams<{ projectId: string }>();
  const pathname = usePathname();
  const { data: project, isLoading, isError, error, refetch } = useProject(projectId);
  useProjectRealtime(projectId);

  const base = `/projects/${projectId}`;
  const nav = [
    { href: base, label: 'Resumen', icon: LayoutDashboard },
    ...(project?.methodology === 'SCRUM' ? [{ href: `${base}/backlog`, label: 'Backlog', icon: ListTodo }] : []),
    { href: `${base}/board`, label: 'Tablero', icon: SquareKanban },
    { href: `${base}/list`, label: 'Lista', icon: ListChecks },
    { href: `${base}/calendar`, label: 'Calendario', icon: CalendarDays },
    { href: `${base}/timeline`, label: 'Cronograma', icon: GanttChart },
    { href: `${base}/reports`, label: 'Informes', icon: BarChart3 },
    { href: `${base}/automation`, label: 'Automatización', icon: Workflow },
    { href: `${base}/settings`, label: 'Ajustes', icon: Settings },
  ];
  const isActive = (href: string) => (href === base ? pathname === base : pathname.startsWith(href));

  return (
    <>
      {/* Barra lateral negra (banda oscura de DESIGN.md) */}
      <aside className="on-dark sticky top-16 hidden h-[calc(100dvh-64px)] w-60 shrink-0 flex-col bg-ink text-paper lg:flex">
        <div className="border-b border-charcoal px-5 py-5">
          {isLoading ? (
            <Skeleton className="h-10 bg-charcoal" />
          ) : (
            <>
              <p className="text-caption font-bold uppercase text-stone">{project?.key} · {project?.methodology === 'SCRUM' ? 'Scrum' : 'Kanban'}</p>
              <p className="mt-1 truncate text-body font-bold" title={project?.name}>
                {project?.name}
              </p>
              {project && <p className="mt-0.5 text-caption text-stone">{ROLE_LABEL[project.myRole]}</p>}
            </>
          )}
        </div>
        <nav aria-label="Secciones del proyecto" className="flex-1 overflow-y-auto p-3">
          <ul className="flex flex-col gap-1">
            {nav.map(({ href, label, icon: Icon }) => (
              <li key={href}>
                <Link
                  href={href}
                  aria-current={isActive(href) ? 'page' : undefined}
                  className={cn(
                    'flex h-10 items-center gap-3 rounded-nav px-4 text-body-sm transition-colors duration-150',
                    isActive(href) ? 'bg-paper font-bold text-ink' : 'text-concrete hover:bg-charcoal hover:text-paper',
                  )}
                >
                  <Icon className="h-4 w-4" aria-hidden />
                  {label}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
        <Link href="/projects" className="flex items-center gap-2 border-t border-charcoal px-5 py-4 text-caption text-stone hover:text-paper">
          <FolderKanban className="h-4 w-4 shrink-0" aria-hidden /> Todos los proyectos
        </Link>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        {/* Navegación móvil/tablet */}
        <nav aria-label="Secciones del proyecto" className="flex gap-1 overflow-x-auto border-b border-concrete px-4 py-2 lg:hidden">
          {nav.map(({ href, label }) => (
            <Link
              key={href}
              href={href}
              aria-current={isActive(href) ? 'page' : undefined}
              className={cn('whitespace-nowrap rounded-pill px-4 py-2 text-caption font-bold uppercase', isActive(href) ? 'bg-ink text-paper' : 'text-slate')}
            >
              {label}
            </Link>
          ))}
        </nav>
        <main className="min-w-0 flex-1 px-4 py-6 lg:px-8 lg:py-8">
          {isError ? <ErrorState message={errorMessage(error)} onRetry={() => refetch()} /> : children}
        </main>
      </div>

      <Suspense>
        <IssuePanel projectId={projectId} />
      </Suspense>
    </>
  );
}
