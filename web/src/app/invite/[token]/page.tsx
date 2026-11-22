'use client';

import { useQuery } from '@tanstack/react-query';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { useState } from 'react';
import { AuthShell } from '@/components/auth-shell';
import { Button, ErrorState, Skeleton } from '@/components/ui';
import { errorMessage, get, post } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { ROLE_LABEL } from '@/lib/labels';
import type { Role } from '@/lib/types';

interface InviteInfo {
  email: string;
  role: Role;
  status: string;
  project: { id: string; name: string; key: string };
  invitedBy: string;
  userExists: boolean;
}

export default function InvitePage() {
  const { token } = useParams<{ token: string }>();
  const { user, loading, logout } = useAuth();
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [accepted, setAccepted] = useState(false);
  const q = useQuery({ queryKey: ['invite', token], queryFn: () => get<InviteInfo>(`/invitations/token/${token}`) });

  const accept = async () => {
    setBusy(true);
    setError(null);
    try {
      const r = await post<{ projectId: string }>(`/invitations/token/${token}/accept`);
      setAccepted(true);
      setTimeout(() => router.replace(`/projects/${r.projectId}`), 1400);
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  const inv = q.data;
  return (
    <AuthShell headline={['Te', 'invitaron.']}>
      {q.isLoading || loading ? (
        <div className="flex flex-col gap-3">
          <Skeleton className="h-8 w-2/3" />
          <Skeleton className="h-20" />
        </div>
      ) : q.isError || !inv ? (
        <ErrorState message="Esta invitación no existe o fue revocada." />
      ) : accepted ? (
        // Único momento de color permitido por DESIGN.md: confirmación
        <div className="animate-pop-in rounded-card bg-neon p-8 text-center">
          <p className="text-heading-sm font-bold">¡Listo!</p>
          <p className="mt-2 text-body">Ya eres parte de {inv.project.name}.</p>
        </div>
      ) : (
        <div className="flex flex-col gap-5">
          <div>
            <p className="text-caption font-bold uppercase text-slate">Invitación</p>
            <h2 className="mt-1 text-heading font-bold">{inv.project.name}</h2>
            <p className="mt-2 text-body text-charcoal">
              {inv.invitedBy} te invitó como <strong>{ROLE_LABEL[inv.role]}</strong>.
            </p>
            <p className="mt-1 text-body-sm text-slate">Para: {inv.email}</p>
          </div>
          {error && (
            <p role="alert" className="rounded-card border border-ink px-4 py-3 text-body-sm font-bold">
              {error}
            </p>
          )}
          {inv.status !== 'PENDING' ? (
            <ErrorState message={inv.status === 'EXPIRED' ? 'La invitación expiró. Pide que te la reenvíen.' : 'Esta invitación ya no está disponible.'} />
          ) : user ? (
            user.email === inv.email ? (
              <Button onClick={accept} loading={busy} className="w-full">
                Aceptar y entrar
              </Button>
            ) : (
              <div className="flex flex-col gap-3">
                <p className="text-body-sm">
                  Iniciaste sesión como <strong>{user.email}</strong>, pero la invitación es para {inv.email}.
                </p>
                <Button variant="outline" onClick={() => logout()}>
                  Cambiar de cuenta
                </Button>
              </div>
            )
          ) : inv.userExists ? (
            <Link href={`/login?next=/invite/${token}`}>
              <Button className="w-full">Inicia sesión para aceptar</Button>
            </Link>
          ) : (
            <Link href={`/register?invite=${token}&email=${encodeURIComponent(inv.email)}`}>
              <Button className="w-full">Crear cuenta y unirme</Button>
            </Link>
          )}
        </div>
      )}
    </AuthShell>
  );
}
