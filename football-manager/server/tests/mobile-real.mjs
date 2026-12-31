import { createRequire } from 'node:module';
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
    fetch(addr + new URL(url).pathname, opts));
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
  console.log('OK sesión móvil HTTP, JWT, contratación y perfil persistido');
} finally {
  await app.close();
  await db.$disconnect();
}
