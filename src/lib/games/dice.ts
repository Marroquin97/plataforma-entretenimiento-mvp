import { fairUnit } from '@/lib/provably-fair';
import type { GameResult } from './types';
const round=(v:number)=>Math.floor(v*100+1e-9)/100;
export function evaluateDice(seed:string,client:string,nonce:number,params:Record<string,unknown>):GameResult {
 const chance=Math.min(98,Math.max(2,Number(params.chance??50))),side=params.side==='under'?'under':'over';
 const roll=Math.floor(fairUnit(seed,client,nonce)*10000)/100;
 const won=side==='over'?roll>100-chance:roll<chance;
 return {won,multiplier:won?round(.97/(chance/100)):0,state:{roll,chance,side}};
}
