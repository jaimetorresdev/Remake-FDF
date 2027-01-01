import {createRequire} from 'node:module';
import assert from 'node:assert/strict';
const require=createRequire(import.meta.url);
// Solo una base nueva destinada a pruebas, explícitamente separada.
for (const key of ['DATABASE_URL','DIRECT_URL']) {
  const u=new URL(process.env[key]);
  assert.equal(u.pathname,'/futgenesis_demo','Usa una base desechable futgenesis_demo');
}
const db=require('../dist/db/prisma').default;
try {
  await db.$transaction(async tx=>{
    assert.equal(await tx.club.count(),0,'La base ya contiene clubes');
    assert.equal(await tx.user.count(),0,'La base ya contiene usuarios');
    assert.equal(await tx.season.count(),0,'La base ya contiene temporadas');
    const season=await tx.season.create({data:{name:'Genesis 01',year:2027,isActive:true,
      startDate:new Date('2027-01-01'),endDate:new Date('2027-06-30')}});
    const league=await tx.competition.create({data:{seasonId:season.id,name:'Liga de los Cuatro Puertos',
      shortName:'L4P',type:'league',country:'España',tier:2}});
    const defs=[['Brumacosta','BRU','Costa Bruma'],['Velaumbría','VEL','Vela Umbría'],['Luzsalina','LUZ','Luz Salina'],['Montealbar','MON','Monte Albar']];
    const clubs=[];
    for (const [i,[name,shortName,city]] of defs.entries()){
      const club=await tx.club.create({data:{name,shortName,city,country:'España',reputation:45,
        cash:2000000,budget:2000000,badge:'⚽'}});
      clubs.push(club);
      await tx.standing.create({data:{clubId:club.id,competitionId:league.id}});
      const positions=['POR','DEF','DEF','DEF','DEF','MED','MED','MED','MED','DEL','DEL','POR','DEF','MED','DEL','DEF','MED','DEL'];
      await tx.player.createMany({data:positions.map((position,j)=>({
        clubId:club.id,name:name+' Jugador '+(j+1),nationality:'España',age:19+(j*3+i)%14,
        squadNumber:j+1,position,isStarter:j<11,
        passing:60+(i+j)%9,tackling:60+(i+j*2)%9,shooting:60+(i+j*3)%9,
        organization:64,unmarking:64,finishing:64,dribbling:64,goalkeeping:position==='POR'?72:20,
        fitness:95,experience:60,marketValue:500000,wage:2000,salary:2000,
      }))});
    }
    const rounds=[[[0,1],[2,3]],[[0,2],[3,1]],[[0,3],[1,2]]];
    for(let i=0;i<6;i++){
      const day=await tx.matchday.create({data:{competitionId:league.id,number:i+1}});
      await tx.match.createMany({data:rounds[i%3].map(([a,b])=>({
        matchdayId:day.id,homeClubId:clubs[i<3?a:b].id,awayClubId:clubs[i<3?b:a].id,
      }))});
    }
    await tx.gameState.create({data:{seasonId:season.id,inGameDate:new Date('2027-01-01T00:00:00Z'),
      nextTickAt:new Date(Date.now()+3600000)}});
    console.log('Demo original: 4 clubes, 72 jugadores, 6 jornadas, 12 partidos');
  });
} finally { await db.$disconnect(); }
