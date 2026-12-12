import {deviceRequest, sameDeviceRequest} from "./device-operations.ts";
import {requireConfigurationEvidence} from "./device-changes.ts";
import {backupScheduleMatches, recoveryQuoteInput, type backupSchedule} from "./infrastructure-review.ts";

type Data = Record<string,unknown>;

function isId(value:unknown): value is string {
  return typeof value==="string" && /^[A-Za-z0-9][A-Za-z0-9_.:-]{0,127}$/.test(value);
}

export function infrastructureOutcome(raw:unknown, job:{id:string;kind:string;data:Data},now=Date.now()):
  {status:"provider-pending"|"completed"|"failed";reference?:string;result?:string} {
  if (!raw || typeof raw!=="object") throw Error("Provider outcome unavailable");
  const result = raw as Data;
  const source = job.data.sourceIdentity as Data;
  const target = job.data.targetIdentity as Data | null;
  if (result.idempotencyKey !== job.id || result.quoteId !== job.data.providerQuoteId ||
      result.providerId !== source.providerId || result.sourceServerId !== source.providerServerId ||
      result.sourceDatacenterId !== source.datacenterId ||
      (target && (result.targetServerId !== target.providerServerId || result.targetDatacenterId !== target.datacenterId)))
    throw Error("Provider outcome does not match the quoted service");
  if (result.status==="pending") return {status:"provider-pending"};
  if (result.status==="not-applied" && result.verified===true) return {status:"failed"};
  if (result.status!=="completed" || result.verified!==true || result.appliedToman!==job.data.heldToman || !isId(result.reference))
    throw Error("Verified terminal result required");

  if (job.kind==="ip-operation") {
    if (result.mode!==job.data.mode || result.resourceId!==job.data.selection || result.routingVerified!==true ||
      (job.data.mode==="reassign" && (result.sourceNetworkScopeId!==source.networkScopeId ||
        result.targetNetworkScopeId!==target?.networkScopeId)) ||
      ((job.data.mode==="buy" || job.data.mode==="add") && (result.sourceNetworkScopeId!==source.networkScopeId ||
        result.assignmentState!==(job.data.mode==="buy" ? "reserved" : "attached"))) ||
      typeof result.address!=="string" || !/^[0-9a-f:.]{2,45}$/i.test(result.address))
      throw Error("Verified IP assignment required");
    return {status:"completed",reference:result.reference,result:result.address};
  }
  if (job.kind==="device-operation") {
    const request = deviceRequest(job.data.request);
    if (!sameDeviceRequest(result.request,request)) throw Error("Unexpected device operation result");
    if("cloneNaming" in request && request.cloneNaming &&
       (typeof job.data.cloneName!=="string" || !job.data.cloneName.trim() || result.cloneName!==job.data.cloneName))
      throw Error("Clone name differs from the quote");
    switch (request.operation) {
      case "start": case "shutdown": case "stop": case "restart": {
        const requiredState = request.operation==="shutdown" || request.operation==="stop" ? "stopped" : "running";
        if (result.machineState!==requiredState ||
          (request.operation==="restart" && result.restartVerified!==true)) throw Error("Unconfirmed machine state");
        return {status:"completed",reference:result.reference,result:requiredState};
      }
      case "configure-vm": {
        if(result.observedAfterApply!==true || result.appliedOption!==request.option || !isId(result.appliedRevision) || result.appliedRevision===request.revision)
          throw Error("Fresh verified postcondition required");
        requireConfigurationEvidence(request.change,job.data.configurationTarget,result);
        if(request.change==="clone" && (!isId(result.newServerId) || result.newServerId===source.providerServerId ||
            result.ownershipVerified!==true || result.cloneReady!==true))throw Error("Distinct verified cloned server required");
        if(request.change==="rebuild" && (result.imageVerified!==true || result.rebuildVerified!==true))throw Error("Rebuild not verified");
        if(request.change==="app-upgrade"){
          const blueprint=job.data.blueprint as Data;
          if(!blueprint || result.blueprintId!==blueprint.id || result.version!==blueprint.version || result.artifactSha256!==blueprint.sha256 ||
            result.installationState!=="installed" || result.installationId!==request.option)throw Error("Application upgrade unverified");
        }
        if(request.change==="app-remove" && (result.installationId!==request.option || result.installationState!=="removed" || result.absenceVerified!==true))throw Error("Application removal unverified");
        if(request.change==="delete-vm" && result.absenceVerified!==true)throw Error("Removal not verified");
        if(request.change==="rescue-enter" && result.machineState!=="rescue" ||
           request.change==="rescue-exit" && !["running","stopped"].includes(String(result.machineState)))throw Error("Unexpected rescue state");
        return {status:"completed",reference:result.reference,result:request.change==="clone"?String(result.newServerId):result.appliedRevision};
      }
      case "power-schedule":
        if (result.observedAfterApply!==true || !isId(result.appliedRevision) || result.appliedRevision===request.revision ||
            result.appliedOption!==request.resourceId || result.scheduleVerified!==true)
          throw Error("Power schedule unverified");
        return {status:"completed",reference:result.reference,result:result.appliedRevision};
      case "install-app": {
        const blueprint = job.data.blueprint as Data;
        if (!blueprint || (blueprint.sha256 && result.artifactSha256!==blueprint.sha256) || result.blueprintId!==blueprint.id || result.version!==blueprint.version ||
          result.installationState!=="installed" || !isId(result.installationId))
          throw Error("Verified application installation required");
        return {status:"completed",reference:result.reference,result:result.installationId};
      }
      case "start-app": case "stop-app":
        if (result.installationId!==request.resourceId ||
            result.installationState!==(request.operation==="start-app" ? "running" : "stopped"))
          throw Error("Application state unconfirmed");
        return {status:"completed",reference:result.reference,result:request.resourceId};
      default: {
        if (!isId(result.driveId) || result.driveDatacenterId!==source.datacenterId || result.observedAfterApply!==true ||
          result.ownershipVerified!==true ||
          (request.operation==="delete-drive" && (result.absenceVerified!==true || result.attached!==false)) ||
          (request.operation==="clone-drive" && (result.cloneReady!==true || result.sourceDriveId!==request.resourceId)) ||
          (request.operation==="clone-drive" ? result.driveId===request.resourceId : result.driveId!==request.resourceId) ||
          (request.operation==="attach-drive" && result.attached!==true) ||
          (request.operation==="detach-drive" && result.attached!==false) ||
          (request.operation==="resize-drive" && result.sizeGiB!==request.sizeGiB))
          throw Error("Verified drive state required");
        return {status:"completed",reference:result.reference,result:result.driveId};
      }
    }
  }
  const request = job.data.request as Data;
  if (job.kind!=="recovery-operation" || !["snapshot","backup"].includes(String(request.kind)) ||
      result.operation!==request.operation || result.kind!==request.kind || (request.driveId!==undefined && result.driveId!==request.driveId))
    throw Error("Wrong recovery operation");
  switch (request.operation) {
    case "create": {
      const point=result.point as Data | undefined;
      if (!point || !isId(point.id) || point.status!=="ready" ||
        typeof point.createdAt!=="string" || typeof point.expiresAt!=="string" ||
        !(Date.parse(point.createdAt)>=Date.parse(String(job.data.confirmedAt))) ||
        !(Date.parse(point.expiresAt)>Date.parse(point.createdAt)) ||
        (point.providerServerId!=null && point.providerServerId!==source.providerServerId) ||
        (point.datacenterId!=null && point.datacenterId!==source.datacenterId) ||
        (point.providerId!=null && point.providerId!==source.providerId) ||
        (request.days!==undefined && (!(Date.parse(point.createdAt)<=now) || !(Date.parse(point.expiresAt)>now) ||
         !Number.isSafeInteger(point.storageBytes) || Number(point.storageBytes)<=0 || result.retentionDays!==request.days)))
        throw Error("Verified recovery point required");
      return {status:"completed",reference:result.reference,result:point.id};
    }
    case "restore":
    case "delete":
      if (!isId(request.pointId) || result.pointId!==request.pointId || result.observedAfterApply!==true ||
          result.pointState!==(request.operation==="restore" ? "restored" : "deleted"))
        throw Error("Provider did not verify the recovery point state");
      return {status:"completed",reference:result.reference,result:request.pointId};
    case "schedule":
      if (result.scheduleActive!==true || result.scheduleDays!==request.days ||
          !backupScheduleMatches(result.schedule,request.schedule as ReturnType<typeof backupSchedule>|undefined))
        throw Error("Schedule not confirmed");
      break;
    case "promote":
      if (request.kind!=="snapshot" || !isId(request.pointId) || result.pointId!==request.pointId || !isId(result.driveId) ||
          result.ownershipVerified!==true || result.observedAfterApply!==true || result.driveId===request.pointId ||
          result.driveDatacenterId!==source.datacenterId || result.driveState!=="available")
        throw Error("Snapshot promotion not confirmed");
      return {status:"completed",reference:result.reference,result:result.driveId};
    case "disable-schedule":
      if (result.scheduleActive!==false) throw Error("Schedule remains active");
      break;
    default:
      throw Error("Invalid recovery operation");
  }
  return {status:"completed",reference:result.reference};
}

