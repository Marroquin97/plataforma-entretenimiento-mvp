import { Prisma, type GameBet, type GameType } from '@prisma/client';
import { prisma } from '@/lib/prisma';
import { decryptSeed, encryptSeed, newSeed } from '@/lib/provably-fair';
import { evaluate, minesMultiplier, type Game } from '@/lib/game-engine';

export class GameError extends Error { constructor(message:string, readonly status=400){super(message)} }
const cents=(n:number)=>Math.floor(n*100+1e-8)/100;
const json=(v:unknown)=>v as Prisma.InputJsonValue;
const gameType=(g:Game)=>g as GameType;
const gameUser=(userId:string)=>prisma.user.findUniqueOrThrow({where:{id:userId}});

export function validateStake(value:unknown){
  if(typeof value!=='number'||!Number.isFinite(value)||value<1||value>10000||Math.abs(value*100-Math.round(value*100))>1e-7)throw new GameError('Apuesta debe ser de 1 a 10,000 créditos (máximo 2 decimales).');
  return Math.round(value*100)/100;
}
function numberParam(value:unknown,fallback:number,min:number,max:number,integer=false){
  if(value===undefined)return fallback;
  if(typeof value!=='number'||!Number.isFinite(value)||value<min||value>max||(integer&&!Number.isInteger(value)))throw new GameError('Parámetros de la jugada inválidos.');
  return value;
}
// Validate before reserving credits. The game engines and their odds are unchanged.
export function validateGameParams(game:Game,value:unknown):Record<string,unknown>{
  if(!value||typeof value!=='object'||Array.isArray(value))throw new GameError('Parámetros de la jugada inválidos.');
  const p=value as Record<string,unknown>;
  if(game==='DICE'){
    if(p.side!==undefined&&p.side!=='over'&&p.side!=='under')throw new GameError('Parámetros de la jugada inválidos.');
    return {chance:numberParam(p.chance,50,2,98),side:p.side??'over'};
  }
  if(game==='LIMBO')return {target:numberParam(p.target,1.5,1.01,1000)};
  if(game==='PLINKO'){
    if(p.risk!==undefined&&p.risk!=='low'&&p.risk!=='medium'&&p.risk!=='high')throw new GameError('Parámetros de la jugada inválidos.');
    return {rows:numberParam(p.rows,12,8,16,true),risk:p.risk??'medium'};
  }
  if(game==='MINES')return {mines:numberParam(p.mines,3,1,24,true)};
  return {};
}

export async function fairForDemo(userId:string){const user=await gameUser(userId);let fair=await prisma.fairSeed.findUnique({where:{userId:user.id}});if(!fair){const seed=newSeed();try{fair=await prisma.fairSeed.create({data:{userId:user.id,serverSeedHash:seed.serverSeedHash,encryptedServerSeed:encryptSeed(seed.serverSeed)}})}catch{fair=await prisma.fairSeed.findUniqueOrThrow({where:{userId:user.id}})}}return{balance:Number(user.balance),serverSeedHash:fair.serverSeedHash,clientSeed:fair.clientSeed,nonce:fair.nonce,version:fair.version};}

async function reserve(tx:Prisma.TransactionClient,userId:string,stake:number){
  const user=await tx.user.findUniqueOrThrow({where:{id:userId}});const changed=await tx.user.updateMany({where:{id:userId,version:user.version,balance:{gte:stake}},data:{balance:{decrement:stake},totalPlayed:{increment:stake},version:{increment:1}}});if(changed.count!==1)throw new GameError('Saldo insuficiente o cuenta ocupada; vuelve a intentar.',409);return user;
}
async function activeFairSeed(tx:Prisma.TransactionClient,userId:string){let fair=await tx.fairSeed.findUnique({where:{userId}});if(!fair){const seed=newSeed();try{fair=await tx.fairSeed.create({data:{userId,serverSeedHash:seed.serverSeedHash,encryptedServerSeed:encryptSeed(seed.serverSeed)}})}catch{fair=await tx.fairSeed.findUniqueOrThrow({where:{userId}})}}return fair;}
async function advanceFairSeed(tx:Prisma.TransactionClient,fair:{id:string;version:number}){const next=newSeed();const result=await tx.fairSeed.updateMany({where:{id:fair.id,version:fair.version+1},data:{serverSeedHash:next.serverSeedHash,encryptedServerSeed:encryptSeed(next.serverSeed),nonce:0,version:{increment:1}}});if(result.count!==1)throw new GameError('Conflicto de semilla; vuelve a intentar.',409);}
async function rotateFairSeed(tx:Prisma.TransactionClient,fair:{id:string;version:number}){const next=newSeed();const result=await tx.fairSeed.updateMany({where:{id:fair.id,version:fair.version},data:{serverSeedHash:next.serverSeedHash,encryptedServerSeed:encryptSeed(next.serverSeed),nonce:0,version:{increment:1}}});if(result.count!==1)throw new GameError('Conflicto de semilla; vuelve a intentar.',409);}
async function ledgers(tx:Prisma.TransactionClient,userId:string,stake:number,payout:number,description:string){await tx.transaction.create({data:{userId,type:'BET',amount:stake,description:`Apuesta ${description}`}});if(payout>0)await tx.transaction.create({data:{userId,type:'WIN',amount:payout,description:`Premio ${description}`}})}

