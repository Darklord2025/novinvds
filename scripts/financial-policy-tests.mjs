import test from "node:test";
import assert from "node:assert/strict";
import {retainedCharge,nextPhase,retentionAdvice} from "../supabase/functions/_shared/retention-policy.ts";
import {orderFx} from "../supabase/functions/_shared/order-fx.ts";
import {hostingAccess} from "../supabase/functions/_shared/hosting-access.ts";
import {checkAddon} from "../supabase/functions/_shared/service-addons.ts";
import {settlementSummary} from "../src/lib/credit-policy.ts";

const facts={phase:"ACTIVE",unpaid:true,pendingPayment:false,policyAccepted:true,verified:true,
 budgetPercent:95,deadline:500,notifiedAt:100,retentionUntil:1000,suspended:false,runtime:"running",
 shutdownAllowed:true,startAllowed:true,capacity:true,consent:true,paidEnough:true,resumed:false};
test("Warning, verified deadline and pending payment are distinct",()=>{
 assert.equal(nextPhase({...facts,unpaid:false},550),"LOW_BALANCE_WARNING");
 assert.equal(nextPhase(facts,400),"LOW_BALANCE_WARNING");
 assert.equal(nextPhase(facts,550),"SUSPENSION_PENDING");
 for(const change of [{verified:false},{policyAccepted:false},{pendingPayment:true},{deadline:NaN}])
   assert.equal(nextPhase({...facts,...change},550),"ACTIVE");
});
test("A stop needs provider confirmation, retention expiry never deletes",()=>{
 const f={...facts,phase:"SUSPENDED",suspended:true};
 assert.equal(nextPhase(f,550),"SHUTDOWN_PENDING");
 assert.equal(nextPhase({...f,phase:"SHUTDOWN_PENDING"},550),"SHUTDOWN_PENDING");
 assert.equal(nextPhase({...f,phase:"SHUTDOWN_PENDING",runtime:"stopped"},550),"POWERED_OFF");
 assert.equal(nextPhase({...f,phase:"POWERED_OFF",runtime:"stopped"},550),"RETENTION");
 assert.equal(nextPhase({...f,phase:"RETENTION",runtime:"stopped"},1050),"TERMINATION_PENDING");
});
test("Funding does not imply a restart",()=>{
 const f={...facts,phase:"RETENTION",suspended:true,unpaid:false,runtime:"stopped"};
 for(const key of ["capacity","consent","paidEnough","startAllowed"])
   assert.equal(nextPhase({...f,[key]:false},600),"RETENTION");
 assert.equal(nextPhase(f,600),"REACTIVATION_PENDING");
 assert.equal(nextPhase({...f,phase:"REACTIVATION_PENDING",suspended:false,runtime:"running",resumed:true},650),"ACTIVE");
});
test("UTC intervals and retained resources are contract bound",()=>{
 const r={resource:"x",kind:"disk",tariff:"a",rate:10001,start:0,end:43200000,retained:true,releasedAt:null};
 const charge=change=>retainedCharge({...r,...change},0,172800000,172800000);
 assert.equal(charge({}),5001);
 assert.equal(charge({kind:"compute",computeDisclosure:true}),5001);
 for(const change of [{retained:false},{end:86400001},{kind:"compute"},{releasedAt:300},{rate:-1},{tariff:""}])assert.throws(()=>charge(change));
});
test("Order and arrears remain distinct with consistent net",()=>{
 assert.equal(settlementSummary(900,{available:200,net:-300,debt:500}),1400);
 assert.throws(()=>settlementSummary(900,{available:200,net:200,debt:500}));
});
test("A USD quote must agree with the exact provider rate, country, amount and expiry",()=>{
 const time=Date.parse("2026-01-02T00:00Z");
 const fx={asOf:"2026-01-01T23:59Z",expiresAt:"2026-01-02T00:05Z",quoteReference:"q",rateReference:"fx1",tomanPerUsd:50000};
 const line={sourceCurrency:"USD",countryCode:"de",unitUsdCents:125,price:62500};
 const q={reference:"q",expiresAt:fx.expiresAt,fx,items:[line]};
 assert.equal(orderFx(q,time).rateReference,"fx1");
 assert.equal(orderFx({...q,fx:undefined,items:[{price:29000}]},time),undefined);
 for(const change of [{fx:undefined},{fx:{...fx,quoteReference:"wrong"}},{fx:{...fx,expiresAt:fx.asOf}},{items:[{...line,price:62000}]},{items:[{...line,countryCode:"IR"}]}])
   assert.throws(()=>orderFx({...q,...change},time));
});
test("Hosting capabilities and one-use SSO are scoped to owner, panel and provider",()=>{
 const origin="https://panel.example";
 const row={verified:true,owner:"u",serviceId:"s",panel:"cPanel",feature:"dns",features:["dns","unknown"],singleUse:true,sessionUrl:origin+"/one",expiresAt:new Date(10000).toISOString()};
 const open=change=>hostingAccess({...row,...change},"u","s","cPanel",origin,"dns",10);
 assert.equal(open({}).url,origin+"/one");
 for(const change of [{owner:"v"},{features:[]},{serviceId:"other"},{singleUse:false},{sessionUrl:origin+".invalid"},{expiresAt:"bad"}])assert.throws(()=>open(change));
});
test("No licence purchase or cross-service extension",()=>{
 assert.equal(checkAddon("vps","extra-ip").id,"extra-ip");
 assert.throws(()=>checkAddon("hosting","extra-ip"));
 assert.throws(()=>checkAddon("vps","litespeed"));
});

