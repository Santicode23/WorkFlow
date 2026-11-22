'use client';

import * as RDialog from '@radix-ui/react-dialog';
import * as RTooltip from '@radix-ui/react-tooltip';
import { clsx, type ClassValue } from 'clsx';
import { Loader2, X } from 'lucide-react';
import { forwardRef } from 'react';
import { twMerge } from 'tailwind-merge';
import { initials } from '@/lib/labels';
import type { User } from '@/lib/types';

export const cn = (...c: ClassValue[]) => twMerge(clsx(c));

// ------------------------------------------------------------------ Botones
// Regla de DESIGN.md: TODOS los botones son píldoras de 40px de radio.
type BtnVariant = 'filled' | 'outline' | 'ghost' | 'inverse' | 'danger';
type BtnSize = 'sm' | 'md' | 'icon';

export const Button = forwardRef<
  HTMLButtonElement,
  React.ButtonHTMLAttributes<HTMLButtonElement> & { variant?: BtnVariant; size?: BtnSize; loading?: boolean }
>(function Button({ variant = 'filled', size = 'md', loading, className, children, disabled, ...rest }, ref) {
  return (
    <button
      ref={ref}
      disabled={disabled || loading}
      className={cn(
        'inline-flex select-none items-center justify-center gap-2 rounded-pill font-bold uppercase transition-[background,color,opacity,transform] duration-150 active:scale-[0.97] disabled:cursor-not-allowed disabled:opacity-40 cursor-pointer',
        size === 'md' && 'h-10 px-[22px] text-caption',
        size === 'sm' && 'h-8 px-4 text-[11px]',
        size === 'icon' && 'h-10 w-10 shrink-0',
        variant === 'filled' && 'bg-ink text-paper hover:bg-charcoal',
        variant === 'outline' && 'border border-ink bg-transparent text-ink hover:bg-ash',
        variant === 'ghost' && 'bg-transparent text-ink hover:bg-ash normal-case font-normal',
        variant === 'inverse' && 'border border-paper bg-transparent text-paper hover:bg-paper hover:text-ink',
        variant === 'danger' && 'border border-ink bg-paper text-ink hover:bg-ink hover:text-paper',
        className,
      )}
      {...rest}
    >
      {loading && <Loader2 className="h-4 w-4 animate-spin" aria-hidden />}
      {children}
    </button>
  );
});

// ------------------------------------------------------------- Formularios
export const Input = forwardRef<HTMLInputElement, React.InputHTMLAttributes<HTMLInputElement>>(function Input(
  { className, ...rest },
  ref,
) {
  return (
    <input
      ref={ref}
      className={cn(
        'h-10 w-full rounded-nav border border-concrete bg-paper px-4 text-body-sm text-ink placeholder:text-stone transition-colors focus:border-ink focus:outline-none aria-[invalid=true]:border-ink aria-[invalid=true]:border-2',
        className,
      )}
      {...rest}
    />
  );
});

export const Textarea = forwardRef<HTMLTextAreaElement, React.TextareaHTMLAttributes<HTMLTextAreaElement>>(
  function Textarea({ className, ...rest }, ref) {
    return (
      <textarea
        ref={ref}
        className={cn(
          'w-full rounded-card border border-concrete bg-paper px-4 py-3 text-body-sm text-ink placeholder:text-stone focus:border-ink focus:outline-none',
          className,
        )}
        {...rest}
      />
    );
  },
);

export const Select = forwardRef<HTMLSelectElement, React.SelectHTMLAttributes<HTMLSelectElement>>(function Select(
  { className, children, ...rest },
  ref,
) {
  return (
    <select
      ref={ref}
      className={cn(
        'h-10 w-full cursor-pointer appearance-none rounded-nav border border-concrete bg-paper bg-[url("data:image/svg+xml,%3Csvg xmlns=%27http://www.w3.org/2000/svg%27 width=%2712%27 height=%2712%27 viewBox=%270 0 24 24%27 fill=%27none%27 stroke=%27black%27 stroke-width=%272.5%27%3E%3Cpath d=%27m6 9 6 6 6-6%27/%3E%3C/svg%3E")] bg-[length:12px] bg-[right_14px_center] bg-no-repeat pl-4 pr-9 text-body-sm text-ink focus:border-ink focus:outline-none',
        className,
      )}
      {...rest}
    >
      {children}
    </select>
  );
});

export function Field({
  label,
  error,
  hint,
  children,
  htmlFor,
}: {
  label: string;
  error?: string;
  hint?: string;
  children: React.ReactNode;
  htmlFor?: string;
}) {
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={htmlFor} className="text-caption font-bold uppercase">
        {label}
      </label>
      {children}
      {error ? (
        <p role="alert" className="text-caption font-bold text-ink">
          ⚠ {error}
        </p>
      ) : hint ? (
        <p className="text-caption text-stone">{hint}</p>
      ) : null}
    </div>
  );
}

