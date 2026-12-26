// Functional tests against a NEW, disposable PostgreSQL cluster. No external
// connection string is accepted. Requires initdb + pg_ctl, Node 22 and a build.
// PLAYZONE_TEST_PG_BIN may point to a local PostgreSQL bin directory.
import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { createHash, createHmac, randomBytes, createCipheriv } from 'node:crypto';
import { mkdtempSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createServer } from 'node:net';
import { once } from 'node:events';
import { PrismaClient } from '@prisma/client';
import { io } from 'socket.io-client';

if (process.getuid?.() === 0) throw new Error('Run the disposable PostgreSQL test as a non-root user.');
const cleanEnv = Object.fromEntries(Object.entries(process.env).filter(([name])=>!(/^(PG|RENDER)/.test(name)||['DATABASE_URL','DIRECT_URL','SHADOW_DATABASE_URL','ADMIN_TOKEN','PF_ENCRYPTION_KEY','CRASH_RUNTIME_TOKEN','PUBLIC_APP_ORIGINS','RATE_LIMIT_TRUST_PROXY_HOPS'].includes(name))));
const root = mkdtempSync(join(tmpdir(),'playzone-e2e-'));
const data = join(root,'data'), log = join(root,'postgres.log'), pwfile = join(root,'password');
const password=randomBytes(24).toString('hex');
writeFileSync(pwfile,password+'\n',{mode:0o600});
const adminToken=randomBytes(32).toString('hex'), pfKey=randomBytes(32).toString('hex'), runtimeToken=randomBytes(32).toString('hex');
const pgBin=(name)=>process.env.PLAYZONE_TEST_PG_BIN?join(process.env.PLAYZONE_TEST_PG_BIN,name):name;
const delay=ms=>new Promise(resolve=>setTimeout(resolve,ms));
async function unusedPort(){const listener=createServer();listener.listen(0,'127.0.0.1');await once(listener,'listening');const port=listener.address().port;await new Promise(resolve=>listener.close(resolve));return port;}
function run(binary,args,env=cleanEnv){const r=spawnSync(binary,args,{env,encoding:'utf8',maxBuffer:10*1024*1024,timeout:120_000});if(r.status!==0)throw Error(`${binary} failed (${r.status}): ${r.error??''}\n${r.stdout??''}\n${r.stderr??''}`);return r.stdout;}
let pgStarted=false, pgAttempted=false, db, child, socket, logs='', passed=0;
async function step(name,fn){await fn();passed++;console.log(`PASS ${passed}: ${name}`);}
async function until(fn,timeout=20_000){const end=Date.now()+timeout;while(Date.now()<end){const value=await fn();if(value)return value;await delay(100);}throw Error('Timed out waiting for test condition');}
function money(v){return Math.round(Number(v)*100);}
function proofOk(proof){assert.equal(createHash('sha256').update(proof.serverSeed).digest('hex'),proof.serverSeedHash);}
function fixtureSeed(clientSeed,number){for(let i=0;i<10000;i++){const seed=createHash('sha256').update(`playzone-test-${i}`).digest('hex');const raw=createHmac('sha256',seed).update(`${clientSeed}:${number}:0`).digest().readUInt32BE(0);const point=raw%101===0?1:Math.max(1,Math.floor(.97/(1-raw/0x100000000)*100)/100);if(point>=1.8&&point<=2.0){const iv=randomBytes(12),cipher=createCipheriv('aes-256-gcm',createHash('sha256').update(pfKey).digest(),iv);const encrypted=Buffer.concat([cipher.update(seed),cipher.final()]);return{seed,point,hash:createHash('sha256').update(seed).digest('hex'),encrypted:`${iv.toString('hex')}.${cipher.getAuthTag().toString('hex')}.${encrypted.toString('hex')}`};}}throw Error('No deterministic fixture');}
try {
  const pgPort=await unusedPort();
  run(pgBin('initdb'),['-D',data,'-U','playzone_e2e','--auth=scram-sha-256','--pwfile',pwfile,'--no-locale','--encoding=UTF8']);
  pgAttempted=true;
  run(pgBin('pg_ctl'),['-D',data,'-l',log,'-o',`-h 127.0.0.1 -p ${pgPort} -c unix_socket_directories=\'\'`,'-w','start']);pgStarted=true;
  const localUrl=`postgresql://playzone_e2e:${password}@127.0.0.1:${pgPort}/postgres?schema=public`;
  // This URL is generated above: no user-supplied database or cloud role is used.
  const bootstrap=new PrismaClient({datasourceUrl:localUrl});
  try {await bootstrap.$executeRawUnsafe('CREATE DATABASE playzone_e2e');}finally{await bootstrap.$disconnect();}
  const databaseUrl=localUrl.replace('/postgres?','/playzone_e2e?');
  const env={...cleanEnv,DATABASE_URL:databaseUrl,NODE_ENV:'production',NEXT_TELEMETRY_DISABLED:'1',ADMIN_TOKEN:adminToken,PF_ENCRYPTION_KEY:pfKey,CRASH_RUNTIME_TOKEN:runtimeToken};
  run(process.execPath,['node_modules/prisma/build/index.js','db','push','--skip-generate','--schema','prisma/schema.prisma'],env);
  db=new PrismaClient({datasourceUrl:databaseUrl});
  const [{dbname}]=await db.$queryRaw`SELECT current_database() AS dbname`;
  assert.equal(dbname,'playzone_e2e');assert.equal(await db.user.count(),0);
  const port=await unusedPort(), base=`http://127.0.0.1:${port}`;
  const clientSeed='crash-global-1',seed=fixtureSeed(clientSeed,1);
  const round=await db.crashRound.create({data:{number:1,status:'WAITING',serverSeedHash:seed.hash,encryptedServerSeed:seed.encrypted,clientSeed,crashMultiplier:seed.point,startAt:new Date(Date.now()+11_000)}});
  child=spawn(process.execPath,['server.mjs'],{env:{...env,HOST:'127.0.0.1',PORT:String(port),RENDER_EXTERNAL_URL:'',PUBLIC_APP_ORIGINS:base,RATE_LIMIT_TRUST_PROXY_HOPS:'0'},stdio:['ignore','pipe','pipe']});
  child.stdout.on('data',data=>{logs+=String(data);});child.stderr.on('data',data=>{logs+=String(data);});
  const events=[];
  async function req(path,{method='GET',body,account,token,header={},expected=200}={}){
    const response=await fetch(`${base}${path}`,{method,headers:{...(body===undefined?{}:{'content-type':'application/json'}),...(method==='GET'?{}:{origin:base}),...(account?{cookie:account.cookie,'x-playzone-user':account.id}:{}),...(token?{authorization:`Bearer ${token}`} : {}),...header},...(body===undefined?{}:{body:JSON.stringify(body)}),signal:AbortSignal.timeout(8000)});
    const payload=await response.json();
    if(expected!==null)assert.equal(response.status,expected,`${method} ${path}: ${JSON.stringify(payload)}`);
    return {status:response.status,payload,headers:response.headers};
  }
  function post(path,body,account,expected=200,header={}){return req(path,{method:'POST',body,account,expected,header});}
  function game(body,account,expected=200,header={}){return post('/api/games',body,account,expected,header);}
  async function unregistered(name){const {payload,headers}=await post('/api/auth/register',{email:`${name}@example.invalid`,password:'synthetic-test-password',displayName:`Fixture ${name}`},null,201);assert.equal(payload.user.points,1000);const cookie=headers.get('set-cookie');assert.match(cookie,/HttpOnly/i);assert.match(cookie,/Secure/i);assert.match(cookie,/SameSite=lax/i);assert.ok(!('passwordHash' in payload.user));return{id:payload.user.id,cookie:cookie.split(';')[0],email:payload.user.email};}
  async function current(account){return (await req('/api/auth/me',{account})).payload.user;}
  async function balance(account){return money((await current(account)).points);}
  async function ledger(account){const rows=await db.transaction.findMany({where:{userId:account.id}});return{rows,balance:rows.reduce((sum,r)=>sum+(r.type==='BET'?-money(r.amount):money(r.amount)),0)};}
  let A,B,C,D;
  await step('real PostgreSQL health check and synthetic account registration',async()=>{
    await until(async()=>{if(child.exitCode!==null)throw Error(logs);try{const r=await fetch(`${base}/api/health`,{signal:AbortSignal.timeout(500)});return r.ok;}catch{return false;}},10_000);
    const health=await req('/api/health');assert.equal(health.payload.database,'connected');
    [A,B,C,D]=await Promise.all(['a','b','c','d'].map(unregistered));
    assert.equal(await db.user.count(),4);assert.equal(await db.transaction.count({where:{type:'BONUS'}}),4);
    assert.equal((await current(A)).id,A.id); assert.equal((await current(B)).id,B.id);
    assert.equal((await req('/api/auth/me')).payload.authenticated,false);
    await post('/api/auth/register',{email:A.email,password:'synthetic-test-password'},null,409);
  });
  let aBet,bBet,dBet;
  await step('Crash admission before start; no hidden seed or future result in API/Socket.IO',async()=>{
    socket=io(base,{transports:['websocket'],extraHeaders:{origin:base},reconnection:false,timeout:3000});
    socket.on('crash:update',event=>{if(event.roundNumber===1)events.push(event);});
    await until(()=>socket.connected);
    const [a,b,d]=await Promise.all([game({action:'start-crash',stake:10,autoCashout:1.2},A),game({action:'start-crash',stake:10,autoCashout:null},B),game({action:'start-crash',stake:10,autoCashout:null},D)]);
    aBet=a.payload.betId;bBet=b.payload.betId;dBet=d.payload.betId;
    assert.equal(await balance(A),99000);assert.equal(await balance(B),99000);assert.equal(await balance(D),99000);
    await game({action:'start-crash',stake:1,autoCashout:1.2},A,409);
    await game({action:'cashout-crash',betId:bBet},A,404);
    await game({action:'cashout-crash',betId:bBet},B,409);
    await game({action:'auto-cashout',betId:aBet,multiplier:1.2},null,401);
    await game({action:'auto-cashout',betId:aBet,multiplier:1.2},null,409,{'x-internal-auto-cashout':runtimeToken});
    const snap=(await req('/api/games',{account:A})).payload;assert.equal(snap.latestCrash.status,'WAITING');assert.equal(snap.latestCrash.crashPoint,undefined);assert.equal(snap.activeCrash.proof.serverSeed,undefined);
    assert.ok(events.every(e=>e.status==='CRASHED'||(e.crashPoint===undefined&&e.revealedServerSeed===undefined)));
  });
  await step('Crash cutoff, manual settlement, auto threshold and loss reconciliation',async()=>{
    await until(async()=> (await db.crashRound.findUnique({where:{id:round.id}})).status==='RUNNING',18_000);
    const cBefore=await balance(C);await game({action:'start-crash',stake:10},C,409);assert.equal(await balance(C),cBefore);
    await game({action:'auto-cashout',betId:aBet,multiplier:1.05},null,409,{'x-internal-auto-cashout':runtimeToken});
    const responses=await Promise.all([game({action:'cashout-crash',betId:bBet},B,null),game({action:'cashout-crash',betId:bBet},B,null)]);
    // Evaluate both race responses; at most one can settle.
    assert.equal(responses.filter(x=>x.status===200).length,1);assert.ok(responses.some(x=>[404,409].includes(x.status)));
    const win=responses.find(x=>x.status===200).payload;
    assert.equal(win.state?.crashPoint,undefined);assert.equal(win.proof?.serverSeed,undefined);assert.equal(await balance(B),99000+money(win.payout));
    const during=(await req('/api/games',{account:B})).payload;assert.equal(during.latestCrash.crashPoint,undefined);assert.equal(during.recent.find(b=>b.id===bBet).revealedServerSeed,null);
    const auto=await until(async()=>{const bet=await db.gameBet.findUnique({where:{id:aBet}});return bet.status==='WON'?bet:false;});assert.equal(Number(auto.multiplier),1.2);assert.equal(money(auto.payout),1200);
    const lost=await until(async()=>{const bet=await db.gameBet.findUnique({where:{id:dBet}});return bet.status==='LOST'?bet:false;});assert.equal(money(lost.payout),0);
    const closed=await db.crashRound.findUnique({where:{id:round.id}});assert.equal(closed.status,'CRASHED');assert.equal(closed.revealedServerSeed,seed.seed);
    const after=(await req('/api/games',{account:A})).payload;assert.equal(after.latestCrash.crashPoint,seed.point);assert.equal(after.recent.find(b=>b.id===aBet).revealedServerSeed,seed.seed);
    assert.equal(await balance(A),100200);assert.equal(await balance(D),99000);assert.equal(await db.transaction.count({where:{userId:B.id,type:'WIN',description:'Premio Crash'}}),1);
    await until(()=>events.some(e=>e.status==='CRASHED'&&e.crashPoint===seed.point));
    assert.ok(events.every(e=>e.status==='CRASHED'||(e.crashPoint===undefined&&e.revealedServerSeed===undefined)));
  });
  await step('authentication: wrong password, new session on login, logout and account isolation',async()=>{
    await post('/api/auth/login',{email:A.email,password:'incorrect'},null,401);
    const login=await post('/api/auth/login',{email:A.email,password:'synthetic-test-password'},null,200);const old=A.cookie;A.cookie=login.headers.get('set-cookie').split(';')[0];assert.notEqual(A.cookie,old);
    const sessionCount=await db.session.count({where:{userId:A.id}});assert.ok(sessionCount>=1);
    await game({game:'DICE',stake:10},A,409,{'x-playzone-user':B.id});await game({game:'DICE',stake:10},null,401);
    await post('/api/auth/logout',{},A);assert.equal((await req('/api/auth/me',{account:A})).payload.authenticated,false);
    const login2=await post('/api/auth/login',{email:A.email,password:'synthetic-test-password'},null);A.cookie=login2.headers.get('set-cookie').split(';')[0];
    assert.equal((await current(A)).id,A.id);
  });
  await step('free credits: concurrent faucet claims credit once, real-money routes disabled',async()=>{
    const before=await balance(C);const results=await Promise.all([req('/api/faucet',{method:'POST',body:{},account:C,expected:null}),req('/api/faucet',{method:'POST',body:{},account:C,expected:null})]);
    assert.deepEqual(results.map(r=>r.status).sort(),[200,429]);assert.equal(await balance(C),before+50000);
    assert.equal(await db.transaction.count({where:{userId:C.id,description:'Faucet de fichas gratis'}}),1);
    for(const route of ['deposit','withdraw','transfer'])await post(`/api/${route}`,{},C,410);
  });
  await step('all four instant engines: decimal stakes, proofs and balanced ledger',async()=>{
    for(const [kind,params] of [['DICE',{chance:50,side:'over'}],['PLINKO',{rows:12,risk:'medium'}],['LIMBO',{target:1.5}],['FORTUNE',{}]]){
      const before=await balance(C);const res=(await game({action:'bet',game:kind,stake:1.1,params},C)).payload;
      proofOk(res.proof);assert.equal(money(res.balance),before-110+money(res.payout));assert.equal(await balance(C),money(res.balance));
      const stored=await db.gameBet.findUnique({where:{id:res.betId}});assert.equal(stored.game,kind);assert.equal(money(stored.stake),110);assert.equal(money(stored.payout),money(res.payout));assert.ok(['WON','LOST'].includes(stored.status));
    }
    const before=await balance(C), count=await db.gameBet.count({where:{userId:C.id}});
    for(const invalid of [true,'1',1.001,0,10001,[],null])await game({game:'DICE',stake:invalid},C,400);
    for(const [kind,params] of [['DICE',{chance:'no'}],['PLINKO',{rows:0}],['LIMBO',{target:99999}]])await game({game:kind,stake:2,params},C,400);
    assert.equal(await balance(C),before);assert.equal(await db.gameBet.count({where:{userId:C.id}}),count);
  });
  await step('Mines: hidden board, owner verification, invalid input and exactly-once cashout',async()=>{
    const before=await balance(C);await game({action:'start-mines',stake:2,mines:0},C,400);assert.equal(await balance(C),before);
    const start=(await game({action:'start-mines',stake:10,mines:3},C)).payload;
    assert.equal(start.mines,undefined);assert.equal(start.proof.serverSeed,undefined);
    const record=await db.gameBet.findUnique({where:{id:start.betId}}),safe=Array.from({length:25},(_,i)=>i).find(i=>!record.state.mines.includes(i));
    const snap=(await req('/api/games',{account:C})).payload;assert.equal(snap.activeMines.state.mines,undefined);assert.equal(snap.recent.find(x=>x.id===start.betId).state.mines,undefined);
    await game({action:'reveal-mines',betId:start.betId,tile:safe},A,404);await game({action:'reveal-mines',betId:start.betId,tile:true},C,400);
    await game({action:'cashout-mines',betId:start.betId},C,400);
    const opened=(await game({action:'reveal-mines',betId:start.betId,tile:safe},C)).payload;assert.equal(opened.hit,false);assert.equal(opened.mines,undefined);
    const winsBefore=await db.transaction.count({where:{userId:C.id,type:'WIN',description:'Premio Mines'}});
    const results=await Promise.all([req('/api/games',{method:'POST',body:{action:'cashout-mines',betId:start.betId},account:C,expected:null}),req('/api/games',{method:'POST',body:{action:'cashout-mines',betId:start.betId},account:C,expected:null})]);
    assert.equal(results.filter(r=>r.status===200).length,1);assert.ok(results.some(r=>[404,409].includes(r.status)));const paid=results.find(r=>r.status===200).payload;proofOk(paid.proof);assert.equal(await balance(C),before-1000+money(paid.payout));assert.equal(await db.transaction.count({where:{userId:C.id,type:'WIN',description:'Premio Mines'}}),winsBefore+1);
    const lostBefore=await balance(C);const next=(await game({action:'start-mines',stake:5,mines:3},C)).payload;const bet=await db.gameBet.findUnique({where:{id:next.betId}});const lost=(await game({action:'reveal-mines',betId:next.betId,tile:bet.state.mines[0]},C)).payload;assert.equal(lost.hit,true);proofOk(lost.proof);assert.equal(await balance(C),lostBefore-500);
  });
  await step('administrator and affiliate permissions, optimistic update and synthetic click',async()=>{
    await req('/api/admin',{expected:401});await req('/api/admin',{token:'wrong',expected:401});
    const admin=(await req('/api/admin',{token:adminToken})).payload;assert.equal(admin.users,4);assert.equal(admin.mode,'FREE_TO_PLAY');assert.equal(admin.offers.length,3);assert.ok(admin.offers.every(o=>!o.isActive));
    assert.equal((await req('/api/affiliates')).payload.offers.length,0);
    // Reserved example.com fixture is stored, never followed. No actual affiliate traffic.
    const offer=admin.offers[0], url='https://affiliate.example.com/synthetic?ref=a%2Fb&camp=mx&ref=second#go';
    const body={...offer,title:'Synthetic partner',badge:'Socio afiliado',description:'Synthetic fixture only',promoCode:'',url,ctaText:'Visitar sitio del socio',isActive:false,legalNote:'+18. Synthetic fixture only'};
    await req('/api/admin/affiliates',{method:'POST',account:C,expected:401});
    const added=(await req('/api/admin/affiliates',{method:'POST',token:adminToken,expected:201})).payload.offer;
    assert.equal(added.slot,4);assert.equal(added.isActive,false);assert.equal(added.url,'');
    await req('/api/admin/affiliates',{method:'PATCH',body,account:C,expected:401});
    const draft=(await req('/api/admin/affiliates',{method:'PATCH',body,token:adminToken})).payload.offer;
    assert.equal(draft.isActive,false);assert.equal(draft.url,url);
    assert.equal((await req('/api/affiliates')).payload.offers.length,0);
    await post('/api/track-click',{offerId:offer.id,source:'fixture'},C,400);
    await req('/api/admin/affiliates',{method:'PATCH',body:{...draft,isActive:true},token:adminToken,expected:400});
    await req('/api/admin/affiliates',{method:'PATCH',body:{...draft,isActive:true,publishConfirmed:true,promoCode:'PLAYZONE1000'},token:adminToken,expected:400});
    const publish={...draft,isActive:true,publishConfirmed:true};
    const result=(await req('/api/admin/affiliates',{method:'PATCH',body:publish,token:adminToken})).payload;assert.equal(result.offer.isActive,true);
    await req('/api/admin/affiliates',{method:'PATCH',body:publish,token:adminToken,expected:409});
    const publicOffers=(await req('/api/affiliates')).payload.offers;
    assert.equal(publicOffers.length,1);assert.equal(publicOffers[0].url,url);assert.equal(publicOffers[0].id,offer.id);
    await post('/api/track-click',{offerId:offer.id,source:'fixture',game:'DICE'},C);assert.equal(await db.affiliateClick.count({where:{userId:C.id,offerId:offer.id}}),1);
    const disabled=(await req('/api/admin/affiliates',{method:'PATCH',body:{action:'deactivate',id:offer.id,updatedAt:result.offer.updatedAt,isActive:false},token:adminToken})).payload.offer;
    assert.equal(disabled.isActive,false);assert.equal(disabled.url,url);
    assert.equal((await req('/api/affiliates')).payload.offers.length,0);
    assert.equal(await db.affiliateClick.count({where:{userId:C.id,offerId:offer.id}}),1);
    await post('/api/track-click',{offerId:offer.id,source:'fixture'},C,400);
  });
  await step('final ledger reconciliation, no orphan active bets, no real-money records',async()=>{
    for(const a of [A,B,C,D]){const {balance:total}=await ledger(a);assert.equal(await balance(a),total);assert.equal(await db.gameBet.count({where:{userId:a.id,status:'ACTIVE'}}),0);}
    assert.equal(await db.transaction.count({where:{type:{in:['DEPOSIT','WITHDRAWAL']}}}),0);
    assert.equal(await db.transfer.count(),0);
  });
  console.log(`Integration suite: ${passed} functional groups passed using disposable PostgreSQL; no external database used.`);
} catch(error) {
  console.error(logs.replaceAll(password,'[local-test-secret]').replaceAll(adminToken,'[local-test-secret]').replaceAll(pfKey,'[local-test-secret]').replaceAll(runtimeToken,'[local-test-secret]'));
  throw error;
} finally {
  socket?.disconnect();
  if(child&&child.exitCode===null){child.kill('SIGTERM');const timer=setTimeout(()=>child.kill('SIGKILL'),5000);await once(child,'exit');clearTimeout(timer);}
  await db?.$disconnect();
  if(pgStarted||pgAttempted){const status=spawnSync(pgBin('pg_ctl'),['-D',data,'status'],{env:cleanEnv,encoding:'utf8'});if(status.status===3)pgStarted=false;else{try{run(pgBin('pg_ctl'),['-D',data,'-m','fast','-w','stop']);pgStarted=false;}catch(error){console.error('Could not stop disposable cluster; retained local directory:',root);pgStarted=true;}}}
  if(!pgStarted)rmSync(root,{recursive:true,force:true});
}
