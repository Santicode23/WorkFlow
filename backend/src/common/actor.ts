/**
 * Quién provoca un cambio. Si `automation` es true el cambio lo hizo una regla;
 * `depth` evita cadenas infinitas de reglas que se disparan entre sí.
 */
export interface Actor {
  userId: string | null;
  automation?: boolean;
  ruleName?: string;
  depth?: number;
}

export const userActor = (userId: string): Actor => ({ userId, depth: 0 });
