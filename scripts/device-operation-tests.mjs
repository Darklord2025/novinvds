import test from "node:test";
import assert from "node:assert/strict";
import {
  availableDeviceOperation, deviceRequest, readDeviceConsole, readDeviceDetails, readDeviceQuote,
} from "../supabase/functions/_shared/device-operations.ts";
import { infrastructureOutcome, infrastructureRevalidated } from "../supabase/functions/_shared/infrastructure-outcome.ts";

const now=Date.now(), observedAt=new Date(now).toISOString(), expiresAt=new Date(now+60_000).toISOString();
const source={providerId:"provider",providerServerId:"vm-1",datacenterId:"dc-1"};
const drive={id:"disk-1",name:"Storage",providerId:"provider",datacenterId:"dc-1",ownerId:"user",attachedTo:null,
  state:"available",ready:true,bytes:5*2**30,type:"SSD",operations:["attach-drive","detach-drive","delete-drive","resize-drive"],
  requiresStopped:["attach-drive"]};
const details=(extra={})=>readDeviceDetails({...source,verified:true,userId:"user",state:"running",observedAt,
  operations:["start","stop","restart","shutdown"],drives:[drive],...extra},source,now,"user");
const job=request=>({kind:"device-operation",id:"job",data:{request,sourceIdentity:source,heldToman:42,
  selection:"device",providerQuoteId:"quote",expiresAt}});
const receipt=request=>({request,verified:true,quoteId:"quote",idempotencyKey:"job",providerId:"provider",
  sourceServerId:"vm-1",sourceDatacenterId:"dc-1",reference:"provider-job",status:"completed",appliedToman:42});

test("power actions require a compatible observed state, including safe and force shutdown",()=>{
  assert.deepEqual(details().operations,["stop","restart","shutdown"]);
  assert.deepEqual(details({state:"stopped"}).operations,["start"]);
  for(const state of ["starting","stopping","restarting","unknown"])assert.deepEqual(details({state}).operations,[]);
  assert.throws(()=>availableDeviceOperation({operation:"start"},details()));
  const request=deviceRequest({operation:"restart"});
  const result={...receipt(request),machineState:"running"};
  assert.throws(()=>infrastructureOutcome(result,job(request)));
  assert.equal(infrastructureOutcome({...result,restartVerified:true},job(request)).result,"running");
});

test("unattached drives require owner and site evidence; duplicate, unsupported, busy and shutdown-only choices are blocked",()=>{
  const request=operation=>deviceRequest({operation,resourceId:drive.id});
  for (const change of [{ownerId:"other"},{ownerId:null},{datacenterId:"foreign"},{providerId:"other"},{attachedTo:"other"}])
    assert.throws(()=>details({drives:[{...drive,...change}]}));
  assert.throws(()=>details({drives:[drive,drive]}));
  assert.throws(()=>availableDeviceOperation(request("attach-drive"),details()));
  availableDeviceOperation(request("attach-drive"),details({state:"stopped"}));
  assert.throws(()=>availableDeviceOperation(request("detach-drive"),details()));
  assert.throws(()=>availableDeviceOperation({...request("attach-drive"),resourceId:"other"},details({state:"stopped"})));
  for(const change of [{attachedTo:"vm-1"},{ready:false},{requiresStopped:undefined}])
    assert.throws(()=>availableDeviceOperation(request("delete-drive"),details({drives:[{...drive,...change}]})));
  const grow=sizeGiB=>deviceRequest({operation:"resize-drive",resourceId:drive.id,sizeGiB});
  assert.throws(()=>availableDeviceOperation(grow(5),details()));
  availableDeviceOperation(grow(6),details());
});