export async function placeInstant(game:Exclude<Game,'MINES'|'CRASH'>,rawStake:unknown,params:Record<string,unknown>,userId:string){
  const stake=validateStake(rawStake);params=validateGameParams(game,params);const user=await gameUser(userId);
  return prisma.$transaction(async tx=>{await tx.$queryRaw`SELECT id FROM "User" WHERE id = ${user.id} FOR UPDATE`;if(await tx.gameBet.findFirst({where:{userId:user.id,status:'ACTIVE'}}))throw new GameError('Termina la ronda activa antes de apostar.',409);const fair=await activeFairSeed(tx,user.id);const serverSeed=decryptSeed(fair.encryptedServerSeed);const account=await reserve(tx,user.id,stake);const nonce=fair.nonce;const advance=await tx.fairSeed.updateMany({where:{id:fair.id,version:fair.version,nonce},data:{nonce:{increment:1},version:{increment:1}}});if(advance.count!==1)throw new GameError('Ronda en conflicto; vuelve a intentar.',409);const result=evaluate(game,serverSeed,fair.clientSeed,nonce,params);const payout=result.won?cents(stake*result.multiplier):0;if(payout>0){const credited=await tx.user.updateMany({where:{id:user.id,version:account.version+1},data:{balance:{increment:payout},version:{increment:1}}});if(credited.count!==1)throw new GameError('Conflicto al acreditar el premio.',409)}const bet=await tx.gameBet.create({data:{userId:user.id,game:gameType(game),status:result.won?'WON':'LOST',stake,payout,multiplier:result.multiplier,state:json(result.state),serverSeedHash:fair.serverSeedHash,encryptedServerSeed:fair.encryptedServerSeed,clientSeed:fair.clientSeed,nonce,revealedServerSeed:serverSeed,settledAt:new Date()}});await ledgers(tx,user.id,stake,payout,game);await advanceFairSeed(tx,fair);const updated=await tx.user.findUniqueOrThrow({where:{id:user.id}});return{betId:bet.id,game,won:result.won,stake,payout,multiplier:result.multiplier,state:result.state,balance:Number(updated.balance),proof:{serverSeedHash:fair.serverSeedHash,serverSeed,clientSeed:fair.clientSeed,nonce}};});
}

export async function startMines(rawStake:unknown,params:Record<string,unknown>,userId:string){
  const stake=validateStake(rawStake);params=validateGameParams('MINES',params);const user=await gameUser(userId);
  return prisma.$transaction(async tx=>{await tx.$queryRaw`SELECT id FROM "User" WHERE id = ${user.id} FOR UPDATE`;const existing=await tx.gameBet.findFirst({where:{userId:user.id,status:'ACTIVE'}});if(existing)throw new GameError('Termina la ronda activa antes de iniciar otra.',409);const fair=await activeFairSeed(tx,user.id);const serverSeed=decryptSeed(fair.encryptedServerSeed);const account=await reserve(tx,user.id,stake);const nonce=fair.nonce;const advanced=await tx.fairSeed.updateMany({where:{id:fair.id,version:fair.version,nonce},data:{nonce:{increment:1},version:{increment:1}}});if(advanced.count!==1)throw new GameError('Ronda en conflicto; vuelve a intentar.',409);const result=evaluate('MINES',serverSeed,fair.clientSeed,nonce,params);const bet=await tx.gameBet.create({data:{userId:user.id,game:'MINES',status:'ACTIVE',stake,state:json(result.state),serverSeedHash:fair.serverSeedHash,encryptedServerSeed:fair.encryptedServerSeed,clientSeed:fair.clientSeed,nonce}});await tx.transaction.create({data:{userId:user.id,type:'BET',amount:stake,description:'Apuesta Mines'}});const updated=await tx.user.findUniqueOrThrow({where:{id:user.id}});return{betId:bet.id,stake,balance:Number(updated.balance),minesCount:result.state.minesCount,proof:{serverSeedHash:fair.serverSeedHash,clientSeed:fair.clientSeed,nonce}};});
}

