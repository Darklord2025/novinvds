/** Provider-approved configuration revisions. Only public, displayable metadata belongs here. */
export const changeKinds=["metadata","cloud-init","ssh-key","cpu-profile","resource-profile","network-interface","boot-order","clone","rebuild","rescue-enter","rescue-exit","delete-vm","app-upgrade","app-remove"] as const;
export type ChangeKind=typeof changeKinds[number];
type Row=Record<string,unknown>;
const obj=(v:unknown):Row=>{if(!v || typeof v!=="object" || Array.isArray(v))throw Error("Invalid configuration");return v as Row;};
const ident=(v:unknown)=>{if(typeof v!=="string" || !/^[a-zA-Z0-9][a-zA-Z0-9_.:-]{0,127}$/.test(v))throw Error("Invalid configuration ID");return v;};
const human=(v:unknown,max:number)=>{if(typeof v!=="string" || !v.trim() || v.length>max || /[\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]/u.test(v))throw Error("Invalid configuration text");return v.trim();};
const values=(v:unknown,max:number)=>{if(!Array.isArray(v)||v.length>max)throw Error("Invalid configuration list");return v;};
const bilingual=(v:unknown)=>{const label=obj(v);return {fa:human(label.fa,450),en:human(label.en,450)};};
const kindOf=(v:unknown)=>{if(!changeKinds.includes(v as ChangeKind))throw Error("Unknown VM change");return v as ChangeKind;};
export const destructiveChange=(kind:string)=>kind==="rebuild" || kind==="delete-vm" || kind==="app-remove";
const metadataKey=/^user\.[a-z][a-z0-9_.-]{0,50}$/;
const clonePolicies=["none","increment","date","timestamp"] as const;
export type CloneNaming=typeof clonePolicies[number];
export function cloneNaming(v:unknown){
 if(!clonePolicies.includes(v as CloneNaming))throw Error("Invalid clone naming policy");
 return v as CloneNaming;
}
export function cloneNamingOptions(raw:unknown) {
 const options=values(raw??[],clonePolicies.length).map(cloneNaming);
 if(new Set(options).size!==options.length)throw Error("Ambiguous clone naming policy");
 return options;
}
function positive(v:unknown){
 if(typeof v!=="number"||!Number.isSafeInteger(v)||v<1)throw Error("Invalid configuration quantity");
 return v;
}
function flag(v:unknown){
 if(typeof v!=="boolean")throw Error("Invalid feature flag");
 return v;
}
function cpuProfile(raw:unknown){
 const cfg=obj(raw),sockets=positive(cfg.sockets),coresPerSocket=positive(cfg.coresPerSocket),threadsPerCore=positive(cfg.threadsPerCore);
 if(!Number.isSafeInteger(sockets*coresPerSocket*threadsPerCore)||Math.max(sockets,coresPerSocket,threadsPerCore)>4096)
   throw Error("Invalid CPU topology");
 return {model:human(cfg.model,100),hypervisor:human(cfg.hypervisor,100),sockets,coresPerSocket,threadsPerCore,numa:flag(cfg.numa),
   processorDistribution:cfg.processorDistribution==null?null:human(cfg.processorDistribution,100),
   hvRelaxed:cfg.hvRelaxed==null?null:flag(cfg.hvRelaxed),hvTsc:cfg.hvTsc==null?null:flag(cfg.hvTsc)};
}
function resourceProfile(raw:unknown){
 const cfg=obj(raw),cores=positive(cfg.cores),mhzPerCore=positive(cfg.mhzPerCore);
 if(!Number.isSafeInteger(cores*mhzPerCore)||cfg.totalCpuMHz!==cores*mhzPerCore || cfg.hypervisor!=null)
   throw Error("Invalid resource profile");
 return {cores,mhzPerCore,totalCpuMHz:cores*mhzPerCore,ramMiB:positive(cfg.ramMiB),cpuType:human(cfg.cpuType,100),
   availabilityZone:cfg.availabilityZone==null?null:human(cfg.availabilityZone,100),
   allocationPool:cfg.allocationPool==null?null:human(cfg.allocationPool,100),
   optimizeFor:cfg.optimizeFor==null?null:human(cfg.optimizeFor,100),
   epcMiB:cfg.epcMiB==null?null:cfg.epcMiB===0?0:positive(cfg.epcMiB)};
}
function networkProfile(raw:unknown){
 const cfg=obj(raw);
 if(cfg.action!=="connect" && cfg.action!=="disconnect" && cfg.action!=="edit")throw Error("Invalid NIC action");
 return {action:cfg.action,interfaceId:ident(cfg.interfaceId),model:human(cfg.model,100),networkScopeId:ident(cfg.networkScopeId)};
}
export function sshEvidence(raw:unknown){
 if(raw==null)return null;
 const item=obj(raw);
 if(typeof item.fingerprint!=="string"||!/^SHA256:[a-zA-Z0-9+/]{43}$/.test(item.fingerprint) ||
   (item.status!=="configured" && item.status!=="applied" && item.status!=="failed") ||
   (item.status==="applied" && item.guestVerified!==true))throw Error("Invalid SSH key evidence");
 return {fingerprint:item.fingerprint,status:item.status};
}

