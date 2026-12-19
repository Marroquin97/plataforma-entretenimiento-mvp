import type { Game } from './games/types';
import { evaluateCrash } from './games/crash';
import { evaluateDice } from './games/dice';
import { evaluateFortune } from './games/fortune';
import { evaluateLimbo } from './games/limbo';
import { evaluateMines } from './games/mines';
import { evaluatePlinko } from './games/plinko';
export type { Game } from './games/types';
export type Result = { multiplier:number; state:Record<string,unknown>; won:boolean };
export { crashPoint } from './games/crash';
export { minesMultiplier } from './games/mines';
export { plinkoPath } from './games/plinko';
export function evaluate(game:Game,seed:string,client:string,nonce:number,params:Record<string,unknown>):Result {
 if(game==='CRASH')return evaluateCrash(seed,client,nonce);
 if(game==='MINES')return evaluateMines(seed,client,nonce,params);
 if(game==='PLINKO')return evaluatePlinko(seed,client,nonce,params);
 if(game==='DICE')return evaluateDice(seed,client,nonce,params);
 if(game==='LIMBO')return evaluateLimbo(seed,client,nonce,params);
 if(game==='FORTUNE')return evaluateFortune(seed,client,nonce);
 throw new Error('Juego desconocido');
}
