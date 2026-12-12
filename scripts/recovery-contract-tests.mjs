import test from "node:test";
import assert from "node:assert/strict";
import {availableRecovery,readRecoveryReview,recoveryCounts,recoveryQuoteInput,readRecoveryQuote,requireRecoveryConsent}
  from "../supabase/functions/_shared/infrastructure-review.ts";
import {infrastructureOutcome,infrastructureRevalidated} from "../supabase/functions/_shared/infrastructure-outcome.ts";

const now=Date.parse("2026-12-12T10:00:00Z");
const at=seconds=>new Date(now+seconds*1000).toISOString();
const source={providerId:"provider",providerServerId:"vm-1",datacenterId:"dc-1"};
const point={id:"point-a",createdAt:at(-60),expiresAt:at(300),status:"ready",storageBytes:1024};
const backup={minPoints:1,maxPoints:2,minRetentionDays:1,maxRetentionDays:730,defaultRetentionDays:365,
  initialPriceToman:100,retentionPriceTomanPerDay:2,automaticCleanup:true,lastCleanupAt:at(-30),points:[point]};
const snapshot={...backup,minPoints:0,points:[{...point,id:"snap-a"}]};
const review=(changes={})=>readRecoveryReview({...source,backup,snapshot,...changes},source,now);
const request=(operation,fields={})=>recoveryQuoteInput({kind:"backup",operation,...fields});
const restore=request("restore",{pointId:"point-a"});
const create=request("create",{days:7});
const job={kind:"recovery-operation",id:"request-a",data:{sourceIdentity:source,heldToman:114,
  request:create,confirmedAt:at(-90),providerQuoteId:"quote-a",selection:"backup",expiresAt:at(120)}};
const result={sourceServerId:source.providerServerId,providerId:source.providerId,sourceDatacenterId:source.datacenterId,
  verified:true,status:"completed",reference:"reference-a",operation:"create",kind:"backup",retentionDays:7,
  quoteId:"quote-a",idempotencyKey:job.id,appliedToman:114,point};

test("backups require a usable matching point even after a reported successful scheduled run",()=>{
  const success={lastBackupSuccess:at(-30),lastBackupStatus:"succeeded",lastBackupPointId:point.id};
  assert.equal(review(success).lastBackupStatus,"succeeded");
  assert.equal(review(success).lastBackupPointId,point.id);
  for(const change of [{lastBackupSuccess:at(1)},{lastBackupPointId:"another"},{lastBackupPointId:null},
    {lastBackupSuccess:at(-100)},...["deleted","restoring","delete-failed","deleting"].map(status=>({backup:{...backup,points:[{...point,status}]}})),
    {backup:{...backup,points:[{...point,storageBytes:0}]}},{backup:{...backup,points:[{...point,expiresAt:at(-1)}]}}]){
    const value=review({...success,...change});
    assert.equal(value.lastBackupSuccess,null);
    assert.equal(value.lastBackupStatus,"unverified");
  }
  for(const points of [[point,point],[{...point,providerServerId:"wrong"}],[{...point,createdAt:at(1)}]]){
    assert.throws(()=>review({backup:{...backup,points}}));
  }
});

test("each product enforces quota and retention independently, expired slots stay occupied until cleanup",()=>{
  const expired={...point,id:"point-b",expiresAt:at(-10)};
  const full=review({backup:{...backup,points:[point,expired]}});
  assert.equal(full.backup.automaticCleanup,true);
  assert.equal(full.backup.lastCleanupAt,at(-30));
  assert.deepEqual(recoveryCounts(full.backup,now),{occupied:2,usable:1,canDelete:false,canCreate:false});
  assert.throws(()=>availableRecovery(create,full,now));
  availableRecovery({...create,kind:"snapshot"},full,now);
  availableRecovery({...create,days:730},review(),now);
  assert.throws(()=>availableRecovery({...create,days:731},review(),now));
  assert.throws(()=>availableRecovery({...restore,operation:"delete"},full,now));
  for(const pointId of ["point-b","snap-a","other"]) assert.throws(()=>availableRecovery({...restore,pointId},full,now));
  assert.throws(()=>availableRecovery(restore,review({backup:null}),now));
  availableRecovery(restore,full,now);
});

