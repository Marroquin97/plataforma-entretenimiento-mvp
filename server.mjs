import { createServer } from 'node:http';
import next from 'next';
import nextEnv from '@next/env';
import { Server as SocketServer } from 'socket.io';
import { startCrashRuntime } from './src/lib/crash-runtime.mjs';
import { allowedHttpRequest, allowedRequestOrigin, configuredOrigins } from './src/lib/request-security.mjs';
import { configuredProxyHops, createRequestLimits, httpRatePolicy, requestSource } from './src/lib/rate-limit.mjs';
import { validateRuntimeSecrets } from './src/lib/runtime-secrets.mjs';

const dev=process.env.NODE_ENV!=='production';
nextEnv.loadEnvConfig(process.cwd(),dev);
const hostname=process.env.HOST||'0.0.0.0';const port=Number(process.env.PORT||3000);
const origins=configuredOrigins(process.env,port);
validateRuntimeSecrets();
const proxyHops=configuredProxyHops();
const checkLimit=createRequestLimits();
if(proxyHops===null) console.warn('Rate limits: global only until the trusted proxy chain is verified.');
const app=next({dev,hostname,port});const handle=app.getRequestHandler();await app.prepare();
const http=createServer((req,res)=>{
  if(!allowedHttpRequest(req.method,req.headers,origins)){
    res.writeHead(403,{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store'});
    res.end(JSON.stringify({error:'Origen no autorizado.'}));
    return;
  }
  const policy=httpRatePolicy(req.method,req.url);
  const limit=checkLimit(policy,policy ? requestSource(req,proxyHops) : undefined);
  if(!limit.allowed){
    res.writeHead(429,{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store','Retry-After':String(limit.retryAfter)});
    res.end(JSON.stringify({error:'Demasiadas solicitudes. Inténtalo de nuevo en un momento.'}));
    return;
  }
  handle(req,res);
});
const io=new SocketServer(http,{
  cors:{origin:(origin,callback)=>callback(null,typeof origin==='string'&&origins.has(origin)),methods:['GET','POST']},
  allowRequest:(req,callback)=>callback(null,allowedRequestOrigin(req.headers,origins)&&checkLimit('socket',requestSource(req,proxyHops)).allowed),
  maxHttpBufferSize:64*1024,
});
const stop=process.env.DATABASE_URL
  ? startCrashRuntime(io)
  : async()=>{};
if(!process.env.DATABASE_URL) console.warn('DATABASE_URL no está configurada; el tiempo real de Crash queda desactivado.');
http.listen(port,hostname,()=>console.log(`> ready on http://${hostname}:${port}`));
for(const signal of ['SIGINT','SIGTERM'])process.on(signal,async()=>{await stop();io.close();http.close(()=>process.exit(0));});
