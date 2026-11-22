'use client';

import { useMemo, useRef, useState } from 'react';
import { Avatar, Textarea, cn } from './ui';

/**
 * Textarea con autocompletado de @menciones. Inserta el token
 * @[Nombre](userId), que el backend reconoce para notificar.
 */
export function MentionTextarea({
  value,
  onChange,
  members,
  onSubmit,
  placeholder,
}: {
  value: string;
  onChange: (v: string) => void;
  members: { id: string; name: string }[];
  onSubmit?: () => void;
  placeholder?: string;
}) {
  const ref = useRef<HTMLTextAreaElement>(null);
  const [query, setQuery] = useState<string | null>(null);
  const [active, setActive] = useState(0);

  const matches = useMemo(
    () => (query === null ? [] : members.filter((m) => m.name.toLowerCase().includes(query.toLowerCase())).slice(0, 6)),
    [query, members],
  );

  const detect = (text: string, caret: number) => {
    const before = text.slice(0, caret);
    const m = before.match(/(?:^|\s)@([\p{L}\w]{0,20})$/u);
    setQuery(m ? m[1] : null);
    setActive(0);
  };

  const insert = (member: { id: string; name: string }) => {
    const el = ref.current;
    if (!el) return;
    const caret = el.selectionStart;
    const before = value.slice(0, caret).replace(/@([\p{L}\w]{0,20})$/u, `@[${member.name}](${member.id}) `);
    const next = before + value.slice(caret);
    onChange(next);
    setQuery(null);
    requestAnimationFrame(() => {
      el.focus();
      el.setSelectionRange(before.length, before.length);
    });
  };

  return (
    <div className="relative">
      <Textarea
        ref={ref}
        rows={3}
        value={value}
        placeholder={placeholder}
        aria-label="Comentario"
        onChange={(e) => {
          onChange(e.target.value);
          detect(e.target.value, e.target.selectionStart);
        }}
        onKeyDown={(e) => {
          if (matches.length) {
            if (e.key === 'ArrowDown') return (e.preventDefault(), setActive((a) => (a + 1) % matches.length));
            if (e.key === 'ArrowUp') return (e.preventDefault(), setActive((a) => (a - 1 + matches.length) % matches.length));
            if (e.key === 'Enter' || e.key === 'Tab') return (e.preventDefault(), insert(matches[active]));
            if (e.key === 'Escape') return setQuery(null);
          }
          if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) onSubmit?.();
        }}
      />
      {matches.length > 0 && (
        <ul role="listbox" aria-label="Mencionar a" className="animate-pop-in absolute left-2 top-full z-10 mt-1 w-64 rounded-card border border-ink bg-paper p-1">
          {matches.map((m, i) => (
            <li key={m.id} role="option" aria-selected={i === active}>
              <button
                type="button"
                onMouseDown={(e) => (e.preventDefault(), insert(m))}
                className={cn('flex w-full cursor-pointer items-center gap-2 rounded-small px-2 py-1.5 text-left text-body-sm', i === active && 'bg-ash')}
              >
                <Avatar user={{ id: m.id, name: m.name, email: '' }} size={22} />
                {m.name}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/** Muestra @[Nombre](id) como "@Nombre" resaltado. */
export function renderMentions(body: string) {
  const parts = body.split(/(@\[[^\]]+\]\([a-z0-9]+\))/g);
  return parts.map((p, i) => {
    const m = p.match(/^@\[([^\]]+)\]\(([a-z0-9]+)\)$/);
    return m ? (
      <strong key={i} className="rounded-small bg-ash px-1">
        @{m[1]}
      </strong>
    ) : (
      <span key={i}>{p}</span>
    );
  });
}
