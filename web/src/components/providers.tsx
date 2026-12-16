'use client';

import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { useState } from 'react';
import { Toaster } from 'sonner';
import { AuthProvider } from '@/lib/auth';
import { SocketProvider } from '@/lib/socket';
import { ConfirmProvider } from './confirm';
import * as Tooltip from '@radix-ui/react-tooltip';

export function Providers({ children }: { children: React.ReactNode }) {
  const [qc] = useState(
    () =>
      new QueryClient({
        defaultOptions: { queries: { staleTime: 15_000, retry: 1, refetchOnWindowFocus: true } },
      }),
  );
  return (
    <QueryClientProvider client={qc}>
      <AuthProvider>
        <SocketProvider>
          <Tooltip.Provider delayDuration={300}>
            <ConfirmProvider>{children}</ConfirmProvider>
          </Tooltip.Provider>
          <Toaster
            position="bottom-right"
            toastOptions={{
              style: {
                background: '#000',
                color: '#fff',
                border: 'none',
                borderRadius: 8,
                letterSpacing: '0.06em',
                fontFamily: 'var(--font-sans)',
              },
            }}
          />
        </SocketProvider>
      </AuthProvider>
    </QueryClientProvider>
  );
}
