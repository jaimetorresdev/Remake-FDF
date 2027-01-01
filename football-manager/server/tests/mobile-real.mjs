import { createRequire } from 'node:module';
import {spawnSync} from 'node:child_process';
import { randomUUID } from 'node:crypto';
import assert from 'node:assert/strict';
import { session } from '../examples/futgenesis-session.mjs';
const require = createRequire(import.meta.url);
assert.equal(process.env.GITHUB_ACTIONS, 'true');
assert.equal(process.env.NODE_ENV, 'test');
for (const key of ['DATABASE_URL','DIRECT_URL']) {
  const url = new URL(process.env[key]);
  assert.equal(url.hostname,'localhost');
  assert.equal(url.pathname,'/managerfdf_test');
}
const db = require('../dist/db/prisma').default;
const app = require('fastify')();
try {
  await app.register(require('@fastify/jwt'), { secret: randomUUID() });
  await app.register(require('../dist/modules/auth/auth.routes').authRoutes, {prefix:'/api/auth'});
  await app.register(require('../dist/modules/onboarding/onboarding.routes').onboardingRoutes, {prefix:'/api/onboarding'});
  await app.register(require('../dist/modules/mobile/mobile.routes').mobileRoutes, {prefix:'/api/mobile'});
  await app.register(require('../dist/modules/academy/academy.routes').academyRoutes, {prefix:'/api/academy'});
  const addr = await app.listen({host:'127.0.0.1',port:0});
  const name = 'fg'+randomUUID().slice(0,8);
  const password = randomUUID();
  const season = await db.season.create({data:{name,year:2026,isActive:true}});
  const league = await db.competition.create({data:{
    seasonId:season.id,name,shortName:'FG',country:'ES',type:'league',
  }});
  const club = await db.club.create({data:{name,shortName:'FG',city:'Puerto',country:'ES',reputation:20}});
  await db.standing.create({data:{clubId:club.id,competitionId:league.id}});
  let token;
  const api = session('https://test.invalid', t => {token=t}, (url, opts) =>
    fetch(addr + new URL(url).pathname + new URL(url).search, opts));
  await api.register(name,name+'@example.invalid',password);
  await api.login(name,password);
  assert.equal((await api.me(token)).manager.clubId,null);
  assert.ok((await api.clubs(token)).some(c=>c.id===club.id));
  const before = token;
  await api.choose(token,club.id,'España','Normal');
  assert.notEqual(before,token);
  assert.equal(app.jwt.verify(token).clubId,club.id);
  assert.equal((await api.me(token)).manager.clubId,club.id);
  assert.equal(await db.managerContract.count({where:{clubId:club.id}}),1);
  await assert.rejects(api.me(before),{status:401});
  const claims=app.jwt.verify(token);
  const staleRole=app.jwt.sign({...claims,role:'admin'});
  await assert.rejects(api.me(staleRole),{status:401});
  const staleManager=app.jwt.sign({...claims,managerId:claims.managerId+100000});
  await assert.rejects(api.me(staleManager),{status:401});
  await db.user.update({where:{id:claims.userId},data:{tokenVersion:{increment:1}}});
  await assert.rejects(api.me(token),{status:401});
  await api.login(name,password);
  console.log('OK sesión móvil HTTP, JWT, contratación y perfil persistido');
  const state=await db.gameState.create({data:{seasonId:season.id}});
  const rival=await db.club.create({data:{name:name+'B',shortName:'FC',city:'Monte',country:'ES'}});
  const day=await db.matchday.create({data:{competitionId:league.id,number:1}});
  await db.match.create({data:{homeClubId:club.id,awayClubId:rival.id,matchdayId:day.id}});
  const player=(n)=>({clubId:club.id,name:'P'+n,nationality:'ES',age:23,
    position:n<=2?'POR':'DEF',squadNumber:n,goalkeeping:n===1?98:35});
  await db.player.createMany({data:[
    ...Array.from({length:13},(_,i)=>player(i+1)),
    {...player(14),suspendedMatches:1},
    {...player(15),injuredUntil:new Date('2099-01-01')},
    {...player(16),squadNumber:null},
  ]});
  await db.standing.create({data:{clubId:rival.id,competitionId:league.id,points:3,played:1,won:1,goalsFor:2}});
  const youth=await db.youthAcademy.upsert({where:{clubId:club.id},create:{clubId:club.id},
    update:{nextPlayerAt:null}});
  const rivalYouth=await db.youthAcademy.create({data:{clubId:rival.id}});
  await db.youthPlayer.create({data:{youthAcademyId:rivalYouth.id,talent:75,attributes:'{"name":"Privado"}'}});
  await db.financeSnapshot.createMany({data:[
    {clubId:club.id,week:1,season:name,budget:123,income:99},
    {clubId:rival.id,week:1,season:name,budget:99999,income:99999},
  ]});
  const listed=await db.player.create({data:{...player(1),clubId:rival.id,name:'En venta'}});
  const listing=await db.transferListing.create({data:{playerId:listed.id,price:80000}});
  const [snapshot,market]=await Promise.all([api.management(token),api.market(token)]);
  assert.equal(snapshot.club.id,club.id);
  assert.equal(snapshot.payroll.players,16);
  assert.equal(snapshot.payroll.monthly,32000);
  assert.ok(snapshot.finance.some(f=>f.income===99));
  assert.ok(!snapshot.finance.some(f=>f.income===99999));
  assert.equal(snapshot.league.rows[0].clubId,rival.id);
  assert.ok(!snapshot.academy.players.some(p=>p.name==='Privado'));
  assert.ok(market.data.some(l=>l.id===listing.id));
  assert.ok(!Object.hasOwn(market.data.find(l=>l.id===listing.id).player,'potential'));
  assert.ok(!(await api.market(token,listing.id)).data.some(l=>l.id===listing.id));
  await assert.rejects(api.market(token,-1),{status:400});
  const initial=await db.youthPlayer.count({where:{youthAcademyId:youth.id}});
  await db.gameState.update({where:{id:state.id},data:{isLocked:true}});
  await assert.rejects(api.nextYouth(token),{status:400});
  await db.gameState.update({where:{id:state.id},data:{isLocked:false}});
  const youthResults=await Promise.allSettled([api.nextYouth(token),api.nextYouth(token)]);
  assert.equal(youthResults.filter(r=>r.status==='fulfilled').length,1);
  assert.equal(await db.youthPlayer.count({where:{youthAcademyId:youth.id}}),initial+1);
  await assert.rejects(api.nextYouth(token),{status:400});
  assert.equal((await api.management(token)).academy.total,initial+1);
  console.log('OK gestión privada, clasificación, anuncios paginados y cantera sin generación duplicada');
  const team=await api.team(token);
  assert.equal(team.match.awayClub.name,rival.name);
  const number=n=>team.players.find(p=>p.squadNumber===n).id;
  const starters=Array.from({length:11},(_,i)=>number(i+2));
  const body={clubId:club.id,turn:state.turn,gameId:state.id,previous:[],starters};
  const save=patch=>api.saveLineup(token,{...body,...patch});
  await assert.rejects(save({clubId:rival.id}),{status:403});
  await assert.rejects(save({starters:starters.slice(1)}),{status:400});
  await assert.rejects(save({starters:[starters[1],...starters.slice(1)]}),{status:400});
  for(const n of [1,14,15,null]){
    await assert.rejects(save({starters:[...starters.slice(0,-1),number(n)]}),{status:422});
  }
  await assert.rejects(save({starters:[number(13),...starters.slice(1)]}),{status:422});
  await db.gameState.update({where:{id:state.id},data:{isLocked:true}});
  await assert.rejects(save({}),{status:409});
  await db.gameState.update({where:{id:state.id},data:{isLocked:false}});
  const results=await Promise.allSettled([save({}),save({})]);
  assert.equal(results.filter(r=>r.status==='fulfilled').length,1);
  assert.equal(results.find(r=>r.status==='rejected').reason.status,409);
  const saved=await api.team(token);
  assert.deepEqual(saved.players.filter(p=>p.isStarter).map(p=>p.id),starters);
  const {buildRoster}=require('../dist/modules/simulation/engineClient');
  const raw=await db.player.findMany({where:{clubId:club.id}});
  const xi=buildRoster(raw,undefined,state.inGameDate).filter(p=>p.isStarter).map(p=>Number(p.id));
  assert.deepEqual(new Set(xi),new Set(starters));
  console.log('OK panel, once, acceso, bajas, bloqueo, concurrencia y portero elegido');
  const original=saved.match.plan;
  const rule={fromMin:65,toMin:90,condition:'losing',outId:number(3),inId:number(13)};
  const board=starters.map((playerId,i)=>({playerId,role:i===0?'portero_libero':null}));
  const plan={...original,formation:'4-3-3',pressing:75,subs:[rule],assignments:board};
  const submit=(patch={},xi=starters)=>save({previous:starters,starters:xi,plan:{...plan,...patch}});
  await assert.rejects(submit({pressing:101}),{status:400});
  await assert.rejects(submit({subs:[rule,rule]}),{status:422});
  await assert.rejects(submit({subs:[{...rule,inId:number(14)}]}),{status:422});
  await assert.rejects(submit({assignments:board.map((a,i)=>i===1?{...a,role:'portero_libero'}:a)}),{status:422});
  await assert.rejects(submit({assignments:[board[1],board[0],...board.slice(2)]}),{status:422});
  await submit();
  await assert.rejects(submit({formation:'5-3-2'},[number(1),...starters.slice(1)]),{status:409});
  const read=await api.team(token);
  assert.deepEqual(read.players.filter(p=>p.isStarter).map(p=>p.id),starters);
  assert.deepEqual(read.match.plan.assignments,board);
  const positionModule=require('../dist/modules/mobile/positions');
  const persisted=await db.matchBoard.findUnique({where:{matchId_clubId:{matchId:plan.matchId,clubId:club.id}}});
  const prepared=buildRoster(await db.player.findMany({where:{clubId:club.id}}),undefined,state.inGameDate);
  const keeper=prepared.find(p=>p.id===String(starters[0]));
  const passing=keeper.passing,goalkeeping=keeper.goalkeeping;
  positionModule.assignBoard(prepared,persisted,'4-3-3');
  assert.equal(keeper.passing,passing+4);
  assert.equal(keeper.goalkeeping,goalkeeping-4);
  assert.equal(prepared.filter(p=>p.isStarter&&p.position==='DEL').length,3);
  assert.equal(prepared.filter(p=>p.isStarter&&p.assignedMismatch!==undefined).length,11);
  assert.equal(read.match.plan.formation,'4-3-3');
  assert.deepEqual(read.match.plan.subs,[rule]);
  assert.equal(read.match.awayPressing,undefined);
  const where={id:plan.matchId};
  const stored=await db.match.findUnique({where});
  assert.equal(stored.homePressing,75);
  assert.equal(stored.awayPressing,50);
  assert.deepEqual(JSON.parse(stored.homeSubsLogic),[rule]);
  const legacy=JSON.stringify([{fromMin:80,condition:'winning',changes:{tempo:35}}]);
  await db.match.update({where,data:{homeClubId:rival.id,awayClubId:club.id,awaySubsLogic:legacy}});
  const away=(await api.team(token)).match.plan;
  assert.equal(away.subs,null);
  await submit({...away,tempo:70});
  const updated=await db.match.findUnique({where});
  assert.equal(updated.awayTempo,70);
  assert.equal(updated.awaySubsLogic,legacy);
  assert.equal(updated.homePressing,75);
  await assert.rejects(api.report(token,plan.matchId),{status:404});
  const third=await db.club.create({data:{name:name+'C',shortName:'FC2',city:'Monte',country:'ES'}});
  const hidden=await db.match.create({data:{homeClubId:rival.id,awayClubId:third.id,status:'played'}});
  await assert.rejects(api.report(token,hidden.id),{status:404});
  await db.match.update({where,data:{status:'played',homeGoals:2,awayGoals:1,playedAt:new Date(),
    homeStatsJson:JSON.stringify({shots:9,private:'rival',timeline:[{minute:12,phase:'gol',text:'Gol',team:'home',secret:'x'}]}),
    awayStatsJson:JSON.stringify({shots:4})}});
  const recent=(await api.team(token)).recent;
  assert.ok(recent.some(m=>m.id===plan.matchId));
  assert.equal(recent[0].homeGoals,undefined);
  const report=await api.report(token,plan.matchId);
  assert.equal(report.homeGoals,2);
  assert.deepEqual(report.homeStats,{shots:9});
  assert.deepEqual(report.timeline,[{minute:12,phase:'gol',text:'Gol',team:'home'}]);
  assert.equal(await db.matchSeen.count({where:{matchId:plan.matchId}}),1);
  console.log('OK crónica privada, revelación explícita y marcador persistido');
  await db.gameState.update({where:{id:state.id},data:{nextTickAt:new Date('2099-01-01')}});
  const scheduled=spawnSync(process.execPath,['dist/runDueTick.js'],{
    env:{...process.env,TICK_ENABLED:'false',TICK_QUEUE:'off',TZ:'Europe/Madrid'},
    encoding:'utf-8',timeout:20000});
  assert.equal(scheduled.status,0,scheduled.stderr);
  const same=await db.gameState.findUnique({where:{id:state.id}});
  assert.equal(same.turn,state.turn);
  assert.equal(same.isLocked,false);
  console.log('OK regidor externo sin turno vencido');
  await assert.rejects(submit({...away,tempo:70}),{status:409});
  console.log('OK pizarra local y visitante, reglas, privacidad y versión anterior');
} finally {
  await app.close();
  await db.$disconnect();
}
