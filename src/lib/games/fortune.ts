import { fairBlock, fairUnit } from '@/lib/provably-fair';
import type { GameResult } from './types';
const round=(v:number)=>Math.floor(v*100+1e-9)/100;
function symbolAt(seed:string,client:string,nonce:number,cursor:number){const n=fairBlock(seed,client,nonce,cursor).readUInt32BE(0)%10000;return n<4400?'🍒':n<6800?'🍋':n<8300?'🍇':n<9300?'🔔':n<9850?'💎':'🃏'}
export function evaluateFortune(seed:string,client:string,nonce:number):GameResult {
 const grid=Array.from({length:9},(_,i)=>symbolAt(seed,client,nonce,i));
 const lines=[[0,1,2],[3,4,5],[6,7,8],[0,4,8],[2,4,6]],pay:Record<string,number>={'🍒':2,'🍋':2.5,'🍇':3,'🔔':5,'💎':10,'🃏':8};
 let multiplier=0;const wins:number[]=[];
 for(let i=0;i<lines.length;i++){const line=lines[i].map(n=>grid[n]),symbol=line.find(s=>s!=='🃏')??'🃏';if(line.every(s=>s==='🃏'||s===symbol)){multiplier+=pay[symbol]??8;wins.push(i)}}
 const full=grid.every(s=>s===grid[0]);if(full)multiplier*=([2,5,10][Math.floor(fairUnit(seed,client,nonce,10)*3)]);
 return {won:multiplier>0,multiplier:round(multiplier),state:{grid,lines:wins,full}};
}
