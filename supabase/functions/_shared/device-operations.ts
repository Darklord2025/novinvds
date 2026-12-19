import {changeRequest,readChanges,changeImpact,sshEvidence,cloneNaming,cloneNamingOptions,type CloneNaming} from "./device-changes.ts";
import type { infrastructureIdentity } from "./infrastructure-review.ts";

type Identity = ReturnType<typeof infrastructureIdentity>;
type Row = Record<string, unknown>;

function row(value: unknown): Row {
  if (!value || typeof value !== "object" || Array.isArray(value)) throw Error("Invalid device response");
  return value as Row;
}

function safeText(value: unknown, length = 100): string {
  if (typeof value !== "string" || !value.trim() || value.length > length ||
      /[\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]/u.test(value))
    throw Error("Invalid device field");
  return value.trim();
}

function id(value: unknown): string {
  if (typeof value !== "string" || !/^[A-Za-z0-9][A-Za-z0-9_.:-]{0,127}$/.test(value))
    throw Error("Invalid device identifier");
  return value;
}

function quantity(value: unknown): number {
  if (typeof value !== "number" || !Number.isSafeInteger(value) || value < 0)
    throw Error("Invalid device quantity");
  return value;
}

function date(value: unknown): string {
  const clean = safeText(value, 40);
  if (!Number.isFinite(Date.parse(clean))) throw Error("Invalid device timestamp");
  return clean;
}

function list<T>(value: unknown, limit: number, read: (value: unknown) => T): T[] {
  if (!Array.isArray(value) || value.length > limit) throw Error("Invalid device list");
  return value.map(read);
}

function validIpv6(value:string) {
  if (!/^[0-9a-f:.]{2,45}$/i.test(value) || !value.includes(":")) return false;
  try {return new URL("https://["+value+"]/").hostname.startsWith("[");}
  catch {return false;}
}

function verified(value: unknown, identity: Identity): Row {
  const response = row(value);
  if (response.verified !== true || response.providerId !== identity.providerId ||
      response.providerServerId !== identity.providerServerId || response.datacenterId !== identity.datacenterId)
    throw Error("This provider response belongs to a different device");
  return response;
}

export const machineOperations = ["start", "shutdown", "stop", "restart"] as const;
export const driveOperations = ["attach-drive", "detach-drive", "clone-drive", "resize-drive", "delete-drive"] as const;
export const consoleModes = ["browser","vnc"] as const;
export type ConsoleMode = typeof consoleModes[number];
export type InstalledAppOperation = "start-app" | "stop-app";
export type DeviceOperation = typeof machineOperations[number] | typeof driveOperations[number] | "install-app" | InstalledAppOperation | "configure-vm" | "power-schedule";

export type DeviceRequest =
  | ReturnType<typeof changeRequest>
  | { operation: typeof machineOperations[number] }
  | { operation: "install-app" | InstalledAppOperation; resourceId: string }
  | { operation: "attach-drive" | "detach-drive" | "delete-drive"; resourceId: string }
  | { operation: "clone-drive"; resourceId: string; cloneNaming?:CloneNaming }
  | { operation: "power-schedule"; resourceId: string; revision: string }
  | { operation: "resize-drive"; resourceId: string; sizeGiB: number };

export function deviceRequest(value: unknown): DeviceRequest {
  const request = row(value);
  switch (request.operation) {
    case "configure-vm": return changeRequest(request);
    case "start": case "shutdown": case "stop": case "restart": return { operation: request.operation };
    case "power-schedule":
      return { operation: request.operation, resourceId:id(request.resourceId), revision:id(request.revision) };
    case "clone-drive":
      return { operation: request.operation, resourceId:id(request.resourceId),
        ...(request.cloneNaming!=null?{cloneNaming:cloneNaming(request.cloneNaming)}:{}) };
    case "install-app": case "start-app": case "stop-app": case "attach-drive": case "detach-drive": case "delete-drive":
      return { operation: request.operation, resourceId: id(request.resourceId) };
    case "resize-drive": {
      const sizeGiB = quantity(request.sizeGiB);
      if (sizeGiB < 1 || sizeGiB > 1048576) throw Error("Invalid drive size");
      return { operation: request.operation, resourceId: id(request.resourceId), sizeGiB };
    }
    default: throw Error("Invalid device operation");
  }
}

