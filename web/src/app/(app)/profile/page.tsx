'use client';

import { useState } from 'react';
import { toast } from 'sonner';
import { Avatar, Button, Field, Input, SectionHeading } from '@/components/ui';
import { errorMessage, patch, post } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import type { User } from '@/lib/types';

export default function ProfilePage() {
  const { user, setUser } = useAuth();
  const [name, setName] = useState(user?.name ?? '');
  const [pw, setPw] = useState({ currentPassword: '', newPassword: '' });
  const [busy, setBusy] = useState(false);

  return (
    <main className="mx-auto w-full max-w-2xl px-4 py-10">
      <SectionHeading title="Mi perfil" />
      <section className="mb-8 flex items-center gap-5 rounded-card bg-ink p-6 text-paper">
        <Avatar user={user} size={72} className="bg-paper text-ink" />
        <div>
          <p className="text-heading-sm font-bold">{user?.name}</p>
          <p className="text-body-sm text-concrete">{user?.email}</p>
        </div>
      </section>

      <form
        className="mb-8 flex flex-col gap-4 rounded-card border border-concrete p-6"
        onSubmit={async (e) => {
          e.preventDefault();
          try {
            const u = await patch<User>('/me', { name });
            setUser(u);
            toast.success('Perfil actualizado');
          } catch (err) {
            toast.error(errorMessage(err));
          }
        }}
      >
        <h2 className="text-subheading font-bold">Datos</h2>
        <Field label="Nombre" htmlFor="pname">
          <Input id="pname" value={name} onChange={(e) => setName(e.target.value)} />
        </Field>
        <Button type="submit" className="self-end">
          Guardar
        </Button>
      </form>

      <form
        className="flex flex-col gap-4 rounded-card border border-concrete p-6"
        onSubmit={async (e) => {
          e.preventDefault();
          setBusy(true);
          try {
            await post('/me/password', pw);
            setPw({ currentPassword: '', newPassword: '' });
            toast.success('Contraseña actualizada. Las demás sesiones se cerraron.');
          } catch (err) {
            toast.error(errorMessage(err));
          } finally {
            setBusy(false);
          }
        }}
      >
        <h2 className="text-subheading font-bold">Cambiar contraseña</h2>
        <Field label="Contraseña actual" htmlFor="pcur">
          <Input id="pcur" type="password" autoComplete="current-password" value={pw.currentPassword} onChange={(e) => setPw({ ...pw, currentPassword: e.target.value })} />
        </Field>
        <Field label="Nueva contraseña" htmlFor="pnew" hint="Mínimo 8 caracteres">
          <Input id="pnew" type="password" autoComplete="new-password" value={pw.newPassword} onChange={(e) => setPw({ ...pw, newPassword: e.target.value })} />
        </Field>
        <Button type="submit" loading={busy} className="self-end" disabled={pw.newPassword.length < 8 || !pw.currentPassword}>
          Actualizar
        </Button>
      </form>
    </main>
  );
}
