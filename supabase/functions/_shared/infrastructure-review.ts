type Dict = Record<string, unknown>;
const record = (value: unknown): Dict => {
  if (!value || typeof value !== "object" || Array.isArray(value)) throw Error("Verified provider data required");
  return value as Dict;
};

function identifier(value: unknown): string {
  if (typeof value !== "string" || !/^[A-Za-z0-9][A-Za-z0-9_.:-]{0,127}$/.test(value))
    throw Error("Verified provider identifier required");
  return value;
}
function integer(value: unknown, min: number): number {
  if (typeof value !== "number" || !Number.isSafeInteger(value) || value < min)
    throw Error("Invalid provider quantity or price");
  return value;
}
function timestamp(value: unknown): string {
  if (typeof value !== "string" || !Number.isFinite(Date.parse(value))) throw Error("Invalid provider date");
  return value;
}

// Only call this with a verified row loaded for the authenticated customer.
export function infrastructureIdentity(inventoryData: unknown) {
  const raw = record(record(inventoryData).providerOperationsV1);
  return {
    providerId: identifier(raw.providerId),
    providerServerId: identifier(raw.providerServerId),
    datacenterId: identifier(raw.datacenterId),
    networkScopeId: raw.networkScopeId === undefined ? undefined : identifier(raw.networkScopeId),
  };
}

type Identity = ReturnType<typeof infrastructureIdentity>;

export const snapshotFrequencies=["15min","hourly","4hour","12hour","daily","weekly","monthly"] as const;
export type ScheduleFrequency=typeof snapshotFrequencies[number];
export const backupFrequencies:ScheduleFrequency[]=["daily","weekly"];

function isFrequency(value:unknown):value is ScheduleFrequency {
  return snapshotFrequencies.some(frequency=>frequency===value);
}

export function backupSchedule(value:unknown,allowed:readonly ScheduleFrequency[]=backupFrequencies) {
  const {frequency,time,timezone,weekday,monthday}=record(value);
  if (!isFrequency(frequency) || !allowed.includes(frequency) || typeof time!=="string" ||
      !/^(?:[01][0-9]|2[0-3]):[0-5][0-9]$/.test(time) ||
      typeof timezone!=="string" || timezone.length>64 || !/^[A-Za-z][A-Za-z0-9_+/-]*$/.test(timezone))
    throw Error("Invalid backup schedule");
  new Intl.DateTimeFormat("en",{timeZone:timezone});
  if (frequency!=="weekly" && weekday!=null) throw Error("Unexpected weekday");
  if (frequency!=="monthly" && monthday!=null) throw Error("Unexpected day of month");
  const day=frequency==="weekly"?integer(weekday,0):null;
  if (day!==null && day>6) throw Error("Invalid backup weekday");
  const date=frequency==="monthly"?integer(monthday,1):null;
  if(date!==null && date>31)throw Error("Invalid day of month");
  return {frequency,time,timezone,weekday:day,...(date!==null?{monthday:date}:{})};
}

export function backupScheduleMatches(value:unknown,expected:ReturnType<typeof backupSchedule>|undefined) {
  return expected ? JSON.stringify(backupSchedule(value,snapshotFrequencies))===JSON.stringify(backupSchedule(expected,snapshotFrequencies)) : value==null;
}

export function recoveryQuoteInput(payload: Dict) {
  const {kind,operation} = payload;
  if (kind !== "snapshot" && kind !== "backup") throw Error("Invalid recovery kind");
  if(kind==="snapshot" && (operation==="schedule" || operation==="disable-schedule")){
    const driveId=identifier(payload.driveId);
    if(operation==="disable-schedule")return {kind,operation,driveId};
    return {kind,operation,driveId,days:integer(payload.days,1),schedule:backupSchedule(payload.schedule,snapshotFrequencies)};
  }
  if (kind==="backup" && operation==="schedule") {
    const schedule=payload.schedule==null ? undefined : backupSchedule(payload.schedule);
    return {kind,operation,days:integer(payload.days,1),schedule};
  }
  if (operation === "create")
    return {kind,operation,days:integer(payload.days,1)};
  if (operation === "restore" || operation === "delete" || (kind==="snapshot" && operation==="promote"))
    return {kind,operation,pointId:identifier(payload.pointId)};
  if (kind === "backup" && operation === "disable-schedule") return {kind,operation};
  throw Error("Invalid recovery operation");
}