export function sameDeviceRequest(value: unknown, request: DeviceRequest): boolean {
  const candidate = deviceRequest(value);
  if(("cloneNaming" in candidate?candidate.cloneNaming:undefined)!==("cloneNaming" in request?request.cloneNaming:undefined))return false;
  if(candidate.operation==="configure-vm" || request.operation==="configure-vm")
    return candidate.operation==="configure-vm" && request.operation==="configure-vm" && candidate.change===request.change &&
      candidate.option===request.option && candidate.revision===request.revision && candidate.input===request.input;
  return candidate.operation === request.operation &&
    ("revision" in candidate ? candidate.revision : undefined) === ("revision" in request ? request.revision : undefined) &&
    ("resourceId" in candidate ? candidate.resourceId : undefined) === ("resourceId" in request ? request.resourceId : undefined) &&
    ("sizeGiB" in candidate ? candidate.sizeGiB : undefined) === ("sizeGiB" in request ? request.sizeGiB : undefined);
}

const computeKeys = ["hypervisor","allocationPool","availabilityZone","optimizeFor","cpuType","cpuModel","cores","ramMiB","mhzPerCore",
  "totalCpuMHz","processorDistribution","numa","epcMiB","hvRelaxed","hvTsc"] as const;
export type ComputeKey = typeof computeKeys[number];
const numericCompute = new Set<ComputeKey>(["cores","ramMiB","mhzPerCore","totalCpuMHz","epcMiB"]);
const flagCompute = new Set<ComputeKey>(["numa","hvRelaxed","hvTsc"]);

// A schedule is a provider-defined, versioned choice. No local cron or guessed frequency.
function powerSchedules(value:unknown) {
  if (value==null) return null;
  const data=row(value);
  const readPlan=(raw:unknown)=>{
    const plan=row(raw);
    if (!["start","shutdown","disable"].includes(String(plan.action)) || typeof plan.action!=="string")
      throw Error("Unsupported scheduled power action");
    const label=row(plan.label);
    return {id:id(plan.id),action:plan.action as "start"|"shutdown"|"disable",
      label:{fa:safeText(label.fa,200),en:safeText(label.en,200)},
      nextAt:plan.action==="disable"?null:date(plan.nextAt)};
  };
  const options=list(data.options,64,readPlan);
  if(new Set(options.map(o=>o.id)).size!==options.length)throw Error("Ambiguous power schedule");
  return {revision:id(data.revision),active:list(data.active,64,readPlan),options};
}

