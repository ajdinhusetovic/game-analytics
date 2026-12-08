import Fastify from 'fastify';
import { timingSafeEqual } from 'node:crypto';
import { batchSchema } from '../shared/contracts.js';
import { Store } from './store.js';
function matches(value: unknown, secret: string) {
  if (typeof value !== 'string') return false;
  const a=Buffer.from(value), b=Buffer.from(secret);
  return a.length === b.length && timingSafeEqual(a,b);
}
export function createApp(store: Store, config: {ingestKey:string; dashboardToken:string; universeId:string}) {
  const app=Fastify({logger:process.env.NODE_ENV !== 'test', bodyLimit:128*1024});
  const requests = new Map<string,{count:number; until:number}>();
  app.addHook('onRequest',async (req,reply)=>{
    if (requests.size>10000) for (const [key,value] of requests) if(value.until<Date.now()) requests.delete(key);
    const value=requests.get(req.ip);
    if(!value || value.until<Date.now()) { requests.set(req.ip,{count:1,until:Date.now()+60000}); return; }
    if(++value.count>180) return reply.code(429).header('Retry-After','60').send({error:'Too many requests'});
  });
  app.get('/api/health',async()=>({status:'ok', storage:store.pool?'postgres':'demo'}));
  app.post('/api/events',async(req,reply)=>{
    if(!matches(req.headers['x-api-key'],config.ingestKey)) return reply.code(401).send({error:'Invalid ingestion key'});
    const parsed=batchSchema.safeParse(req.body);
    if(!parsed.success) return reply.code(400).send({error:'Invalid batch',details:parsed.error.flatten()});
    if(parsed.data.universeId!==config.universeId) return reply.code(403).send({error:'Universe is not configured for this key'});
    const now=Date.now();
    if(parsed.data.events.some(e=>Date.parse(e.occurredAt)>now+300000 || Date.parse(e.occurredAt)<now-86400000)) return reply.code(400).send({error:'Event time outside accepted window'});
    await store.ingest(parsed.data);
    return {accepted:parsed.data.events.length};
  });
  app.get('/api/overview',async(req,reply)=>{
    if(!matches(req.headers.authorization,`Bearer ${config.dashboardToken}`)) return reply.code(401).send({error:'Dashboard token required'});
    const environment=(req.query as {environment?:string}).environment;
    if(environment && !['production','studio'].includes(environment)) return reply.code(400).send({error:'Invalid environment'});
    return store.overview(config.universeId,environment==='studio'?'studio':'production');
  });
  return app;
}
