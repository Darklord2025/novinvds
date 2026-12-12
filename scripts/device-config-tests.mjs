import test from "node:test";
import assert from "node:assert/strict";
import {changeRequest,availableChange,configurationTarget} from "../supabase/functions/_shared/device-changes.ts";
import {readDeviceDetails} from "../supabase/functions/_shared/device-operations.ts";
import {infrastructureOutcome} from "../supabase/functions/_shared/infrastructure-outcome.ts";
import {serverProperties,tagSuggestions,maxServerTags} from "../supabase/functions/_shared/server-properties.ts";

const source={providerId:"provider",providerServerId:"vm1",datacenterId:"dc",networkScopeId:"net"};
const label={fa:"آزمایشی",en:"Test"};
const nic={id:"nic-1",model:"virtio",mac:"02:00:00:00:00:01",visibility:"public",connected:true,addresses:[]};
const raw={...source,verified:true,observedAt:new Date().toISOString(),state:"stopped",userId:"owner",os:"linux",
  hostname:"host.example",displayName:"Web server",compute:{hypervisor:"KVM",availabilityZone:"zone-1",optimizeFor:"linux"},network:[nic]};
const choice=(extra={})=>({id:"opt",label,effect:label,...extra});
const change=(kind,extra={},row={})=>({change:kind,revision:"r1",requiresStopped:true,options:[choice(extra)],...row});
const read=(entry,extra={})=>readDeviceDetails({...raw,changes:[entry],...extra},source,Date.now(),"owner");
const request=(entry,input)=>changeRequest({...entry,option:entry.options[0].id,input});
function outcome(request,configurationTarget,extra){
  const job={id:"job",kind:"device-operation",data:{sourceIdentity:source,heldToman:0,providerQuoteId:"quote",request,configurationTarget}};
  return infrastructureOutcome({status:"completed",verified:true,idempotencyKey:"job",quoteId:"quote",providerId:source.providerId,
    sourceServerId:"vm1",sourceDatacenterId:"dc",appliedToman:0,reference:"ref",observedAfterApply:true,request,
    appliedOption:request.option,appliedRevision:"r2",...extra},job);
}
test("resource choices use provider values, reject ambiguous revisions and require observed resources",()=>{
  const resources={cores:3,mhzPerCore:2000,totalCpuMHz:6000,ramMiB:4096,cpuType:"approved",epcMiB:0};
  const entry=change("resource-profile",{resources});
  const device=read(entry),selected=request(entry);
  assert.notEqual(device.displayName,device.hostname);
  assert.equal(device.compute.availabilityZone,"zone-1");
  assert.equal(device.compute.optimizeFor,"linux");
  const expected=configurationTarget(availableChange(selected,device));
  assert.equal(outcome(selected,expected,{observedConfig:resources}).result,"r2");
  assert.throws(()=>outcome(selected,expected,{observedConfig:{...resources,cores:4}}));
  for(const field of [{cores:0},{totalCpuMHz:3000},{ramMiB:-1},{hypervisor:"override"}])
    assert.throws(()=>read(change("resource-profile",{resources:{...resources,...field}})));
  assert.throws(()=>read(entry,{changes:[entry,entry]}));
  assert.throws(()=>read({...entry,options:[...entry.options,...entry.options]}));
  assert.throws(()=>availableChange(selected,read(entry,{state:"starting"})));
});
test("advanced profile cannot change hypervisor and independently binds relaxed timing and TSC",()=>{
  const cpu={hypervisor:"KVM",model:"host",sockets:1,coresPerSocket:4,threadsPerCore:1,numa:false,hvRelaxed:true,hvTsc:false};
  const entry=change("cpu-profile",{cpu}),selected=request(entry);
  for(const compute of [{},{hypervisor:"other"}])assert.throws(()=>availableChange(selected,read(entry,{compute})));
  const expected=configurationTarget(availableChange(selected,read(entry)));
  assert.equal(outcome(selected,expected,{observedConfig:cpu}).status,"completed");
  assert.throws(()=>outcome(selected,expected,{observedConfig:{...cpu,hvTsc:true}}));
});
test("NIC options bind the known interface and network scope, routing and actual connection result",()=>{
  const desired={action:"disconnect",interfaceId:"nic-1",networkScopeId:"net",model:"virtio"};
  const entry=change("network-interface",{nic:desired}),selected=request(entry);
  for(const field of [{networkScopeId:"other"},{interfaceId:"other"},{action:"connect"}])
    assert.throws(()=>availableChange(selected,read(change("network-interface",{nic:{...desired,...field}}))));
  assert.throws(()=>read(entry,{network:[nic,nic]}));
  const expected=configurationTarget(availableChange(selected,read(entry)));
  const result={observedConfig:{...desired,connected:false},routingVerified:true};
  assert.throws(()=>outcome(selected,expected,{...result,routingVerified:false}));
  assert.throws(()=>outcome(selected,expected,{...result,observedConfig:{...desired,connected:true}}));
  assert.equal(outcome(selected,expected,result).status,"completed");
  for(const field of [{action:"connect"},{action:"edit",model:"other"}])
    assert.ok(availableChange(selected,read(change("network-interface",{nic:{...desired,...field}}),{network:[{...nic,connected:false}]})));
});
test("SSH key assignment requires provider OS compatibility and guest fingerprint evidence",()=>{
  const entry=change("ssh-key",{os:"linux",ed25519Compatible:true}),selected=request(entry,"12345678-1111-2222-3333-444444444444");
  const fingerprint="SHA256:"+"A".repeat(43),observedConfig={fingerprint,status:"applied",guestVerified:true};
  assert.throws(()=>availableChange(selected,read(entry,{os:"other"})));
  assert.throws(()=>availableChange(selected,read(change("ssh-key",{os:"linux"}))));
  assert.throws(()=>read(entry,{sshKey:{...observedConfig,guestVerified:false}}));
  const device=read(entry,{sshKey:observedConfig});
  assert.deepEqual(device.sshKey,{fingerprint,status:"applied"});
  const expected=configurationTarget(availableChange(selected,device),fingerprint);
  assert.throws(()=>outcome(selected,expected,{observedConfig:{...observedConfig,guestVerified:false}}));
  assert.throws(()=>outcome(selected,expected,{observedConfig:{...observedConfig,fingerprint:"different"}}));
  assert.equal(outcome(selected,expected,{observedConfig}).status,"completed");
});
test("provider reserved keys, unchanged metadata, private values and unconfirmed saves are rejected",()=>{
  const entry=change("metadata",{id:"user.environment",publicValue:"dev"}),selected=request(entry,"prod");
  assert.throws(()=>availableChange(selected,read({...entry,reservedKeys:["user.environment"]})));
  assert.throws(()=>availableChange(request(entry,"dev"),read(entry)));
  assert.throws(()=>request(entry,"-----BEGIN OPENSSH PRIVATE KEY-----"));
  assert.ok(availableChange(selected,read(entry)));
  assert.throws(()=>outcome(selected,null,{}));
  assert.equal(outcome(selected,null,{metadataVerified:true}).status,"completed");
  const draft=change("cloud-init",{editableUserData:true}),submission=request(draft,"draft-id");
  assert.throws(()=>availableChange(request(draft),read(draft)));
  assert.throws(()=>outcome(submission,null,{}));
  assert.equal(outcome(submission,null,{configurationSaved:true}).result,"r2");
});
test("tag hints exclude existing tags, duplicates and unsafe labels",()=>{
  assert.deepEqual(tagSuggestions(["prod","prod","prod-eu","\u202eprod","dev"],["prod"],"PRO"),["prod-eu"]);
  assert.throws(()=>serverProperties({description:"",tags:Array(maxServerTags+1).fill("tag")}));
});
