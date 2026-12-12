export type Phase="ACTIVE"|"LOW_BALANCE_WARNING"|"SUSPENSION_PENDING"|"SUSPENDED"|"SHUTDOWN_PENDING"|"POWERED_OFF"|"RETENTION"|"REACTIVATION_PENDING"|"TERMINATION_PENDING"|"TERMINATED";
export type Facts={
 phase:Phase; policyAccepted:boolean; budgetPercent:number; unpaid:boolean; pendingPayment:boolean;
 deadline:number; notifiedAt:number|null; verified:boolean; suspended:boolean;
 runtime:"stopped"|"running"|"unknown"; shutdownAllowed:boolean; retentionUntil:number;
 consent:boolean; capacity:boolean; resumed:boolean; startAllowed:boolean; paidEnough:boolean;
};
export function nextPhase(f:Facts,now:number) : Phase {
 if(![now,f.deadline,f.retentionUntil].every(Number.isSafeInteger)||!Number.isFinite(f.budgetPercent)||
    (f.notifiedAt!=null&&(!Number.isSafeInteger(f.notifiedAt)||f.notifiedAt>now))||
    f.retentionUntil<=f.deadline||f.policyAccepted!==true||f.verified!==true||f.phase==="TERMINATED" )return f.phase;
 if(f.pendingPayment!==false||typeof f.unpaid!=="boolean")return f.phase;
 if(!f.unpaid){
   if(["ACTIVE","LOW_BALANCE_WARNING","SUSPENSION_PENDING"].includes(f.phase)&&!f.suspended)return f.budgetPercent>=75?"LOW_BALANCE_WARNING":"ACTIVE";
   if(f.phase==="REACTIVATION_PENDING"&&f.resumed&&f.runtime==="running"&&!f.suspended)return "ACTIVE";
   return f.consent&&f.capacity&&f.paidEnough&&f.startAllowed&&!f.pendingPayment?"REACTIVATION_PENDING":f.phase;
 }

 if(["POWERED_OFF","RETENTION","TERMINATION_PENDING"].includes(f.phase)){
   if(f.runtime!=="stopped"||!f.suspended)return f.phase;
   return now>=f.retentionUntil?"TERMINATION_PENDING":"RETENTION";
 }
 if(f.phase==="SHUTDOWN_PENDING")return f.runtime==="stopped"&&f.suspended?"POWERED_OFF":f.phase;
 if(f.phase==="SUSPENDED")return f.shutdownAllowed&&f.suspended&&f.notifiedAt!=null&&f.notifiedAt<f.deadline&&now>=f.deadline?"SHUTDOWN_PENDING":f.phase;
 if(!Number.isFinite(f.deadline)||now<f.deadline||f.notifiedAt==null||f.notifiedAt>=f.deadline)return "LOW_BALANCE_WARNING";
 return f.suspended?"SUSPENDED":"SUSPENSION_PENDING";
}
export type RetainedResource={resource:string;kind:string;tariff:string;rate:number;start:number;end:number;releasedAt:number|null;retained:boolean;computeDisclosure?:boolean};
export function retainedCharge(r:RetainedResource,from:number,until:number,now:number) {
 const day=86400000;
 if(r.retained!==true||!r.tariff?.trim()||!r.resource?.trim()||!Number.isSafeInteger(r.rate)||r.rate<=0||
 !["ip","disk","storage","backup","snapshot","reservation","compute"].includes(r.kind)||
 (r.kind==="compute"&&r.computeDisclosure!==true)||![from,until,r.start,r.end,now].every(Number.isSafeInteger)||
 r.end>now||r.end<=r.start||r.start<from||r.end>until||Math.floor(r.start/day)!==Math.floor((r.end-1)/day)||
 (r.releasedAt!==null&&(!Number.isSafeInteger(r.releasedAt)||r.end>r.releasedAt)))throw Error("Unverified retention interval");
 // Applies only to a contract explicitly accepting prorated UTC time and half-up rounding.
 return Number((BigInt(r.rate)*BigInt(r.end-r.start)+43200000n)/86400000n);
}

// Read-only. Never dispatch a command from a customer snapshot or interpret a
// provider's proposed action as the current service state.
export function retentionAdvice(raw:unknown,owner:string,service:string,owed:number,restricted:boolean,now=Date.now()){
 const f=raw as Facts & {userId:string;serviceId:string;asOf:number;expiresAt:number;activationToman:number};
 if(!f||f.userId!==owner||f.serviceId!==service||f.verified!==true||f.policyAccepted!==true||
    !["SUSPENDED","SHUTDOWN_PENDING","POWERED_OFF","RETENTION","REACTIVATION_PENDING","TERMINATION_PENDING"].includes(f.phase)||
    !["running","stopped","unknown"].includes(f.runtime)||f.suspended!==true||
    (![f.pendingPayment,f.unpaid,f.shutdownAllowed,f.consent,f.capacity,f.resumed,f.startAllowed,f.paidEnough].every(x=>typeof x==="boolean"))||
    ![now,f.asOf,f.expiresAt,f.deadline,f.retentionUntil,f.activationToman,owed].every(Number.isSafeInteger)||
    f.asOf>now||f.expiresAt<=now||f.retentionUntil<=f.deadline||f.activationToman<0||owed<0||
    (["POWERED_OFF","RETENTION","TERMINATION_PENDING"].includes(f.phase)&&f.runtime!=="stopped"))return;
 const decision=nextPhase({...f,unpaid:owed>0||f.unpaid,startAllowed:!restricted&&f.startAllowed},now);
 return {phase:f.phase,decision,asOf:f.asOf,deadline:f.deadline,retentionUntil:f.retentionUntil,activationToman:f.activationToman};
}