test("restore and delete require matching explicit confirmation and cannot resume after funding",()=>{
  for(const operation of ["restore","delete"]){
    const change={...restore,operation};
    requireRecoveryConsent(change,true,point.id,false);
    for (const [enabled,id,resume] of [[false,point.id,false],[true,"other",false],[true,point.id,true],[true,null,false]])
      assert.throws(()=>requireRecoveryConsent(change,enabled,id,resume));
  }
  requireRecoveryConsent(create,false,null,true);
});

test("backup schedule requires supported settings, exact quoted time and an active plan before disabling",()=>{
  const schedule={frequency:"daily",time:"16:00",timezone:"Asia/Tehran"};
  const plan=request("schedule",{days:7,schedule});
  const daily=request("schedule",{days:7});
  assert.throws(()=>availableRecovery(daily,review(),now));
  availableRecovery(daily,review({backupScheduling:true}),now);
  assert.throws(()=>availableRecovery(plan,review(),now));
  availableRecovery(plan,review({customScheduling:true}),now);
  const disable=request("disable-schedule");
  assert.throws(()=>availableRecovery(disable,review(),now));
  availableRecovery(disable,review({scheduleDays:30}),now);
  const quote={...source,...plan,id:"quote",eligible:true,priceToman:114,expiresAt:at(30)};
  assert.equal(readRecoveryQuote(quote,source,plan,now).priceToman,114);
  for(const change of [{driveId:"unknown"},{schedule:null},{schedule:{...schedule,time:"10:00"}},{days:4},{expiresAt:at(0)}])
    assert.throws(()=>readRecoveryQuote({...quote,...change},source,plan,now));
});

test("provider revalidation binds owner, policy, amount, product and exact request to the hold",()=>{
  const reply={...result,kind:job.kind,capacityVerified:true,eligible:true,request:create,conditionsUnchanged:true,
    agreedToman:114,selection:"backup",expiresAt:at(90),ownershipVerified:true,policyVerified:true};
  assert.equal(infrastructureRevalidated(reply,job,now),true);
  for(const change of [{request:restore},{request:null},{ownershipVerified:false},{policyVerified:false},{agreedToman:1},
    {selection:"snapshot"},{request:{...create,days:6}},{sourceServerId:"another"}])
    assert.equal(infrastructureRevalidated({...reply,...change},job,now),false);
});

test("recovery settlement checks nonempty evidence, time window, target, retention and amount",()=>{
  assert.equal(infrastructureOutcome(result,job,now).result,point.id);
  for(const change of [{retentionDays:1},{appliedToman:0},{point:null},{operation:"restore"},{kind:"snapshot"},
      ...[{storageBytes:0},{createdAt:at(-120)},{createdAt:at(10)},{expiresAt:at(-10)},{datacenterId:"other"}].map(data=>({point:{...point,...data}}))])
    assert.throws(()=>infrastructureOutcome({...result,...change},job,now));
  const restoring={...job,data:{...job.data,request:restore}};
  const restored={...result,operation:"restore",pointId:point.id,pointState:"restored",observedAfterApply:true};
  assert.equal(infrastructureOutcome(restored,restoring,now).result,point.id);
  assert.throws(()=>infrastructureOutcome({...restored,observedAfterApply:false},restoring,now));
});

test("snapshot promotion requires a distinct available drive at the right location with verified ownership",()=>{
  const promote=request("promote",{kind:"snapshot",pointId:"snap-a"});
  const promoting={...job,data:{...job.data,selection:"snapshot",request:promote}};
  assert.throws(()=>availableRecovery(promote,review(),now));
  availableRecovery(promote,review({promoteSnapshot:true}),now);
  const promoted={...result,...promote,driveId:"disk-a",driveDatacenterId:"dc-1",driveState:"available",ownershipVerified:true,observedAfterApply:true};
  assert.equal(infrastructureOutcome(promoted,promoting,now).result,"disk-a");
  for(const change of [{driveId:"snap-a"},{driveDatacenterId:"dc-2"},{ownershipVerified:false},{driveState:"pending"}])
    assert.throws(()=>infrastructureOutcome({...promoted,...change},promoting,now));
});
