// Node 24, desde server/. Doble de almacenamiento transaccional, sin servidor ni credenciales.
import { readFileSync } from 'node:fs';
import { stripTypeScriptTypes } from 'node:module';
import assert from 'node:assert/strict';
const source = name => readFileSync('src/' + name + '.ts', 'utf8');
const lib = source('lib/tickIdempotency');
const logic = source('modules/game/tick.logic');
const service = source('modules/game/game.service');
let row, fitness = 70;
const tickStep = {
  findUnique: async () => row,
  create: async ({data}) => { if (row) throw Error('duplicate'); row=data; },
  update: async ({data}) => { row={...row,...data}; },
  createMany: async ({data}) => { if (row) return {count:0}; row=data[0]; return {count:1}; },
};
const prisma = {tickStep, $transaction: async fn => {
  const snapshot = [row, fitness];
  try {return await fn({tickStep});} catch(e) { [row,fitness]=snapshot; throw e; }
}};
const fragment = (s, name) => {
  const start = s.indexOf('function '+name+'(');
  assert.ok(start>=0);
  return s.slice(start,s.indexOf('\n}',start)+2);
};
const body = lib.slice(lib.indexOf('export async function guardedStep'),lib.indexOf('export async function runTickStep'))
  .replace(/^import type .*$/gm,'').replaceAll('export async','async');
const {atomicStep,guardedStep,nextTickClaim,crossedIntoNewMonth} = new Function('prisma',
  stripTypeScriptTypes([body,fragment(logic,'nextTickClaim'),fragment(logic,'crossedIntoNewMonth')].join('\n'))+
  '\nreturn {atomicStep,guardedStep,nextTickClaim,crossedIntoNewMonth}')(prisma);
await assert.rejects(atomicStep(1,'healFitness',async()=>{fitness+=5;throw Error('corte');}));
assert.equal(fitness,70);
for(let i=0;i<2;i++) await atomicStep(1,'healFitness',async()=>{fitness+=5;});
assert.equal(fitness,75);
row=undefined;
let calls=0;
for(let i=0;i<2;i++) {
  const result=await guardedStep(1,'matches',async()=>{calls++;return {matchIds:[42,43]};});
  assert.deepEqual(result.matchIds,[42,43]);
}
assert.equal(calls,1);
row=undefined;
await assert.rejects(guardedStep(2,'matches',async()=>{throw Error('corte');}));
await assert.rejects(guardedStep(2,'matches',async()=>{calls++;}),/Revisar/);
assert.equal(calls,1);
for (const name of ['stepFans','stepStadium','stepFebruaryMotivation'])
  assert.ok(service.includes(name+'(steps, prevInGameDate, nextDate'));
const state={turn:0,inGameDate:new Date('2025-01-31T12:00Z')};
let months=0, years=0;
for(let i=0;i<156;i++){
  const claim=nextTickClaim(state);
  state.inGameDate=claim.inGameDate;
  state.turn=claim.turn;
  if(crossedIntoNewMonth(claim.prevInGameDate,state.inGameDate)) months++;
  if(claim.prevInGameDate.getUTCFullYear()!==state.inGameDate.getUTCFullYear()) years++;
}
assert.deepEqual([months,years],[12,1]);
console.log('OK: 156 turnos de calendario, 12 meses, 1 año, reversión, reanudación y bloqueo');