export function readDeviceDetails(value: unknown, source: Identity, now = Date.now(), owner?:string) {
  const device = verified(value, source);
  if (owner && device.userId!=null && device.userId!==owner) throw Error("Device owner mismatch");
  const observedAt = date(device.observedAt);
  if (Date.parse(observedAt) > now + 30_000 || now - Date.parse(observedAt) > 5 * 60_000)
    throw Error("Device observation is not current");
  const state = String(device.state) as "running" | "stopped" | "starting" | "stopping" | "restarting" | "rescue" | "unknown";
  if (!["running","stopped","starting","stopping","restarting","rescue","unknown"].includes(state))
    throw Error("Invalid device state");
  const config = row(device.compute ?? {});
  const compute: Partial<Record<ComputeKey, string | number | boolean>> = {};
  for (const key of computeKeys) {
    const value = config[key];
    if (value == null) continue;
    if (flagCompute.has(key)) {
      if (typeof value !== "boolean") throw Error("Invalid device capability flag");
      compute[key] = value;
    } else {
      compute[key] = numericCompute.has(key) ? quantity(value) : safeText(value);
    }
  }
  const drives = device.drives == null ? null : list(device.drives, 100, entry => {
    const drive = row(entry);
    if ((owner && drive.ownerId!==owner && (drive.ownerId!=null || drive.attachedTo===null)) ||
      drive.datacenterId !== source.datacenterId || drive.providerId !== source.providerId ||
      (drive.attachedTo !== null && drive.attachedTo !== source.providerServerId))
      throw Error("Drive is outside the verified device scope");
    const actions=(raw:unknown)=>list(raw,driveOperations.length, op=>{
      if (!driveOperations.includes(op as typeof driveOperations[number])) throw Error("Invalid drive capability");
      return op as typeof driveOperations[number];
    });
    const attached=drive.attachedTo!==null;
    const requiresStopped=drive.requiresStopped==null?null:actions(drive.requiresStopped);
    const operations=actions(drive.operations??[]).filter(op=>(
      (!owner || drive.ownerId===owner) && requiresStopped!==null && drive.ready===true && ["stopped","running"].includes(state) &&
      (op==="detach-drive"?attached:(op==="attach-drive"||op==="delete-drive")?!attached:true)));
    return { id:id(drive.id), name:safeText(drive.name), attached, state:drive.state==null?null:safeText(drive.state),
      bytes:quantity(drive.bytes), type:safeText(drive.type), interface:drive.interface == null ? null : safeText(drive.interface),
      bootOrder:drive.bootOrder == null ? null : quantity(drive.bootOrder),
      operations:[...new Set(operations)],requiresStopped:requiresStopped??[],
      cloneNamingOptions:cloneNamingOptions(drive.cloneNamingOptions) };
  });
  if (drives && new Set(drives.map(drive=>drive.id)).size!==drives.length) throw Error("Ambiguous drive identity");
  const network = device.network == null ? null : list(device.network, 32, entry => {
    const nic = row(entry);
    if (typeof nic.connected !== "boolean" || typeof nic.mac !== "string" || !/^(?:[0-9a-f]{2}:){5}[0-9a-f]{2}$/i.test(nic.mac))
      throw Error("Invalid network interface");
    if(nic.visibility!=null && nic.visibility!=="private" && nic.visibility!=="public")throw Error("Invalid network visibility");
    return { id:id(nic.id), model:safeText(nic.model), mac:nic.mac, connected:nic.connected,visibility:nic.visibility??null,
      addresses:list(nic.addresses, 32, entry => {
        const address = row(entry);
        if ((address.family !== 4 && address.family !== 6) ||
          (address.assignment !== "static" && address.assignment !== "dynamic") ||
          typeof address.value !== "string" || !(address.family === 4 ? /^(?:\d{1,3}\.){3}\d{1,3}$/.test(address.value) &&
            address.value.split(".").every(part => Number(part) <= 255) : validIpv6(address.value)))
          throw Error("Invalid interface address");
        return {value:address.value, family:address.family as 4 | 6, assignment:address.assignment as "static" | "dynamic"};
      }) };
  });
  if(network && new Set(network.map(nic=>nic.id)).size!==network.length)throw Error("Ambiguous network interface");
  const operations = list(device.operations ?? [], machineOperations.length, operation => {
    if (!machineOperations.includes(operation as typeof machineOperations[number])) throw Error("Invalid machine capability");
    return operation as typeof machineOperations[number];
  }).filter(operation=>operation==="start" ? state==="stopped" : state==="running" || (state==="rescue" && operation==="stop"));
  const telemetry=device.telemetry == null ? null : list(device.telemetry,120,entry=>{
    const sample=row(entry);
    const at=date(sample.at);
    const percent=(value:unknown)=>{
      if (typeof value!=="number" || !Number.isFinite(value) || value<0 || value>100)
        throw Error("Invalid sample utilization");
      return value;
    };
    if (Date.parse(at)>Date.parse(observedAt) || Date.parse(at)<Date.parse(observedAt)-2*86_400_000)
      throw Error("Invalid telemetry window");
    return {at,cpuPercent:percent(sample.cpuPercent),memoryPercent:percent(sample.memoryPercent),
      receivedBytes:sample.receivedBytes==null?null:quantity(sample.receivedBytes),
      sentBytes:sample.sentBytes==null?null:quantity(sample.sentBytes)};
  }).sort((a,b)=>Date.parse(a.at)-Date.parse(b.at));
  const cloudInit = device.cloudInit == null ? null : row(device.cloudInit);
  if (cloudInit && (typeof cloudInit.enabled!=="boolean" ||
      typeof cloudInit.metadataConfigured!=="boolean")) throw Error("Invalid initialization status");
  const modes=device.consoleAvailable===true?list(device.consoleModes??["browser"],2,mode=>{
    if(!consoleModes.includes(mode as ConsoleMode))throw Error("Invalid console mode");
    return mode as ConsoleMode;
  }):[];
  return { providerServerId:source.providerServerId, datacenterId:source.datacenterId, state, observedAt,
    hostname:device.hostname == null ? null : safeText(device.hostname,253),
    os:device.os == null ? null : safeText(device.os), region:device.region == null ? null : safeText(device.region),
    uptimeSeconds:device.uptimeSeconds == null ? null : quantity(device.uptimeSeconds),
    displayName:device.displayName==null?null:safeText(device.displayName,80),
    compute, drives, network, operations, telemetry,sshKey:sshEvidence(device.sshKey),
    changes:readChanges(device.changes,{hypervisor:compute.hypervisor,os:device.os,network,networkScopeId:source.networkScopeId}),
    consoleAvailable:modes.length>0,consoleModes:[...new Set(modes)],
    powerSchedules:powerSchedules(device.powerSchedules),
    cloudInit:cloudInit ? {enabled:cloudInit.enabled===true,metadataConfigured:cloudInit.metadataConfigured===true} : null };
}

// A provider may expose read-only inventory for an inactive subscription.
// Keep the observed state and history, but never offer write or console access.
export function deviceAccess(device: DeviceDetails, status: unknown, enabled: boolean): DeviceDetails {
  if (enabled && (status === "active" || status === "expiring")) return device;
  return {
    ...device, operations: [], changes: [], consoleAvailable: false, consoleModes: [],
    drives: device.drives?.map(drive => ({...drive, operations: []})) ?? null,
    powerSchedules: device.powerSchedules && {...device.powerSchedules, options: []},
  };
}

