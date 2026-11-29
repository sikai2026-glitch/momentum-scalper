// A pivot is usable only after `right` fully closed candles have formed.
export function pivots(candles,left=2,right=2){
  const highs=[],lows=[];
  for(let i=left;i<candles.length-right;i++){
    const c=candles[i],before=candles.slice(i-left,i),after=candles.slice(i+1,i+right+1);
    if(before.every(x=>c.high>x.high)&&after.every(x=>c.high>=x.high))highs.push({index:i,price:c.high,time:c.time});
    if(before.every(x=>c.low<x.low)&&after.every(x=>c.low<=x.low))lows.push({index:i,price:c.low,time:c.time});
  }
  return {highs,lows};
}
export function structureBias(candles){
  const p=pivots(candles); if(p.highs.length<2||p.lows.length<2)return "MIXED";
  const h=p.highs.slice(-2),l=p.lows.slice(-2);
  if(h[1].price>h[0].price&&l[1].price>l[0].price)return "UP";
  if(h[1].price<h[0].price&&l[1].price<l[0].price)return "DOWN";
  return "MIXED";
}
export function nearestTarget(candles,side,entry,atrValue,zoneAtr=0.10){
  const p=pivots(candles.slice(-40)), candidates=side==="LONG"?p.highs.filter(x=>x.price>entry).sort((a,b)=>a.price-b.price):p.lows.filter(x=>x.price<entry).sort((a,b)=>b.price-a.price);
  if(!candidates.length)return null;
  const pivot=candidates[0],target=side==="LONG"?pivot.price-atrValue*zoneAtr:pivot.price+atrValue*zoneAtr;
  if((side==="LONG"&&target<=entry)||(side==="SHORT"&&target>=entry))return null;
  return {price:target,level:pivot.price,index:pivot.index,time:pivot.time,kind:side==="LONG"?"前方摆动高点阻力":"前方摆动低点支撑"};
}
export function structuralStop(candles,side,atrValue,bufferAtr=0.15){
  const p=pivots(candles.slice(-40)); const list=side==="LONG"?p.lows:p.highs; if(!list.length)return null;
  const pivot=list[list.length-1]; return {price:side==="LONG"?pivot.price-atrValue*bufferAtr:pivot.price+atrValue*bufferAtr,pivot:pivot.price,index:pivot.index,time:pivot.time};
}
