'use client';

import * as Dropdown from '@radix-ui/react-dropdown-menu';
import * as Popover from '@radix-ui/react-popover';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Command } from 'cmdk';
import { formatDistanceToNow } from 'date-fns';
import { es } from 'date-fns/locale';
import { Bell, CheckCheck, LogOut, Search, User as UserIcon } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { get, patch, post } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { useNotifications } from '@/lib/hooks';
import type { IssueStatus, IssueType, Notification } from '@/lib/types';
import { Logo } from './auth-shell';
import { StatusPill, TypeIcon } from './issue-bits';
import { Avatar, Button, cn } from './ui';

export function Topbar() {
  const { user, logout } = useAuth();
  const router = useRouter();
  const [searchOpen, setSearchOpen] = useState(false);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setSearchOpen((o) => !o);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  return (
    <header className="sticky top-0 z-30 flex h-16 items-center gap-3 border-b border-concrete bg-paper px-4 lg:px-6">
      <Link href="/projects" className="flex items-center gap-2 text-body font-bold uppercase" aria-label="Ir a mis proyectos">
        <Logo />
        <span className="hidden sm:inline">Taskmaster</span>
      </Link>

      <button
        onClick={() => setSearchOpen(true)}
        className="ml-2 flex h-10 w-full max-w-sm cursor-pointer items-center gap-2 rounded-nav border border-concrete px-4 text-left text-body-sm text-stone transition-colors hover:border-ink"
      >
        <Search className="h-4 w-4 text-ink" aria-hidden />
        <span className="flex-1 truncate">Buscar incidencia o clave…</span>
        <kbd className="hidden rounded-small border border-concrete px-1.5 text-[11px] sm:inline">Ctrl K</kbd>
      </button>

      <div className="ml-auto flex items-center gap-2">
        <NotificationsBell />
        <Dropdown.Root>
          <Dropdown.Trigger asChild>
            <button className="cursor-pointer rounded-full" aria-label="Menú de usuario">
              <Avatar user={user} size={36} />
            </button>
          </Dropdown.Trigger>
          <Dropdown.Portal>
            <Dropdown.Content align="end" sideOffset={8} className="animate-pop-in z-50 min-w-56 rounded-card border border-ink bg-paper p-1.5">
              <div className="px-3 py-2">
                <p className="text-body-sm font-bold">{user?.name}</p>
                <p className="text-caption text-slate">{user?.email}</p>
              </div>
              <Dropdown.Separator className="my-1 h-px bg-concrete" />
              <Dropdown.Item
                onSelect={() => router.push('/profile')}
                className="flex cursor-pointer items-center gap-2 rounded-small px-3 py-2 text-body-sm outline-none data-[highlighted]:bg-ash"
              >
                <UserIcon className="h-4 w-4" /> Mi perfil
              </Dropdown.Item>
              <Dropdown.Item
                onSelect={async () => {
                  await logout();
                  router.replace('/login');
                }}
                className="flex cursor-pointer items-center gap-2 rounded-small px-3 py-2 text-body-sm outline-none data-[highlighted]:bg-ash"
              >
                <LogOut className="h-4 w-4" /> Cerrar sesión
              </Dropdown.Item>
            </Dropdown.Content>
          </Dropdown.Portal>
        </Dropdown.Root>
      </div>

      <SearchDialog open={searchOpen} onClose={() => setSearchOpen(false)} />
    </header>
  );
}