export function availableDeviceOperation(request:DeviceRequest, device:DeviceDetails) {
  const operation=request.operation;
  if (operation==="power-schedule") {
    const plan=device.powerSchedules;
    if (!plan || plan.revision!==request.revision || !["stopped","running"].includes(device.state) ||
        !plan.options.some(option=>option.id===request.resourceId)) throw Error("Power schedule unavailable");
  } else if ("resourceId" in request) {
    const drive=device.drives?.find(entry=>entry.id===request.resourceId);
    if (!drive || !drive.operations.includes(operation as typeof driveOperations[number]) ||
        (request.operation==="clone-drive" && request.cloneNaming && !drive.cloneNamingOptions.includes(request.cloneNaming)) ||
        (drive.requiresStopped.includes(operation as typeof driveOperations[number]) && device.state!=="stopped") ||
        (request.operation==="resize-drive" && request.sizeGiB*2**30<=drive.bytes))
      throw Error("Drive operation unavailable");
  } else if (!device.operations.includes(operation as typeof machineOperations[number])) {
    throw Error("Machine operation unavailable");
  }
}

export function readDeviceConsole(value:unknown,source:Identity,trustedOrigin:string,now=Date.now(),expected?:{mode:ConsoleMode;owner:string}) {
  const session=verified(value,source);
  const expiresAt=date(session.expiresAt);
  const ttl=Date.parse(expiresAt)-now;
  const origin=new URL(trustedOrigin);
  const url=new URL(safeText(session.url,2048));
  if (ttl<=0 || ttl>120_000 || session.singleUse!==true || origin.protocol!=="https:" || url.protocol!=="https:" ||
      (expected && ((session.mode??"browser")!==expected.mode || (session.userId!=null && session.userId!==expected.owner))) ||
      origin.origin!==origin.href.replace(/\/$/,"") || url.origin!==origin.origin ||
      url.username || url.password)
    throw Error("Unverified console session");
  return {url:url.href,expiresAt};
}

export function readDeviceQuote(value: unknown, source: Identity, request: DeviceRequest, now = Date.now()) {
  const quote = verified(value,source);
  if (quote.eligible !== true || quote.capacityVerified !== true || !sameDeviceRequest(quote.request,request))
    throw Error("Provider did not approve this device request");
  const expiresAt = date(quote.expiresAt);
  if (Date.parse(expiresAt) <= now) throw Error("Device quote expired");
  const upgrade=request.operation==="configure-vm" && request.change==="app-upgrade";
  const app=(request.operation==="install-app" || upgrade)?row(quote.blueprint):null;
  if (app && ((request.operation==="install-app" && app.appId!==request.resourceId) || app.compatible!==true))
    throw Error("Blueprint does not match the application or target");
  if(app && (app.sourceVerified!==true || typeof app.sha256!=="string" || !/^[a-f0-9]{64}$/.test(app.sha256)))
    throw Error("Verified application digest required");
  const impact=["configure-vm","delete-drive","power-schedule"].includes(request.operation)?changeImpact(quote.impact):null;
  const cloneName="cloneNaming" in request && request.cloneNaming?safeText(quote.cloneName,request.operation==="clone-drive"?100:80):null;
  return { impact,providerQuoteId:id(quote.id), expiresAt, priceToman:quantity(quote.priceToman),cloneName,
    blueprint:app ? {id:id(app.id),sha256:String(app.sha256),version:safeText(app.version,80),license:safeText(app.license,120)} : null };
}

export type DeviceDetails = ReturnType<typeof readDeviceDetails>;
export type DeviceQuote = Omit<ReturnType<typeof readDeviceQuote>,"providerQuoteId"> & {quoteId:string};

export const deviceEventCodes = ["queued","preparing","installing","applying","verifying","completed","failed"] as const;
export function readDeviceProgress(value:unknown,source:Identity,jobId:string,quoteId:string) {
  const progress=verified(value,source);
  if (progress.idempotencyKey!==jobId || progress.quoteId!==quoteId)
    throw Error("Provider progress does not match the request");
  const percent=progress.percent == null ? null : quantity(progress.percent);
  if (percent!==null && percent>100) throw Error("Invalid operation progress");
  const events=list(progress.events,80,value=>{
    const event=row(value);
    if (!deviceEventCodes.includes(event.code as typeof deviceEventCodes[number])) throw Error("Unknown device event");
    return {code:event.code as typeof deviceEventCodes[number],at:date(event.at)};
  });
  return {percent,events};
}

export type DeviceProgress = ReturnType<typeof readDeviceProgress>;