test("drive removal needs an impact quote, exact request revalidation and evidence that the disk is gone",()=>{
  const request=deviceRequest({operation:"delete-drive",resourceId:drive.id});
  const raw={...source,id:"quote",eligible:true,capacityVerified:true,verified:true,expiresAt,priceToman:42,request};
  assert.throws(()=>readDeviceQuote(raw,source,request,now));
  const impact={effect:{fa:"حذف",en:"Delete"},dependenciesVerified:true,compatible:true,retained:[],removed:[drive.id]};
  assert.equal(readDeviceQuote({...raw,impact},source,request,now).priceToman,42);
  const response={...receipt(request),kind:"device-operation",dependenciesVerified:true,stateVerified:true,conditionsUnchanged:true,
    selection:"device",expiresAt,agreedToman:42,eligible:true,capacityVerified:true,ownershipVerified:true};
  assert.equal(infrastructureRevalidated(response,job(request),now),true);
  for(const change of [{ownershipVerified:false},{stateVerified:false},{dependenciesVerified:false},
    {request:{...request,resourceId:"other"}},{request:{...request,operation:"detach-drive"}},{request:null}])
    assert.equal(infrastructureRevalidated({...response,...change},job(request),now),false);
  const result={...receipt(request),driveId:drive.id,driveDatacenterId:"dc-1",attached:false,absenceVerified:true,observedAfterApply:true,ownershipVerified:true};
  for(const change of [{attached:true},{absenceVerified:false},{observedAfterApply:false},{ownershipVerified:false},{driveId:"other"}])
    assert.throws(()=>infrastructureOutcome({...result,...change},job(request)));
  assert.equal(infrastructureOutcome(result,job(request)).result,drive.id);
});

test("a server clone is not complete until an independent owned server is ready",()=>{
  const request=deviceRequest({operation:"configure-vm",change:"clone",revision:"r1",option:"zone-a",input:"new-vm"});
  const result={...receipt(request),newServerId:"vm-2",observedAfterApply:true,appliedRevision:"r2",appliedOption:"zone-a",
    ownershipVerified:true,cloneReady:true};
  for(const change of [{newServerId:"vm-1"},{cloneReady:false},{ownershipVerified:false}])
    assert.throws(()=>infrastructureOutcome({...result,...change},job(request)));
  assert.equal(infrastructureOutcome(result,job(request)).result,"vm-2");
});

test("versioned provider power schedules reject unknown, stale or force-stop choices and require a verified revision",()=>{
  const plan={id:"night",action:"shutdown",nextAt:expiresAt,label:{fa:"شب","en":"At night"}};
  const powerSchedules={revision:"r1",active:[],options:[plan]};
  const request=deviceRequest({operation:"power-schedule",resourceId:"night",revision:"r1"});
  availableDeviceOperation(request,details({powerSchedules}));
  assert.throws(()=>details({powerSchedules:{...powerSchedules,options:[{...plan,action:"stop"}]}}));
  assert.throws(()=>availableDeviceOperation({...request,revision:"old"},details({powerSchedules})));
  assert.throws(()=>availableDeviceOperation({...request,resourceId:"other"},details({powerSchedules})));
  const result={...receipt(request),observedAfterApply:true,appliedRevision:"r2",appliedOption:"night",scheduleVerified:true};
  assert.equal(infrastructureOutcome(result,job(request)).result,"r2");
  assert.throws(()=>infrastructureOutcome({...result,appliedRevision:"r1"},job(request)));
  assert.throws(()=>infrastructureOutcome({...result,scheduleVerified:false},job(request)));
});

test("VNC is offered only for explicit provider support, with HTTPS, user and mode checks",()=>{
  assert.deepEqual(details({consoleAvailable:true}).consoleModes,["browser"]);
  assert.deepEqual(details({consoleAvailable:false,consoleModes:["vnc"]}).consoleModes,[]);
  const origin="https://console.example";
  const response={...source,userId:"user",mode:"vnc",verified:true,singleUse:true,url:origin+"/one",expiresAt};
  const read=change=>readDeviceConsole({...response,...change},source,origin,now,{mode:"vnc",owner:"user"});
  assert.deepEqual(read({}),{url:response.url,expiresAt});
  for(const change of [{mode:"browser"},{mode:null},{userId:"other"},{url:"blob:"+response.url},{url:"https://user@console.example/"}])
    assert.throws(()=>read(change));
});

test("network monitoring distinguishes unavailable counters from zero bytes and rejects invalid samples",()=>{
  const sample={at:observedAt,cpuPercent:40,memoryPercent:70,receivedBytes:0};
  const device=details({telemetry:[sample]});
  assert.equal(device.telemetry[0].receivedBytes,0);
  assert.equal(device.telemetry[0].sentBytes,null);
  assert.throws(()=>details({telemetry:[{...sample,sentBytes:-1}]}));
});