test("Only current matching evidence produces a read-only reactivation proposal",()=>{
 const f={...facts,userId:"u",serviceId:"s",phase:"RETENTION",suspended:true,unpaid:false,runtime:"stopped",asOf:550,expiresAt:650,activationToman:0};
 assert.equal(retentionAdvice(f,"u","s",0,false,600).decision,"REACTIVATION_PENDING");
 assert.equal(retentionAdvice(f,"u","s",0,true,600).decision,"RETENTION");
 assert.equal(retentionAdvice(f,"u","s",100,false,600).decision,"RETENTION");
 assert.equal(retentionAdvice(f,"u","s",0,false,700),undefined);
 assert.equal(retentionAdvice(f,"v","s",0,false,600),undefined);
});

import {watchInbox} from "../src/lib/watch-inbox.ts";

test("inbox checks on return without pending requests, pauses when hidden and ignores late replies", async t => {
  t.mock.timers.enable({apis:["setTimeout"]});
  const visibility = new EventTarget();
  visibility.hidden = false;
  const received = [];
  let calls = 0, finish;
  const flush = () => new Promise(resolve => setImmediate(resolve));
  const stop = watchInbox(visibility, async () => {
    calls++;
    if (calls === 1) throw Error("offline");
    if (calls === 2) return ["real-event"];
    return new Promise(resolve => {finish = resolve});
  }, rows => received.push(rows), 100);
  t.mock.timers.tick(100);
  await flush();
  t.mock.timers.tick(100);
  assert.equal(calls,1);
  t.mock.timers.tick(100);
  await flush();
  assert.deepEqual(received,[["real-event"]]);
  visibility.hidden = true;
  visibility.dispatchEvent(new Event("visibilitychange"));
  t.mock.timers.tick(500);
  assert.equal(calls,2);
  visibility.hidden = false;
  visibility.dispatchEvent(new Event("visibilitychange"));
  visibility.dispatchEvent(new Event("visibilitychange"));
  assert.equal(calls,3);
  stop();
  finish(["previous-session"]);
  await flush();
  visibility.dispatchEvent(new Event("visibilitychange"));
  t.mock.timers.tick(500);
  assert.equal(calls,3);
  assert.deepEqual(received,[["real-event"]]);
});
