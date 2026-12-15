import { BadRequestException, ValidationPipe } from '@nestjs/common';
import { BulkDto } from './issues.dto';

// Mismas opciones que main.ts
const pipe = new ValidationPipe({ whitelist: true, transform: true, transformOptions: { enableImplicitConversion: false } });
const parse = (body: unknown) => pipe.transform(body, { type: 'body', metatype: BulkDto }) as Promise<BulkDto>;

describe('BulkDto (edición múltiple del backlog)', () => {
  it.each([
    ['asignar responsable', { assigneeId: 'u1' }],
    ['quitar responsable', { assigneeId: null }],
    ['mover a un sprint', { sprintId: 's1' }],
    ['mover al backlog', { sprintId: null }],
    ['cambiar prioridad', { priority: 'HIGH' }],
  ])('conserva patch al %s', async (_, patch) => {
    const dto = await parse({ ids: ['i1'], patch });
    expect(dto.patch).toMatchObject(patch);
  });

  it.each([
    ['falta', undefined],
    ['es null', null],
    ['es un arreglo', []],
    ['trae una prioridad inválida', { priority: 'URGENTE' }],
  ])('responde 400 si patch %s', async (_, patch) => {
    await expect(parse({ ids: ['i1'], patch })).rejects.toBeInstanceOf(BadRequestException);
  });

  it('descarta campos que no se pueden editar', async () => {
    const dto = await parse({ ids: ['i1'], patch: { priority: 'LOW', reporterId: 'u9' } });
    expect(dto.patch).not.toHaveProperty('reporterId');
  });
});
