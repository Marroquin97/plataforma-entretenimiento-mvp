export type Game='CRASH'|'MINES'|'PLINKO'|'DICE'|'LIMBO'|'FORTUNE';
export type GameResult={multiplier:number;state:Record<string,unknown>;won:boolean};
