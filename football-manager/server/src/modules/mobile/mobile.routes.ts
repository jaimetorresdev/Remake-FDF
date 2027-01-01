import type { FastifyInstance } from 'fastify';
import { createHash } from 'node:crypto';
import type { Prisma, Match, MatchBoard } from '@prisma/client';
import { z } from 'zod';
import prisma from '../../db/prisma';
import { authenticate } from '../../middleware/auth';
import { isPlayerEligible } from '../simulation/engineClient';

import {assignments, fits, layout, readBoard} from './positions';

const id = z.number().int().positive().max(2147483647);
const level = z.number().int().min(0).max(100);
const minute = z.number().int().min(1).max(90);
const changes = z.array(z.object({
  fromMin:minute, toMin:minute, condition:z.enum(['any','winning','drawing','losing']),
  outId:id, inId:id,
}).strict().refine(r=>r.fromMin<=r.toMin)).max(3);
const formations = ['4-4-2','4-3-3','4-2-3-1','3-5-2','3-4-3','5-3-2','5-4-1','4-5-1','4-1-2-1-2'] as const;
const plan = z.object({
  matchId:id, revision:z.string().length(64), formation:z.enum(formations),
  pressing:level, tempo:level, width:level, construction:level, destruction:level,
  subs:changes.nullable(), assignments:assignments.nullable().optional(),
}).strict();

function ownPlan(match:Match, home:boolean, board?:MatchBoard) {
  const values = home ? {
    formation:match.homeFormation, pressing:match.homePressing, tempo:match.homeTempo,
    width:match.homeWidth, construction:match.homeConstruction, destruction:match.homeDestruction,
  } : {
    formation:match.awayFormation, pressing:match.awayPressing, tempo:match.awayTempo,
    width:match.awayWidth, construction:match.awayConstruction, destruction:match.awayDestruction,
  };
  const raw = home ? match.homeSubsLogic : match.awaySubsLogic;
  let subs: z.infer<typeof changes> | null = null;
  try {
    const parsed=changes.safeParse(JSON.parse(raw ?? '[]'));
    if(parsed.success) subs=parsed.data;
  } catch { /* Conservar reglas anteriores sin reinterpretarlas. */ }
  const revision=createHash('sha256').update(JSON.stringify([match.id,home,values,raw,board?.managerId,board?.formation,board?.assignments])).digest('hex');
  return {...values,matchId:match.id,revision,subs,assignments:readBoard(board,values.formation)};
}

const selection = z.object({
  plan:plan.optional(), clubId: id, gameId: id, turn: id, previous: z.array(id).max(500),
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
        include:{boards:{where:{clubId:club.id,managerId}},homeClub:{select:{id:true,name:true}},awayClub:{select:{name:true}},
          matchday:{select:{number:true,competition:{select:{name:true}}}}},
      });
      return { club,game,match:match && {
        homeClub:match.homeClub,awayClub:match.awayClub,matchday:match.matchday,
        plan:ownPlan(match,match.homeClubId===club.id,match.boards[0]),formations,layouts:Object.fromEntries(formations.map(f=>[f,layout(f)])),
      },players:await squad(tx,club.id,game.inGameDate) };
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
      const tactic=parsed.data.plan;
      if(tactic) {
        await tx.$queryRaw`SELECT id FROM "Match" WHERE id=${tactic.matchId} FOR UPDATE`;
        const match=await tx.match.findFirst({where:{id:tactic.matchId,status:'scheduled',
          OR:[{homeClubId:clubId},{awayClubId:clubId}],
          matchday:{competition:{type:'league',season:{gameStates:{some:{id:gameId}}}}}},include:{boards:{where:{clubId,managerId}}}});
        if(!match) return 409;
        const home=match.homeClubId===clubId;
        const current=ownPlan(match,home,match.boards[0]);
        if(tactic.revision!==current.revision) return 409;
        if((current.subs===null)!==(tactic.subs===null)) return 422;
        if(tactic.assignments && !fits(tactic.formation,tactic.assignments,chosen)) return 422;
        const used=new Set<number>();
        for(const rule of tactic.subs??[]) {
          const off=chosen.find(p=>p.id===rule.outId);
          const on=players.find(p=>p.id===rule.inId);
          if(!off || !on || on.unavailable || starters.includes(on.id) || off.keeper!==on.keeper ||
            used.has(off.id) || used.has(on.id)) return 422;
          used.add(off.id);
          used.add(on.id);
        }
        const {formation,pressing,tempo,width,construction,destruction,subs}=tactic;
        await tx.match.update({where:{id:match.id},data:home?{
          homeFormation:formation,homePressing:pressing,homeTempo:tempo,homeWidth:width,
          homeConstruction:construction,homeDestruction:destruction,
          ...(subs===null?{}:{homeSubsLogic:JSON.stringify(subs)}),
        }:{
          awayFormation:formation,awayPressing:pressing,awayTempo:tempo,awayWidth:width,
          awayConstruction:construction,awayDestruction:destruction,
          ...(subs===null?{}:{awaySubsLogic:JSON.stringify(subs)}),
        }});
        if(tactic.assignments) {
          const values={managerId,formation,assignments:JSON.stringify(tactic.assignments)};
          await tx.matchBoard.upsert({
            where:{matchId_clubId:{matchId:match.id,clubId}},
            create:{matchId:match.id,clubId,...values},update:values,
          });
        } else if(tactic.assignments===null) {
          await tx.matchBoard.deleteMany({where:{matchId:match.id,clubId,managerId}});
        }
      }
      await tx.player.updateMany({where:{clubId,isStarter:true,id:{notIn:starters}},data:{isStarter:false}});
      await tx.player.updateMany({where:{clubId,id:{in:starters}},data:{isStarter:true}});
      return 200;
    });
    if (result!==200) return reply.code(result).send({error:'No se guardó el once'});
    return {starters};
  });
}
