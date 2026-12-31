// Proceso de una sola ejecución. El reloj deportivo se conserva en PostgreSQL.
import prisma from './db/prisma';
import { gameService, computeNextTick } from './modules/game/game.service';
import { masterService } from './modules/master/master.service';
import { closeTickZeroCache } from './lib/tickZeroCache';
import { env } from './config/env';

async function main() {
  if (env.tickEnabled || process.env.TICK_QUEUE?.toLowerCase() === 'on')
    throw new Error('Configurar TICK_ENABLED=false y TICK_QUEUE=off en API y proceso externo');
  if (!process.env.TZ) throw new Error('Configurar TZ igual que en el servidor');
  const settings = await masterService.getSettings();
  if (settings.featureFlags.tick === false) return;
  const state = await prisma.gameState.findFirst({ where: { isActive: true } });
  if (!state) throw new Error('Sin partida activa');
  if (!state.nextTickAt) {
    if (state.isLocked || await prisma.tickRun.findFirst({ where: { status: 'running' } }))
      throw new Error('Calendario incompleto durante un turno pendiente');
    const nextTickAt = computeNextTick(new Date(), settings.turnHours);
    await prisma.gameState.updateMany({
      where: { id: state.id, isActive: true, isLocked: false, nextTickAt: null },
      data: { nextTickAt },
    });
    console.log('Calendario inicializado', nextTickAt.toISOString());
    return;
  }
  if (state.nextTickAt > new Date()) return;
  if (!env.engineUrl) throw new Error('Falta ENGINE_URL para el motor oficial');
  const response = await fetch(env.engineUrl.replace(/\/+$/, '') + '/health', {signal: AbortSignal.timeout(10000)});
  if (!response.ok) throw new Error('Motor no disponible antes de iniciar el turno');
  console.log(await gameService.processTick(true));
}

main().finally(async () => {
  try { await closeTickZeroCache(); } finally { await prisma.$disconnect(); }
}).then(() => process.exit(0), err => {
  console.error('[tick:execute]', err);
  process.exit(1);
});
