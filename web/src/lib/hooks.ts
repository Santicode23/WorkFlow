'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useCallback } from 'react';
import { toast } from 'sonner';
import { errorMessage, get, patch } from './api';
import type { Issue, IssueStatus, Notification, Project, Sprint } from './types';

export const useProject = (projectId?: string) =>
  useQuery({
    queryKey: ['project', projectId],
    queryFn: () => get<Project>(`/projects/${projectId}`),
    enabled: !!projectId,
  });

export const useIssues = (projectId: string | undefined, params: Record<string, string | undefined> = {}) =>
  useQuery({
    queryKey: ['issues', projectId, params],
    queryFn: () => get<Issue[]>(`/projects/${projectId}/issues`, params),
    enabled: !!projectId,
  });

export const useSprints = (projectId?: string) =>
  useQuery({
    queryKey: ['sprints', projectId],
    queryFn: () => get<Sprint[]>(`/projects/${projectId}/sprints`),
    enabled: !!projectId,
  });

export const useNotifications = () =>
  useQuery({
    queryKey: ['notifications'],
    queryFn: () => get<{ items: Notification[]; unreadCount: number }>('/notifications'),
    refetchInterval: 60_000,
  });

/**
 * Actualiza una incidencia con actualización optimista en todas las listas
 * del proyecto (tablero, backlog, lista) y revierte si el servidor falla.
 */
export function useUpdateIssue(projectId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, data, status }: { id: string; data?: Partial<Issue>; status?: IssueStatus }) =>
      status ? patch<Issue>(`/issues/${id}/status`, { status }) : patch<Issue>(`/issues/${id}`, data),
    onMutate: async ({ id, data, status }) => {
      await qc.cancelQueries({ queryKey: ['issues', projectId] });
      const snapshots = qc.getQueriesData<Issue[]>({ queryKey: ['issues', projectId] });
      const change = { ...(data ?? {}), ...(status ? { status } : {}) };
      snapshots.forEach(([key, list]) => {
        if (list) qc.setQueryData<Issue[]>(key, list.map((i) => (i.id === id ? { ...i, ...change } : i)));
      });
      return { snapshots };
    },
    onError: (e, _v, ctx) => {
      ctx?.snapshots.forEach(([key, list]) => qc.setQueryData(key, list));
      toast.error(errorMessage(e));
    },
    onSettled: (_d, _e, v) => {
      qc.invalidateQueries({ queryKey: ['issues', projectId] });
      qc.invalidateQueries({ queryKey: ['issue', v.id] });
      qc.invalidateQueries({ queryKey: ['sprints', projectId] });
    },
  });
}

/** Abre/cierra el panel de detalle de incidencia mediante ?issue=ID. */
export function useIssuePanel() {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const open = useCallback(
    (id: string) => {
      const p = new URLSearchParams(params.toString());
      p.set('issue', id);
      router.push(`${pathname}?${p.toString()}`, { scroll: false });
    },
    [params, pathname, router],
  );
  const close = useCallback(() => {
    const p = new URLSearchParams(params.toString());
    p.delete('issue');
    const qs = p.toString();
    router.push(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
  }, [params, pathname, router]);
  return { issueId: params.get('issue'), open, close };
}
