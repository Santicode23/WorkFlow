'use client';

import * as RDialog from '@radix-ui/react-dialog';
import { createContext, useCallback, useContext, useRef, useState } from 'react';
import { Button, Field, Input } from './ui';

export interface ConfirmOptions {
  title: string;
  description?: string;
  confirmLabel?: string;
  /** Si se indica, hay que escribir este texto exacto para poder confirmar. */
  requireText?: string;
}

type Confirm = (options: ConfirmOptions) => Promise<boolean>;

const Ctx = createContext<Confirm | null>(null);

/**
 * Reemplaza a window.confirm/prompt (el aviso "localhost dice…" del navegador)
 * por un diálogo con el estilo de la app:
 *   if (!(await confirm({ title: '¿Eliminar…?' }))) return;
 */
export function ConfirmProvider({ children }: { children: React.ReactNode }) {
  const [options, setOptions] = useState<ConfirmOptions | null>(null);
  const [open, setOpen] = useState(false);
  const [typed, setTyped] = useState('');
  const resolver = useRef<((ok: boolean) => void) | null>(null);
  const cancelRef = useRef<HTMLButtonElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const confirm = useCallback<Confirm>((next) => {
    resolver.current?.(false); // nunca dejar una confirmación anterior sin respuesta
    setOptions(next);
    setTyped('');
    setOpen(true);
    return new Promise((resolve) => {
      resolver.current = resolve;
    });
  }, []);

  const finish = (ok: boolean) => {
    setOpen(false);
    resolver.current?.(ok);
    resolver.current = null;
  };

  const blocked = !!options?.requireText && typed !== options.requireText;

  return (
    <Ctx.Provider value={confirm}>
      {children}
      <RDialog.Root open={open} onOpenChange={(o) => !o && finish(false)}>
        <RDialog.Portal>
          {/* Por encima del panel de incidencia (z-50), desde donde también se abre */}
          <RDialog.Overlay className="animate-fade-in fixed inset-0 z-[60] bg-ink/50" />
          <RDialog.Content
            role="alertdialog"
            onOpenAutoFocus={(e) => {
              // El foco inicial nunca cae en la acción destructiva
              e.preventDefault();
              (inputRef.current ?? cancelRef.current)?.focus();
            }}
            className="animate-fade-in fixed left-1/2 top-1/2 z-[60] max-h-[90vh] w-[calc(100%-32px)] max-w-md -translate-x-1/2 -translate-y-1/2 overflow-y-auto rounded-card bg-paper p-6"
          >
            <form
              onSubmit={(e) => {
                e.preventDefault();
                e.stopPropagation();
                if (!blocked) finish(true);
              }}
            >
              <RDialog.Title className="break-words text-heading-sm font-bold">{options?.title}</RDialog.Title>
              <RDialog.Description className={options?.description ? 'mt-2 break-words text-body text-charcoal' : 'sr-only'}>
                {options?.description ?? options?.title}
              </RDialog.Description>
              {options?.requireText && (
                <div className="mt-5">
                  <Field label="Escribe el nombre para confirmar" htmlFor="confirm-text" hint={options.requireText}>
                    <Input id="confirm-text" ref={inputRef} autoComplete="off" value={typed} onChange={(e) => setTyped(e.target.value)} />
                  </Field>
                </div>
              )}
              <div className="mt-6 flex flex-wrap justify-end gap-2">
                <Button ref={cancelRef} type="button" variant="outline" onClick={() => finish(false)}>
                  Cancelar
                </Button>
                <Button type="submit" disabled={blocked}>
                  {options?.confirmLabel ?? 'Confirmar'}
                </Button>
              </div>
            </form>
          </RDialog.Content>
        </RDialog.Portal>
      </RDialog.Root>
    </Ctx.Provider>
  );
}

export function useConfirm() {
  const ctx = useContext(Ctx);
  if (!ctx) throw new Error('useConfirm debe usarse dentro de ConfirmProvider');
  return ctx;
}
