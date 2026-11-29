import {nearestTarget,structuralStop} from "./structure.js";
export function buildStructuralSetup(analysis,config={}){
  if(!analysis||analysis.status!=="信号确认")return {ok:false,reason:"尚未达到信号确认状态"};
  const side=analysis.side,entry=analysis.currentPrice??analysis.price,stopInfo=structuralStop(analysis.candles,side,analysis.atr,config.stopBufferAtr??0.15);
  if(!stopInfo)return {ok:false,reason:"没有已确认的结构摆动点，无法确定止损"};
  const stop=stopInfo.price;
  if((side==="LONG"&&stop>=entry)||(side==="SHORT"&&stop<=entry))return {ok:false,reason:"结构止损方向错误"};
  const targetInfo=nearestTarget(analysis.candles,side,entry,analysis.atr,config.targetBufferAtr??0.10);
  if(!targetInfo)return {ok:false,reason:"前方没有可识别的有效支撑/阻力区域"};
  const risk=Math.abs(entry-stop),reward=Math.abs(targetInfo.price-entry),grossRR=reward/risk;
  const feeRate=(config.feePct??0.10)/100,slippage=(config.slippagePct??0.03)/100;
  const netReward=reward/entry-feeRate-slippage,netRisk=risk/entry+feeRate+slippage,netRR=netRisk>0?netReward/netRisk:0;
  if(netReward<=0)return {ok:false,reason:"扣除费用及滑点后，目标净收益不为正",stopInfo,targetInfo,grossRR,netRR};
  if(netRR<(config.minNetRR??1.5))return {ok:false,reason:`结构目标净盈亏比 ${netRR.toFixed(2)}R，低于最低要求 ${(config.minNetRR??1.5).toFixed(2)}R`,stopInfo,targetInfo,grossRR,netRR};
  return {ok:true,side,entry,stop,target:targetInfo.price,stopInfo,targetInfo,grossRR,netRR,reason:"结构止损有效，结构目标通过净盈亏比检查"};
}
