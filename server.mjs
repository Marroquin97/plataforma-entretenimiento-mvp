import { createServer } from 'node:http';
import next from 'next';
import { Server as SocketServer } from 'socket.io';
import { startCrashRuntime } from './src/lib/crash-runtime.mjs';

const dev=process.env.NODE_ENV!=='production';const hostname=process.env.HOST||'0.0.0.0';const port=Number(process.env.PORT||3000);
const app=next({dev,hostname,port});const handle=app.getRequestHandler();await app.prepare();
const http=createServer((req,res)=>handle(req,res));const io=new SocketServer(http,{cors:{origin:true,credentials:true}});
const stop=startCrashRuntime(io);http.listen(port,hostname,()=>console.log(`> ready on http://${hostname}:${port}`));
for(const signal of ['SIGINT','SIGTERM'])process.on(signal,async()=>{await stop();io.close();http.close(()=>process.exit(0));});
