import { fairUnit } from '@/lib/provably-fair';
import type { GameResult } from './types';
const clamp=(v:number,min:number,max:number)=>Math.min(max,Math.max(min,v));
const round=(v:number)=>Math.floor(v*100+1e-9)/100;
export function plinkoPath(seed:string,client:string,nonce:number,rows:number){return Array.from({length:rows},(_,i)=>fairUnit(seed,client,nonce,i)<.5?0:1)}
export function evaluatePlinko(seed:string,client:string,nonce:number,params:Record<string,unknown>):GameResult {
 const rows=clamp(Math.floor(Number(params.rows??12)),8,16),risk=['low','medium','high'].includes(String(params.risk))?String(params.risk):'medium';
 const path=plinkoPath(seed,client,nonce,rows),slot=path.reduce<number>((sum,step)=>sum+step,0);
 const distance=Math.min(slot,rows-slot),edge=(rows/2-distance)/(rows/2),max=risk==='low'?5:risk==='medium'?30:rows===16?1000:100;
 const multiplier=round(.2+(max-.2)*Math.pow(edge,risk==='high'?2.1:1.6));
 return {won:multiplier>0,multiplier,state:{rows,risk,slot,landing:slot,path}};
}
