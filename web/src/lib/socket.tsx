'use client';

import { useQueryClient } from '@tanstack/react-query';
import { createContext, useContext, useEffect, useState } from 'react';
import { io, Socket } from 'socket.io-client';
import { toast } from 'sonner';
import { SOCKET_URL, tokens } from './api';
import { useAuth } from './auth';
import type { Notification } from './types';

const Ctx = createContext<Socket | null>(null);

/** Conexión Socket.IO autenticada; escucha notificaciones personales. */
export function SocketProvider({ children }: { children: React.ReactNode }) {
  const { user } = useAuth();
  const [socket, setSocket] = useState<Socket | null>(null);
  const qc = useQueryClient();

  useEffect(() => {
    if (!user) return;
    const s = io(SOCKET_URL, {
      transports: ['websocket'],
      auth: (cb) => cb({ token: tokens.access }),
      reconnectionDelayMax: 5000,
    });
    s.on('notification.new', (n: Notification) => {
      qc.invalidateQueries({ queryKey: ['notifications'] });
      const critical = n.type === 'CRITICAL_BUG_ASSIGNED' || n.type === 'REVIEW_REQUESTED';
      (critical ? toast.warning : toast)(n.title, { description: n.body });
    });
    setSocket(s);
    return () => {
      s.disconnect();
      setSocket(null);
    };
  }, [user, qc]);

  return <Ctx.Provider value={socket}>{children}</Ctx.Provider>;
}

/**
 * Se une al room del proyecto y refresca las consultas cuando otro usuario
 * (o una automatización) cambia algo: el tablero se actualiza en tiempo real.
 */
export function useProjectRealtime(projectId: string | undefined) {
  const socket = useContext(Ctx);
  const qc = useQueryClient();
  useEffect(() => {
    if (!socket || !projectId) return;
    const join = () => socket.emit('project:join', projectId);
    join();
    socket.on('connect', join);
    const onIssue = (e: { issueId: string }) => {
      qc.invalidateQueries({ queryKey: ['issues', projectId] });
      qc.invalidateQueries({ queryKey: ['issue', e.issueId] });
      qc.invalidateQueries({ queryKey: ['sprints', projectId] });
      qc.invalidateQueries({ queryKey: ['reports', projectId] });
    };
    const onSprint = () => {
      qc.invalidateQueries({ queryKey: ['sprints', projectId] });
      qc.invalidateQueries({ queryKey: ['project', projectId] });
      qc.invalidateQueries({ queryKey: ['issues', projectId] });
    };
    const onAutomation = () => {
      qc.invalidateQueries({ queryKey: ['automation-logs', projectId] });
      qc.invalidateQueries({ queryKey: ['automation-rules', projectId] });
    };
    socket.on('issue.changed', onIssue);
    socket.on('sprint.changed', onSprint);
    socket.on('automation.executed', onAutomation);
    return () => {
      socket.emit('project:leave', projectId);
      socket.off('connect', join);
      socket.off('issue.changed', onIssue);
      socket.off('sprint.changed', onSprint);
      socket.off('automation.executed', onAutomation);
    };
  }, [socket, projectId, qc]);
}
