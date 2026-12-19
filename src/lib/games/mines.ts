import { fairUnit } from '@/lib/provably-fair';
import type { GameResult } from './types';
const clamp=(v:number,min:number,max:number)=>Math.min(max,Math.max(min,v));
const round=(v:number)=>Math.floor(v*100+1e-9)/100;
export function evaluateMines(seed:string,client:string,nonce:number,params:Record<string,unknown>):GameResult {
 const minesCount=clamp(Math.floor(Number(params.mines??3)),1,24),pool=Array.from({length:25},(_,i)=>i);
 for(let i=0;i<minesCount;i++){const j=i+Math.floor(fairUnit(seed,client,nonce,i)*(25-i));[pool[i],pool[j]]=[pool[j],pool[i]]}
 return {won:true,multiplier:0,state:{mines:pool.slice(0,minesCount),revealed:[],minesCount}};
}
export function minesMultiplier(mines:number,revealed:number,edge=.03){let probability=1;for(let i=0;i<revealed;i++)probability*=((25-mines-i)/(25-i));return probability?round((1-edge)/probability):0}