export async function revealMine(betId:string,tile:number,userId:string){
  if(!Number.isInteger(tile)||tile<0||tile>24)throw new GameError('Casilla inválida.');
  return prisma.$transaction(async tx=>{const bet=await tx.gameBet.findFirst({where:{id:betId,userId,game:'MINES',status:'ACTIVE'}});if(!bet)throw new GameError('Ronda Mines no encontrada o ya cerrada.',404);const state=bet.state as {mines:number[];revealed:number[];minesCount:number};if(state.revealed.includes(tile))throw new GameError('Ya abriste esa casilla.');const seed=decryptSeed(bet.encryptedServerSeed);const mines=state.mines;const revealed=[...state.revealed,tile];const hit=mines.includes(tile);const next={...state,revealed};if(hit){const changed=await tx.gameBet.updateMany({where:{id:bet.id,version:bet.version,status:'ACTIVE'},data:{status:'LOST',state:json(next),revealedServerSeed:seed,settledAt:new Date(),version:{increment:1}}});if(changed.count!==1)throw new GameError('La ronda cambió; vuelve a intentar.',409);const fair=await activeFairSeed(tx,bet.userId);await rotateFairSeed(tx,fair);return{hit:true,revealed,mines,minesCount:state.minesCount,state:{mines,minesCount:state.minesCount,revealed},multiplier:0,balance:Number((await tx.user.findUniqueOrThrow({where:{id:bet.userId}})).balance),proof:{serverSeedHash:bet.serverSeedHash,serverSeed:seed,clientSeed:bet.clientSeed,nonce:bet.nonce}};}const multiplier=minesMultiplier(state.minesCount,revealed.length);const changed=await tx.gameBet.updateMany({where:{id:bet.id,version:bet.version,status:'ACTIVE'},data:{state:json(next),multiplier,version:{increment:1}}});if(changed.count!==1)throw new GameError('La ronda cambió; vuelve a intentar.',409);return{hit:false,revealed,minesCount:state.minesCount,multiplier,potentialPayout:cents(Number(bet.stake)*multiplier)};});
}

export async function cashoutMines(betId:string,userId:string){return prisma.$transaction(async tx=>{const bet=await tx.gameBet.findFirst({where:{id:betId,userId,game:'MINES',status:'ACTIVE'}});if(!bet)throw new GameError('Ronda Mines no encontrada o ya cerrada.',404);const state=bet.state as {mines:number[];revealed:number[];minesCount:number};if(!state.revealed.length)throw new GameError('Descubre al menos una gema antes de cobrar.');const seed=decryptSeed(bet.encryptedServerSeed);const multiplier=minesMultiplier(state.minesCount,state.revealed.length);const payout=cents(Number(bet.stake)*multiplier);const account=await tx.user.findUniqueOrThrow({where:{id:bet.userId}});const changed=await tx.gameBet.updateMany({where:{id:bet.id,version:bet.version,status:'ACTIVE'},data:{status:'WON',payout,multiplier,state:json(state),revealedServerSeed:seed,settledAt:new Date(),version:{increment:1}}});if(changed.count!==1)throw new GameError('La ronda ya se cerró o cambió.',409);const credited=await tx.user.updateMany({where:{id:bet.userId,version:account.version},data:{balance:{increment:payout},version:{increment:1}}});if(credited.count!==1)throw new GameError('Conflicto de saldo; vuelve a intentar.',409);await tx.transaction.create({data:{userId:bet.userId,type:'WIN',amount:payout,description:'Premio Mines'}});const fair=await activeFairSeed(tx,bet.userId);await rotateFairSeed(tx,fair);const updated=await tx.user.findUniqueOrThrow({where:{id:bet.userId}});return{payout,multiplier,state:{mines:state.mines,minesCount:state.minesCount,revealed:state.revealed},balance:Number(updated.balance),proof:{serverSeedHash:bet.serverSeedHash,serverSeed:seed,clientSeed:bet.clientSeed,nonce:bet.nonce}};});}

export async function changeClientSeed(clientSeed:string,userId:string){if(clientSeed.length<1||clientSeed.length>64)throw new GameError('La semilla debe tener de 1 a 64 caracteres.');const user=await gameUser(userId);const fair=await activeFairSeed(prisma as unknown as Prisma.TransactionClient,user.id);return prisma.fairSeed.updateMany({where:{id:fair.id,version:fair.version},data:{clientSeed,version:{increment:1}}});}

