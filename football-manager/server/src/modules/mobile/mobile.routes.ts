import type { FastifyInstance } from 'fastify';
import type { Prisma } from '@prisma/client';
import { z } from 'zod';
import prisma from '../../db/prisma';
import { authenticate } from '../../middleware/auth';
import { isPlayerEligible } from '../simulation/engineClient';

const id = z.number().int().positive().max(2147483647);
const selection = z.object({
  clubId: id, gameId: id, turn: id, previous: z.array(id).max(500),
  starters: z.array(id).length(11).refine(ids => new Set(ids).size === 11),
}).strict();

async function squad(tx: Prisma.TransactionClient, clubId: number, date: Date) {
  const players = await tx.player.findMany({
    where: { clubId }, orderBy: { id: 'asc' },
    select: {
      id:true, name:true, age:true, position:true, detailedPosition:true, squadNumber:true,
      fitness:true, morale:true, isStarter:true, suspendedMatches:true, injuredUntil:true,
      injuries:{ where:{weeksLeft:{gt:0}}, select:{weeksLeft:true} },
      suspensions:{ where:{matches:{gt:0}}, select:{matches:true} },
    },
  });
  return players.map(p => {
    const { injuries, suspensions, suspendedMatches, injuredUntil, ...info } = p;
    const unavailable = p.squadNumber == null ? 'Sin dorsal' :
      isPlayerEligible(p,date) ? null : suspendedMatches || suspensions.length ? 'Sanción' : 'Lesión';
    return { ...info, unavailable, keeper: ['PO','POR','GK'].includes(p.position.toUpperCase()) };
  });
}

export async function mobileRoutes(app: FastifyInstance) {
  app.addHook('preHandler',authenticate);
  app.get('/team',async (request,reply) => {
    const {managerId,userId} = request.user;
    const data = await prisma.$transaction(async tx => {
      const manager = await tx.manager.findFirst({where:{id:managerId,userId},
        select:{club:{select:{id:true,name:true,city:true,cash:true,fans:true}}}});
      if (!manager?.club) return null;
      const game = await tx.gameState.findFirst({where:{isActive:true},
        select:{id:true,turn:true,seasonWeek:true,inGameDate:true,nextTickAt:true,isLocked:true,seasonId:true}});
      if (!game) return false;
      const club = manager.club;
      const match = await tx.match.findFirst({
        where:{status:'scheduled',OR:[{homeClubId:club.id},{awayClubId:club.id}],
          matchday:{competition:{seasonId:game.seasonId,type:'league'}}},
        orderBy:[{matchday:{number:'asc'}},{id:'asc'}],
        select:{homeClub:{select:{id:true,name:true}},awayClub:{select:{name:true}},
          matchday:{select:{number:true,competition:{select:{name:true}}}}},
      });
      return { club,game,match,players:await squad(tx,club.id,game.inGameDate) };
    },{isolationLevel:'RepeatableRead'});
    if (data===null) return reply.code(403).send({error:'Sin club'});
    if (!data) return reply.code(503).send({error:'Sin temporada activa'});
    return data;
  });

  app.post('/lineup',async (request,reply) => {
    const parsed = selection.safeParse(request.body);
    if (!parsed.success) return reply.code(400).send({error:'Once inválido'});
    const {clubId,gameId,turn,starters,previous} = parsed.data;
    const {managerId,userId} = request.user;
    const result = await prisma.$transaction(async tx => {
      // El regidor toma el bloqueo exclusivo de esta fila al empezar el turno.
      const [game] = await tx.$queryRaw<{inGameDate:Date}[]>
        `SELECT "inGameDate" FROM "GameState" WHERE id=${gameId} AND "isActive"
        AND NOT "isLocked" AND turn=${turn} FOR SHARE`;
      if (!game) return 409;
      const owner = await tx.$queryRaw<{id:number}[]>
        `SELECT id FROM "Manager" WHERE id=${managerId} AND "userId"=${userId}
        AND "clubId"=${clubId} FOR UPDATE`;
      if (!owner.length) return 403;
      await tx.$queryRaw`SELECT id FROM "Player" WHERE "clubId"=${clubId} ORDER BY id FOR UPDATE`;
      const players = await squad(tx,clubId,game.inGameDate);
      if (players.filter(p=>p.isStarter).map(p=>p.id).join() !== previous.join()) return 409;
      const chosen = players.filter(p=>starters.includes(p.id));
      if (chosen.length!==11 || chosen.some(p=>p.unavailable) || chosen.filter(p=>p.keeper).length!==1) return 422;
      await tx.player.updateMany({where:{clubId,isStarter:true,id:{notIn:starters}},data:{isStarter:false}});
      await tx.player.updateMany({where:{clubId,id:{in:starters}},data:{isStarter:true}});
      return 200;
    });
    if (result!==200) return reply.code(result).send({error:'No se guardó el once'});
    return {starters};
  });
}
