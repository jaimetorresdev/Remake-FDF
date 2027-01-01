import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import prisma from '../../db/prisma';
import { sortStandings, withHeadToHeadPoints } from '../game/standings';

const page = z.object({after:z.coerce.number().int().min(0).max(2147483647).default(0)}).strict();
const playerInfo = {id:true,name:true,age:true,position:true,detailedPosition:true,
  club:{select:{id:true,name:true}}} as const;

export function managementRoutes(app:FastifyInstance) {
  // Lectura deliberada fuera del vestuario: la clasificación puede revelar resultados.
  app.get('/management',async(request,reply)=>{
    const {userId,managerId}=request.user;
    const data=await prisma.$transaction(async tx=>{
      const manager=await tx.manager.findFirst({where:{id:managerId,userId},
        select:{club:{select:{id:true,cash:true,budget:true,stadiumCapacity:true,fans:true}}}});
      if(!manager?.club)return null;
      const club=manager.club;
      const game=await tx.gameState.findFirst({where:{isActive:true},select:{seasonId:true,inGameDate:true,isLocked:true}});
      if(!game)return false;
      const [payroll,finance,academy,standing,offers]=await Promise.all([
        tx.player.aggregate({where:{clubId:club.id},_sum:{wage:true},_count:true}),
        tx.financeSnapshot.findMany({where:{clubId:club.id},orderBy:[{week:'desc'},{id:'desc'}],
          take:12,select:{id:true,week:true,season:true,income:true,expenses:true,budget:true}}),
        tx.youthAcademy.findUnique({where:{clubId:club.id},select:{level:true,residences:true,facilities:true,budget:true,
          nextPlayerAt:true,youthPlayers:{orderBy:{id:'asc'},take:100,select:{id:true,age:true,talent:true,potential:true,attributes:true}},
          _count:{select:{youthPlayers:true}}}}),
        tx.standing.findFirst({where:{clubId:club.id,competition:{seasonId:game.seasonId,type:'league'}},
          orderBy:{competitionId:'asc'},select:{competitionId:true,groupName:true,competition:{select:{name:true}}}}),
        tx.transferOffer.findMany({where:{OR:[{fromClubId:club.id},{toClubId:club.id}],
          status:{in:['pending','agent_proposed','accepted_pending_window']}},
          orderBy:[{updatedAt:'desc'},{id:'desc'}],take:50,
          select:{id:true,fromClubId:true,toClubId:true,amount:true,status:true,player:{select:playerInfo},
            fromClub:{select:{name:true}},toClub:{select:{name:true}}}}),
      ]);
      let league=null;
      if(standing){
        const [rows,matches]=await Promise.all([
          tx.standing.findMany({where:{competitionId:standing.competitionId,groupName:standing.groupName},
            select:{clubId:true,club:{select:{name:true}},points:true,played:true,won:true,drawn:true,lost:true,goalsFor:true,goalsAgainst:true}}),
          tx.match.findMany({where:{status:'played',matchday:{competitionId:standing.competitionId}},
            select:{homeClubId:true,awayClubId:true,homeGoals:true,awayGoals:true}}),
        ]);
        league={name:standing.competition.name,rows:sortStandings(withHeadToHeadPoints(rows,matches))
          .map(({headToHeadPoints,...row},i)=>({...row,rank:i+1}))};
      }
      return {club,game,finance,payroll:{players:payroll._count,monthly:payroll._sum.wage??0},
        league,academy:academy&&{level:academy.level,residences:academy.residences,facilities:academy.facilities,
          budget:academy.budget,nextPlayerAt:academy.nextPlayerAt,total:academy._count.youthPlayers,
          players:academy.youthPlayers.map(({attributes,...player})=>{
            let name='Canterano',position='—';
            try{
              const a=JSON.parse(attributes);
              if(typeof a?.name==='string')name=a.name.slice(0,100);
              const pos=a?.detailedPosition??a?.position;
              if(typeof pos==='string')position=pos.slice(0,20);
            }catch{/* registros antiguos */}
            return {...player,name,position};
          })},offers};
    },{isolationLevel:'RepeatableRead'});
    if(data===null)return reply.code(403).send({error:'Sin club'});
    if(!data)return reply.code(503).send({error:'Sin temporada activa'});
    return data;
  });
  app.get('/market',async(request,reply)=>{
    const query=page.safeParse(request.query);
    if(!query.success)return reply.code(400).send({error:'Página inválida'});
    const {userId,managerId}=request.user;
    const manager=await prisma.manager.findFirst({where:{id:managerId,userId},select:{clubId:true}});
    if(!manager?.clubId)return reply.code(403).send({error:'Sin club'});
    const listings=await prisma.transferListing.findMany({
      where:{id:{gt:query.data.after}},orderBy:{id:'asc'},take:21,
      select:{id:true,price:true,type:true,player:{select:playerInfo}},
    });
    const data=listings.slice(0,20);
    return {data,next:listings.length>20?data[data.length-1].id:null};
  });
}
