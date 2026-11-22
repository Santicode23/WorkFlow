import Link from 'next/link';

/** Pantalla de acceso: banda negra con titular display + formulario. */
export function AuthShell({ children, headline }: { children: React.ReactNode; headline?: string[] }) {
  const lines = headline ?? ['Planea.', 'Automatiza.', 'Entrega.'];
  return (
    <main className="grid min-h-dvh lg:grid-cols-[1.1fr_1fr]">
      <section className="on-dark relative flex flex-col justify-between bg-ink px-6 py-8 text-paper lg:px-16 lg:py-14">
        <Link href="/" className="flex items-center gap-2 text-subheading font-bold uppercase">
          <Logo inverted /> Taskmaster
        </Link>
        <div className="my-14 lg:my-0">
          <h1 className="font-display text-[80px] uppercase leading-[0.83] lg:text-display">
            {lines.map((l) => (
              <span key={l} className="block">
                {l}
              </span>
            ))}
          </h1>
          <p className="mt-8 max-w-md text-subheading text-concrete">
            Sprints, backlog y tableros para tu equipo, con reglas que mueven el trabajo por ti y alertas push en el móvil.
          </p>
        </div>
        <p className="text-caption text-stone">Cómputo en la Nube · Proyecto final</p>
      </section>
      <section className="flex items-center justify-center px-4 py-12 sm:px-10">
        <div className="w-full max-w-sm">{children}</div>
      </section>
    </main>
  );
}

export function Logo({ inverted, size = 28 }: { inverted?: boolean; size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden>
      <rect width="32" height="32" rx="8" fill={inverted ? '#fff' : '#000'} />
      <path d="M9 10h14M16 10v13" stroke={inverted ? '#000' : '#fff'} strokeWidth="3.5" strokeLinecap="round" />
      <circle cx="23" cy="22" r="2.5" fill={inverted ? '#000' : '#fff'} />
    </svg>
  );
}
