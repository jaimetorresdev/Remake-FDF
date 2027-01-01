import assert from 'node:assert/strict';
import { session } from '../examples/futgenesis-session.mjs';
const saved = [];
const replies = [
  ['auth/login', undefined, {username:'demo',password:'fake'}, {token:'a',clubId:null}],
  ['onboarding/free-clubs','Bearer a', undefined, {clubs:[{id:7}],blockedClubs:[{id:8}]}],
  ['onboarding/choose-club','Bearer a',{clubId:7,nationality:'ES',personality:'Calma'},null],
  ['onboarding/choose-club','Bearer a',{clubId:9,nationality:'ES',personality:'Calma'},
    {token:'b',manager:{clubId:9},club:{id:9}}],
];
const api = session('https://test.invalid', async t => saved.push(t), async (url, opts) => {
  const [path, auth, body, data] = replies.shift();
  assert.equal(url,'https://test.invalid/api/'+path);
  assert.equal(opts.headers.Authorization,auth);
  assert.equal(opts.method,body?'POST':'GET');
  assert.deepEqual(opts.body && JSON.parse(opts.body),body);
  return Response.json(data,{status:data?200:409});
});
const {token} = await api.login('demo','fake');
assert.deepEqual(await api.clubs(token),[{id:7}]);
await assert.rejects(api.choose(token,7,'ES','Calma'),{status:409});
assert.deepEqual(saved,['a']);
await api.choose(token,9,'ES','Calma');
assert.deepEqual(saved,['a','b']);
assert.equal(replies.length,0);
console.log('OK: login, elegibles, conflicto y renovación del token (HTTP simulado)');

let requests=0;
const slow=session('https://test.invalid',()=>{},(_url,{signal})=>new Promise((resolve,reject)=>{
  requests++;signal.addEventListener('abort',()=>reject(Error('aborted')),{once:true});
}),20);
await assert.rejects(slow.management('a'),/aborted/);
assert.equal(requests,1);
console.log('OK timeout de red sin reintento automático');
