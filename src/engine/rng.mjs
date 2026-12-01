/** Mulberry32; state is checkpointed. No ambient randomness. */
export class Random {
  constructor(seed) { this.state=seed>>>0; }
  next() { let t=this.state=(this.state+0x6d2b79f5)>>>0; t=Math.imul(t^(t>>>15),t|1); t^=t+Math.imul(t^(t>>>7),t|61); return ((t^(t>>>14))>>>0)/4294967296; }
}
export const clamp01=x=>x<0?0:x>1?1:x;
export const modulo=(x,n)=>((x%n)+n)%n;
export const TAU=2*Math.PI;
export function latticeIndex(x,size,boundary) { if(boundary==='wrap') return modulo(x,size); const v=modulo(x,2*size); return v<size?v:2*size-1-v; }