// The provider renews its approval for the same quote and selection after funding.
export function infrastructureRevalidated(raw:unknown,job:{id:string;kind:string;data:Data},now=Date.now()) {
  if (!raw || typeof raw!=="object") return false;
  const reply=raw as Data, approved=job.data, source=approved.sourceIdentity as Data;
  const target=approved.targetIdentity as Data | null | undefined;
  if(job.kind==="recovery-operation"){
    try {
      const request=recoveryQuoteInput(approved.request as Data);
      if(reply.ownershipVerified!==true || reply.policyVerified!==true || request.kind!==approved.selection ||
         JSON.stringify(recoveryQuoteInput(reply.request as Data))!==JSON.stringify(request)) return false;
    } catch {return false;}
  }
  if(job.kind==="device-operation"){
    try {
      const request=deviceRequest(approved.request);
      if(!sameDeviceRequest(reply.request,request) || reply.dependenciesVerified!==true ||
        reply.stateVerified!==true || reply.ownershipVerified!==true)return false;
    } catch {return false;}
  }
  return reply.verified===true && reply.eligible===true && reply.capacityVerified===true &&
    reply.idempotencyKey===job.id && reply.quoteId===approved.providerQuoteId &&
    reply.kind===job.kind && reply.providerId===source.providerId &&
    reply.sourceServerId===source.providerServerId && reply.sourceDatacenterId===source.datacenterId &&
    (reply.sourceNetworkScopeId ?? null)===(source.networkScopeId ?? null) &&
    (reply.targetServerId ?? null)===(target?.providerServerId ?? null) &&
    (reply.targetDatacenterId ?? null)===(target?.datacenterId ?? null) &&
    (reply.targetNetworkScopeId ?? null)===(target?.networkScopeId ?? null) &&
    reply.agreedToman===approved.heldToman && reply.selection===approved.selection &&
    typeof reply.expiresAt==="string" && Date.parse(reply.expiresAt)>now &&
    Date.parse(reply.expiresAt)<=Date.parse(String(approved.expiresAt)) &&
    (job.kind==="ip-operation" ? reply.mode===approved.mode && reply.routingCompatible===true :
      reply.conditionsUnchanged===true);
}