export function readRecoveryQuote(value: unknown, service: Identity, request: ReturnType<typeof recoveryQuoteInput>, now = Date.now()) {
  const quote = record(value);
  if (quote.providerId !== service.providerId || quote.providerServerId !== service.providerServerId ||
      quote.datacenterId !== service.datacenterId || quote.kind !== request.kind || quote.operation !== request.operation ||
      quote.days !== request.days || quote.pointId !== request.pointId || quote.eligible !== true ||
      (quote.driveId ?? undefined)!==request.driveId ||
      !backupScheduleMatches(quote.schedule,request.schedule) ||
      (request.operation==="promote" && quote.capacityVerified!==true))
    throw Error("Provider did not verify the recovery operation");
  const expiresAt = timestamp(quote.expiresAt);
  if (Date.parse(expiresAt) <= now) throw Error("Recovery quote expired");
  return {providerQuoteId:identifier(quote.id),expiresAt,priceToman:integer(quote.priceToman,0)};
}
export type IpOperation = "buy" | "add" | "replace" | "reassign";

export function ipReviewRequest(source: Identity, mode: unknown, target?: Identity) {
  if (mode !== "buy" && mode !== "add" && mode !== "replace" && mode !== "reassign") throw Error("Invalid IP operation");
  if (mode !== "reassign") {
    if (target) throw Error("Invalid IP operation target");
    if ((mode==="buy" || mode==="add") && !source.networkScopeId) throw Error("Verified provider network scope required");
    return { mode, source, target, sameDatacenter: true };
  }
  if (!target || source.providerId !== target.providerId || source.providerServerId === target.providerServerId)
    throw Error("An eligible service from the same provider is required");
  const sameDatacenter = source.datacenterId === target.datacenterId;
  if (!sameDatacenter) throw Error("IP reassignment requires the same datacenter");
  if (!source.networkScopeId || !target.networkScopeId || source.networkScopeId !== target.networkScopeId)
    throw Error("Target is outside the verified provider network scope");
  return { mode, source, target, sameDatacenter };
}

export function readIpReview(value: unknown, request: ReturnType<typeof ipReviewRequest>, now = Date.now()) {
  const quote = record(value);
  const { mode, source, target } = request;
  if (quote.mode !== mode || quote.providerId !== source.providerId
      || quote.sourceServerId !== source.providerServerId || quote.sourceDatacenterId !== source.datacenterId
      || (target && (quote.targetServerId !== target.providerServerId || quote.targetDatacenterId !== target.datacenterId))
      || ((mode==="buy" || mode==="add") && (quote.sourceNetworkScopeId!==source.networkScopeId ||
          quote.operationCapability!==true))
      || (mode==="reassign" && (quote.sourceNetworkScopeId!==source.networkScopeId ||
          quote.targetNetworkScopeId!==target?.networkScopeId))
      || quote.routingCompatible !== true || quote.serviceCompatible !== true
      || quote.eligible !== true || (mode === "reassign" && quote.movable !== true)) {
    throw Error("Provider could not verify eligibility or routing");
  }
  if (!Array.isArray(quote.resources) || quote.resources.length === 0 || quote.resources.length > 30)
    throw Error("No eligible provider IP resources");
  if ((mode==="buy" || mode==="add") && quote.resources.length!==1)
    throw Error("An individually priced IP resource is required");
  const resources = quote.resources.map((entry) => {
    const row = record(entry);
    if (typeof row.address !== "string" || !/^[0-9a-f:.]{2,45}$/i.test(row.address))
      throw Error("Invalid provider address");
    return { id: identifier(row.id), address: row.address };
  });
  const expiresAt = timestamp(quote.expiresAt);
  if (Date.parse(expiresAt) <= now || !["unavailable", "provider-approval", "within-window"].includes(String(quote.rollback)))
    throw Error("Invalid or expired IP quote");
  return {
    resources, expiresAt,
    downtimeSeconds: integer(quote.downtimeSeconds, 0),
    costToman: integer(quote.costToman, 0),
    rollback: quote.rollback as "unavailable" | "provider-approval" | "within-window",
  };
}

