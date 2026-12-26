import { createHash, createHmac, randomBytes, createCipheriv, createDecipheriv } from 'node:crypto';
import { PrismaClient } from '@prisma/client';
import { requireConfiguredSecret } from './runtime-secrets.mjs';

const prisma = new PrismaClient();
const key = () => createHash('sha256').update(requireConfiguredSecret('PF_ENCRYPTION_KEY')).digest();
function seed() { const serverSeed=randomBytes(32).toString('hex'); return { serverSeed, hash:createHash('sha256').update(serverSeed).digest('hex') }; }
function encrypt(value) { const iv=randomBytes(12), cipher=createCipheriv('aes-256-gcm',key(),iv), data=Buffer.concat([cipher.update(value),cipher.final()]);return `${iv.toString('hex')}.${cipher.getAuthTag().toString('hex')}.${data.toString('hex')}`; }
function decrypt(value) { const [iv,tag,data]=value.split('.');const decipher=createDecipheriv('aes-256-gcm',key(),Buffer.from(iv,'hex'));decipher.setAuthTag(Buffer.from(tag,'hex'));return Buffer.concat([decipher.update(Buffer.from(data,'hex')),decipher.final()]).toString(); }
function point(serverSeed,clientSeed,number) { const raw=createHmac('sha256',serverSeed).update(`${clientSeed}:${number}:0`).digest().readUInt32BE(0);if(raw%101===0)return 1;return Math.max(1,Math.floor((.97/(1-raw/0x100000000))*100)/100); }
const multiplier=(start)=>Math.floor(Math.exp(.12*Math.max(0,(Date.now()-start)/1000))*100)/100;
async function nextRound() { const previous=await prisma.crashRound.findFirst({orderBy:{number:'desc'}});const number=(previous?.number??0)+1,secret=seed(),encrypted=encrypt(secret.serverSeed),startAt=new Date(Date.now()+5000),clientSeed=`crash-global-${number}`;return prisma.crashRound.create({data:{number,status:'WAITING',serverSeedHash:secret.hash,encryptedServerSeed:encrypted,clientSeed,crashMultiplier:point(secret.serverSeed,clientSeed,number),startAt}}); }
export function startCrashRuntime(io) {
  requireConfiguredSecret('PF_ENCRYPTION_KEY');
  const runtimeToken = requireConfiguredSecret('CRASH_RUNTIME_TOKEN');
  let current=null; let stopped=false; let timer; let inFlight;
  const tick=async()=>{if(stopped)return;try{
    let round=current ?? await prisma.crashRound.findFirst({where:{status:{in:['WAITING','RUNNING']}},orderBy:{number:'desc'}});
    if(!round){const previous=await prisma.crashRound.findFirst({where:{status:'CRASHED'},orderBy:{number:'desc'}});if(previous?.crashedAt&&Date.now()-previous.crashedAt.getTime()<5000)round=previous;else round=await nextRound();}
    const now=Date.now(), start=round.startAt.getTime(), crashAt=start+Math.log(Number(round.crashMultiplier))/.12*1000;
    if(round.status==='WAITING'&&now>=start){await prisma.crashRound.updateMany({where:{id:round.id,status:'WAITING'},data:{status:'RUNNING'}});round={...round,status:'RUNNING'};}
    if(round.status==='RUNNING'&&now>=crashAt){const serverSeed=decrypt(round.encryptedServerSeed),crashedAt=new Date();await prisma.$transaction(async tx=>{await tx.crashRound.updateMany({where:{id:round.id,status:'RUNNING'},data:{status:'CRASHED',revealedServerSeed:serverSeed,crashedAt}});const active=await tx.gameBet.findMany({where:{crashRoundId:round.id,status:'ACTIVE'}});for(const bet of active)await tx.gameBet.updateMany({where:{id:bet.id,status:'ACTIVE',version:bet.version},data:{status:'LOST',settledAt:crashedAt,revealedServerSeed:serverSeed,version:{increment:1}}});await tx.gameBet.updateMany({where:{crashRoundId:round.id,revealedServerSeed:null},data:{revealedServerSeed:serverSeed}})});round={...round,status:'CRASHED',revealedServerSeed:serverSeed,crashedAt};}
    if(round.status==='RUNNING'&&now<crashAt){const value=multiplier(start);const bets=await prisma.gameBet.findMany({where:{crashRoundId:round.id,status:'ACTIVE'}});for(const bet of bets){const auto=Number(bet.state?.autoCashout);if(Number.isFinite(auto)&&auto>1&&value>=auto){try{await fetch(`http://127.0.0.1:${process.env.PORT||3000}/api/games`,{method:'POST',headers:{'content-type':'application/json','x-internal-auto-cashout':runtimeToken},body:JSON.stringify({action:'auto-cashout',betId:bet.id,multiplier:auto})})}catch{}}}}
    const latest=round.status==='CRASHED'&&round.crashedAt&&now-round.crashedAt.getTime()>5000?await nextRound():round;
    current=latest;io.emit('crash:update',{roundNumber:latest.number,status:latest.status,serverSeedHash:latest.serverSeedHash,clientSeed:latest.clientSeed,nonce:latest.number,startAt:latest.startAt.toISOString(),multiplier:latest.status==='RUNNING'?multiplier(latest.startAt.getTime()):latest.status==='CRASHED'?Number(latest.crashMultiplier):1,crashPoint:latest.status==='CRASHED'?Number(latest.crashMultiplier):undefined,revealedServerSeed:latest.status==='CRASHED'?latest.revealedServerSeed:undefined});
  }catch(error){current=null;console.error('crash runtime tick failed')}finally{if(!stopped)timer=setTimeout(run,current?.status==='RUNNING'?100:500)}};
  const run=()=>{inFlight=tick();};run();
  return async()=>{stopped=true;clearTimeout(timer);await inFlight;await prisma.$disconnect();};
}
