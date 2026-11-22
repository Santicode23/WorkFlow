import { createParamDecorator, ExecutionContext, SetMetadata } from '@nestjs/common';

export const IS_PUBLIC = 'isPublic';
/** Marca un endpoint como accesible sin JWT. */
export const Public = () => SetMetadata(IS_PUBLIC, true);

/** Usuario autenticado (clase para que exista en runtime y funcione con decoradores). */
export class AuthUser {
  id!: string;
  email!: string;
  name!: string;
}

/** Inyecta el usuario autenticado (payload del JWT). */
export const CurrentUser = createParamDecorator(
  (_: unknown, ctx: ExecutionContext): AuthUser => ctx.switchToHttp().getRequest().user,
);