// Serialize admission, manual/automatic settlement and the runtime close on the
// same round row. Always acquire the round lock before any user or bet locks.
async function lockCrashRound(tx:Prisma.TransactionClient,roundId:string){
  await tx.$queryRaw`SELECT id FROM "CrashRound" WHERE id = ${roundId} FOR UPDATE`;
}
const crashEnd=(round:{startAt:Date;crashMultiplier:unknown})=>round.startAt.getTime()+Math.log(Number(round.crashMultiplier))/.12*1000;
const elapsedMultiplier=(startAt:Date,now:number)=>Math.floor(Math.exp(.12*Math.max(0,(now-startAt.getTime())/1000))*100)/100;

export async function startCrashBet(rawStake:unknown,rawAutoCashout:unknown,_clientSeed:string,userId:string){
  const stake=validateStake(rawStake);
  const auto=rawAutoCashout==null?null:rawAutoCashout;
  if(auto!==null&&(typeof auto!=='number'||!Number.isFinite(auto)||auto<1.01||auto>1000||Math.abs(auto*100-Math.round(auto*100))>1e-7))throw new GameError('Auto-cashout debe estar entre 1.01x y 1000x (máximo 2 decimales).');
  const user=await gameUser(userId);
  return prisma.$transaction(async tx=>{
    const candidate=await tx.crashRound.findFirst({where:{status:'WAITING'},orderBy:{number:'desc'}});
    if(!candidate)throw new GameError('Espera la próxima ronda de Crash.',409);
    await lockCrashRound(tx,candidate.id);
    const round=await tx.crashRound.findUnique({where:{id:candidate.id}});
    if(!round||round.status!=='WAITING'||Date.now()>=round.startAt.getTime())throw new GameError('Espera la próxima ronda de Crash.',409);
    await tx.$queryRaw`SELECT id FROM "User" WHERE id = ${user.id} FOR UPDATE`;
    if(await tx.gameBet.findFirst({where:{userId:user.id,status:'ACTIVE'}}))throw new GameError('Termina tu ronda activa antes de apostar.',409);
    if(Date.now()>=round.startAt.getTime())throw new GameError('Espera la próxima ronda de Crash.',409);
    const account=await reserve(tx,user.id,stake);
    const bet=await tx.gameBet.create({data:{userId:user.id,game:'CRASH',status:'ACTIVE',stake,state:json({autoCashout:auto}),serverSeedHash:round.serverSeedHash,encryptedServerSeed:round.encryptedServerSeed,clientSeed:round.clientSeed,nonce:round.number,crashRoundId:round.id}});
    await tx.transaction.create({data:{userId:user.id,type:'BET',amount:stake,description:`Apuesta Crash ronda ${round.number}`}});
    return{betId:bet.id,stake,balance:Number(account.balance)-stake,proof:{serverSeedHash:round.serverSeedHash,clientSeed:round.clientSeed,nonce:round.number},round:{number:round.number,status:round.status,startAt:round.startAt}};
  });
}

async function lockedActiveCrash(tx:Prisma.TransactionClient,betId:string,userId?:string){
  const where={id:betId,...(userId===undefined?{}:{userId}),game:'CRASH' as const,status:'ACTIVE' as const};
  const candidate=await tx.gameBet.findFirst({where,select:{crashRoundId:true}});
  if(!candidate?.crashRoundId)throw new GameError('Apuesta de Crash no encontrada o cerrada.',userId===undefined?409:404);
  await lockCrashRound(tx,candidate.crashRoundId);
  const bet=await tx.gameBet.findFirst({where,include:{crashRound:true}});
  if(!bet?.crashRound)throw new GameError('Apuesta de Crash no encontrada o cerrada.',userId===undefined?409:404);
  return {bet,round:bet.crashRound};
}

export async function cashoutCrash(betId:string,userId:string){
  return prisma.$transaction(async tx=>{
    const {bet,round}=await lockedActiveCrash(tx,betId,userId);
    const now=Date.now();
    if(round.status!=='RUNNING'||now<round.startAt.getTime()||now>=crashEnd(round))throw new GameError('La ronda no está disponible para retirar.',409);
    return settleCrashTx(tx,bet,elapsedMultiplier(round.startAt,now),false);
  });
}

