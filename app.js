(() => {
"use strict";

const API_BASES = ["https://fapi.binance.com", "https://fapi1.binance.com", "https://fapi2.binance.com"];
const $ = (id) => document.getElementById(id);
const state = {
  exchangeSymbols: new Set(), tickers: [], rows: [], selected: null, selectedAnalysis: null,
  klines: [], journal: loadJournal(), plan: null, lastUpdated: null, scanning: false, timer: null
};
const fmt = (n, digits=2) => Number.isFinite(Number(n)) ? Number(n).toLocaleString("en-US",{maximumFractionDigits:digits}) : "—";
const pct = (n,d=2) => Number.isFinite(Number(n)) ? `${Number(n)>0?"+":""}${Number(n).toFixed(d)}%` : "—";
const money = (n,d=2) => Number.isFinite(Number(n)) ? `${Number(n)<0?"-":""}${Math.abs(Number(n)).toLocaleString("en-US",{minimumFractionDigits:d,maximumFractionDigits:d})} USDT` : "—";
const sleep = ms => new Promise(r=>setTimeout(r,ms));
function toast(message){const el=$("toast");el.textContent=message;el.classList.add("show");setTimeout(()=>el.classList.remove("show"),2400);}
function setStatus(kind,text){const el=$("connectionStatus");el.className=`status-pill status-${kind}`;el.innerHTML=`<i></i>${text}`;}
function loadJournal(){try{return JSON.parse(localStorage.getItem("ms-journal-v1")||"[]");}catch{return [];}}
function persistJournal(){localStorage.setItem("ms-journal-v1",JSON.stringify(state.journal));renderJournal();}
function persistSettings(){const data={equity:$("equity").value,riskPct:$("riskPct").value,leverage:$("leverage").value,feePct:$("feePct").value,minVolume:$("minVolume").value,maxSpread:$("maxSpread").value,candidateLimit:$("candidateLimit").value,marketMode:$("marketMode").value};localStorage.setItem("ms-settings-v1",JSON.stringify(data));}
function loadSettings(){try{const d=JSON.parse(localStorage.getItem("ms-settings-v1")||"{}");Object.entries(d).forEach(([k,v])=>{if($(k))$(k).value=v;});}catch{}}
async function api(path,params={}) {
  const qs=new URLSearchParams(params).toString();
  let lastError;
  for(const base of API_BASES){
    try{
      const controller=new AbortController();const timeout=setTimeout(()=>controller.abort(),12000);
      const res=await fetch(`${base}${path}${qs?`?${qs}`:""}`,{signal:controller.signal,cache:"no-store"});
      clearTimeout(timeout);
      if(!res.ok){let body="";try{body=await res.text();}catch{};throw new Error(`HTTP ${res.status}${body?`: ${body.slice(0,120)}`:""}`);}
      return await res.json();
    }catch(e){lastError=e;}
  }
  throw new Error(lastError?.message||"无法连接 Binance API");
}
async function loadExchangeInfo(){
  const info=await api("/fapi/v1/exchangeInfo");
  state.exchangeSymbols=new Set(info.symbols.filter(s=>s.quoteAsset==="USDT"&&s.contractType==="PERPETUAL"&&s.status==="TRADING").map(s=>s.symbol));
}
function calcEMA(values,period=20){const out=Array(values.length).fill(null);if(values.length<period)return out;let seed=values.slice(0,period).reduce((a,b)=>a+b,0)/period;out[period-1]=seed;const k=2/(period+1);for(let i=period;i<values.length;i++){seed=values[i]*k+seed*(1-k);out[i]=seed;}return out;}
function calcATR(candles,period=14){const trs=[];for(let i=0;i<candles.length;i++){const c=candles[i],prev=candles[i-1];trs.push(i===0?c.high-c.low:Math.max(c.high-c.low,Math.abs(c.high-prev.close),Math.abs(c.low-prev.close)));}return calcEMA(trs,period);}
function parseKlines(raw){return raw.map(k=>({time:+k[0],open:+k[1],high:+k[2],low:+k[3],close:+k[4],volume:+k[5],closeTime:+k[6],quoteVolume:+k[7],takerBuyQuote:+k[10]}));}
function structureBias(candles){
  if(candles.length<12)return "UNKNOWN";
  const recent=candles.slice(-12);
  const highs=recent.map(c=>c.high),lows=recent.map(c=>c.low);
  const firstHigh=Math.max(...highs.slice(0,5)),lastHigh=Math.max(...highs.slice(-5));
  const firstLow=Math.min(...lows.slice(0,5)),lastLow=Math.min(...lows.slice(-5));
  if(lastHigh>firstHigh&&lastLow>firstLow)return "UP";
  if(lastHigh<firstHigh&&lastLow<firstLow)return "DOWN";
  return "MIXED";
}
function analyze(c5,c15,ticker){
  const closed5=c5.slice(0,-1),closed15=c15.slice(0,-1);
  if(closed5.length<30||closed15.length<25)throw new Error("K线数据不足");
  const closes5=closed5.map(c=>c.close),closes15=closed15.map(c=>c.close);
  const ema5=calcEMA(closes5,20),ema15=calcEMA(closes15,20);
  const atrs=calcATR(closed5,14);
  const i=closed5.length-1,prev=i-1;
  const price=closes5[i],ema=ema5[i],emaPrev=ema5[Math.max(0,i-3)]||ema;
  const slope=(ema-emaPrev)/emaPrev*100;
  const atr=atrs[i]||0,dist=atr?Math.abs(price-ema)/atr:99;
  const ema15Now=ema15.at(-1),ema15Prev=ema15.at(-4)||ema15Now;
  const slope15=(ema15Now-ema15Prev)/ema15Prev*100;
  const struct=structureBias(closed5);
  const trend5=price>ema&&slope>0.015&&struct==="UP"?"LONG":price<ema&&slope< -0.015&&struct==="DOWN"?"SHORT":"MIXED";
  const trend15=closes15.at(-1)>ema15Now&&slope15>0.02?"LONG":closes15.at(-1)<ema15Now&&slope15< -0.02?"SHORT":"MIXED";
  const candle=closed5[i],prior=closed5[prev];
  const bullish=candle.close>candle.open,bearish=candle.close<candle.open;
  const longBreak=bullish&&candle.close>prior.high;
  const shortBreak=bearish&&candle.close<prior.low;
  const aligned=trend5===trend15&&trend5!=="MIXED";
  const pullback=dist<=0.8;
  const direction=aligned?trend5:"NEUTRAL";
  let signal="观察";
  if(aligned&&pullback&&(direction==="LONG"?longBreak:shortBreak))signal=direction==="LONG"?"多头触发":"空头触发";
  else if(aligned&&pullback)signal="等待确认";
  else if(aligned)signal="等待回调";
  else signal="无明确趋势";
  const local=c5.slice(-8,-1);
  const swingHigh=Math.max(...local.map(c=>c.high)),swingLow=Math.min(...local.map(c=>c.low));
  const buffer=atr*0.2;
  const stopLong=swingLow-buffer,stopShort=swingHigh+buffer;
  return {symbol:ticker.symbol,price,change:+ticker.priceChangePercent,quoteVolume:+ticker.quoteVolume,
    ema,ema15:ema15Now,slope,slope15,atr,atrPct:atr/price*100,dist,trend5,trend15,structure:struct,
    direction,signal,pullback,longBreak,shortBreak,stopLong,stopShort,swingHigh,swingLow,
    candles:closed5,emaSeries:ema5,closedAt:candle.closeTime};
}
async function mapLimit(items,limit,fn){const results=[];let idx=0;const workers=Array.from({length:Math.min(limit,items.length)},async()=>{while(idx<items.length){const i=idx++;try{results[i]=await fn(items[i],i);}catch(e){results[i]={error:e.message,item:items[i]};}await sleep(80);}});await Promise.all(workers);return results;}
function chooseCandidates(tickers){
  const minVol=+$("minVolume").value,mode=$("marketMode").value;
  let list=tickers.filter(t=>state.exchangeSymbols.has(t.symbol)&&+t.quoteVolume>=minVol&&+t.lastPrice>0);
  if(mode==="gainers")list.sort((a,b)=>+b.priceChangePercent-+a.priceChangePercent);
  else if(mode==="losers")list.sort((a,b)=>+a.priceChangePercent-+b.priceChangePercent);
  else list.sort((a,b)=>Math.abs(+b.priceChangePercent)-Math.abs(+a.priceChangePercent));
  return list.slice(0,+$("candidateLimit").value);
}
async function scanMarket(){
  if(state.scanning)return;state.scanning=true;$("refreshBtn").disabled=true;$("scanMessage").textContent="正在获取市场数据…";setStatus("idle","扫描中");
  try{
    if(!state.exchangeSymbols.size)await loadExchangeInfo();
    const tickers=await api("/fapi/v1/ticker/24hr");
    state.tickers=tickers;
    const candidates=chooseCandidates(tickers);
    $("scanMessage").textContent=`正在分析 ${candidates.length} 个候选合约…`;
    const analyses=await mapLimit(candidates,3,async t=>{
      const [raw5,raw15,book]=await Promise.all([
        api("/fapi/v1/klines",{symbol:t.symbol,interval:"5m",limit:100}),
        api("/fapi/v1/klines",{symbol:t.symbol,interval:"15m",limit:80}),
        api("/fapi/v1/ticker/bookTicker",{symbol:t.symbol})
      ]);
      const spread=(+book.askPrice-+book.bidPrice)/((+book.askPrice+ +book.bidPrice)/2)*100;
      const a=analyze(parseKlines(raw5),parseKlines(raw15),t);a.spread=spread;
      a.qualified=spread<=+$("maxSpread").value;
      if(!a.qualified && (a.signal==="多头触发" || a.signal==="空头触发")) a.signal="价差不合格";
      return a;
    });
    state.rows=analyses.filter(a=>!a.error).sort((a,b)=>Math.abs(b.change)-Math.abs(a.change));
    renderMarket();renderStats();
    state.lastUpdated=new Date();$("lastUpdated").textContent=state.lastUpdated.toLocaleString("zh-CN",{hour12:false});
    $("scanMessage").textContent=`完成：${state.rows.length} 个合约有有效分析；基础过滤前候选 ${candidates.length} 个。`;
    setStatus("live","行情已更新");
    if(state.selected){const found=state.rows.find(r=>r.symbol===state.selected);if(found)await selectSymbol(found.symbol,false);}
    else if(state.rows.length)await selectSymbol(state.rows[0].symbol,false);
  }catch(e){setStatus("error","连接失败");$("scanMessage").textContent=e.message;toast(`行情获取失败：${e.message}`);}
  finally{state.scanning=false;$("refreshBtn").disabled=false;}
}
function tag(text,type="neutral"){return `<span class="tag tag-${type}">${text}</span>`;}
function renderMarket(){
  const tbody=$("marketRows");
  if(!state.rows.length){tbody.innerHTML='<tr><td colspan="8" class="empty-cell">没有符合条件的合约，尝试降低成交额门槛或扩大扫描数量</td></tr>';return;}
  tbody.innerHTML=state.rows.map(r=>{
    const dir=r.direction==="LONG"?"多头":r.direction==="SHORT"?"空头":"震荡";
    const dirTag=r.direction==="LONG"?"long":r.direction==="SHORT"?"short":"neutral";
    const sigType=r.signal.includes("触发")?"long":r.signal==="等待确认"?"wait":"neutral";
    const distText=Number.isFinite(r.dist)?`${r.dist.toFixed(2)} ATR`:"—";
    return `<tr data-symbol="${r.symbol}" class="${state.selected===r.symbol?"selected":""}">
      <td><span class="symbol-cell">${r.symbol}</span><span class="sub-cell">${r.spread.toFixed(3)}% spread</span></td>
      <td>${fmt(r.price,8)}</td><td class="${r.change>=0?"positive":"negative"}">${pct(r.change)}</td>
      <td>${fmt(r.quoteVolume/1e6,2)}M</td><td>${tag(dir,dirTag)}</td>
      <td>${tag(r.trend5==="LONG"?"上行":r.trend5==="SHORT"?"下行":"混合",r.trend5==="LONG"?"long":r.trend5==="SHORT"?"short":"neutral")}</td>
      <td>${distText}</td><td>${tag(r.signal,sigType)}</td></tr>`;
  }).join("");
  tbody.querySelectorAll("tr[data-symbol]").forEach(tr=>tr.addEventListener("click",()=>selectSymbol(tr.dataset.symbol)));
}
function renderStats(){
  $("qualifiedCount").textContent=state.rows.filter(r=>r.qualified).length;
  $("longCount").textContent=state.rows.filter(r=>r.direction==="LONG").length;
  $("shortCount").textContent=state.rows.filter(r=>r.direction==="SHORT").length;
  $("waitCount").textContent=state.rows.filter(r=>r.signal==="等待确认").length;
}
async function selectSymbol(symbol,fetchAgain=true){
  const row=state.rows.find(r=>r.symbol===symbol);if(!row)return;
  state.selected=symbol;state.selectedAnalysis=row;
  $("marketRows").querySelectorAll("tr").forEach(tr=>tr.classList.toggle("selected",tr.dataset.symbol===symbol));
  $("selectedSymbol").textContent=symbol;$("selectedMeta").textContent=`24h ${pct(row.change)} · 成交额 ${fmt(row.quoteVolume/1e6,2)}M USDT · 价差 ${row.spread.toFixed(3)}%`;
  $("chartEmpty").style.display="none";
  try{
    if(fetchAgain){const raw=await api("/fapi/v1/klines",{symbol,interval:"5m",limit:100});state.klines=parseKlines(raw).slice(0,-1);}
    else state.klines=row.candles;
    drawChart(state.klines);
    renderAnalysis(row);
    $("fillFromSignal").disabled=false;
  }catch(e){$("chartEmpty").style.display="grid";$("chartEmpty").textContent=`K线加载失败：${e.message}`;}
}
function renderAnalysis(r){
  $("chartPrice").textContent=`现价 ${fmt(r.price,8)} · EMA20 ${fmt(r.ema,8)}`;
  $("analysisSummary").innerHTML=`
    <div class="analysis-chip"><span>5m EMA20斜率</span><strong>${pct(r.slope,3)}</strong></div>
    <div class="analysis-chip"><span>ATR(14)</span><strong>${fmt(r.atr,8)} / ${pct(r.atrPct,2)}</strong></div>
    <div class="analysis-chip"><span>价格偏离 EMA20</span><strong>${r.dist.toFixed(2)} ATR</strong></div>
    <div class="analysis-chip"><span>15m趋势</span><strong>${r.trend15==="LONG"?"多头":r.trend15==="SHORT"?"空头":"混合"}</strong></div>
    <div class="analysis-chip"><span>5m结构</span><strong>${r.structure}</strong></div>
    <div class="analysis-chip"><span>价差</span><strong>${r.spread.toFixed(3)}%</strong></div>`;
  const dir=$("signalDirection");dir.className=`signal-direction ${r.direction==="LONG"?"long":r.direction==="SHORT"?"short":"neutral"}`;
  dir.textContent=r.signal==="多头触发"?"多头候选触发":r.signal==="空头触发"?"空头候选触发":r.signal;
  const checks=[
    [r.trend15===r.direction&&r.direction!=="NEUTRAL","15分钟与5分钟方向一致",r.direction==="NEUTRAL"?"warn":"pass"],
    [r.trend5!=="MIXED","5分钟 EMA20 与结构方向明确",r.trend5==="MIXED"?"fail":"pass"],
    [r.pullback,"价格处于 EMA20 的 0.8 ATR 回调观察区",r.pullback?"pass":"warn"],
    [r.direction==="LONG"?r.longBreak:r.direction==="SHORT"?r.shortBreak:false,"已收盘K线突破前一根局部高/低点",r.longBreak||r.shortBreak?"pass":"warn"],
    [r.qualified,`盘口价差符合上限（${r.spread.toFixed(3)}%）`,r.qualified?"pass":"fail"]
  ];
  $("checkList").innerHTML=checks.map(([ok,label,kind])=>`<div class="check-item ${ok?"pass":kind}"><span class="check-dot"></span>${label}：${ok?"通过":"未通过/待确认"}</div>`).join("");
}
function drawChart(candles){
  const canvas=$("priceChart"),ctx=canvas.getContext("2d"),rect=canvas.getBoundingClientRect(),dpr=window.devicePixelRatio||1;
  canvas.width=Math.max(300,rect.width*dpr);canvas.height=Math.max(180,rect.height*dpr);ctx.scale(dpr,dpr);
  const w=rect.width,h=rect.height;ctx.clearRect(0,0,w,h);
  if(candles.length<25)return;
  const closes=candles.map(c=>c.close),ema=calcEMA(closes,20);
  const slice=candles.slice(-65),offset=candles.length-slice.length;
  const all=slice.flatMap((c,i)=>[c.high,c.low,ema[offset+i]].filter(Number.isFinite));
  let min=Math.min(...all),max=Math.max(...all),pad=(max-min)*.12||max*.005;min-=pad;max+=pad;
  const left=58,right=12,top=14,bottom=25,plotW=w-left-right,plotH=h-top-bottom;
  const x=i=>left+(i+.5)*plotW/slice.length,y=p=>top+(max-p)/(max-min)*plotH;
  ctx.font="10px DM Mono, monospace";ctx.strokeStyle="#253447";ctx.fillStyle="#8293a8";ctx.lineWidth=1;
  for(let j=0;j<=4;j++){const yy=top+j*plotH/4;ctx.beginPath();ctx.moveTo(left,yy);ctx.lineTo(w-right,yy);ctx.stroke();const val=max-j*(max-min)/4;ctx.fillText(Number(val).toPrecision(5),5,yy+3);}
  const candleW=Math.max(2,plotW/slice.length*.58);
  slice.forEach((c,i)=>{const xx=x(i),up=c.close>=c.open,color=up?"#35c99c":"#ff6d7a";ctx.strokeStyle=color;ctx.fillStyle=color;ctx.beginPath();ctx.moveTo(xx,y(c.high));ctx.lineTo(xx,y(c.low));ctx.stroke();const yo=y(Math.max(c.open,c.close)),yc=y(Math.min(c.open,c.close));ctx.fillRect(xx-candleW/2,yo,candleW,Math.max(1,yc-yo));});
  ctx.strokeStyle="#eab96b";ctx.lineWidth=1.8;ctx.beginPath();let started=false;
  slice.forEach((c,i)=>{const v=ema[offset+i];if(v==null)return;const xx=x(i),yy=y(v);if(!started){ctx.moveTo(xx,yy);started=true;}else ctx.lineTo(xx,yy);});ctx.stroke();
  ctx.fillStyle="#8293a8";ctx.font="9px DM Mono, monospace";ctx.fillText("EMA20",w-58,13);
  const last=slice.at(-1);ctx.fillText(new Date(slice[0].time).toLocaleTimeString("zh-CN",{hour:"2-digit",minute:"2-digit"}),left,h-7);
  ctx.fillText(new Date(last.time).toLocaleTimeString("zh-CN",{hour:"2-digit",minute:"2-digit"}),w-62,h-7);
}
function fillPlan(){
  const r=state.selectedAnalysis;if(!r)return;
  const side=r.direction==="SHORT"?"SHORT":"LONG";
  $("planSide").value=side;$("entryPrice").value=r.price;
  $("stopPrice").value=side==="LONG"?r.stopLong:r.stopShort;
  const risk=Math.abs(r.price-(side==="LONG"?r.stopLong:r.stopShort));
  $("targetPrice").value=side==="LONG"?r.price+2*risk:r.price-2*risk;
  toast("已填入参考价格，请检查结构止损是否合理");
}
function calculatePlan(){
  $("planError").textContent="";$("planResult").classList.remove("empty-result");
  const equity=+$("equity").value,riskPct=+$("riskPct").value,lev=+$("leverage").value,feePct=+$("feePct").value;
  const entry=+$("entryPrice").value,stop=+$("stopPrice").value,target=+$("targetPrice").value,side=$("planSide").value;
  if(!(equity>0&&riskPct>0&&lev>=1&&entry>0&&stop>0)){ $("planError").textContent="请检查账户权益、风险比例、杠杆、入场价和止损价。";return;}
  const distance=Math.abs(entry-stop),riskFraction=distance/entry;
  if(riskFraction<=0||((side==="LONG"&&stop>=entry)||(side==="SHORT"&&stop<=entry))){$("planError").textContent="止损位置方向错误：多单止损应低于入场，空单止损应高于入场。";return;}
  const riskBudget=equity*riskPct/100;
  const feeRate=feePct/100;
  const notional=riskBudget/(riskFraction+feeRate);
  const qty=notional/entry,margin=notional/lev,fee=notional*feeRate;
  const grossLoss=notional*riskFraction,netLoss=grossLoss+fee;
  let rr=null,targetGross=null,targetNet=null;
  if(target>0&&((side==="LONG"&&target>entry)||(side==="SHORT"&&target<entry))){
    const rewardFraction=Math.abs(target-entry)/entry;targetGross=notional*rewardFraction;targetNet=targetGross-fee;rr=rewardFraction/riskFraction;
  }
  state.plan={symbol:state.selected||"MANUAL",side,entry,stop,target:target>0?target:null,equity,riskPct,leverage:lev,feePct,notional,qty,margin,riskBudget,fee,netLoss,rr,targetNet,createdAt:new Date().toISOString()};
  $("planResult").innerHTML=`<div class="result-grid">
    <div class="result-item"><span>建议名义仓位</span><strong>${money(notional)}</strong></div>
    <div class="result-item"><span>预估保证金</span><strong>${money(margin)}</strong></div>
    <div class="result-item"><span>下单数量</span><strong>${fmt(qty,6)}</strong></div>
    <div class="result-item"><span>计划净风险</span><strong class="negative">${money(netLoss)}</strong></div>
    <div class="result-item"><span>风险预算</span><strong>${money(riskBudget)}</strong></div>
    <div class="result-item"><span>往返手续费估算</span><strong>${money(fee)}</strong></div>
    <div class="result-item"><span>止损距离</span><strong>${pct(riskFraction*100,3)}</strong></div>
    <div class="result-item"><span>目标盈亏比</span><strong>${rr?`${rr.toFixed(2)}R`:"未设置"}</strong></div>
    </div><p class="muted tiny">仓位按「风险预算 ÷（止损价格变动比例 + 往返手续费率）」估算。未计滑点、资金费率、维持保证金、强平规则和交易所数量精度。实际下单前须进一步核对。</p>
    ${rr?`<p>目标价对应的估算净盈利：<strong class="positive">${money(targetNet)}</strong></p>`:""}`;
  $("savePlan").disabled=false;persistSettings();
}
function savePlan(){
  if(!state.plan)return;
  const p=state.plan;
  state.journal.unshift({id:crypto.randomUUID?crypto.randomUUID():String(Date.now()),date:new Date().toISOString(),symbol:p.symbol,side:p.side,entry:p.entry,stop:p.stop,risk:p.netLoss,pnl:null,note:`计划仓位 ${p.notional.toFixed(2)}U；${p.rr?`目标 ${p.rr.toFixed(2)}R`:"未设目标"}`});
  persistJournal();toast("交易计划已保存到本地记录");
}
function addActual(){
  const symbol=$("actualSymbol").value.trim().toUpperCase(),pnl=+$("actualPnl").value;
  if(!symbol||$("actualPnl").value===""){toast("请填写合约和实际盈亏");return;}
  state.journal.unshift({id:String(Date.now()),date:new Date().toISOString(),symbol,side:$("actualSide").value,entry:null,stop:null,risk:null,pnl,note:$("actualNote").value.trim()});
  persistJournal();$("actualSymbol").value="";$("actualPnl").value="";$("actualNote").value="";toast("交易记录已添加");
}
function renderJournal(){
  const tbody=$("journalRows"),items=state.journal;
  if(!items.length)tbody.innerHTML='<tr><td colspan="9" class="empty-cell">暂无交易记录</td></tr>';
  else tbody.innerHTML=items.map(x=>`<tr>
    <td>${new Date(x.date).toLocaleString("zh-CN",{month:"2-digit",day:"2-digit",hour:"2-digit",minute:"2-digit"})}</td>
    <td class="symbol-cell">${escapeHtml(x.symbol)}</td><td>${x.side==="LONG"?"多":"空"}</td>
    <td>${x.entry?fmt(x.entry,8):"—"}</td><td>${x.stop?fmt(x.stop,8):"—"}</td><td>${x.risk?money(x.risk):"—"}</td>
    <td class="${x.pnl==null?"":x.pnl>=0?"positive":"negative"}">${x.pnl==null?"待补录":money(x.pnl)}</td><td>${escapeHtml(x.note||"")}</td>
    <td><button class="delete-row" data-delete="${x.id}" aria-label="删除记录">×</button></td></tr>`).join("");
  tbody.querySelectorAll("[data-delete]").forEach(b=>b.addEventListener("click",()=>{state.journal=state.journal.filter(x=>x.id!==b.dataset.delete);persistJournal();}));
  const completed=items.filter(x=>x.pnl!=null),wins=completed.filter(x=>x.pnl>0),sum=completed.reduce((a,x)=>a+x.pnl,0),winRate=completed.length?wins.length/completed.length*100:0;
  $("journalStats").innerHTML=[
    ["记录总数",items.length],["已录入实际盈亏",completed.length],["胜率",`${winRate.toFixed(1)}%`],["实际盈亏合计",money(sum)]
  ].map(([a,b])=>`<div class="journal-stat">${a}<strong>${b}</strong></div>`).join("");
}
function escapeHtml(s){return String(s).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));}
function exportCsv(){
  if(!state.journal.length){toast("没有可导出的记录");return;}
  const cols=["date","symbol","side","entry","stop","risk","pnl","note"];
  const csv=[cols.join(","),...state.journal.map(r=>cols.map(k=>`"${String(r[k]??"").replace(/"/g,'""')}"`).join(","))].join("\r\n");
  const blob=new Blob(["\ufeff"+csv],{type:"text/csv;charset=utf-8"}),url=URL.createObjectURL(blob),a=document.createElement("a");a.href=url;a.download="momentum-scalper-journal.csv";a.click();URL.revokeObjectURL(url);
}
function setup(){
  loadSettings();renderJournal();
  $("refreshBtn").addEventListener("click",scanMarket);
  $("marketMode").addEventListener("change",scanMarket);$("candidateLimit").addEventListener("change",scanMarket);$("minVolume").addEventListener("change",scanMarket);$("maxSpread").addEventListener("change",scanMarket);
  $("autoRefresh").addEventListener("change",e=>{if(state.timer)clearInterval(state.timer);state.timer=e.target.checked?setInterval(scanMarket,60000):null;});
  $("fillFromSignal").addEventListener("click",fillPlan);$("calculatePlan").addEventListener("click",calculatePlan);$("savePlan").addEventListener("click",savePlan);
  $("addActual").addEventListener("click",addActual);$("exportCsv").addEventListener("click",exportCsv);
  $("clearJournal").addEventListener("click",()=>{if(confirm("确定清空本地全部交易记录？此操作不可撤销。")){state.journal=[];persistJournal();}});
  ["equity","riskPct","leverage","feePct"].forEach(id=>$(id).addEventListener("change",persistSettings));
  window.addEventListener("resize",()=>{if(state.klines.length)drawChart(state.klines);});
  scanMarket();
}
document.addEventListener("DOMContentLoaded",setup);
})();