export function changeRequest(value:unknown){
  const r=obj(value), kind=kindOf(r.change);
  let input:string|null=null;
  if(kind==="metadata"){
    input=human(r.input,240);
    if(/-----BEGIN [A-Z ]*PRIVATE KEY-----/.test(input))throw Error("Only public metadata is allowed");
  }
  if(kind==="cloud-init" && r.input!=null && r.input!=="")input=ident(r.input);
  const naming=r.cloneNaming==null?undefined:cloneNaming(r.cloneNaming);
  if(naming && (kind!=="clone" || (r.input!=null && r.input!=="")))throw Error("Ambiguous clone destination");
  if(kind==="clone" && !naming){
    input=ident(r.input);
    if(!/^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/.test(input))throw Error("Invalid destination hostname");
  }
  if(kind==="ssh-key"){
    input=ident(r.input);
    if(!/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(input))throw Error("Invalid SSH key reference");
  }
  const option=ident(r.option);
  // Only provider-listed, tenant-editable metadata keys are writable.
  if(kind==="metadata" && !metadataKey.test(option))throw Error("Reserved metadata key");
  return {operation:"configure-vm" as const,change:kind,revision:ident(r.revision),option,input,...(naming?{cloneNaming:naming}:{})};
}
type DeviceScope={hypervisor?:unknown;os?:unknown;networkScopeId?:string;network?:{id:string;connected:boolean;model:string}[]|null};
export function readChanges(value:unknown,scope:DeviceScope={}){
 if(value==null)return [];
 const seen=new Set<ChangeKind>();
 return values(value,48).map(raw=>{
   const row=obj(raw), kind=kindOf(row.change);
   if(seen.has(kind))throw Error("Ambiguous change revision");
   seen.add(kind);
   const ids=new Set<string>();
   const reservedKeys=kind==="metadata"?values(row.reservedKeys??[],128).map(ident):[];
   if(typeof row.requiresStopped!=="boolean")throw Error("Power prerequisite missing");
   return {change:kind,revision:ident(row.revision),requiresStopped:row.requiresStopped,reservedKeys,
     options:values(row.options,64).flatMap(raw=>{
       const item=obj(raw);
       const id=ident(item.id);
       if(ids.has(id))throw Error("Ambiguous change option");
       ids.add(id);
       if(kind==="metadata" && (!metadataKey.test(id)||reservedKeys.includes(id)))return [];
       if(kind==="ssh-key" && (!scope.os || item.os!==scope.os || item.ed25519Compatible!==true))return [];
       const cpu=kind==="cpu-profile"?cpuProfile(item.cpu):null;
       if(cpu && cpu.hypervisor!==scope.hypervisor)return [];
       const resources=kind==="resource-profile"?resourceProfile(item.resources):null;
       const nic=kind==="network-interface"?networkProfile(item.nic):null;
       if(nic){
         const current=scope.network?.find(entry=>entry.id===nic.interfaceId);
         if(!current || nic.networkScopeId!==scope.networkScopeId ||
            (nic.action==="connect" && current.connected) || (nic.action==="disconnect" && !current.connected) ||
            (nic.action!=="edit" && nic.model!==current.model))return [];
       }
       let bootOrder:string[]|null=null;
       if(kind==="boot-order"){
         bootOrder=values(item.bootOrder,64).map(ident);
         if(!bootOrder.length || bootOrder.length!==new Set(bootOrder).size || item.firstDiskBootable!==true)throw Error("Invalid boot order");
       }
       return [{id,label:bilingual(item.label),effect:bilingual(item.effect),cpu,bootOrder,resources,nic,
         cloneNamingOptions:kind==="clone"?cloneNamingOptions(item.cloneNamingOptions):[],
         publicValue:kind==="metadata" && item.publicValue!=null?human(item.publicValue,240):null,
         editableUserData:kind==="cloud-init" && item.editableUserData===true}];
     })};
 });
}
export function availableChange(request:ReturnType<typeof changeRequest>,device:{state:string;changes:ReturnType<typeof readChanges>;drives?:{id:string;attached:boolean}[]|null}){
 const row=device.changes.find(row=>row.change===request.change && row.revision===request.revision);
 const option=row?.options.find(item=>item.id===request.option);
 if(request.cloneNaming && !option?.cloneNamingOptions.includes(request.cloneNaming))throw Error("Clone naming is unavailable");
 if(option?.bootOrder && !option.bootOrder.every(disk=>device.drives?.some(d=>d.id===disk && d.attached)))throw Error("Invalid boot device");
 if(request.change==="cloud-init" && !!request.input!==!!option?.editableUserData)throw Error("User data draft mismatch");
 if(!row || !option || (!["running","stopped"].includes(device.state) && !(device.state==="rescue" && request.change==="rescue-exit")) ||
    (row.requiresStopped && device.state!=="stopped") || (request.change==="rescue-exit" && device.state!=="rescue") ||
    (request.change==="metadata" && (row.reservedKeys.includes(request.option) || request.input===option.publicValue)))
   throw Error("Configuration changed or incompatible with machine state");
 return option;
}
export function changeImpact(value:unknown){
 const result=obj(value);
 if(result.dependenciesVerified!==true || result.compatible!==true)throw Error("Dependencies not verified");
 const strings=(v:unknown)=>values(v,80).map(value=>human(value,160));
 return {effect:bilingual(result.effect),retained:strings(result.retained),removed:strings(result.removed)};
}