async function settleCrashTx(tx:Prisma.TransactionClient,bet:GameBet,multiplier:number,auto:boolean){
  const payout=cents(Number(bet.stake)*multiplier);
  const changed=await tx.gameBet.updateMany({where:{id:bet.id,status:'ACTIVE',version:bet.version},data:{status:'WON',payout,multiplier,settledAt:new Date(),state:json({...bet.state as object,autoCashoutTriggered:auto}),version:{increment:1}}});
  if(changed.count!==1)throw new GameError('La apuesta ya fue cerrada.',409);
  const account=await tx.user.findUniqueOrThrow({where:{id:bet.userId}});
  const credited=await tx.user.updateMany({where:{id:bet.userId,version:account.version},data:{balance:{increment:payout},version:{increment:1}}});
  if(credited.count!==1)throw new GameError('Conflicto al acreditar premio.',409);
  await tx.transaction.create({data:{userId:bet.userId,type:'WIN',amount:payout,description:'Premio Crash'}});
  // Do not expose the future crash point or seed, even to a user who cashed out.
  return{betId:bet.id,multiplier,payout,balance:Number(account.balance)+payout};
}

export async function autoCashoutCrash(betId:string,multiplier:number){
  return prisma.$transaction(async tx=>{
    const {bet,round}=await lockedActiveCrash(tx,betId);
    const now=Date.now(),target=(bet.state as {autoCashout?:number|null}).autoCashout;
    if(typeof target!=='number'||!Number.isFinite(target)||target<1.01||target>1000||typeof multiplier!=='number'||multiplier!==target)throw new GameError('Auto-cashout no coincide con la apuesta.',409);
    if(round.status!=='RUNNING'||now<round.startAt.getTime()||now>=crashEnd(round)||target>=Number(round.crashMultiplier)||elapsedMultiplier(round.startAt,now)<target)throw new GameError('Auto-cashout todavía no disponible o ronda cerrada.',409);
    return settleCrashTx(tx,bet,target,true);
  });
}

export async function gameSnapshot(userId:string){
 const user=await gameUser(userId);
 const [fair,activeMines,activeCrash,recent,latestCrash]=await Promise.all([
  prisma.fairSeed.findUnique({where:{userId:user.id}}),
  prisma.gameBet.findFirst({where:{userId:user.id,status:'ACTIVE',game:'MINES'}}),
  prisma.gameBet.findFirst({where:{userId:user.id,status:'ACTIVE',game:'CRASH'},include:{crashRound:true}}),
  prisma.gameBet.findMany({where:{userId:user.id},orderBy:{createdAt:'desc'},take:30,select:{id:true,game:true,status:true,stake:true,payout:true,multiplier:true,state:true,serverSeedHash:true,clientSeed:true,nonce:true,revealedServerSeed:true,createdAt:true}}),
  prisma.crashRound.findFirst({orderBy:{number:'desc'},select:{number:true,status:true,startAt:true,serverSeedHash:true,clientSeed:true,crashMultiplier:true,revealedServerSeed:true,crashedAt:true}})
 ]);
 const minesState=activeMines?.state as {revealed:number[];minesCount:number}|undefined;
 const crashState=activeCrash?.state as {autoCashout?:number}|undefined;
 return {userId:user.id,balance:Number(user.balance),version:user.version,vipLevel:user.vipLevel,totalPlayed:Number(user.totalPlayed),cashback:cents(Number(user.totalPlayed)*.002),fair:fair?{serverSeedHash:fair.serverSeedHash,clientSeed:fair.clientSeed,nonce:fair.nonce}:null,
  activeMines:activeMines?{betId:activeMines.id,stake:Number(activeMines.stake),state:{revealed:minesState?.revealed??[],minesCount:minesState?.minesCount},proof:{serverSeedHash:activeMines.serverSeedHash,clientSeed:activeMines.clientSeed,nonce:activeMines.nonce}}:null,
  activeCrash:activeCrash?{betId:activeCrash.id,stake:Number(activeCrash.stake),autoCashout:crashState?.autoCashout,round:{number:activeCrash.crashRound?.number,status:activeCrash.crashRound?.status,startAt:activeCrash.crashRound?.startAt},proof:{serverSeedHash:activeCrash.serverSeedHash,clientSeed:activeCrash.clientSeed,nonce:activeCrash.nonce}}:null,
  latestCrash:latestCrash?{number:latestCrash.number,status:latestCrash.status,startAt:latestCrash.startAt,serverSeedHash:latestCrash.serverSeedHash,clientSeed:latestCrash.clientSeed,crashPoint:latestCrash.status==='CRASHED'?Number(latestCrash.crashMultiplier):undefined,revealedServerSeed:latestCrash.status==='CRASHED'?latestCrash.revealedServerSeed:undefined}:null,
  recent:recent.map(b=>({...b,state:b.game==='MINES'&&b.status==='ACTIVE'?{revealed:(b.state as any)?.revealed,minesCount:(b.state as any)?.minesCount}:b.state,stake:Number(b.stake),payout:Number(b.payout),multiplier:Number(b.multiplier)}))};
}
