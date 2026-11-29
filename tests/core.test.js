import test from 'node:test';
import assert from 'node:assert/strict';
import {ema,atr} from '../core/indicators.js';
import {pivots,nearestTarget,structuralStop} from '../core/structure.js';
import {calculateRiskPlan} from '../core/risk-engine.js';

const candle=(i,o,h,l,c)=>({time:i*300000,open:o,high:h,low:l,close:c,closeTime:(i+1)*300000-1,volume:1});
test('EMA returns null until warm-up and then values',()=>{const x=ema([1,2,3,4,5],3);assert.equal(x[1],null);assert.equal(x[2],2);assert.ok(x[4]>3);});
test('ATR produces positive volatility values',()=>{const c=[candle(0,10,12,9,11),candle(1,11,13,10,12),candle(2,12,14,11,13)];const a=atr(c,2);assert.ok(a[1]>0);});
test('pivot detection waits for right-side confirmation',()=>{const c=[candle(0,5,6,4,5),candle(1,5,8,4,6),candle(2,6,7,3,5),candle(3,5,6,4,5),candle(4,5,6,4,5)];const p=pivots(c,1,2);assert.equal(p.highs.length,1);assert.equal(p.highs[0].index,1);});
test('structural target selects nearest opposing pivot',()=>{const c=[candle(0,9,10,8,9),candle(1,10,12,9,11),candle(2,12,15,10,13),candle(3,12,13,9,10),candle(4,10,12,8,9),candle(5,9,11,7,8)];const t=nearestTarget(c,'LONG',9,1,0);assert.ok(t&&t.price>9);});
test('risk engine rejects margin requirement above account cap',()=>{const r=calculateRiskPlan({setup:{ok:true,side:'SHORT',entry:100,stop:101,target:98,netRR:2},equity:50,riskPct:5,leverage:1,feePct:.1,slippagePct:.03,filters:{qtyStep:.001,minQty:.001,tickSize:.01}});assert.equal(r.ok,false);assert.match(r.reason,/保证金需求/);});
test('risk engine sizes quantity down and respects risk budget',()=>{const r=calculateRiskPlan({setup:{ok:true,side:'SHORT',entry:100,stop:102,target:96},equity:1000,riskPct:.5,leverage:10,feePct:.1,slippagePct:.03,minNetRR:1.5,filters:{qtyStep:.01,minQty:.01,tickSize:.01}});assert.equal(r.ok,true);assert.ok(r.netLoss<=5+1e-8);assert.ok(r.quantity*100<=r.notional+1e-8);assert.ok(r.netRR>=1.5);});
test('risk engine rejects target after precision rounding invalidates side',()=>{const r=calculateRiskPlan({setup:{ok:true,side:'LONG',entry:10.001,stop:9.9,target:10.004},equity:1000,riskPct:.5,leverage:10,feePct:.1,slippagePct:.03,minNetRR:1,filters:{qtyStep:.01,minQty:.01,tickSize:.01}});assert.equal(r.ok,false);});
import {buildStructuralSetup} from '../core/target-engine.js';
test('target engine never builds a plan before signal confirmation',()=>{const r=buildStructuralSetup({status:'等待确认',side:'SHORT',price:100,candles:[],atr:1});assert.equal(r.ok,false);assert.match(r.reason,/信号确认/);});
