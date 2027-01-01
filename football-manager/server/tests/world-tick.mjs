import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {spawn} from 'node:child_process';
assert.equal(process.env.GITHUB_ACTIONS,'true');
for(const key of ['DATABASE_URL','DIRECT_URL']){
  const url=new URL(process.env[key]);
  assert.equal(url.hostname,'localhost');
  assert.equal(url.pathname,'/futgenesis_demo');
}
const require=createRequire(import.meta.url);
const db=require('../dist/db/prisma').default;
const tick=()=>new Promise((resolve,reject)=>{
  const child=spawn(process.execPath,['dist/runDueTick.js'],{
    env:{...process.env,TICK_ENABLED:'false',TICK_QUEUE:'off',TZ:'Europe/Madrid'},
    stdio:'inherit',
  });
  const timer=setTimeout(()=>{child.kill();reject(Error('Timeout regidor'));},90000);
  child.on('error',err=>{clearTimeout(timer);reject(err)});
  child.on('exit',code=>{clearTimeout(timer);code===0?resolve():reject(Error('Regidor salió con '+code))});
});
try {
  const state=await db.gameState.findFirstOrThrow({where:{isActive:true}});
  await db.gameState.update({where:{id:state.id},data:{nextTickAt:new Date(Date.now()-1000)}});
  await Promise.all([tick(),tick()]);
  const updated=await db.gameState.findUnique({where:{id:state.id}});
  assert.equal(updated.turn,state.turn+1);
  // Si el disparo ocurrió justo antes de una cita, el segundo podría reclamar
  // la cita siguiente. La instancia de CI usa el horario almacenado al reclamar.
  assert.equal(updated.isLocked,false);
  assert.equal(await db.tickRun.count({where:{status:'completed',turn:updated.turn}}),1);
  assert.equal(await db.match.count({where:{status:'played'}}),2);
  assert.equal(await db.match.count({where:{status:'scheduled'}}),10);
  const standings=await db.standing.findMany();
  assert.ok(standings.every(s=>s.played===1));
  assert.equal(standings.reduce((n,s)=>n+s.goalsFor,0),standings.reduce((n,s)=>n+s.goalsAgainst,0));
  await tick();
  assert.equal((await db.gameState.findUnique({where:{id:state.id}})).turn,updated.turn);
  console.log('OK jornada real, dos disparos, 2 partidos, clasificación coherente y turno único');
  // Recorrer los días de descanso y copa hasta completar las 6 jornadas.
  let processed=1;
  while(await db.match.count({where:{status:'scheduled'}})) {
    assert.ok(processed<20,'Calendario no completado tras 20 turnos');
    const before=await db.gameState.findFirstOrThrow({where:{isActive:true}});
    await db.gameState.update({where:{id:before.id},data:{nextTickAt:new Date(Date.now()-1000)}});
    await tick();
    const after=await db.gameState.findUnique({where:{id:before.id}});
    assert.equal(after.turn,before.turn+1);
    assert.equal(after.isLocked,false);
    processed++;
  }
  assert.equal(await db.match.count({where:{status:'played'}}),12);
  const table=await db.standing.findMany();
  assert.ok(table.every(s=>s.played===6));
  assert.equal(table.reduce((n,s)=>n+s.goalsFor,0),table.reduce((n,s)=>n+s.goalsAgainst,0));
  assert.ok(table.every(s=>s.won+s.drawn+s.lost===s.played));
  assert.equal(await db.tickRun.count({where:{status:'completed'}}),processed);
  assert.equal(await db.tickRun.count({where:{status:'running'}}),0);
  assert.equal(await db.tickStep.count({where:{status:{not:'done'}}}),0);
  console.log('OK calendario completo, 12 partidos, 6 jornadas y '+processed+' turnos confirmados');
} finally {await db.$disconnect()}
