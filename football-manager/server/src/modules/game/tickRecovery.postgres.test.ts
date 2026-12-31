import { randomInt } from 'node:crypto';
import { expect, it, vi } from 'vitest';
import prisma from '../../db/prisma';
import { atomicStep, guardedStep } from '../../lib/tickIdempotency';

const testDb = /^postgres(?:ql)?:\/\/[^/]+\/managerfdf_test(?:\?|$)/.test(process.env.DATABASE_URL ?? '');

it.skipIf(!testDb)('revierte, arbitra dos intentos y conserva la jornada tras un corte', async () => {
  const { id } = await prisma.tickRun.create({
    data: { turn: -randomInt(1, 2_000_000_000), status: 'test' },
  });
  const where = { tickRunId: id };
  try {
    await expect(atomicStep(id, 'probe', async tx => {
      await tx.tickStep.create({ data: { ...where, step: 'effect', status: 'done' } });
      throw new Error('corte');
    })).rejects.toThrow('corte');
    expect(await prisma.tickStep.count({ where })).toBe(0);

    const attempt = () => atomicStep(id, 'probe', async tx => {
      await tx.tickStep.create({ data: { ...where, step: 'effect', status: 'done' } });
    });
    await Promise.all([attempt(), attempt()]);
    expect(await prisma.tickStep.count({ where })).toBe(2);

    const simulate = vi.fn(async () => ({ matchIds: [17, 18] }));
    await guardedStep(id, 'matches', simulate);
    expect(await guardedStep(id, 'matches', simulate)).toEqual({ matchIds: [17, 18] });
    expect(simulate).toHaveBeenCalledTimes(1);

    await expect(guardedStep(id, 'finance', async () => { throw new Error('corte'); }))
      .rejects.toThrow('corte');
    await expect(guardedStep(id, 'finance', simulate)).rejects.toThrow('Revisar');
    expect(simulate).toHaveBeenCalledTimes(1);
  } finally {
    await prisma.tickRun.delete({ where: { id } });
  }
}, 20000);
