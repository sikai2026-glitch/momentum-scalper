export function ema(values, period=20){
  const out=Array(values.length).fill(null); if(values.length<period)return out;
  let v=values.slice(0,period).reduce((a,b)=>a+b,0)/period; out[period-1]=v;
  const k=2/(period+1); for(let i=period;i<values.length;i++){v=values[i]*k+v*(1-k);out[i]=v;} return out;
}
export function atr(candles, period=14){
  const tr=candles.map((c,i)=>i===0?c.high-c.low:Math.max(c.high-c.low,Math.abs(c.high-candles[i-1].close),Math.abs(c.low-candles[i-1].close)));
  return ema(tr,period);
}
export function slopePct(series, index, lookback=3){
  const a=series[index],b=series[Math.max(0,index-lookback)]; return a&&b?(a-b)/b*100:0;
}
