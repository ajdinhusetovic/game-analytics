import 'dotenv/config';
import { Pool } from 'pg';
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import staticPlugin from '@fastify/static';
import { createApp } from './app.js';
import { Store } from './store.js';
const production=process.env.NODE_ENV==='production';
const ingestKey=process.env.INGEST_KEY || 'local-ingest-key';
const dashboardToken=process.env.DASHBOARD_TOKEN || 'local-dashboard-token';
if(production && (!process.env.DATABASE_URL || ingestKey==='local-ingest-key' || dashboardToken==='local-dashboard-token' || ingestKey.length<32 || dashboardToken.length<32)) throw new Error('Production requires DATABASE_URL and distinct INGEST_KEY / DASHBOARD_TOKEN secrets of at least 32 characters');
if(ingestKey===dashboardToken) throw new Error('Use distinct ingestion and dashboard secrets');
const pool=process.env.DATABASE_URL?new Pool({connectionString:process.env.DATABASE_URL,max:5}):undefined;
const store=new Store(pool);
if(!pool) {
  for(let i=0;i<80;i++) {
    const elapsedSeconds=45+(i*137)%1600;
    const startedAt=new Date(Date.now()-i*17*60000).toISOString();
    store.memory.set(String(i),{sessionId:`demo-${i}`,playerId:String(100000+i),universeId:process.env.ROBLOX_UNIVERSE_ID||'0',placeId:'0',serverId:'demo-server',environment:'production',startedAt,lastSeenAt:i<3?new Date().toISOString():new Date(Date.parse(startedAt)+elapsedSeconds*1000).toISOString(),elapsedSeconds,ended:i>=3});
  }
}
const app=createApp(store,{ingestKey,dashboardToken,universeId:process.env.ROBLOX_UNIVERSE_ID||'0'});
if(existsSync(resolve('dist/index.html'))) {
  await app.register(staticPlugin,{root:resolve('dist')});
  app.setNotFoundHandler((req,reply)=>req.url.startsWith('/api/')?reply.code(404).send({error:'Not found'}):reply.sendFile('index.html'));
}
app.addHook('onClose',async()=>{await pool?.end();});
for(const signal of ['SIGTERM','SIGINT']) process.on(signal,()=>{void app.close();});
await app.listen({port:Number(process.env.PORT||3001),host:process.env.HOST||'127.0.0.1'});
