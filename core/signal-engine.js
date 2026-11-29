import {ema,atr,slopePct} from "./indicators.js";
import {structureBias} from "./structure.js";

export function analyzeSignal(c5,c15,ticker,spread,config={}){
  const c5x=c5.slice(0,-1),c15x=c15.slice(0,-1);
  if(c5x.length<35||c15x.length<30)throw new Error("已收盘K线不足，至少需要35根5m及30根15m");
  const close5=c5x.map(x=>x.close),close15=c15x.map(x=>x.close),e5=ema(close5,20),e15=ema(close15,20),a5=atr(c5x,14);
  const i=c5x.length-1,price=close5[i],ema5=e5[i],atr5=a5[i]||0;
  const s5=slopePct(e5,i,3),s15=slopePct(e15,c15x.length-1,3),ema15=e15.at(-1),price15=close15.at(-1);
  const b5=structureBias(c5x),trend5=price>ema5&&s5>0.015&&b5==="UP"?"LONG":price<ema5&&s5< -0.015&&b5==="DOWN"?"SHORT":"NEUTRAL";
  const trend15=price15>ema15&&s15>0.02?"LONG":price15<ema15&&s15< -0.02?"SHORT":"NEUTRAL";
  const aligned=trend5!=="NEUTRAL"&&trend5===trend15,side=aligned?trend5:null;
  const dist=atr5?Math.abs(price-ema5)/atr5:Infinity;
  const lookback=4,tail=c5x.slice(-lookback),touch=side==="LONG"?tail.some(c=>c.low<=ema5+atr5*0.25):side==="SHORT"?tail.some(c=>c.high>=ema5-atr5*0.25):false;
  const last=c5x[i],prev=c5x[i-1];
  const trigger=side==="LONG"?(last.close>last.open&&last.close>prev.high&&last.close>ema5):(side==="SHORT"?(last.close<last.open&&last.close<prev.low&&last.close<ema5):false);
  const spreadOk=Number.isFinite(spread)&&spread<=config.maxSpreadPct;
  const liquidityOk=+ticker.quoteVolume>=config.minQuoteVolume;
  const qualified=liquidityOk&&spreadOk;
  let status="合格候选",reason="基础流动性和价差过滤通过";
  if(!qualified){status="不合格";reason=!liquidityOk?"24h成交额不足":"盘口价差超限";}
  else if(!aligned){status="合格候选";reason="方向尚未形成一致结构";}
  else if(!touch){status=side==="LONG"?"多头观察":"空头观察";reason="15m/5m方向一致，等待价格回调";}
  else if(!trigger){status="等待确认";reason="已进入回调区域，尚无已收盘K线触发";}
  else {status="信号确认";reason="方向、回调测试及收盘触发全部满足";}
  return {symbol:ticker.symbol,price,currentPrice:+ticker.lastPrice||price,change:+ticker.priceChangePercent,quoteVolume:+ticker.quoteVolume,spread,qualified,side,status,reason,trend5,trend15,structure:b5,ema5,ema15,slope5:s5,slope15:s15,atr:atr5,atrPct:atr5/price*100,dist,pullback:touch,trigger,closedAt:last.closeTime,candles:c5x,emaSeries:e5};
}