export function readRecoveryReview(value: unknown, service: Identity, now=Date.now()) {
  const result = record(value);
  if (result.providerId !== service.providerId || result.providerServerId !== service.providerServerId
      || result.datacenterId !== service.datacenterId) throw Error("Invalid recovery data for this service");
  const readProduct = (value: unknown) => {
    const product = record(value);
    const minPoints = integer(product.minPoints, 0);
    const maxPoints = integer(product.maxPoints, 1);
    const minRetentionDays = integer(product.minRetentionDays, 1);
    const maxRetentionDays = integer(product.maxRetentionDays, 1);
    const defaultRetentionDays = integer(product.defaultRetentionDays, 1);
    if (minPoints > maxPoints || minRetentionDays > defaultRetentionDays || defaultRetentionDays > maxRetentionDays
        || !Array.isArray(product.points) || product.points.length > 250) throw Error("Invalid recovery policy");

    const ids=new Set<string>();
    const points = product.points.map((value: unknown) => {
      const point = record(value);
      const id=identifier(point.id);
      const createdAt = timestamp(point.createdAt), expiresAt = timestamp(point.expiresAt);
      const status = String(point.status);
      if (ids.has(id) || Date.parse(createdAt)>now || Date.parse(expiresAt) <= Date.parse(createdAt)
          || (point.providerId!=null && point.providerId!==service.providerId)
          || (point.providerServerId!=null && point.providerServerId!==service.providerServerId)
          || (point.datacenterId!=null && point.datacenterId!==service.datacenterId)
          || !["ready", "restoring", "protected", "deleting", "delete-failed", "deleted"].includes(status))
        throw Error("Invalid provider recovery point");
      ids.add(id);
      return { id, createdAt, expiresAt, status, storageBytes: integer(point.storageBytes, 0) };
    });
    const automaticCleanup=product.automaticCleanup ?? null;
    const lastCleanupAt=product.lastCleanupAt==null ? null : timestamp(product.lastCleanupAt);
    if ((automaticCleanup!==null && typeof automaticCleanup!=="boolean") ||
        (lastCleanupAt && Date.parse(lastCleanupAt)>now)) throw Error("Invalid cleanup evidence");
    return {
      minPoints, maxPoints, minRetentionDays, maxRetentionDays, defaultRetentionDays, points, automaticCleanup,lastCleanupAt,
      initialPriceToman: integer(product.initialPriceToman, 0),
      retentionPriceTomanPerDay: integer(product.retentionPriceTomanPerDay, 0),
    };
  };
  const snapshot = result.snapshot === null ? null : readProduct(result.snapshot);
  const rawDrives=result.snapshotScheduleDrives ?? [];
  if(!Array.isArray(rawDrives) || rawDrives.length>250)throw Error("Invalid snapshot schedule drives");
  const driveIds=new Set<string>();
  const snapshotScheduleDrives=rawDrives.map((value:unknown)=>{
    const drive=record(value),driveId=identifier(drive.driveId);
    if(!snapshot || driveIds.has(driveId))throw Error("Invalid snapshot schedule drive");
    driveIds.add(driveId);
    const frequencies:unknown=drive.frequencies===undefined ? backupFrequencies : drive.frequencies;
    if(!Array.isArray(frequencies) || !frequencies.length || !frequencies.every(isFrequency) ||
       new Set(frequencies).size!==frequencies.length)throw Error("Invalid snapshot intervals");
    const schedule=drive.schedule==null ? null : backupSchedule(drive.schedule,frequencies);
    const days=drive.days==null ? null : integer(drive.days,snapshot.minRetentionDays);
    if((days===null)!==(schedule===null) || (days!==null && days>snapshot.maxRetentionDays))throw Error("Invalid snapshot retention");
    return {driveId,schedule,days,frequencies};
  });
  const backup = result.backup === null ? null : readProduct(result.backup);
  const scheduleDays = result.scheduleDays == null ? null : integer(result.scheduleDays,1);
  if (scheduleDays !== null && (!backup || scheduleDays < backup.minRetentionDays || scheduleDays > backup.maxRetentionDays))
    throw Error("Backup schedule does not match the provider policy");
  const lastRestore = result.lastRestore == null ? null : timestamp(result.lastRestore);
  const claimedSuccess=result.lastBackupSuccess==null ? null : timestamp(result.lastBackupSuccess);
  const backupPointId=result.lastBackupPointId==null ? null : identifier(result.lastBackupPointId);
  const backupPoint=backup?.points.find(point=>point.id===backupPointId);
  // An old, incomplete or expired run must never be shown as a usable backup.
  const lastBackupSuccess=claimedSuccess && backupPoint && usableRecoveryPoint(backupPoint,now)
    && Date.parse(claimedSuccess)>=Date.parse(backupPoint.createdAt) && Date.parse(claimedSuccess)<=now ? claimedSuccess : null;
  const rawStatus=result.lastBackupStatus;
  const lastBackupStatus=rawStatus==="succeeded" ? (lastBackupSuccess ? "succeeded" : "unverified")
    : rawStatus==="failed" || rawStatus==="running" ? rawStatus : null;
  if (rawStatus!=null && lastBackupStatus===null) throw Error("Invalid backup run status");
  const scheduleSettings=result.scheduleSettings==null ? null : backupSchedule(result.scheduleSettings);
  if (scheduleSettings && (scheduleDays===null || result.customScheduling!==true)) throw Error("Invalid schedule state");
  return { snapshot, snapshotScheduleDrives, backup, scheduleDays, lastRestore, lastBackupSuccess, lastBackupStatus,scheduleSettings,
    lastBackupPointId:lastBackupSuccess ? backupPointId : null,
    backupScheduling:!!backup && (result.backupScheduling===true || result.customScheduling===true),
    customScheduling:!!backup && result.customScheduling===true, promoteSnapshot:!!snapshot && result.promoteSnapshot===true };
}

