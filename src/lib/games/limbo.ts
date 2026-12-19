import { fairUnit } from '@/lib/provably-fair';
import type { GameResult } from './types';
const clamp=(v:number,min:number,max:number)=>Math.min(max,Math.max(min,v));
const round=(v:number)=>Math.floor(v*100+1e-9)/100;
export function evaluateLimbo(seed:string,client:string,nonce:number,params:Record<string,unknown>):GameResult {
 const target=clamp(Number(params.target??1.5),1.01,1000);
 const roll=Math.max(1,Math.floor((.97/(1-fairUnit(seed,client,nonce)))*100)/100);
 const won=roll>=target;
 return {won,multiplier:won?round(target):0,state:{roll,target}};
}
