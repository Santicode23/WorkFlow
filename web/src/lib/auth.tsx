'use client';

import { useQueryClient } from '@tanstack/react-query';
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { get, post, tokens } from './api';
import type { User } from './types';

interface AuthResult {
  accessToken: string;
  refreshToken: string;
  user: User;
  joinedProjectId?: string | null;
}

interface AuthCtx {
  user: User | null;
  loading: boolean;
  login: (email: string, password: string) => Promise<AuthResult>;
  register: (name: string, email: string, password: string, inviteToken?: string) => Promise<AuthResult>;
  logout: () => Promise<void>;
  setUser: (u: User) => void;
}

const Ctx = createContext<AuthCtx | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const qc = useQueryClient();

  useEffect(() => {
    if (!tokens.access && !tokens.refresh) {
      setLoading(false);
      return;
    }
    get<User>('/me')
      .then(setUser)
      .catch(() => tokens.clear())
      .finally(() => setLoading(false));
  }, []);

  const finish = useCallback((r: AuthResult) => {
    tokens.set(r.accessToken, r.refreshToken);
    setUser(r.user);
    return r;
  }, []);

  const value = useMemo<AuthCtx>(
    () => ({
      user,
      loading,
      setUser,
      login: async (email, password) => finish(await post<AuthResult>('/auth/login', { email, password })),
      register: async (name, email, password, inviteToken) =>
        finish(await post<AuthResult>('/auth/register', { name, email, password, inviteToken })),
      logout: async () => {
        const rt = tokens.refresh;
        if (rt) await post('/auth/logout', { refreshToken: rt }).catch(() => undefined);
        tokens.clear();
        setUser(null);
        qc.clear();
      },
    }),
    [user, loading, finish, qc],
  );

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useAuth() {
  const ctx = useContext(Ctx);
  if (!ctx) throw new Error('useAuth debe usarse dentro de AuthProvider');
  return ctx;
}