// ------------------------------------------------------------------ Avatar
export function Avatar({ user, size = 28, className }: { user?: User | null; size?: number; className?: string }) {
  if (!user) {
    return (
      <span
        className={cn('inline-flex shrink-0 items-center justify-center rounded-full border border-dashed border-stone text-stone', className)}
        style={{ width: size, height: size, fontSize: size * 0.38 }}
        aria-label="Sin asignar"
        title="Sin asignar"
      >
        ?
      </span>
    );
  }
  return (
    <span
      className={cn('inline-flex shrink-0 items-center justify-center rounded-full bg-ink font-bold text-paper', className)}
      style={{ width: size, height: size, fontSize: size * 0.36, letterSpacing: 0 }}
      title={user.name}
      aria-label={user.name}
    >
      {initials(user.name)}
    </span>
  );
}

// ----------------------------------------------------------- Tag / Chips
export function Tag({ children, className, active }: { children: React.ReactNode; className?: string; active?: boolean }) {
  return (
    <span
      className={cn(
        'inline-flex h-6 items-center gap-1 whitespace-nowrap rounded-tag border px-2.5 text-[11px] font-bold uppercase',
        active ? 'border-ink bg-ink text-paper' : 'border-concrete bg-paper text-charcoal',
        className,
      )}
    >
      {children}
    </span>
  );
}

// --------------------------------------------------------------- Dialogo
export function Dialog({
  open,
  onOpenChange,
  title,
  description,
  children,
  wide,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  title: string;
  description?: string;
  children: React.ReactNode;
  wide?: boolean;
}) {
  return (
    <RDialog.Root open={open} onOpenChange={onOpenChange}>
      <RDialog.Portal>
        <RDialog.Overlay className="animate-fade-in fixed inset-0 z-40 bg-ink/40" />
        <RDialog.Content
          className={cn(
            'animate-pop-in fixed left-1/2 top-1/2 z-50 max-h-[90vh] w-[calc(100%-32px)] -translate-x-1/2 -translate-y-1/2 overflow-y-auto rounded-card bg-paper p-6',
            wide ? 'max-w-3xl' : 'max-w-lg',
          )}
        >
          <div className="mb-5 flex items-start justify-between gap-4">
            <div>
              <RDialog.Title className="text-heading-sm font-bold">{title}</RDialog.Title>
              {description ? (
                <RDialog.Description className="mt-1 text-body-sm text-slate">{description}</RDialog.Description>
              ) : (
                <RDialog.Description className="sr-only">{title}</RDialog.Description>
              )}
            </div>
            <RDialog.Close asChild>
              <Button variant="ghost" size="icon" aria-label="Cerrar">
                <X className="h-5 w-5" />
              </Button>
            </RDialog.Close>
          </div>
          {children}
        </RDialog.Content>
      </RDialog.Portal>
    </RDialog.Root>
  );
}

// --------------------------------------------------------------- Tooltip
export function Tip({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <RTooltip.Root>
      <RTooltip.Trigger asChild>{children}</RTooltip.Trigger>
      <RTooltip.Portal>
        <RTooltip.Content sideOffset={6} className="animate-fade-in z-50 rounded-small bg-ink px-2.5 py-1.5 text-caption text-paper">
          {label}
        </RTooltip.Content>
      </RTooltip.Portal>
    </RTooltip.Root>
  );
}

// ------------------------------------------------------ Estados de carga
export function Skeleton({ className }: { className?: string }) {
  return <div className={cn('skeleton', className)} aria-hidden />;
}

export function Spinner({ className }: { className?: string }) {
  return <Loader2 className={cn('h-5 w-5 animate-spin', className)} aria-label="Cargando" />;
}

export function EmptyState({
  icon,
  title,
  description,
  action,
}: {
  icon?: React.ReactNode;
  title: string;
  description?: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="flex flex-col items-center justify-center gap-3 rounded-card border border-dashed border-concrete px-6 py-14 text-center">
      {icon && <div className="text-ink">{icon}</div>}
      <p className="text-subheading font-bold">{title}</p>
      {description && <p className="max-w-sm text-body-sm text-slate">{description}</p>}
      {action}
    </div>
  );
}

export function ErrorState({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <div role="alert" className="flex flex-col items-center gap-3 rounded-card border border-ink px-6 py-10 text-center">
      <p className="text-subheading font-bold">No pudimos cargar esto</p>
      <p className="text-body-sm text-slate">{message}</p>
      {onRetry && (
        <Button variant="outline" size="sm" onClick={onRetry}>
          Reintentar
        </Button>
      )}
    </div>
  );
}

/** Encabezado de sección (Section Heading Block de DESIGN.md). */
export function SectionHeading({
  title,
  description,
  action,
}: {
  title: string;
  description?: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
      <div>
        <h1 className="text-heading font-bold">{title}</h1>
        {description && <p className="mt-1 max-w-2xl text-body text-charcoal">{description}</p>}
      </div>
      {action && <div className="flex flex-wrap items-center gap-2">{action}</div>}
    </div>
  );
}

/** Interruptor accesible (switch). */
export function Switch({
  checked,
  onChange,
  label,
  disabled,
}: {
  checked: boolean;
  onChange: (v: boolean) => void;
  label: string;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={cn(
        'relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-pill border transition-colors duration-150 disabled:opacity-40',
        checked ? 'border-ink bg-ink' : 'border-stone bg-paper',
      )}
    >
      <span
        className={cn(
          'inline-block h-4 w-4 rounded-full transition-transform duration-150',
          checked ? 'translate-x-6 bg-paper' : 'translate-x-1 bg-stone',
        )}
      />
    </button>
  );
}