// Keep the quoted target in the existing operation record. No public key, raw
// user data or cloud credentials are stored in the observation contract.
export function configurationTarget(option:ReturnType<typeof availableChange>,fingerprint?:string){
 return option.cpu??option.resources??option.nic??(fingerprint?{fingerprint}:null);
}
export function requireConfigurationEvidence(kind:ChangeKind,quoted:unknown,result:Row){
 if(kind==="metadata" && result.metadataVerified!==true)throw Error("Metadata change unconfirmed");
 if(kind==="cloud-init" && result.configurationSaved!==true)throw Error("Cloud-init configuration unconfirmed");
 if(!["cpu-profile","resource-profile","network-interface","ssh-key"].includes(kind))return;
 const expected=obj(quoted),observed=obj(result.observedConfig);
 if(!Object.keys(expected).length || Object.keys(expected).some(key=>expected[key]!==null && observed[key]!==expected[key]))
   throw Error("Configuration postcondition mismatch");
 if(kind==="network-interface" && (result.routingVerified!==true || typeof observed.connected!=="boolean" ||
   (expected.action==="disconnect" && observed.connected) || (expected.action==="connect" && !observed.connected)))
   throw Error("Interface postcondition mismatch");
 if(kind==="ssh-key" && (observed.guestVerified!==true || observed.status!=="applied"))throw Error("SSH key application unconfirmed");
}
