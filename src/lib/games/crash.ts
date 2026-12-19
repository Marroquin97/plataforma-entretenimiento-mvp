import { fairBlock } from '@/lib/provably-fair';
import type { GameResult } from './types';
export function crashPoint(seed:string,client:string,nonce:number){const h=fairBlock(seed,client,nonce).readUInt32BE(0);if(h%101===0)return 1;const r=h/0x100000000;return Math.max(1,Math.floor((.97/(1-r))*100)/100)}
export function evaluateCrash(seed:string,client:string,nonce:number):GameResult {const point=crashPoint(seed,client,nonce);return{won:true,multiplier:point,state:{crashPoint:point}}}