export function usableRecoveryPoint(point:{status:string;expiresAt:string;storageBytes:number},now=Date.now()){
  return (point.status==="ready" || point.status==="protected") && point.storageBytes>0 && Date.parse(point.expiresAt)>now;
}

export function recoveryCounts(product:NonNullable<ReturnType<typeof readRecoveryReview>["snapshot"]>,now=Date.now()){
  // Expiry is not evidence that the provider released the space.
  const occupied=product.points.filter(point=>point.status!=="deleted").length;
  const usable=product.points.filter(point=>usableRecoveryPoint(point,now)).length;
  return {occupied,usable,canCreate:occupied<product.maxPoints,canDelete:usable>product.minPoints};
}

export function destructiveRecovery(operation:string){
  return operation==="delete" || operation==="restore";
}

export function requireRecoveryConsent(
  request:ReturnType<typeof recoveryQuoteInput>, enabled:boolean, confirmation:unknown, resume:boolean,
){
  if(destructiveRecovery(request.operation) && (!enabled || !request.pointId || confirmation!==request.pointId || resume))
    throw Error("Explicit recovery point confirmation required");
}

export function availableRecovery(
  request:ReturnType<typeof recoveryQuoteInput>,review:ReturnType<typeof readRecoveryReview>,now=Date.now(),
){
  const product=request.kind==="backup" ? review.backup : review.snapshot;
  if(!product || (request.days!==undefined && (request.days<product.minRetentionDays || request.days>product.maxRetentionDays)))
    throw Error("Recovery retention unavailable");
  const counts=recoveryCounts(product,now);
  if(request.operation==="create" && !counts.canCreate) throw Error("Recovery point quota reached");
  if(request.pointId!==undefined){
    const point=product.points.find(row=>row.id===request.pointId);
    if(!point || point.status!=="ready" || !usableRecoveryPoint(point,now) ||
       (request.operation==="delete" && !counts.canDelete) ||
       (request.operation==="promote" && !review.promoteSnapshot))
      throw Error("Recovery point unavailable");
  }
  if(request.driveId!==undefined){
    const drive=review.snapshotScheduleDrives.find(row=>row.driveId===request.driveId);
    if(!drive || (request.schedule && !drive.frequencies.includes(request.schedule.frequency)) ||
       (request.operation==="disable-schedule" && !drive.schedule))
      throw Error("Snapshot schedule unavailable for drive");
  }
  if(request.kind==="backup" && ((request.operation==="schedule" && (!review.backupScheduling || !!request.schedule!==review.customScheduling))
    || (request.operation==="disable-schedule" && review.scheduleDays==null)))
    throw Error("Backup schedule unavailable");
}
