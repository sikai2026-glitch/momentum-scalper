const BASES=["https://fapi.binance.com","https://fapi1.binance.com","https://fapi2.binance.com"];
export async function binance(path,params={}){
  const qs=new URLSearchParams(params).toString();let last;
  for(const base of BASES){const ctl=new AbortController(),timer=setTimeout(()=>ctl.abort(),12000);try{const r=await fetch(`${base}${path}${qs?`?${qs}`:""}`,{signal:ctl.signal,cache:"no-store"});if(!r.ok)throw new Error(`Binance HTTP ${r.status}`);return await r.json();}catch(e){last=e;}finally{clearTimeout(timer);}}
  throw new Error(last?.message||"无法连接 Binance USDⓈ-M 公共接口");
}
export async function exchangeRules(){
  const info=await binance("/fapi/v1/exchangeInfo"),map=new Map();
  for(const s of info.symbols||[]){if(s.quoteAsset!=="USDT"||s.contractType!=="PERPETUAL"||s.status!=="TRADING")continue;
    const f={};for(const x of s.filters||[]){if(x.filterType==="LOT_SIZE"||x.filterType==="MARKET_LOT_SIZE"){if(x.filterType==="LOT_SIZE"){f.minQty=+x.minQty;f.maxQty=+x.maxQty;f.qtyStep=+x.stepSize;}}if(x.filterType==="PRICE_FILTER")f.tickSize=+x.tickSize;if(x.filterType==="MIN_NOTIONAL")f.minNotional=+(x.notional||x.minNotional||0);}
    map.set(s.symbol,f);
  }return map;
}
export function parseKlines(raw){return raw.map(k=>({time:+k[0],open:+k[1],high:+k[2],low:+k[3],close:+k[4],volume:+k[5],closeTime:+k[6],quoteVolume:+k[7]}));}
