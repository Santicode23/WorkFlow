'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { Suspense, useState } from 'react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { AuthShell } from '@/components/auth-shell';
import { Button, Field, Input } from '@/components/ui';
import { errorMessage } from '@/lib/api';
import { useAuth } from '@/lib/auth';

const schema = z.object({
  name: z.string().trim().min(2, 'Escribe tu nombre'),
  email: z.string().email('Escribe un correo válido'),
  password: z.string().min(8, 'Mínimo 8 caracteres'),
});

function RegisterForm() {
  const { register: signUp } = useAuth();
  const router = useRouter();
  const params = useSearchParams();
  const invite = params.get('invite') ?? undefined;
  const [error, setError] = useState<string | null>(null);
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<z.infer<typeof schema>>({
    resolver: zodResolver(schema),
    defaultValues: { email: params.get('email') ?? '' },
  });

  const onSubmit = handleSubmit(async (v) => {
    setError(null);
    try {
      const r = await signUp(v.name, v.email, v.password, invite);
      router.replace(r.joinedProjectId ? `/projects/${r.joinedProjectId}` : '/projects');
    } catch (e) {
      setError(errorMessage(e));
    }
  });

  return (
    <form onSubmit={onSubmit} noValidate className="flex flex-col gap-5">
      <div>
        <h2 className="text-heading font-bold">Crea tu cuenta</h2>
        <p className="mt-1 text-body-sm text-slate">
          {invite ? 'Al registrarte te unirás al proyecto al que te invitaron.' : 'Empieza a organizar a tu equipo en minutos.'}
        </p>
      </div>
      {error && (
        <p role="alert" className="rounded-card border border-ink px-4 py-3 text-body-sm font-bold">
          {error}
        </p>
      )}
      <Field label="Nombre" htmlFor="name" error={errors.name?.message}>
        <Input id="name" autoComplete="name" aria-invalid={!!errors.name} {...register('name')} />
      </Field>
      <Field label="Correo" htmlFor="email" error={errors.email?.message}>
        <Input id="email" type="email" autoComplete="email" aria-invalid={!!errors.email} readOnly={!!invite && !!params.get('email')} {...register('email')} />
      </Field>
      <Field label="Contraseña" htmlFor="password" error={errors.password?.message} hint="Mínimo 8 caracteres">
        <Input id="password" type="password" autoComplete="new-password" aria-invalid={!!errors.password} {...register('password')} />
      </Field>
      <Button type="submit" loading={isSubmitting} className="mt-2 w-full">
        Crear cuenta
      </Button>
      <p className="text-center text-body-sm text-slate">
        ¿Ya tienes cuenta?{' '}
        <Link href={invite ? `/invite/${invite}` : '/login'} className="font-bold text-ink underline underline-offset-4">
          Inicia sesión
        </Link>
      </p>
    </form>
  );
}

export default function RegisterPage() {
  return (
    <AuthShell headline={['Tu equipo.', 'Tu flujo.', 'Sin fricción.']}>
      <Suspense>
        <RegisterForm />
      </Suspense>
    </AuthShell>
  );
}