function NotificationsBell() {
  const { data } = useNotifications();
  const qc = useQueryClient();
  const router = useRouter();
  const unread = data?.unreadCount ?? 0;

  const openNotification = async (n: Notification) => {
    if (!n.readAt) await patch(`/notifications/${n.id}/read`).catch(() => undefined);
    qc.invalidateQueries({ queryKey: ['notifications'] });
    if (n.data.invitationToken) router.push(`/invite/${n.data.invitationToken}`);
    else if (n.data.projectId && n.data.issueId) router.push(`/projects/${n.data.projectId}/board?issue=${n.data.issueId}`);
    else if (n.data.projectId) router.push(`/projects/${n.data.projectId}`);
  };

  return (
    <Popover.Root>
      <Popover.Trigger asChild>
        <Button variant="ghost" size="icon" aria-label={`Notificaciones (${unread} sin leer)`} className="relative">
          <Bell className="h-5 w-5" />
          {unread > 0 && (
            <span
              aria-live="polite"
              className="absolute right-1 top-1 flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-ink px-1 text-[10px] font-bold text-paper ring-2 ring-paper"
            >
              {unread > 9 ? '9+' : unread}
            </span>
          )}
        </Button>
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Content align="end" sideOffset={8} className="animate-pop-in z-50 w-[min(380px,calc(100vw-32px))] rounded-card border border-ink bg-paper">
          <div className="flex items-center justify-between border-b border-concrete px-4 py-3">
            <p className="text-body-sm font-bold uppercase">Notificaciones</p>
            {unread > 0 && (
              <button
                className="flex cursor-pointer items-center gap-1 text-caption font-bold underline-offset-4 hover:underline"
                onClick={async () => {
                  await post('/notifications/read-all');
                  qc.invalidateQueries({ queryKey: ['notifications'] });
                }}
              >
                <CheckCheck className="h-4 w-4" /> Marcar todas
              </button>
            )}
          </div>
          <ul className="max-h-[420px] overflow-y-auto">
            {(data?.items ?? []).length === 0 && <li className="px-4 py-10 text-center text-body-sm text-slate">Todo al día.</li>}
            {data?.items.map((n) => (
              <li key={n.id}>
                <Popover.Close asChild>
                  <button
                    onClick={() => openNotification(n)}
                    className={cn('flex w-full cursor-pointer gap-3 border-b border-ash px-4 py-3 text-left hover:bg-ash', !n.readAt && 'bg-[#f7f7f7]')}
                  >
                    <span aria-hidden className={cn('mt-1.5 h-2 w-2 shrink-0 rounded-full', n.readAt ? 'bg-transparent' : 'bg-ink')} />
                    <span className="min-w-0 flex-1">
                      <span className={cn('block text-body-sm', !n.readAt && 'font-bold')}>
                        {(n.type === 'CRITICAL_BUG_ASSIGNED' || n.type === 'REVIEW_REQUESTED') && (
                          <span className="mr-1.5 rounded-tag bg-ink px-1.5 py-0.5 text-[10px] font-bold uppercase text-paper">
                            {n.type === 'REVIEW_REQUESTED' ? 'Review' : 'Crítico'}
                          </span>
                        )}
                        {n.title}
                      </span>
                      <span className="mt-0.5 block truncate text-caption text-slate">{n.body}</span>
                      <span className="mt-1 block text-[11px] text-stone">
                        {formatDistanceToNow(new Date(n.createdAt), { addSuffix: true, locale: es })}
                      </span>
                    </span>
                  </button>
                </Popover.Close>
              </li>
            ))}
          </ul>
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}

interface SearchHit {
  id: string;
  key: string;
  title: string;
  type: IssueType;
  status: IssueStatus;
  project: { id: string; key: string; name: string };
}

function SearchDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const [q, setQ] = useState('');
  const router = useRouter();
  const { data, isFetching } = useQuery({
    queryKey: ['search', q],
    queryFn: () => get<SearchHit[]>('/search', { q }),
    enabled: open && q.trim().length > 1,
  });
  if (!open) return null;
  return (
    <div className="animate-fade-in fixed inset-0 z-50 flex items-start justify-center bg-ink/40 px-4 pt-[12vh]" onClick={onClose}>
      <Command
        label="Búsqueda global"
        shouldFilter={false}
        onClick={(e) => e.stopPropagation()}
        className="animate-pop-in w-full max-w-xl overflow-hidden rounded-card border border-ink bg-paper"
        onKeyDown={(e) => e.key === 'Escape' && onClose()}
      >
        <div className="flex items-center gap-2 border-b border-concrete px-4">
          <Search className="h-4 w-4" aria-hidden />
          <Command.Input
            autoFocus
            value={q}
            onValueChange={setQ}
            placeholder="Busca por título o clave (ej. TM-12)"
            className="h-14 w-full bg-transparent text-body outline-none placeholder:text-stone"
          />
        </div>
        <Command.List className="max-h-[50vh] overflow-y-auto p-1.5">
          {q.trim().length > 1 && !isFetching && (
            <Command.Empty className="px-4 py-8 text-center text-body-sm text-slate">Sin resultados para “{q}”.</Command.Empty>
          )}
          {data?.map((h) => (
            <Command.Item
              key={h.id}
              value={h.id}
              onSelect={() => {
                onClose();
                router.push(`/projects/${h.project.id}/board?issue=${h.id}`);
              }}
              className="flex cursor-pointer items-center gap-3 rounded-small px-3 py-2.5 data-[selected=true]:bg-ash"
            >
              <TypeIcon type={h.type} />
              <span className="min-w-16 shrink-0 whitespace-nowrap text-caption font-bold">{h.key}</span>
              <span className="min-w-0 flex-1 truncate text-body-sm">{h.title}</span>
              <StatusPill status={h.status} />
            </Command.Item>
          ))}
        </Command.List>
      </Command>
    </div>
  );
}
