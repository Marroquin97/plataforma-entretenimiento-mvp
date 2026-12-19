import { fairBlock, fairUnit } from '@/lib/provably-fair';

export type Game = 'CRASH'|'MINES'|'PLINKO'|'DICE'|'LIMBO'|'FORTUNE';
export type Result = { multiplier:number; state:Record<string,unknown>; won:boolean };
const clamp=(v:number,min:number,max:number)=>Math.min(max,Math.max(min,v));
const round=(v:number)=>Math.floor(v*100+1e-9)/100;
function symbolAt(seed:string,client:string,nonce:number,cursor:number){const n=fairBlock(seed,client,nonce,cursor).readUInt32BE(0)%10000;return n<4400?'🍒':n<6800?'🍋':n<8300?'🍇':n<9300?'🔔':n<9850?'💎':'🃏'};

export function crashPoint(seed:string,client:string,nonce:number){const h=fairBlock(seed,client,nonce).readUInt32BE(0);if(h%101===0)return 1;const r=h/0x100000000;return Math.max(1,Math.floor((0.97/(1-r))*100)/100);}
export function evaluate(game:Game,seed:string,client:string,nonce:number,params:Record<string,unknown>):Result{
  const u=(cursor=0)=>fairUnit(seed,client,nonce,cursor);
  if(game==='DICE'){const chance=clamp(Number(params.chance??50),2,98),side=params.side==='under'?'under':'over',roll=Math.floor(u()*10000)/100,won=side==='over'?roll>100-chance:roll<chance;return{won,multiplier:won?round(.97/(chance/100)):0,state:{roll,chance,side}};}
  if(game==='LIMBO'){const target=clamp(Number(params.target??1.5),1.01,1000),roll=Math.max(1,Math.floor((.97/(1-u()))*100)/100),won=roll>=target;return{won,multiplier:won?round(target):0,state:{roll,target}};}
  if(game==='PLINKO'){const rows=clamp(Math.floor(Number(params.rows??12)),8,16),risk=['low','medium','high'].includes(String(params.risk))?String(params.risk):'medium';let slot=0;for(let i=0;i<rows;i++)if(u(i)<.5)slot++;const distance=Math.min(slot,rows-slot),edge=(rows/2-distance)/(rows/2);const max=risk==='low'?5:risk==='medium'?30:rows===16?1000:100;const multiplier=round(.2+(max-.2)*Math.pow(edge,risk==='high'?2.1:1.6));return{won:multiplier>0,multiplier,state:{rows,risk,slot,landing:slot,path:plinkoPath(seed,client,nonce,rows)}};}
  if(game==='FORTUNE'){const grid=Array.from({length:9},(_,i)=>symbolAt(seed,client,nonce,i));const lines=[[0,1,2],[3,4,5],[6,7,8],[0,4,8],[2,4,6]];const pay:Record<string,number>={'🍒':2,'🍋':2.5,'🍇':3,'🔔':5,'💎':10,'🃏':8};let multiplier=0;const wins=[];for(let i=0;i<lines.length;i++){const line=lines[i].map(n=>grid[n]);const symbol=line.find(s=>s!=='🃏')??'🃏';if(line.every(s=>s==='🃏'||s===symbol)){multiplier+=pay[symbol]??8;wins.push(i)}}const full=grid.every(s=>s===grid[0]);if(full)multiplier*=([2,5,10][Math.floor(u(10)*3)]);return{won:multiplier>0,multiplier:round(multiplier),state:{grid,lines:wins,full}};}
  if(game==='MINES'){const minesCount=clamp(Math.floor(Number(params.mines??3)),1,24),pool=Array.from({length:25},(_,i)=>i);for(let i=0;i<minesCount;i++){const j=i+Math.floor(u(i)* (25-i));[pool[i],pool[j]]=[pool[j],pool[i]]}return{won:true,multiplier:0,state:{mines:pool.slice(0,minesCount),revealed:[],minesCount}};}
  if(game==='CRASH')return{won:true,multiplier:crashPoint(seed,client,nonce),state:{crashPoint:crashPoint(seed,client,nonce)}};
  throw new Error('Juego desconocido');
}

export function minesMultiplier(mines:number,revealed:number,edge=.03){let probability=1;for(let i=0;i<revealed;i++)probability*=((25-mines-i)/(25-i));return probability?round((1-edge)/probability):0;}

export function plinkoPath(seed:string,client:string,nonce:number,rows:number){const path:number[]=[];for(let i=0;i<rows;i++)path.push(fairUnit(seed,client,nonce,i)<.5?0:1);return path;}
