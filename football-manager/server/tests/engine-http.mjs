import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
assert.equal(process.env.GITHUB_ACTIONS,'true');
assert.equal(process.env.NODE_ENV,'test');
assert.equal(process.env.ENGINE_URL,'http://127.0.0.1:8000');
const require=createRequire(import.meta.url);
let paths=[];
const fetchReal=globalThis.fetch;
globalThis.fetch=(url,options)=>{
  paths.push(new URL(url).pathname);
  return fetchReal(url,options);
};
const {simulateGame,simulateGamesBatch,buildRoster}=require('../dist/modules/simulation/engineClient');
const make=(offset)=>buildRoster(Array.from({length:12},(_,i)=>({
  id:offset+i+1,name:'J'+(offset+i+1),squadNumber:i+1,
  position:i===0?'POR':i<=4?'DEF':i<=8?'MED':'DEL',
  isStarter:i<11,fitness:95,morale:75,experience:80,
  passing:72,tackling:72,shooting:72,organization:72,
  unmarking:72,finishing:72,dribbling:72,fouls:72,goalkeeping:72,
})));
const home=make(0),away=make(100);
const tactic={formation:'4-4-2',construction:50,destruction:50,pressing:50,
  subsLogic:[{fromMin:60,toMin:90,condition:'any',outId:11,inId:12}]};
const jobs=[1,2,3].map(seed=>({id:String(seed),seed,homeRoster:home,awayRoster:away,
  homeTactic:tactic,awayTactic:{...tactic,subsLogic:[]},options:{requirePython:true}}));
const batch=await simulateGamesBatch(jobs);
assert.deepEqual(paths,['/simulate-batch']);
for(const job of jobs){
  const single=await simulateGame(home,away,job.homeTactic,job.awayTactic,job.seed,job.options);
  assert.deepEqual(batch.get(job.id),single);
  assert.ok(single.replay.length>1);
}
assert.equal((await fetchReal(process.env.ENGINE_URL+'/simulate',{method:'POST',body:'{}'})).status,401);
console.log('OK HTTP real motor autenticado, lote único y equivalencia con partidos individuales');
