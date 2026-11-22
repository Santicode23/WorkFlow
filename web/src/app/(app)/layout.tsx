'use client';

import { usePathname, useRouter } from 'next/navigation';
import { useEffect } from 'react';
import { Topbar } from '@/components/topbar';
import { Spinner } from '@/components/ui';
import { useAuth } from '@/lib/auth';

/** Zona autenticada: protege las rutas y dibuja la barra superior. */
export default function AppLayout({ children }: { children: React.ReactNode }) {
  const { user, loading } = useAuth();
  const router = useRouter();
  const pathname = usePathname();

  useEffect(() => {
    if (!loading && !user) router.replace(`/login?next=${encodeURIComponent(pathname)}`);
  }, [loading, user, router, pathname]);

  if (loading || !user) {
    return (
      <div className="flex min-h-dvh items-center justify-center">
        <Spinner />
      </div>
    );
  }

  return (
    <div className="flex min-h-dvh flex-col">
      <Topbar />
      <div className="flex min-h-0 flex-1">{children}</div>
    </div>
  );
}
