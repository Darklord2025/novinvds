import { connectionInfo } from "../_shared/connection-info.ts";
import {validCartLines} from "../_shared/cart-lines.ts";
import {retentionAdvice} from "../_shared/retention-policy.ts";
import {orderFx} from "../_shared/order-fx.ts";
import {hostingAccess,hostingFeatures} from "../_shared/hosting-access.ts";
import {eligibleAddonIds,checkAddon,licenceOnly} from "../_shared/service-addons.ts";
import { checkVpsQuoteCountries, validateVpsOrder } from "../_shared/vps-order.ts";
import {merchantSettings,hostedMerchantForm} from "../_shared/faucetpay-merchant.ts";
const merchantConfig=()=>merchantSettings(Deno.env.get("PANEL_FAUCETPAY_STATUS"),Deno.env.get("PANEL_FAUCETPAY_MERCHANT"),Deno.env.get("PANEL_FAUCETPAY_CALLBACK"),Deno.env.get("PANEL_SITE_ORIGIN"));
import {cryptoReviewSignals} from "../_shared/crypto-reconciliation.ts";
import {hourlyStatement} from "../_shared/hourly-statement.ts";
import {discoverTronPayment} from "../_shared/tron-discovery.ts";
import {availableChange,destructiveChange,configurationTarget} from "../_shared/device-changes.ts";
import { hostingQuoteMeta } from "../_shared/hosting-order.ts";
import {ticketRequest,publicTicketMessages,writeTicketWithFiles} from "../_shared/ticket-storage.ts";
import {canViewPanelTicket,ticketBucket,ticketStaffAccess,type StoredTicketFile} from "../_shared/ticket-files.ts";
import { commissionReceipt, commissionTransferDetail, commissionTransferSearch, commissionUuid,
  duplicateTransferTicket } from "../_shared/commission-transfers.ts";
import {requireAppTarget,matchVpsAppQuote,readVpsAppRequest,readInstalledVpsApps,vpsAppCatalogVersion,type VpsAppQuoteRequest} from "../_shared/vps-app-catalog.ts";
import { commissionTransferTopic, resolveSupportContext } from "../_shared/support-routing.ts";
import {panelUpdateLink} from "../_shared/panel-update-links.ts";
import {proratedHostingUpgrade} from "../_shared/hosting-upgrade.ts";
import { check, cors, guard, json, provider, text } from "../_shared/panel.ts";
import { tronAddress } from "../_shared/tron-receiving.ts";
import { hostedGatewayUrl } from "../_shared/hosted-funding.ts";
import { parseVpsIdentity } from "../_shared/vps-identity.ts";
import { serviceLabel, blankServerProperties, panelServerKinds, serverProperties, validServerTag } from "../_shared/server-properties.ts";
import { infrastructureIdentity, ipReviewRequest, readIpReview, readRecoveryReview, recoveryQuoteInput, readRecoveryQuote,
  availableRecovery, destructiveRecovery, requireRecoveryConsent } from "../_shared/infrastructure-review.ts";
import { availableDeviceOperation, deviceRequest, readDeviceConsole, deviceAccess, readDeviceDetails, readDeviceProgress, readDeviceQuote } from "../_shared/device-operations.ts";
import { bankReconciliationEvidence } from "../_shared/bank-reconciliation.ts";
import { parsePanelPublicKey } from "../_shared/ssh-public-key.ts";
import { deterministicFinanceAdvisor } from "../_shared/finance-advice.ts";
const amount = (v: unknown) => {
  const n = Number(v);
  if (!Number.isSafeInteger(n) || n <= 0 || n > 100000000000)
    throw Error("Invalid amount");
  return n;
};
const validExpiry = (v: unknown) =>
  typeof v === "string" &&
  Number.isFinite(Date.parse(v)) &&
  Date.parse(v) > Date.now();
const blankProfile = {
  kind: "personal",
  name: "",
  company: "",
  nationalId: "",
  economicCode: "",
  registrationNumber: "",
  postalCode: "",
  address: "",
  email: "",
  phone: "",
  username: "",
};
const preferences = {
  login: true,
  email: true,
  inPanel: true,
  invoice: true,
  renewal: true,
  ticket: true,
  wallet: true,
  marketing: false,
  thresholdToman: 100000,
  monthlyBudgetToman: 0,
};

function activeBankGateway() {
  const gateway = Deno.env.get("PANEL_BANK_RECONCILIATION_SOURCE") ?? "";
  return Deno.env.get("PANEL_FUNDING_GATEWAY_ENABLED")==="true" &&
    Deno.env.get("PANEL_PROVIDER_URL") && Deno.env.get("PANEL_PROVIDER_KEY") &&
    Deno.env.get("PANEL_BANK_RECONCILIATION_SECRET") &&
    !["perfectmoney","payeer","webmoney","perfect-money","web-money"].includes(gateway) && /^[a-z0-9-]{1,40}$/.test(gateway) ? gateway : null;
}
function profile(input: any, email: string) {
  const p: Record<string, string> = { ...blankProfile };
  for (const key of Object.keys(p))
    p[key] = text(input?.[key], key === "address" ? 2000 : 200);
  for (const key of [
    "nationalId",
    "postalCode",
    "economicCode",
    "registrationNumber",
  ])
    p[key] = p[key]
      .replace(/[۰-۹]/g, (d) => String("۰۱۲۳۴۵۶۷۸۹".indexOf(d)))
      .replace(/[٠-٩]/g, (d) => String("٠١٢٣٤٥٦٧٨٩".indexOf(d)));
  p.phone = p.phone
    .replace(/[۰-۹]/g, (d) => String("۰۱۲۳۴۵۶۷۸۹".indexOf(d)))
    .replace(/[٠-٩]/g, (d) => String("٠١٢٣٤٥٦٧٨٩".indexOf(d))).replace(/[() -]/g, "");
  if (p.phone && !/^[+]?[0-9]{7,15}$/.test(p.phone)) throw Error("Invalid billing contact number");
  p.kind = input?.kind === "company" ? "company" : "personal";
  p.email = email;
  if (p.username && !/^[A-Za-z0-9_]{3,32}$/.test(p.username))
    throw Error("Invalid username");
  return p;
}
function official(p: any) {
  return (
    p.name &&
    p.address &&
    /^\d{10}$/.test(p.postalCode) &&
    new RegExp(p.kind === "company" ? "^\\d{11}$" : "^\\d{10}$").test(
      p.nationalId,
    ) &&
    (p.kind !== "company" || (p.company && p.economicCode))
  );
}
function paymentRows(row: any): any[] {
  return Array.isArray(row.payment_details) ? row.payment_details
    : [{amountToman:Number(row.amount_toman),paidAt:row.settled_at,reference:row.payment_reference}];
}
Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: cors });
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);
  try {
    const ctx = await guard(req),
      db = ctx.db,
      uid = ctx.user.id,
      { payload: b, files } = await ticketRequest(req),
      a = String(b.action),
      now = new Date().toISOString();
    const own = async (table: string, id: string) => {
      const { data } = check(
        await db
          .from(table)
          .select("*")
          .eq("user_id", uid)
          .eq("id", id)
          .single(),
      );
      return data;
    };
    if(a==="connection-info-v1")return json(await connectionInfo(req.headers,Deno.env.get("NOVIN_CONNECTION_INGRESS_SECRET")));
    if(a==="hosting-access-v1"){
      const row=await own("panel_inventory",text(b.serviceId,128));
      const origin=String(row.data?.controlPanelOrigin||""),panel=String(row.data?.panel||"");
      const feature=b.feature?text(b.feature,24):undefined;
      if(row.kind!=="hosting"||row.data.status!=="active"||!row.verified_at||!origin||
          (feature&&!hostingFeatures.some(key=>key===feature))) throw Error("Hosting access unavailable");
      const raw=await provider("hosting/access-v1",{userId:uid,serviceId:row.id,panel,feature});
      return json(hostingAccess(raw,uid,row.id,panel,origin,feature));
    }
    const creditState=async(user:string)=>check(await db.rpc("panel_credit_state_v1",{p_user:user})).data;
    const financialPolicy=Deno.env.get("PANEL_CREDIT_POLICY_V1")==="true";
    const debtRecords=async(user:string)=>{
      const state=await creditState(user);
      const rows=check(await db.from("panel_debts_v1").select("id,service_id,invoice_id,resource_id,kind,starts,ends,due_at,original,outstanding,daily_rate,updated_at,warning_at,final_at").eq("user_id",user).order("ends",{ascending:false})).data;
      const events=check(await db.from("panel_debt_events_v1").select("id,kind,amount,debt_id,at,ledger_id").eq("user_id",user).order("at",{ascending:false})).data;
      const suspended=check(await db.from("panel_inventory").select("id,data").eq("user_id",user)
        .eq("data->>status","suspended").eq("data->>suspensionReason","billing").not("verified_at","is",null)).data;
      const reviews=check(await db.from("panel_requests").select("id,data,status").eq("user_id",user)
        .eq("kind","reactivation-review-v1").in("status",["pending","processing"])).data;
      const services=suspended.map(r=>{
        const owed=rows.filter(d=>d.service_id===r.id).reduce((sum,d)=>sum+d.outstanding,0);
        const advice=retentionAdvice(r.data?.retentionV1,user,r.id,owed,state.restricted);
        return {id:r.id,owed,advice,review:reviews.find(v=>v.data?.serviceId===r.id)?.id};
      });
      return {...state,rows,events,services};
    };
    if(a==="finance-debts-v1"){
      if(!financialPolicy||!ticketStaffAccess(ctx.user.app_metadata,"billing"))return json({error:"Billing access required"},403);
      if(b.userId)return json(await debtRecords(commissionUuid(b.userId)));
      const search=b.search??"", offset=b.offset??0, filter=b.filter??"all";
      if(typeof search!=="string"||search.length>128||!Number.isSafeInteger(offset)||offset<0||
        offset>2147483647||typeof filter!=="string"||!["all","warning","overdue","restricted","locked","suspended"].includes(filter))
        return json({error:"Invalid filter"},400);
      return json(check(await db.rpc("panel_debt_queue_v1",{p_search:search.trim(),p_filter:filter,p_offset:offset})).data);
    }
    if(a==="reactivation-review-v1"){
      if(!financialPolicy)throw Error("Review unavailable");
      const id=check(await db.rpc("panel_request_resume_v1",{p_user:uid,p_service:text(b.serviceId,128)})).data;
      return json({id,status:"pending"});
    }
    if(a==="debt-pay-v1"){
      if(!financialPolicy)throw Error("Settlement unavailable");
      const paid=check(await db.rpc("panel_allocate_debt_v1",{p_user:uid,p_reference:commissionUuid(b.requestId),p_max:amount(b.amount),p_auto:false,p_debt:commissionUuid(b.id)})).data;
      return json({paid,status:paid>0?"payment-recorded":"review-required"});
    }
    if(financialPolicy && ["cart-invoice","hosting-upgrade","renewal"].includes(a) && (await creditState(uid))?.restricted)
      throw Error("حساب محدودیت مالی دارد / Settle outstanding debt first");
    const visibleTicket = async (id: unknown) => {
      const key = text(id,36);
      if (!/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(key))
        throw Error("Ticket unavailable");
      const {data: ticket} = check(await db.from("panel_tickets").select("*").eq("id",key).maybeSingle());
      if (!ticket || !canViewPanelTicket(uid,ctx.user.app_metadata,ticket))
        throw Error("Ticket unavailable");
      return ticket;
    };
    if (a === "recovery-cancel-continuation-v1") {
      const {data:cancelled} = check(await db.rpc("panel_cancel_funded_infrastructure_v1",{
        p_user:uid,p_quote:commissionUuid(b.requestId),
      }));
      if (!cancelled) throw Error("عملیات دیگر در انتظار شارژ نیست / The operation is no longer awaiting funds");
      return json({ok:true});
    }
    if(a==="hourly-statement-v1" || a==="hourly-invoice-v1"){
      const service=await own("panel_inventory",text(b.serviceId,128));
      const agreement=service.data?.meterAgreementV1;
      if(!service.verified_at || service.data?.billingCycle!=="Hourly" || typeof agreement!=="string" ||
        !/^[A-Za-z0-9._:-]{1,120}$/.test(agreement))throw Error("قرارداد مصرف ساعتی تأیید نشده است / Verified hourly agreement unavailable");
      const source=infrastructureIdentity(service.data),start=String(b.start),begin=Date.parse(start);
      if(!Number.isFinite(begin) || begin%3600000!==0 || begin+3600000>Date.now() ||
        new Date(begin).toISOString()!==start)throw Error("Invalid closed hour");
      const raw=await provider("billing/hourly-statement-v1",{userId:uid,service:source,agreement,start});
      const report=hourlyStatement(raw,source,uid,agreement,start);
      const digest=await crypto.subtle.digest("SHA-256",new TextEncoder().encode(JSON.stringify(report)));
      const checksum=Array.from(new Uint8Array(digest),n=>n.toString(16).padStart(2,"0")).join("");
      const issuable=Deno.env.get("PANEL_HOURLY_INVOICES_ENABLED")==="true" && report.billable;
      if(a==="hourly-statement-v1")return json({report,issuable,checksum});
      if(!issuable || checksum!==b.checksum)throw Error("Hourly statement changed or not billable");
      const {data:invoiceId}=check(await db.rpc("panel_hourly_invoice_v1",{p_user:uid,p_service:service.id,p_agreement:agreement,
        p_source:source,p_statement:report}));
      return json({invoiceId});
    }
    if (a==="server-properties-v1" || a==="server-properties-save-v1") {
      const serviceId=b.serviceId;
      if (typeof serviceId!=="string" || !serviceId || serviceId.length>128) throw Error("Service unavailable");
      const scope=()=>db.from("panel_inventory");
      const query=a==="server-properties-save-v1"
        ? scope().update({panel_properties:serverProperties(b.properties)}).select("panel_properties")
        : scope().select("panel_properties");
      const {data:row}=check(await query.eq("id",serviceId).eq("user_id",uid).in("kind",panelServerKinds).maybeSingle());
      if (!row) throw Error("Service unavailable");
      const stored=row.panel_properties;
      const properties=stored?.description===undefined ? blankServerProperties : serverProperties(stored);
      if(a==="server-properties-save-v1")return json({properties});
      const tags=await scope().select("tags:panel_properties->tags").eq("user_id",uid).in("kind",panelServerKinds)
        .order("id").limit(500);
      const accountTags=[...new Set((tags.data??[]).flatMap((record:{tags:unknown})=>
        Array.isArray(record.tags)?record.tags.filter(validServerTag):[]))];
      return json({properties,accountTags});
    }
    if (["cloud-init-draft-v1","server-management-identity-v1","server-installed-apps-v1","device-details-v1","device-console-v1","device-progress-v1","device-quote-v1","device-confirm-v1","ip-review-v1","recovery-review-v1","recovery-quote-v1","ip-confirm-v1","recovery-confirm-v1"].includes(a)) {
      const serverIdentity = async (id: unknown) => {
        if (typeof id !== "string" || !id || id.length > 128) throw Error("Service unavailable");
        const row = await own("panel_inventory",id);
        if (["cloud-init-draft-v1","device-console-v1","device-quote-v1","device-confirm-v1","recovery-quote-v1","recovery-confirm-v1"].includes(a) &&
          (!["active","expiring"].includes(row.data?.status) || Deno.env.get("PANEL_INFRASTRUCTURE_PROVIDER_ENABLED")!=="true"))
          throw Error("Device access unavailable");
        if (!["vps","dedicated","cloud","hourly","multilocation"].includes(row.kind)
          || !row.verified_at || !Number.isFinite(Date.parse(row.verified_at)))
          throw Error("Verified server required");
        return {identity:infrastructureIdentity(row.data),status:row.data?.status,kind:row.kind};
      };
      if (a === "server-management-identity-v1") {
        const source = await serverIdentity(b.serviceId).catch(() => null);
        return json({serverId:source?.identity.providerServerId ?? null});
      }
      const {identity:source,status:subscriptionStatus,kind:subscriptionKind} = await serverIdentity(b.serviceId);
      const readDevice = async () => readDeviceDetails(await provider("device/details-v1",{userId:uid,service:source}),source,Date.now(),uid);
      const readApps = async () => readInstalledVpsApps(await provider("software/installed-v1",{userId:uid,service:source}),source);
      if (a === "device-details-v1"){
        const device=await readDevice();
        if(Deno.env.get("PANEL_DESTRUCTIVE_DEVICE_ENABLED")!=="true"){
          device.changes=device.changes.filter(item=>!destructiveChange(item.change));
          for(const drive of device.drives??[])drive.operations=drive.operations.filter(op=>op!=="delete-drive");
        }
        if(!Deno.env.get("PANEL_DEVICE_CONSOLE_ORIGIN")){
          device.consoleAvailable=false;
          device.consoleModes=[];
        }
        const operationsEnabled=Deno.env.get("PANEL_INFRASTRUCTURE_PROVIDER_ENABLED")==="true" && ["active","expiring"].includes(subscriptionStatus);
        return json({operationsEnabled,device:deviceAccess(device,subscriptionStatus,operationsEnabled)});
      }
      if(a==="cloud-init-draft-v1"){
        if(Deno.env.get("PANEL_INFRASTRUCTURE_PROVIDER_ENABLED")!=="true")throw Error("Provider unavailable");
        const device=await readDevice();
        const match=device.changes.find(row=>row.change==="cloud-init" && row.revision===b.revision);
        if(!match || match.requiresStopped && device.state!=="stopped" ||
          !match.options.some(v=>v.id===b.option && v.editableUserData) || typeof b.userData!=="string" ||
          !/^#cloud-config\r?\n/.test(b.userData) || new TextEncoder().encode(b.userData).length>16384 ||
          /\u0000|-----BEGIN [A-Z ]*PRIVATE KEY-----/.test(b.userData))throw Error("Invalid cloud configuration");
        const result=await provider("device/cloud-init-draft-v1",{userId:uid,service:source,revision:b.revision,option:b.option,userData:b.userData});
        if(result.userId!==uid || result.providerServerId!==source.providerServerId || result.providerId!==source.providerId ||
          result.datacenterId!==source.datacenterId || result.revision!==b.revision || result.option!==b.option ||
          result.schemaValidated!==true || !validExpiry(result.expiresAt) || Date.parse(result.expiresAt)>Date.now()+900000 ||
          typeof result.draftId!=="string" || !/^[A-Za-z0-9][A-Za-z0-9_.:-]{0,127}$/.test(result.draftId))throw Error("Invalid provider draft");
        return json({draftId:result.draftId});
      }
      if (a==="device-console-v1") {
        const origin=Deno.env.get("PANEL_DEVICE_CONSOLE_ORIGIN");
        const mode=b.mode??"browser";
        if (!origin || (mode!=="browser" && mode!=="vnc") || !(await readDevice()).consoleModes.includes(mode)) throw Error("Console unavailable");
        const session=readDeviceConsole(await provider("device/console-v1",{userId:uid,service:source,mode}),source,origin,Date.now(),{mode,owner:uid});
        const response=json(session);
        response.headers.set("Cache-Control","no-store");
        return response;
      }
      if (a === "device-progress-v1") {
        const job = await own("panel_requests",commissionUuid(b.requestId));
        if (job.kind!=="device-operation" || job.data?.serviceId!==b.serviceId ||
            !["processing","provider-pending","completed","failed","review-required"].includes(job.status) ||
            job.data?.sourceIdentity?.providerId!==source.providerId ||
            job.data?.sourceIdentity?.providerServerId!==source.providerServerId ||
            job.data?.sourceIdentity?.datacenterId!==source.datacenterId)
          throw Error("Operation history unavailable");
        const quote=job.data.providerQuoteId;
        const progress=await provider("device/progress-v1",{userId:uid,service:source,idempotencyKey:job.id,quoteId:quote});
        return json(readDeviceProgress(progress,source,job.id,quote));
      }
      if (a==="server-installed-apps-v1") {
        return json({apps:await readApps()});
      }
      const readRecovery=async()=>readRecoveryReview(await provider("recovery/review-v1",{userId:uid,service:source}),source);
      const recoveryDestructiveEnabled=Deno.env.get("PANEL_DESTRUCTIVE_DEVICE_ENABLED")==="true";
      if (a === "ip-confirm-v1" || a === "recovery-confirm-v1" || a === "device-confirm-v1") {
        const ip = a === "ip-confirm-v1";
        const device = a === "device-confirm-v1";
        if(a==="recovery-confirm-v1"){
          const q=await own("panel_requests",commissionUuid(b.quoteId));
          if(q.kind!=="recovery-operation" || q.data?.serviceId!==b.serviceId ||
             q.data?.sourceIdentity?.providerServerId!==source.providerServerId ||
             q.data?.sourceIdentity?.datacenterId!==source.datacenterId || q.data?.sourceIdentity?.providerId!==source.providerId ||
             q.data?.request?.kind!==b.kind) throw Error("Recovery quote not owned by this service");
          const request=recoveryQuoteInput(q.data.request);
          requireRecoveryConsent(request,recoveryDestructiveEnabled,b.confirmPoint,b.continueAfterFunding===true);
          if(q.status==="quoted"){
            if(q.data.recoveryContract!==1)throw Error("Fresh recovery quote required");
            availableRecovery(request,await readRecovery());
          }
        }
        if(device){
          const q=await own("panel_requests",commissionUuid(b.quoteId));
          if(q.kind!=="device-operation" || q.data?.serviceId!==b.serviceId ||
            q.data?.sourceIdentity?.providerServerId!==source.providerServerId ||
            q.data?.sourceIdentity?.datacenterId!==source.datacenterId || q.data?.sourceIdentity?.providerId!==source.providerId)
            throw Error("Device quote not owned by this service");
          const selection=deviceRequest(q.data.request);
          if(q.status==="quoted" || q.status==="awaiting_funds"){
            if(selection.operation==="install-app")requireAppTarget(subscriptionKind,selection.resourceId,await readDevice());
            if(selection.operation==="start-app" || selection.operation==="stop-app"){
              const app=(await readApps()).find(entry=>entry.id===selection.resourceId);
              if(!app?.operations?.includes(selection.operation))throw Error("Installed application operation unavailable");
            }
          }
          if(selection.operation==="configure-vm" && selection.change==="network-interface" && q.data.configurationTarget?.action!=="connect" &&
            (b.confirmDevice!==source.providerServerId || b.continueAfterFunding===true))throw Error("Explicit NIC confirmation required");
          if(selection.operation==="configure-vm" && destructiveChange(selection.change) &&
            (Deno.env.get("PANEL_DESTRUCTIVE_DEVICE_ENABLED")!=="true" || b.confirmDevice!==source.providerServerId || b.continueAfterFunding===true))
            throw Error("Explicit device confirmation required");
          if(selection.operation==="delete-drive" && (Deno.env.get("PANEL_DESTRUCTIVE_DEVICE_ENABLED")!=="true" ||
            b.confirmDrive!==selection.resourceId || b.continueAfterFunding===true))throw Error("Explicit drive confirmation required");
          if(q.status==="quoted"){
            if(selection.operation==="configure-vm"){
              const candidate=availableChange(selection,await readDevice());
              const fingerprint=selection.change==="ssh-key"
                ? (await parsePanelPublicKey((await own("panel_ssh_keys",selection.input!)).public_key)).fingerprint : undefined;
              const expected=configurationTarget(candidate,fingerprint);
              if(expected && (!q.data.configurationTarget || Object.entries(expected).some(([key,value])=>q.data.configurationTarget[key]!==value)))
                throw Error("Configuration target changed");
            }
            else if(!["install-app","start-app","stop-app"].includes(selection.operation))availableDeviceOperation(selection,await readDevice());
          }
        }
        const {data: receipt} = check(await db.rpc("panel_infrastructure_funding_v1",{
          p_user:uid,p_quote:commissionUuid(b.quoteId),p_kind:device ? "device-operation" : ip ? "ip-operation" : "recovery-operation",
          p_service:b.serviceId,p_selection:device ? "device" : ip ? text(b.resourceId,128) : text(b.kind,12),
          p_authorize:b.continueAfterFunding===true,
        }));
        return json(receipt);
      }
      const registerQuote = async (kind: string, details: Record<string,unknown>) => {
        const {data: row} = check(await db.from("panel_requests").insert({
          user_id:uid,kind,status:"quoted",data:{...details,serviceId:b.serviceId,sourceIdentity:source},
        }).select("id").single());
        return row.id;
      };
      if (a === "device-quote-v1") {
        if (Deno.env.get("PANEL_INFRASTRUCTURE_PROVIDER_ENABLED") !== "true")
          throw Error("اتصال عملیات زیرساخت فعال نیست / Infrastructure operations are unavailable");
        const request = deviceRequest(b.request);
        let publicKey:string|undefined;
        let quotedTarget:ReturnType<typeof configurationTarget>=null;
        if(request.operation==="configure-vm"){
          const option=availableChange(request,await readDevice());
          quotedTarget=configurationTarget(option);
          if(destructiveChange(request.change) && Deno.env.get("PANEL_DESTRUCTIVE_DEVICE_ENABLED")!=="true")throw Error("Destructive changes are disabled");
          if(["app-upgrade","app-remove"].includes(request.change) && !(await readApps()).some(app=>app.id===request.option))
            throw Error("Installed application unavailable");
          if(request.change==="ssh-key"){
            const key=await own("panel_ssh_keys",request.input!);
            const parsed=await parsePanelPublicKey(key.public_key);
            publicKey=parsed.publicKey;
            quotedTarget=configurationTarget(option,parsed.fingerprint);
          }
        } else if (request.operation === "install-app") {
          requireAppTarget(subscriptionKind,request.resourceId,await readDevice());
        } else if (request.operation==="start-app" || request.operation==="stop-app") {
          const app=(await readApps()).find(entry=>entry.id===request.resourceId);
          if (!app?.operations?.includes(request.operation)) throw Error("Installed application operation unavailable");
        } else {
          if(request.operation==="delete-drive" && Deno.env.get("PANEL_DESTRUCTIVE_DEVICE_ENABLED")!=="true")throw Error("Destructive changes are disabled");
          availableDeviceOperation(request,await readDevice());
        }
        const response = await provider("device/quote-v1",{userId:uid,service:source,request,publicKey,
          ...(request.operation==="install-app" ? {catalogVersion:vpsAppCatalogVersion} : {})});
        const quote=readDeviceQuote(response,source,request);
        if(quote.blueprint){
          const artifact=new URL(String(response.blueprint.sourceUrl));
          const trusted=(Deno.env.get("PANEL_APP_ARTIFACT_HOSTS")??"").split(",").map(host=>host.trim());
          if(artifact.protocol!=="https:" || artifact.username || artifact.password || artifact.port || !trusted.includes(artifact.hostname))
            throw Error("Unapproved application source");
        }
        const quoteId=await registerQuote("device-operation",{...quote,request,selections:["device"],
          ...(quotedTarget?{configurationTarget:quotedTarget}:{})});
        return json({quoteId,expiresAt:quote.expiresAt,priceToman:quote.priceToman,blueprint:quote.blueprint,impact:quote.impact,cloneName:quote.cloneName});
      }
      if (a === "recovery-quote-v1") {
        const request = recoveryQuoteInput(b);
        if(destructiveRecovery(request.operation) && !recoveryDestructiveEnabled)throw Error("Recovery changes are disabled");
        availableRecovery(request,await readRecovery());
        const raw: unknown = await provider("recovery/quote-v1",{userId:uid,service:source,...request});
        const quote = readRecoveryQuote(raw,source,request);
        const quoteId = await registerQuote("recovery-operation",{...quote,request,selections:[request.kind],recoveryContract:1});
        return json({quoteId,priceToman:quote.priceToman,expiresAt:quote.expiresAt});
      }
      if (a === "recovery-review-v1") {
        const service=await own("panel_inventory",b.serviceId);
        return json({...await readRecovery(),recoveryDestructiveEnabled,
          operationsEnabled:Deno.env.get("PANEL_INFRASTRUCTURE_PROVIDER_ENABLED")==="true" && ["active","expiring"].includes(service.data?.status)});
      }
      const target = b.mode === "reassign" ? (await serverIdentity(b.targetServiceId)).identity : undefined;
      const request = ipReviewRequest(source,b.mode,target);
      const response: unknown = await provider("network/ip-review-v1",{userId:uid,...request});
      const quote = readIpReview(response,request);
      const upstreamId = (response as {id?: unknown}).id;
      if (typeof upstreamId !== "string" || !/^[A-Za-z0-9][A-Za-z0-9_.:-]{0,127}$/.test(upstreamId))
        return json(quote);
      const quoteId = await registerQuote("ip-operation",{
        ...quote,providerQuoteId:upstreamId,selections:quote.resources.map((entry) => entry.id),
        mode:request.mode,targetId:target ? b.targetServiceId : null,targetIdentity:target ?? null,
      });
      return json({...quote,quoteId});
    }
    if (a === "ssh-key-list-v1") {
      const { data: keys } = check(await db.from("panel_ssh_keys")
        .select("id,label,description,public_key,fingerprint,created_at").eq("user_id",uid)
        .order("created_at",{ascending:false}).limit(100));
      return json({ keys: keys ?? [] });
    }
    if (a === "ssh-key-save-v1") {
      const label = text(b.label,61);
      if (!label || label.length > 60) throw Error("Invalid SSH key name");
      const key = await parsePanelPublicKey(b.publicKey);
      const result = await db.from("panel_ssh_keys")
        .insert({ user_id:uid,label,description:text(b.description,240),public_key:key.publicKey,fingerprint:key.fingerprint });
      if (result.error?.code === "23505") throw Error("این کلید قبلاً ثبت شده است. / This key is already saved.");
      check(result);
      return json({ ok:true });
    }
    if (a === "ssh-key-delete-v1") {
      const { data: key } = check(await db.from("panel_ssh_keys").delete()
        .eq("user_id",uid).eq("id",commissionUuid(b.keyId)).select("id").maybeSingle());
      if (!key) throw Error("SSH key unavailable");
      return json({ ok:true });
    }
    if (a === "calendar-events-v1") {
      const since=text(b.since,24),until=text(b.until,24);
      if (!Number.isFinite(Date.parse(since)) || !Number.isFinite(Date.parse(until)) ||
          Date.parse(until)<=Date.parse(since) || Date.parse(until)-Date.parse(since)>35*86400000)
        throw Error("Invalid calendar range");
      const {data} = check(await db.from("panel_calendar_events").select("id,title,event_at,remind_at,completed_at")
        .eq("user_id",uid).gte("event_at",since).lt("event_at",until).order("event_at").order("id").limit(100));
      return json({events:(data ?? []).map(row=>({id:row.id,title:row.title,at:row.event_at,
        remindAt:row.remind_at,completedAt:row.completed_at}))});
    }
    if (a === "calendar-create-v1") {
      const title=text(b.title,121), at=Date.parse(text(b.at,24)), nowTime=Date.now();
      const remindAt=b.remindAt == null ? null : Date.parse(text(b.remindAt,24));
      if (!title || title.length>120 || !Number.isFinite(at) || at<=nowTime || at>nowTime+366*5*86400000 ||
          (remindAt!==null && (!Number.isFinite(remindAt) || remindAt<=nowTime || remindAt>at)))
        throw Error("زمان رویداد یا یادآور معتبر نیست / Choose a valid future event and reminder time");
      const {data} = check(await db.from("panel_calendar_events")
        .insert({user_id:uid,title,event_at:new Date(at).toISOString(),
          remind_at:remindAt===null ? null : new Date(remindAt).toISOString()}).select("id").single());
      return json({id:data.id});
    }
    if (a === "calendar-complete-v1") {
      const {data} = check(await db.rpc("panel_complete_calendar_event_v1",{p_user:uid,p_event:commissionUuid(b.id)}));
      if (!data) throw Error("Calendar event unavailable");
      return json({complete:true});
    }
    if (a === "panel-update-read-v1") {
      const id = text(b.updateId,36);
      if (typeof b.updateId !== "string" || b.updateId !== id ||
          !/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(id)) throw Error("Update unavailable");
      const {data:read} = check(await db.rpc("panel_mark_update_read_v1",{p_user:uid,p_update:id}));
      if (!read) throw Error("Update unavailable");
      return json({read:true});
    }
    if (a === "loyalty-status") {
      const {data:club}=check(await db.rpc("panel_loyalty_progress_v1",{p_user:uid}));
      return json({club});
    }
    if (a === "loyalty-claim") {
      const {data:claimId}=check(await db.rpc("panel_claim_loyalty_reward",
        {p_user:uid,p_reward:text(b.rewardId,36),p_key:text(b.key,36)}));
      return json({claimId});
    }
    if (a === "commission-wallet-v1") {
      const {data:balances} = check(await db.rpc("panel_commission_balances_v1",{p_user:uid}));
      return json({balances});
    }
    if (a === "commission-transfer-search-v1") {
      return json(await commissionTransferSearch(db,uid,b.query,b.page ?? 0));
    }
    if (a === "commission-transfer-detail-v1") {
      return json(await commissionTransferDetail(db,uid,b.transferId));
    }
    if (a === "commission-transfer-create-v1") {
      if (b.confirmed !== true || typeof b.amountToman !== "number") throw Error("Confirm transfer");
      const result = await db.rpc("panel_transfer_commission_v1",{
        p_user:uid,p_amount:amount(b.amountToman),p_key:commissionUuid(b.key),
      });
      if (result.error?.code === "PT409")
        throw Error("موجودی آزاد پورسانت کافی نیست / Insufficient available commission");
      return json({receipt:await commissionReceipt(db,uid,check(result).data)});
    }
    const readInbox = async () => {
      const { data: notices } = check(
        await db.from("panel_notifications")
          .select("*")
          .or("user_id.eq." + uid + ",user_id.is.null")
          .order("created_at", { ascending: false })
          .order("id", { ascending: false })
          .limit(200),
      );
      if (!notices.length) return [];
      const { data: reads } = check(
        await db.from("panel_notification_reads")
          .select("notification_id").eq("user_id", uid)
          .in("notification_id", notices.map(row => row.id)),
      );
      const readIds = new Set(reads.map(row => row.notification_id));
      return notices.map(row => ({
        severity: row.event?.severity,
        id: row.id,
        title: row.title,
        body: row.body,
        important: row.important,
        at: row.created_at,
        read: readIds.has(row.id),
      }));
    };
    if (a === "notifications-v1") return json({notifications: await readInbox()});
    if (a === "snapshot") {
      const tables = [
        "panel_profiles",
        "panel_preferences",
        "panel_tickets",
        "panel_ledger",
        "panel_invoices",
        "panel_inventory",
        "panel_requests",
        "panel_affiliates",
        "panel_referral_rewards",
        "panel_payment_settlements",
        "panel_official_documents",
      ];
      const results = await Promise.all(
        tables.map((t) => {
          if (t === "panel_ledger") return db.from(t).select("*",{count:"exact"}).eq("user_id",uid).eq("wallet_kind","credit");
          const query = db.from(t).select("*").eq("user_id", uid);
          if (t === "panel_invoices") return query.order("created_at", { ascending: false }).order("id", { ascending: false });
          return query;
        }),
      );
      results.forEach(check);
      const [
        p,
        prefs,
        tickets,
        ledger,
        invoices,
        inventory,
        requests,
        affiliates,
        rewards,
        settlements,
        officialDocuments,
      ] = results.map((r) => r.data || []);
      const initial = profile(
        {
          ...p[0]?.data,
          name: p[0]?.data?.name || ctx.user.user_metadata.full_name || "",
          username:
            p[0]?.data?.username || ctx.user.user_metadata.username || "",
        },
        ctx.user.email!,
      );
      if (!p[0]) {
        check(await db.from("panel_profiles").upsert({ user_id: uid, data: initial },
          { onConflict: "user_id", ignoreDuplicates: true }));
      }
      const [referralResult,walletAlerts] = await Promise.all([
        db.from("panel_referrals").select("referred_id").eq("referred_id", uid).maybeSingle(),
        db.rpc("panel_wallet_alerts_v1",{p_user:uid}),
      ]);
      const { data: referral } = check(referralResult);
      const paidToman = invoices
          .filter((i) => i.data.status === "Paid")
          .reduce((sum, i) => sum + Number(i.settled_toman), 0),
        reward = rewards[0];
      const notifications = await readInbox();
      const [published,loyalty]=await Promise.all([
        db.rpc("panel_live_updates"),
        db.rpc("panel_loyalty_header_v1",{p_user:uid}),
      ]);
      const {data: updates}=check(published);
      const updateIds=(updates ?? []).map((row:{id:string})=>row.id);
      const updateReads=updateIds.length ? check(await db.from("panel_update_reads").select("update_id")
        .eq("user_id",uid).in("update_id",updateIds)).data : [];
      const readUpdates=new Set(updateReads?.map(row=>row.update_id));
      const ticketReferences = new Map(tickets.map((t) => [t.id, { id:t.id, number:t.number, subject:t.subject }]));
      const officialStates = new Map(officialDocuments.map((d) => [d.invoice_id,d.state]));
      const payments = new Map<string, any[]>();
      for (const row of settlements) {
        payments.set(row.invoice_id, [...(payments.get(row.invoice_id) || []), ...paymentRows(row)]);
      }
      return json({
        loyalty:loyalty.error ? undefined : loyalty.data ?? undefined,
        credit:financialPolicy?await debtRecords(uid):undefined,
        settingsScope:uid,
        creditLedgerComplete:results[tables.indexOf("panel_ledger")].count===ledger.length,
        walletAlerts:walletAlerts.error ? undefined : walletAlerts.data,
        updates:(updates||[]).map((v:any)=>({id:v.id,kind:v.kind,important:v.important,publishedAt:v.publish_at,
          title:{fa:text(v.title?.fa,200),en:text(v.title?.en,200)},body:{fa:text(v.body?.fa,1200),en:text(v.body?.en,1200)},
          href:panelUpdateLink(v.href),read:readUpdates.has(v.id)})),
        notifications,
        referralReward: referral
          ? {
              eligible: paidToman >= 1000000,
              paidToman,
              thresholdToman: 1000000,
              coupon: reward
                ? {
                    code: reward.code,
                    percent: reward.percent,
                    capToman: reward.cap_toman,
                    expiresAt: reward.expires_at,
                    redeemed: !!reward.redeemed_invoice,
                  }
                : undefined,
            }
          : undefined,
        affiliate: affiliates[0]?.data,
        profile: initial,
        preferences: { ...preferences, ...prefs[0]?.data },
        tickets: tickets
          .map((t) => ({
            id: t.id,
            number: t.number,
            subject: t.subject,
            department: t.department,
            context: t.context,
            reference: ticketReferences.get(t.reference_ticket_id),
            invoiceId: t.invoice_id || undefined,
            commissionTransferId: t.commission_transfer_id || undefined,
            status: t.status,
            createdAt: t.created_at,
            messages: publicTicketMessages(t.messages),
            survey: t.survey,
          }))
          .sort((a, b) => b.number - a.number),
        ledger: ledger
          .map((r) => ({
            id: r.id,
            at: r.at,
            category: r.category,
            description: r.description,
            amountToman: r.amount_toman,
            status: r.status,
            originalCurrency: r.original_currency,
            originalAmount: r.original_amount,
            rateToman: r.rate_toman,
          }))
          .sort((a, b) => b.at.localeCompare(a.at)),
        invoices: invoices.map((i) => ({ ...i.data, id: i.id, demo: false,
          payments: i.data.status === "Paid" ? payments.get(i.id) : undefined,
          officialStatus: officialStates.get(i.id) || (i.data.officialNumber ? "issued" : undefined),
        })),
        services: inventory
          .filter((i) => i.kind !== "domain")
          .map((i) => ({ ...i.data, id: i.id, kind: i.kind, panelLabel:serviceLabel(i.panel_properties), availableAddonIds:eligibleAddonIds(i.kind,i.data,i.verified_at) })),
        domains: inventory
          .filter((i) => i.kind === "domain")
          .map((i) => ({ ...i.data, id: i.id,autoRenew:i.domain_auto_renew ?? i.data.autoRenew===true,
            autoRenewAt:i.domain_auto_renew_at || undefined })),
        financeReview: ticketStaffAccess(ctx.user.app_metadata,"billing"),
        requests: requests.filter((r) => r.status !== "quoted").map((r) => ({
          id: r.id,
          kind: r.kind,
          status: r.status==="awaiting_payment" && r.data?.expiresAt && Date.parse(r.data.expiresAt)<=Date.now()
            ? "expired" : r.status,
          fundingVersion: r.kind==="bank-deposit" && r.data?.destinationId ? 1 : undefined,
          fundingCode: r.kind==="bank-deposit" && r.data?.destinationId ? r.data.paymentCode : undefined,
          amountToman: ["withdraw","bank-deposit","wallet-gateway","tron-payment","faucetpay"].includes(r.kind) ? r.data?.amountToman :
            ["ip-operation","recovery-operation","device-operation"].includes(r.kind) ? r.data?.heldToman : undefined,
          walletKind: r.kind === "withdraw" ? r.data?.walletKind || "credit" : undefined,
          serviceId: ["ip-operation","recovery-operation","device-operation"].includes(r.kind) ? r.data?.serviceId : undefined,
          operation: r.kind==="device-operation" ? (r.data?.request?.operation==="configure-vm" ? r.data.request.change : r.data?.request?.operation) :
            r.kind==="ip-operation" && ["buy","add","replace","reassign"].includes(r.data?.mode) ? r.data.mode :
            r.kind==="recovery-operation" ? [r.data?.request?.kind,r.data?.request?.operation].join(":") : undefined,
          deviceHistory: ["device-operation","ip-operation","recovery-operation"].includes(r.kind) && Array.isArray(r.data?.deviceHistory)
            ? r.data.deviceHistory.map(({status,at}:{status:string;at:string})=>({status,at})) : undefined,
          createdAt: r.created_at,
        })),
      });
    }
    if (a === "profile") {
      const existing = check(
        await db
          .from("panel_profiles")
          .select("data")
          .eq("user_id", uid)
          .single(),
      ).data.data;
      const data = profile(b.profile, ctx.user.email!);
      data.kind = existing.kind || "personal";
      if (data.kind === "company")
        for (const key of [
          "name",
          "company",
          "nationalId",
          "economicCode",
          "registrationNumber",
        ])
          if (existing[key]) {
            if (data[key] !== existing[key]) throw Error("Registered company identity changes require account review");
            data[key] = existing[key];
          }
      check(await db.from("panel_profiles").upsert({ user_id: uid, data }));
      return json({ ok: true });
    }
    if(a==="display-currency-v1"){
      if(b.currency===undefined){
        const {data}=check(await db.from("panel_preferences").select("display_currency").eq("user_id",uid).maybeSingle());
        return json({currency:data?.display_currency??null});
      }
      if(b.currency!=="TOMAN" && b.currency!=="USD")return json({error:"Invalid currency"},400);
      check(await db.from("panel_preferences").upsert({user_id:uid,display_currency:b.currency},{onConflict:"user_id"}));
      return json({currency:b.currency});
    }
    if (a === "preferences") {
      const data: Record<string, boolean | number> = { ...preferences };
      for (const key of Object.keys(data)) {
        if (key === "thresholdToman" || key === "monthlyBudgetToman") {
          const n = Number(b.preferences?.[key] ?? data[key]);
          if (!Number.isSafeInteger(n) || n < 0 || n > 1000000000000)
            throw Error("Invalid threshold");
          data[key] = n;
        } else data[key] = !!b.preferences?.[key];
      }
      check(await db.from("panel_preferences").upsert({ user_id: uid, data }));
      return json({ ok: true });
    }
    if (a === "ticket-reference-search") {
      const query = text(b.query, 100).replace(/[۰-۹٠-٩]/g, d =>
        String((d.charCodeAt(0) - (d <= "٩" ? 0x660 : 0x6f0))));
      const { data } = check(await db.rpc("panel_ticket_reference_search", {p_user:uid,p_query:query}));
      return json({ tickets: data });
    }
    if (a === "ticket-detail" || a === "ticket-related-invoice" || a === "ticket-related-commission-transfer-v1") {
      const ticket = await visibleTicket(b.ticketId);
      if (a === "ticket-related-commission-transfer-v1") {
        if (!ticket.commission_transfer_id || ticket.department !== "billing") throw Error("Transfer unavailable");
        return json({receipt:await commissionReceipt(db,ticket.user_id,ticket.commission_transfer_id)});
      }
      if (a === "ticket-related-invoice") {
        if (!ticket.invoice_id || ticket.department !== "billing") throw Error("Invoice unavailable");
        const {data: invoice} = check(await db.from("panel_invoices").select("*")
          .eq("id",ticket.invoice_id).eq("user_id",ticket.user_id).single());
        const {data: settled} = check(await db.from("panel_payment_settlements").select("*")
          .eq("invoice_id",invoice.id).eq("user_id",ticket.user_id));
        return json({invoice:{...invoice.data,id:invoice.id,demo:false,
          payments:invoice.data.status==="Paid" ? (settled || []).flatMap(paymentRows) : undefined}});
      }
      let reference;
      if (ticket.reference_ticket_id) {
        const {data: prior} = check(await db.from("panel_tickets").select("id,number,subject,department")
          .eq("id",ticket.reference_ticket_id).eq("user_id",ticket.user_id).maybeSingle());
        if (prior && (ticket.user_id === uid || ticketStaffAccess(ctx.user.app_metadata,prior.department)))
          reference = {id:prior.id,number:prior.number,subject:prior.subject};
      }
      return json({ticket:{id:ticket.id,number:ticket.number,subject:ticket.subject,
        department:ticket.department,status:ticket.status,context:ticket.context,reference,
        invoiceId:ticket.invoice_id || undefined,commissionTransferId:ticket.commission_transfer_id || undefined,
        createdAt:ticket.created_at,
        staffReadOnly:ticket.user_id !== uid,messages:publicTicketMessages(ticket.messages),
        survey:ticket.user_id === uid ? ticket.survey : undefined}});
    }
    if (a === "ticket-file-download") {
      const fileId = text(b.fileId,36);
      const ticket = await visibleTicket(b.ticketId);
      const attachment = ticket.messages.flatMap((m:any) => Array.isArray(m.attachments) ? m.attachments : [])
        .find((file:StoredTicketFile) => file.id === fileId) as StoredTicketFile | undefined;
      if (!attachment || !attachment.path.startsWith(ticket.user_id+"/"))
        throw Error("Attachment unavailable");
      const signed = check(await db.storage.from(ticketBucket)
        .createSignedUrl(attachment.path,60,{download:attachment.name}));
      return json({url:signed.data?.signedUrl});
    }
    if (a === "ticket-create") {
      const subject = text(b.subject, 200),
        body = text(b.body, 12000);
      if (typeof b.body !== "string" || b.body.length > 12000) throw Error("Invalid ticket message length");
      if (subject.length < 3 || body.length < 5)
        throw Error("Complete ticket details");
      const department = text(b.department, 32);
      const context = await resolveSupportContext(department, b.context, async id => {
        const resource = await own("panel_inventory", id);
        return {id:resource.id,kind:resource.kind,name:text(resource.kind === "domain" ? resource.data.domain : resource.data.name,253)};
      });
      if (context.debtId) {
        if (!financialPolicy || b.commissionTransferId!=null) throw Error("Debt review unavailable");
        const debt=await own("panel_debts_v1",context.debtId);
        if (b.invoiceId && debt.invoice_id!==b.invoiceId) throw Error("Unrelated invoice");
        context.debtServiceId=debt.service_id;
      }
      if (context.issueId === commissionTransferTopic || b.commissionTransferId != null) {
        if (context.issueId !== commissionTransferTopic || department !== "billing" || b.invoiceId || context.resourceId ||
            (context.serviceCategory && context.serviceCategory !== "general"))
          throw Error("Invalid transfer ticket context");
        const detail = await commissionTransferDetail(db,uid,b.commissionTransferId);
        const confirmDuplicate = b.confirmDuplicate == null ? null : commissionUuid(b.confirmDuplicate);
        if (detail.openTicket && detail.openTicket.id !== confirmDuplicate) throw Error(duplicateTransferTicket);
        const reference = b.referenceTicketId ? await own("panel_tickets",text(b.referenceTicketId,36)) : null;
        let id;
        if (files.length) {
          id = await writeTicketWithFiles(db,uid,files,{subject,department,reference:reference?.id,body,
            transfer:{id:detail.receipt.id,confirmDuplicate}});
        } else {
          const result = await db.rpc("panel_create_commission_transfer_ticket_v1",{
            p_user:uid,p_transfer:detail.receipt.id,p_subject:subject,p_body:body,
            p_reference:reference?.id || null,p_confirm_duplicate:confirmDuplicate,p_batch:null,p_files:[],
          });
          if (result.error?.code === "PT409") throw Error(duplicateTransferTicket);
          id = check(result).data;
        }
        const ticket = await own("panel_tickets",id);
        return json({id,number:ticket.number,subject,department,context:ticket.context,status:ticket.status,
          commissionTransferId:ticket.commission_transfer_id,createdAt:ticket.created_at,
          reference:reference ? {id:reference.id,number:reference.number,subject:reference.subject} : undefined,
          messages:publicTicketMessages(ticket.messages)});
      }
      if (b.invoiceId && department !== "billing") throw Error("Invoice links require Billing");
      const invoice = b.invoiceId ? await own("panel_invoices",text(b.invoiceId,36)) : null;
      const reference = b.referenceTicketId ? await own("panel_tickets", text(b.referenceTicketId, 36)) : null;
      if (files.length) {
        const id = await writeTicketWithFiles(db,uid,files,{subject,department,context,reference:reference?.id,invoice:invoice?.id,body});
        const ticket = await own("panel_tickets",id);
        return json({ id, number:ticket.number,subject,department,context,status:ticket.status,invoiceId:ticket.invoice_id || undefined,
          reference:reference ? {id:reference.id,number:reference.number,subject:reference.subject} : undefined,
          createdAt:ticket.created_at,messages:publicTicketMessages(ticket.messages) });
      }
      const { data } = check(
        await db
          .from("panel_tickets")
          .insert({
            user_id: uid,
            subject,
            department,
            context,
            reference_ticket_id: reference?.id || null,
            invoice_id: invoice?.id || null,
            messages: [{ body, at: now, sender: "customer" }],
          })
          .select("*")
          .single(),
      );
      return json({
        id: data.id,
        number: data.number,
        subject: data.subject,
        department: data.department,
        context: data.context,
        invoiceId: data.invoice_id || undefined,
        reference: reference ? {id:reference.id,number:reference.number,subject:reference.subject} : undefined,
        status: data.status,
        createdAt: data.created_at,
        messages: data.messages,
      });
    }
    if (a === "ticket-survey") {
      await own("panel_tickets", b.id);
      const rating = Number(b.rating);
      if (!Number.isInteger(rating) || rating < 1 || rating > 5)
        throw Error("Invalid rating");
      check(
        await db
          .from("panel_tickets")
          .update({
            survey: { rating, comment: text(b.comment, 2000), at: now },
          })
          .eq("id", b.id)
          .eq("user_id", uid),
      );
      return json({ ok: true });
    }
    if (a === "account-conversion" || a === "representative-change") {
      const existing = check(
        await db
          .from("panel_profiles")
          .select("data")
          .eq("user_id", uid)
          .single(),
      ).data.data;
      if (
        (a === "account-conversion" && existing.kind === "company") ||
        (a === "representative-change" && existing.kind !== "company")
      )
        throw Error("Invalid account conversion");
      const details: Record<string, string> =
        a === "account-conversion"
          ? profile({ ...b.profile, kind: "company" }, ctx.user.email!)
          : {
              name: text(b.name, 150),
              nationalId: text(b.nationalId, 10),
              reason: text(b.reason, 2000),
            };
      if (
        (a === "account-conversion" && !official(details)) ||
        (a === "representative-change" &&
          (!details.name ||
            !/^\d{10}$/.test(details.nationalId) ||
            details.reason.length < 20))
      )
        throw Error("Complete identity details");
      const { data } = check(
        await db.rpc("panel_identity_request", {
          p_user: uid,
          p_kind: a,
          p_data: details,
        }),
      );
      return json({ ticketNumber: data, status: "pending" });
    }
    if (a === "ticket-close") {
      await own("panel_tickets", text(b.id, 36));
      check(
        await db
          .from("panel_tickets")
          .update({ status: "closed" })
          .eq("id", b.id)
          .eq("user_id", uid),
      );
      return json({ ok: true });
    }
    if (a === "ticket-reply") {
      if (typeof b.body !== "string" || b.body.length > 10000) throw Error("Invalid ticket message length");
      if (files.length) {
        const ticket = await own("panel_tickets", text(b.id,36));
        if (ticket.status === "closed") throw Error("Ticket unavailable or closed");
        await writeTicketWithFiles(db,uid,files,{ticket:ticket.id,body:text(b.body,10000)});
        return json({ ok:true });
      }
      check(
        await db.rpc("panel_ticket_reply", {
          p_user: uid,
          p_id: b.id,
          p_body: text(b.body),
        }),
      );
      return json({ ok: true });
    }
    if (a === "notifications-read") {
      if (!Array.isArray(b.ids) || b.ids.length > 200)
        throw Error("Invalid notification list");
      if (!b.ids.length) return json({ ok: true });
      const { data } = check(
        await db
          .from("panel_notifications")
          .select("id")
          .in("id", b.ids)
          .or("user_id.eq." + uid + ",user_id.is.null"),
      );
      check(
        await db
          .from("panel_notification_reads")
          .upsert(data.map((v) => ({ user_id: uid, notification_id: v.id }))),
      );
      return json({ ok: true });
    }
    if (a === "reward-claim") {
      const random = new Uint32Array(1);
      crypto.getRandomValues(random);
      const percent = [3, 5, 7, 10][random[0] % 4];
      const { data } = check(
        await db.rpc("panel_claim_referral_reward", {
          p_user: uid,
          p_percent: percent,
        }),
      );
      return json({
        code: data.code,
        percent: data.percent,
        capToman: data.cap_toman,
        expiresAt: data.expires_at,
      });
    }
    if (a === "discount-preview") {
      const { data } = check(
        await db
          .from("panel_referral_rewards")
          .select("*")
          .eq("user_id", uid)
          .eq("code", text(b.code, 30))
          .single(),
      );
      if (data.redeemed_invoice || Date.parse(data.expires_at) <= Date.now())
        throw Error("Coupon expired or used");
      return json({ percent: data.percent, capToman: data.cap_toman });
    }
    if (a === "affiliate-campaigns-v1") {
      const {data:result}=check(await db.rpc("panel_affiliate_campaigns_v1",{p_user:uid}));
      return json(result);
    }
    if (a === "affiliate-campaign-save-v1") {
      const {data:id,error}=await db.rpc("panel_affiliate_campaign_save_v1",{
        p_user:uid,p_id:b.id == null ? null : commissionUuid(b.id),
        p_label:text(b.label,81),p_enabled:b.enabled===true,p_expires:b.expiresAt ?? null,
      });
      if (error) throw Error("تنظیمات کد یا مجوز همکاری را بررسی کنید / Check campaign settings or affiliate approval");
      return json({id});
    }
    if (a === "wallet-funding-options-v1") {
      const gateway = activeBankGateway();
      const [owner,destinations,gateways,tron,merchant]=await Promise.all([
        db.rpc("panel_bank_owner_v1",{p_user:uid}),
        db.from("panel_funding_destinations").select("id,method,bank_name,beneficiary,min_toman,max_toman")
          .eq("active",true).order("bank_name").limit(40),
        gateway ? db.from("panel_funding_gateways").select("id,label,min_toman,max_toman,fee_toman")
          .eq("active",true).eq("id",gateway) : null,
        Deno.env.get("PANEL_TRON_RECEIVING_ENABLED")==="true" ? db.rpc("panel_tron_ready_v1") : null,
        merchantConfig() ? db.rpc("panel_faucetpay_ready_v1") : null,
      ]);
      return json({verified:!!owner.data,destinations:destinations.data ?? [],gateways:gateways?.data ?? [],
        checkoutConfigured:Boolean(Deno.env.get("PANEL_PROVIDER_URL") && Deno.env.get("PANEL_PROVIDER_KEY") && Deno.env.get("PANEL_CHECKOUT_HOSTS")?.trim()),
        cryptoEnabled:tron?.data===true,faucetpayEnabled:merchant?.data===true,
        partialFailure:!!(owner.error || destinations.error || gateways?.error || tron?.error || merchant?.error)});
    }
    if(a==="payment-reconciliation-v1"){
      if(!ticketStaffAccess(ctx.user.app_metadata,"billing"))return json({error:"Billing access required"},403);
      const tenant=Deno.env.get("PANEL_PAYMENT_TENANT_ID");
      if(!tenant || !/^[A-Za-z0-9._-]{1,80}$/.test(tenant))throw Error("Tenant scope unavailable");
      const merchant=check(await db.from("panel_requests").select("id,user_id,status,data").eq("kind","faucetpay").eq("id",commissionUuid(b.requestId)).maybeSingle()).data;
      if(merchant){
        const reference=merchant.data.capture;
        const entry=reference?check(await db.from("panel_ledger").select("id,amount_toman,status").eq("user_id",merchant.user_id).eq("provider_reference","faucetpay:"+reference).maybeSingle()).data:null;
        return json({version:1,tenant,network:"FaucetPay Merchant",asset:"USDT",intentId:merchant.id,state:merchant.status,quotedToman:merchant.data.amountToman,expectedUnits:merchant.data.units,reference,postingMatched:merchant.status==="paid"?!!entry && Number(entry.amount_toman)===Number(merchant.data.amountToman) && entry.status==="confirmed":null});
      }
      const {data:record}=check(await db.rpc("panel_tron_reconciliation_v1",{p_request:commissionUuid(b.requestId)}));
      if(!record)return json({error:"Payment unavailable"},404);
      return json({version:1,tenant,network:"tron-mainnet",asset:"USDT",...record,risk:cryptoReviewSignals(record.state,record.postingMatched,record.unsupportedTokenSeen)});
    }
    if(a==="tron-review-ticket-v1"){
      const result=check(await db.rpc("panel_tron_review_ticket_v1",{p_user:uid,p_request:commissionUuid(b.requestId),p_network:text(b.network,15),p_hash:text(b.txHash,68)}));
      return json({number:result.data});
    }
    if(a==="faucetpay-open-v1"){
      const settings=merchantConfig();if(!settings)throw Error("Merchant unavailable");
      const {data:intent}=check(await db.rpc("panel_faucetpay_open_v1",{p_user:uid,p_key:commissionUuid(b.requestKey),p_merchant:settings.username,p_amount:amount(b.amountToman)}));
      return json({id:intent.id,...hostedMerchantForm(settings,intent.id,intent.units)});
    }
    if (a==="tron-intent-open-v1") {
      if(Deno.env.get("PANEL_TRON_RECEIVING_ENABLED")!=="true") throw Error("پرداخت ترون در دسترس نیست / TRON payments unavailable");
      const invoiceId=b.invoiceId==null?null:commissionUuid(b.invoiceId);
      if(invoiceId && (await own("panel_invoices",invoiceId)).data.debtOnly)throw Error("Use debt settlement");
      const {data:id}=check(await db.rpc("panel_tron_open_v1",{p_user:uid,p_key:commissionUuid(b.requestKey),
        p_invoice:invoiceId,p_amount:invoiceId?null:amount(b.amountToman)}));
      return json({id});
    }
    if (a === "wallet-funding-detail-v1") {
      const funding=await own("panel_requests",commissionUuid(b.requestId));
      if(funding.kind==="faucetpay")return json({id:funding.id,method:"faucetpay",amountToman:funding.data.amountToman,expiresAt:funding.data.expiresAt,createdAt:funding.created_at,reference:funding.data.capture,status:funding.status==="awaiting_payment" && Date.parse(funding.data.expiresAt)<=Date.now()?"expired":funding.status});
      const tron=funding.kind==="tron-payment"?check(await db.rpc("panel_tron_detail_v1",{p_user:uid,p_request:funding.id})).data:null;
      if(tron){
        const {hex,...terms}=tron.crypto;
        const address=await tronAddress(hex);
        const indexer=Deno.env.get("PANEL_TRON_DISCOVERY_ORIGIN");
        let observation;
        if(indexer && tron.status==="awaiting_payment" && check(await db.rpc("panel_rate_limit",{
          p_key:"tron-discovery:"+uid,p_seconds:12})).data===true){
          observation=await discoverTronPayment(indexer,address,hex,tron.createdAt,Deno.env.get("PANEL_TRON_DISCOVERY_KEY")).catch(()=>undefined);
        }
        return json({...tron,crypto:{...terms,address,observation}});
      }
      const {data:detail}=check(await db.rpc("panel_funding_detail_v1",{p_user:uid,p_request:commissionUuid(b.requestId)}));
      if (!detail) return json({error:"درخواست در دسترس نیست / Funding request unavailable"},404);
      return json(detail);
    }
    if (a === "wallet-funding-gateway-v1") {
      const gateway=text(b.gateway,41);
      if (!gateway || gateway!==activeBankGateway())
        throw Error("درگاه بانکی در دسترس نیست / The bank gateway is unavailable");
      const {data:intent,error} = await db.rpc("panel_gateway_funding_open_v1",{
        p_user:uid,p_gateway:gateway,p_key:commissionUuid(b.requestKey),p_amount:amount(b.amountToman),
      });
      if (error) throw Error("مالکیت حساب، مبلغ یا دسترسی درگاه تأیید نشد / Bank ownership, amount, or gateway availability could not be verified");
      const checkout=await provider("wallet/gateway-checkout-v1",{
        requestId:intent.id,idempotencyKey:intent.id,gateway:intent.gateway,merchant:intent.merchant,
        currency:intent.currency,payableToman:intent.payableToman,expiresAt:intent.expiresAt,
        returnPath:"/user-panel?tab=wallet-topup&funding="+intent.id,
      });
      return json({id:intent.id,checkoutUrl:hostedGatewayUrl(checkout,intent)});
    }
    if (a === "wallet-funding-resume-v1") {
      const request = await own("panel_requests",commissionUuid(b.requestId));
      if (!request || request.kind!=="bank-deposit" || request.status!=="awaiting_payment" ||
          !request.data?.destinationSnapshot || !validExpiry(request.data.expiresAt))
        throw Error("این درخواست قابل ادامه نیست / This funding request cannot be resumed");
      return json({id:request.id,status:request.status,amountToman:request.data.amountToman,
        method:request.data.method,paymentCode:request.data.paymentCode,expiresAt:request.data.expiresAt,destination:request.data.destinationSnapshot});
    }
    if (a === "wallet-funding-open-v1" || a === "wallet-funding-cancel-v1" || a === "wallet-funding-receipt-v1") {
      if (a === "wallet-funding-open-v1") {
        const {data:request,error} = await db.rpc("panel_manual_funding_open_v1",{
          p_user:uid,p_key:commissionUuid(b.requestKey),p_destination:commissionUuid(b.destinationId),
          p_amount:amount(b.amountToman),p_iban:b.senderIban == null ? null : text(b.senderIban,26),
        });
        if (error) throw Error("مقصد، مبلغ و احراز حساب فرستنده را بررسی کنید / Check the eligible bank account, destination and amount");
        return json(request);
      }
      const requestId = commissionUuid(b.requestId);
      if (a === "wallet-funding-cancel-v1") {
        const {data:cancelled} = check(await db.rpc("panel_manual_funding_cancel_v1",{p_user:uid,p_request:requestId}));
        if (!cancelled) throw Error("این درخواست قابل لغو نیست / This funding request cannot be cancelled");
        return json({id:requestId,status:"cancelled"});
      }
      if (files.length > 1) throw Error("فقط یک فایل رسید پیوست کنید / Attach one receipt file");
      const reference = text(b.reference,65).toUpperCase();
      const lastFour = text(b.lastFour,5);
      const paidAt = b.paidAt;
      if (!/^[A-Z0-9-]{4,64}$/.test(reference) || !/^[0-9]{4}$/.test(lastFour) ||
          typeof paidAt!=="string" || !Number.isFinite(Date.parse(paidAt)))
        throw Error("زمان، شماره پیگیری یا چهار رقم رسید معتبر نیست / Enter the payment time, reference and last four digits");
      const args = {p_user:uid,p_request:requestId,p_reference:reference,p_payment_at:paidAt,
        p_amount:amount(b.amountToman),p_last_four:lastFour,p_note:text(b.notes,1000)};
      if (files.length) {
        await writeTicketWithFiles(db,uid,files,{body:"Deposit receipt",fundingReceipt:args});
      } else {
        const {error} = await db.rpc("panel_manual_funding_receipt_v1",args);
        if (error?.code==="23505") throw Error("این شماره پیگیری قبلاً ثبت شده است / This tracking reference was already submitted");
        if (error) throw Error("درخواست منقضی است یا اطلاعات رسید و مالک حساب تطبیق ندارد / The request has expired or its receipt and bank ownership details do not match");
      }
      return json({id:requestId,status:"receipt_submitted"});
    }
    if (a === "bank-methods-v1") {
      const { data: methods } = check(await db.from("panel_bank_methods")
        .select("method,destination_label,destination_reference").eq("enabled",true));
      const { data: iban } = check(await db.rpc("panel_bank_owner_v1",{p_user:uid}));
      return json({ methods: iban ? methods ?? [] : [], verified: !!iban });
    }
    if (["finance-bank-requests-v1","finance-review-bank-v1","finance-reconcile-bank-v1","finance-bank-advice-v1"].includes(a)) {
      if (!ticketStaffAccess(ctx.user.app_metadata,"billing")) return json({error:"دسترسی امور مالی لازم است / Finance access required"},403);
      if (a === "finance-bank-advice-v1") {
        const requestId = commissionUuid(b.requestId);
        const { data: request } = check(await db.from("panel_requests")
          .select("id,user_id,kind,data").eq("id",requestId).neq("user_id",uid).single());
        const kind = request.kind;
        if (kind !== "bank-verification" && kind !== "bank-deposit" &&
            (kind !== "withdraw" || !request.data?.requestKey)) throw Error("Bank request unavailable");
        const details = request.data ?? {};
        const cutoff = new Date(Date.now() - 86_400_000).toISOString();
        const requests = db.from("panel_requests").select("id",{count:"exact",head:true})
          .eq("user_id",request.user_id).in("kind",["bank-verification","bank-deposit","withdraw"])
          .gte("created_at",cutoff);
        const duplicates = kind === "bank-deposit"
          ? db.from("panel_requests").select("id",{count:"exact",head:true}).eq("kind","bank-deposit")
            .neq("id",requestId).contains("data",{destination:details.destination,reference:details.reference})
          : Promise.resolve({count:0,error:null});
        const [recent, duplicate, owner] = await Promise.all([
          requests, duplicates, db.rpc("panel_bank_owner_v1", {p_user:request.user_id,p_iban:details.iban}),
        ]);
        const approvedIban = check(owner).data;
        const compare = (supplied: unknown, expected: unknown) => supplied == null ? null : supplied === expected;
        const advice = await deterministicFinanceAdvisor({
          version:1,requestId,kind,amountToman:details.amountToman ?? null,
          requestsInPastDay:check(recent).count ?? 0,
          checks:{
            ownershipMatch:kind === "bank-verification" ? null : approvedIban === details.iban,
            referenceDuplicate:!!check(duplicate).count,
            amountMatch:kind === "bank-verification" ? true : compare(b.amountToman,details.amountToman),
            destinationMatch:kind !== "bank-deposit" ? true : compare(b.destination,details.destination),
            evidencePresent:typeof b.evidenceReference === "string" && b.evidenceReference.trim().length >= 8,
          },
        });
        return json({ advisoryOnly:true, advice });
      }
      if (a === "finance-reconcile-bank-v1") {
        const evidence = bankReconciliationEvidence(b.evidence);
        check(await db.rpc("panel_reconcile_bank_v1",{
          ...evidence, p_source:"manual", p_reviewer:uid,
        }));
        return json({ok:true});
      }
      if (a === "finance-bank-requests-v1") {
        const { data: requests } = check(await db.from("panel_requests")
          .select("id,user_id,kind,status,created_at,data")
          .neq("user_id",uid).in("status",["pending","approved"])
          .in("kind",["bank-verification","bank-deposit","withdraw"])
          .order("created_at",{ascending:true}).limit(100));
        const merchantStatus=merchantConfig() ? "APPROVED" : Deno.env.get("PANEL_FAUCETPAY_STATUS")==="PENDING_APPROVAL" ? "PENDING_APPROVAL" : "DISABLED";
        return json({merchantStatus,requests:(requests ?? []).filter((row) => (row.kind !== "withdraw" || row.data?.requestKey)
          && (row.kind !== "bank-verification" || row.status === "pending"))});
      }
      if (b.decision==="rejected" && b.rejectionReason != null) {
        check(await db.rpc("panel_reject_bank_with_reason_v1",{
          p_reviewer:uid,p_request:commissionUuid(b.requestId),p_evidence:text(b.evidenceReference,200),
          p_reason:text(b.rejectionReason,40),
        }));
        return json({ok:true});
      }
      check(await db.rpc("panel_review_bank_v1",{
        p_reviewer:uid,p_request:commissionUuid(b.requestId),
        p_decision:text(b.decision,10),p_evidence:text(b.evidenceReference,200),
        p_kind:b.ownerKind ?? null,p_legal_id:b.legalId ?? null,p_bank_owner_id:b.bankOwnerId ?? null,
        p_representative_id:b.representativeId ?? null,p_iban:b.iban ?? null,
        p_amount:b.amountToman == null ? null : amount(b.amountToman),
        p_destination:b.destination ?? null,p_reference:b.reference ?? null,
      }));
      return json({ok:true});
    }
    if (a === "bank-save") {
      const iban = text(b.iban, 26).toUpperCase(),
        owner = text(b.owner, 200);
      if (!/^IR\d{24}$/.test(iban) || !owner)
        throw Error("Invalid bank details");
      const { data } = check(
        await db
          .from("panel_requests")
          .insert({
            user_id: uid,
            kind: "bank-verification",
            data: { iban, owner },
          })
          .select("id")
          .single(),
      );
      return json({ id: data.id, status: "pending" });
    }
    if (a === "withdraw") {
      const n = amount(b.amountToman);
      const walletKind = b.walletKind ?? "credit";
      if (walletKind !== "credit" && walletKind !== "commission") throw Error("Invalid wallet");
      if (b.source !== "saved" && b.source !== "other") throw Error("Invalid bank source");
      const iban = b.source === "other" ? text(b.iban,27).toUpperCase() : null;
      if (b.source === "other" && !/^IR\d{24}$/.test(iban ?? "")) throw Error("Invalid bank details");
      const result = await db.rpc("panel_bank_request_v1", {
        p_user:uid,p_kind:"withdraw",p_amount:n,p_key:commissionUuid(b.requestKey),
        p_wallet:walletKind,p_iban:iban,
      });
      if (result.error?.message === "Verified bank owner required")
        throw Error("ابتدا مالکیت حساب بانکی را در تنظیمات تأیید کنید. / Verify bank ownership in account settings first.");
      return json({ id: check(result).data, status: "pending" });
    }
    if (a === "official-invoice") {
      const invoiceId = text(b.invoiceId,36);
      const {data: prepared} = check(await db.rpc("panel_prepare_official_document",{p_user:uid,p_invoice:invoiceId}));
      if (prepared.state==="profile-required") return json(prepared);
      let state=prepared.state, document=prepared.document;
      if (state==="draft" && prepared.ready && Deno.env.get("PANEL_FORMAL_INVOICE_PROVIDER_ENABLED")==="true") {
        try {
          const result=await provider("official-invoice",{idempotencyKey:prepared.id,invoiceId,document});
          if (result.status==="issued" && result.documentId===prepared.id) {
            const finalized=check(await db.rpc("panel_finalize_official_document",
              {p_user:uid,p_document:prepared.id,p_number:result.officialNumber,
               p_verification:result.verificationReference,p_snapshot:document}));
            state="issued"; document=finalized.data;
          }
        } catch { /* Leave the stored document as a draft; do not claim external issuance. */ }
      }
      if (document?.status==="Paid") {
        const {data:settlements}=check(await db.from("panel_payment_settlements").select("*").eq("user_id",uid).eq("invoice_id",invoiceId));
        document={...document,payments:(settlements||[]).flatMap(paymentRows)};
      }
      return json({state,document});
    }
    if (a === "renewal") {
      const inventory = await own("panel_inventory", text(b.serviceId, 253)),
        months = Number(b.months),
        unit = String(b.unit || "months");
      const cycle = inventory.data.billingCycle;
      if (cycle === "OneTime") {
        if (unit !== "provider") throw Error("Provider eligibility required");
      } else if (cycle === "Daily") {
        if (unit !== "days" || ![1, 7, 30, 90].includes(months))
          throw Error("Invalid daily term");
      } else if (
        unit !== "months" ||
        !(inventory.kind === "domain" ? [12, 60] : [1, 3, 6, 12, 24]).includes(
          months,
        )
      )
        throw Error("Invalid term");
      if (inventory.kind === "hourly" || cycle === "Hourly")
        throw Error("Hourly services use wallet credit");
      if (
        inventory.kind === "domain" &&
        !(
          String(inventory.data.domain || inventory.data.name || inventory.id)
            .toLowerCase()
            .endsWith(".ir")
            ? [12, 60]
            : [12]
        ).includes(months)
      )
        throw Error("Invalid domain term");
      const term = {
        p_user: uid,
        p_service: inventory.id,
        p_unit: unit,
        p_count: cycle === "OneTime" ? null : months,
      };
      const { data: existing } = check(await db.rpc("panel_find_renewal", term));
      if (existing) return json({ invoiceId: existing, reused: true });
      // The provider verifies expired-service eligibility, redemption fees and authoritative pricing.
      const q = await provider("renewal-quote", {
        userId: uid,
        serviceId: inventory.id,
        unit,
        count: cycle === "OneTime" ? undefined : months,
        months: unit === "months" ? months : undefined,
      });
      if (cycle === "OneTime" && q.renewable !== true)
        throw Error("Provider does not offer renewal for this purchase");
      const subtotal = amount(q.subtotalToman);
      if (!q.reference || !validExpiry(q.expiresAt))
        throw Error("Invalid renewal quote");
      const { data: id } = check(await db.rpc("panel_create_renewal", {
        ...term,
        p_reference: text(q.reference, 512),
        p_expires: q.expiresAt,
        p_subtotal: subtotal,
        p_invoice: {},
      }));
      return json({ invoiceId: id });
    }
    if (a === "deposit-quote") throw Error("Hosted currency checkout retired");
    if (a === "deposit" || a === "invoice-pay") {
      const method = text(b.method, 20);
      if (
        ![
          "card",
          "card2card",
          "transfer",
          "wallet",
        ].includes(method)
      )
        throw Error("Invalid payment method");
      let data: any;
      if (a === "invoice-pay") {
        const invoice = await own("panel_invoices", b.invoiceId);
        if(invoice.data.debtOnly)throw Error("Use debt settlement");
        if (invoice.data.renewal && !validExpiry(invoice.data.renewal.expiresAt))
          throw Error("Renewal quote expired; request a new quote");
        const upgrade = invoice.data.hostingUpgrade;
        if (upgrade && !validExpiry(upgrade.expiresAt))
          throw Error("Hosting upgrade quote expired; request a new quote");
        if (!["Unpaid", "Overdue"].includes(invoice.data.status))
          throw Error("Invoice is not payable");
        data = { invoiceId: invoice.id, method };
      } else {
        if (method === "wallet") throw Error("Wallet cannot top itself up");
        if (method === "card")
          throw Error("درگاه تأیید مالکیت فعال نیست. / The owner-verifying card gateway is unavailable.");
        const currency = text(b.currency, 5),
          value = Number(b.amount);
        let toman: number, reference: string | undefined;
        if (["TOMAN", "IRR"].includes(currency)) {
          toman = amount(currency === "IRR" ? value / 10 : value);
        } else {
          const q = await own("panel_conversion_quotes", b.quoteId);
          if (
            q.currency !== currency ||
            Number(q.amount) !== value ||
            q.method !== method ||
            !validExpiry(q.expires_at)
          )
            throw Error("Quote expired or mismatched");
          toman = q.amount_toman;
          reference = q.provider_reference;
        }
        if (method === "card2card" || method === "transfer") {
          if (currency !== "TOMAN" && currency !== "IRR")
            throw Error("واریز بانکی با ریال یا تومان ثبت می‌شود. / Use IRR or Toman for bank deposits.");
          const reference = text(b.reference,65).toUpperCase();
          const ticketNumber = Number(b.receiptTicketNumber);
          if (!/^[A-Z0-9-]{4,64}$/.test(reference) || !Number.isSafeInteger(ticketNumber) || ticketNumber < 1)
            throw Error("شماره پیگیری و شماره تیکت رسید را وارد کنید. / Enter the bank reference and receipt ticket number.");
          const result = await db.rpc("panel_bank_request_v1",{
            p_user:uid,p_kind:"bank-deposit",p_amount:toman,p_key:commissionUuid(b.requestKey),
            p_method:method,p_reference:reference,p_ticket_number:ticketNumber,
          });
          if (result.error?.code === "23505") throw Error("این شماره پیگیری قبلاً ثبت شده است. / This payment reference is already registered.");
          if (result.error) throw Error("حساب تأییدشده، روش فعال و تیکت مالی دارای رسید لازم است. / A verified account, enabled method and billing ticket with a receipt are required.");
          return json({id:result.data,status:"pending"});
        }
        data = {
          amount: value,
          currency,
          amountToman: toman,
          method,
          quoteReference: reference,
        };
      }
      const result = await provider("checkout", { ...data, userId: uid });
      const url = new URL(result.checkoutUrl);
      const hosts = (Deno.env.get("PANEL_CHECKOUT_HOSTS") || "")
        .split(",")
        .map((s) => s.trim());
      if (url.protocol !== "https:" || !hosts.includes(url.hostname))
        throw Error("Checkout host is not approved");
      return json({ checkoutUrl: url.href });
    }
    if (a === "domain-auto-renew") {
      if (typeof b.enabled !== "boolean") throw Error("Invalid domain preference");
      const {data} = check(await db.rpc("panel_set_domain_auto_renew",
        {p_user:uid,p_domain:text(b.domainId,253),p_enabled:b.enabled}));
      return json({enabled:data});
    }
    if (a === "domain-request") {
      const domain = await own("panel_inventory", b.domainId);
      if (
        domain.kind !== "domain" ||
        b.operation !== "nameservers" ||
        !Array.isArray(b.nameservers) ||
        b.nameservers.length < 2 ||
        b.nameservers.length > 6 ||
        b.nameservers.some(
          (v: unknown) => !/^([a-z0-9-]+\.)+[a-z]{2,}$/i.test(String(v)),
        )
      )
        throw Error("Invalid nameserver request");
      const result = await provider("domain-request", {
        userId: uid,
        domainId: domain.id,
        operation: "nameservers",
        nameservers: b.nameservers,
      });
      return json({ status: "pending", reference: result.reference });
    }
    if(a==='hosting-upgrade'){
      const inventory=await own('panel_inventory',text(b.serviceId,253));
      if(inventory.kind!=='hosting'||inventory.data.status!=='active')throw Error('Active owned hosting service required');
      const target=text(b.targetPlanId,100);if(!/^novin-(seed|sprout|bloom|horizon)$/.test(target))throw Error('Invalid hosting plan');
      const q=await provider('hosting-upgrade-quote',{userId:uid,serviceId:inventory.id,targetPlanId:target});
      if(q.serviceId!==inventory.id||q.currency!=="TOMAN"||q.isUpgrade!==true||q.targetPlanId!==target||!q.reference||!validExpiry(q.expiresAt))throw Error('Invalid upgrade quote');
      const calculation=proratedHostingUpgrade(amount(q.currentPeriodPriceToman),amount(q.targetPeriodPriceToman),String(q.periodStart),String(q.periodEnd));
      const id=crypto.randomUUID();const invoice={id,issueDate:now.slice(0,10),dueDate:q.expiresAt.slice(0,10),status:'Unpaid',currency:'TOMAN',proforma:true,items:[{name:inventory.data.name,description:'ارتقای پلن میزبانی / Hosting plan upgrade: '+target,quantity:1,price:calculation.subtotal,period:'زمان باقی‌مانده دوره / Remaining billing period'}],tax:calculation.tax,hostingUpgrade:{serviceId:inventory.id,targetPlanId:target,quoteReference:q.reference,periodStart:q.periodStart,periodEnd:q.periodEnd,quotedAt:now,expiresAt:q.expiresAt}};
      const inserted=await db.from('panel_invoices').insert({id,user_id:uid,data:invoice});
      if(inserted.error?.code==='23505'){const existing=check(await db.from('panel_invoices').select('id').eq('user_id',uid).eq('data->hostingUpgrade->>quoteReference',q.reference).single());return json({invoiceId:existing.data.id});}
      check(inserted);return json({invoiceId:id});
    }
    if (a === "hosting-trial-request") {
      if (
        !["ir", "eu"].includes(b.location) ||
        !["linux", "wordpress"].includes(b.workload)||!["ir","de","fi","fr","gb","pl","us","ca","sg","au"].includes(b.country)||typeof b.datacenterId!=="string"||!b.datacenterId.startsWith(b.country+"-")||(b.location==="ir")!==(b.country==="ir")
      )
        throw Error("Invalid hosting trial request");
      const { data: id } = check(
        await db.rpc("panel_request_hosting_trial", {
          p_user: uid,
          p_location: b.location,
          p_workload: b.workload, p_country:b.country,p_datacenter:b.datacenterId,
        }),
      );
      return json({ id, status: "pending", provisioned: false });
    }
    if (a === "cart-invoice") {
      if (!validCartLines(b.items)) throw Error("Invalid cart");
      for (const item of b.items) {
        if(item.type==="license" || /^licen[cs]e[-:]/i.test(String(item.id)) || licenceOnly(item.meta?.controlPanel) ||
           licenceOnly(item.meta?.addonId))throw Error("Licence sales are unavailable");
        if(item.type==="addon" || item.meta?.addonId || String(item.id).startsWith("addon-")){
          if(item.type!=="addon" || !item.meta?.addonId) throw Error("Invalid add-on");
          const source=await own("panel_inventory",text(item.meta?.serviceId,128));
          if(!source.verified_at || source.data?.status!=="active")throw Error("Active owned service required");
          const addon=checkAddon(source.kind,text(item.meta.addonId,80));
          if(!eligibleAddonIds(source.kind,source.data,source.verified_at).includes(addon.id))throw Error("Add-on not confirmed by provider");
          item.meta={serviceId:source.id,addonId:addon.id,period:addon.period==="یکبار"?"once":"monthly"};
        }
        validateVpsOrder(item);
      }
      if (
        Array.isArray(b.items) &&
        b.items.some(
          (i: any) =>
            i.meta?.demo ||
            String(i.meta?.supplierPlanId || "").startsWith("demo-"),
        )
      )
        throw Error("Demo supplier plans cannot create a payable invoice");

      if (
        b.items.some(
          (i: any) =>
            i.meta?.billing === "trial" || i.meta?.catalogId === "novin-trial",
        )
      )
        throw Error("Use the hosting trial request flow");
      const requestedSoftware:VpsAppQuoteRequest[]=[];
      const requestedKeys:{cartItemId:string;fingerprint:string}[]=[];
      const requestedIdentities:{cartItemId:string;identity:ReturnType<typeof parseVpsIdentity>}[]=[];
      const selectedKeyIds: string[] = Array.from(new Set<string>(b.items
        .filter((item: any) => item.meta?.sshKeyId !== undefined)
        .map((item: any) => commissionUuid(item.meta.sshKeyId))));
      const ownedKeys = selectedKeyIds.length ? check(await db.from("panel_ssh_keys")
        .select("id,public_key,fingerprint").eq("user_id",uid).in("id",selectedKeyIds)).data ?? [] : [];
      const items = b.items.map((i: any) => {
        const id=text(i.id,300),type=text(i.type,30);
        const softwareRequest=readVpsAppRequest(i.meta?.softwareRequest);
        if (softwareRequest) {
          if (!id || type!=="vps") throw Error("Software selection requires a VPS");
          requestedSoftware.push({cartItemId:id,...softwareRequest});
        }
        const {sshKeyId,sshPublicKey:_untrustedKey,sshKeyFingerprint:_untrustedFingerprint,...meta} = i.meta ?? {};
        if (sshKeyId !== undefined) {
          const key = ownedKeys.find((entry) => entry.id === sshKeyId);
          if (!id || type!=="vps" || meta.osSelection?.family!=="linux" || !key)
            throw Error("کلید SSH معتبر برای سرور لینوکس لازم است / A valid owned SSH key is required for Linux VPS");
          requestedKeys.push({cartItemId:id,fingerprint:key.fingerprint});
          meta.sshPublicKey=key.public_key;
          meta.sshKeyFingerprint=key.fingerprint;
        }
        if (meta.serverIdentity !== undefined) {
          if (!id || type!=="vps" || amount(i.quantity)!==1)
            throw Error("برای هر نام میزبان فقط یک سرور انتخاب کنید / Select one VPS per hostname");
          try { meta.serverIdentity=parseVpsIdentity(meta.serverIdentity); }
          catch { throw Error("نام یا مشخصات سرور معتبر نیست / Invalid server name or identity"); }
          requestedIdentities.push({cartItemId:id,identity:meta.serverIdentity});
        }
        if (softwareRequest) meta.softwareRequest=softwareRequest;
        return {id,type,quantity:amount(i.quantity),
          meta:type === "hosting" ? hostingQuoteMeta(meta) : meta};
      });
      if (new Set(requestedIdentities.map(({identity}) => identity.hostname)).size !== requestedIdentities.length)
        throw Error("نام میزبان تکراری است / Duplicate hostname");
      const q = await provider("cart-quote", { userId: uid, items });
      const fx=orderFx(q);
      checkVpsQuoteCountries(items, q.items);
      const softwareSelections=matchVpsAppQuote(requestedSoftware,q.softwareSelections);
      if (requestedIdentities.length && (!Array.isArray(q.serverIdentitySelections) ||
        q.serverIdentitySelections.length!==requestedIdentities.length ||
        !requestedIdentities.every(({cartItemId,identity}) => q.serverIdentitySelections.filter((item: any) =>
          item?.cartItemId===cartItemId && item.hostname===identity.hostname && item.accepted===true).length===1)))
        throw Error("ارائه‌دهنده مشخصات سرور را تأیید نکرد / Provider did not confirm the server identity");
      if (requestedKeys.length && (!Array.isArray(q.sshKeySelections) ||
        q.sshKeySelections.length !== requestedKeys.length ||
        !requestedKeys.every((key) => q.sshKeySelections.filter((item: any) =>
          item?.cartItemId === key.cartItemId && item.fingerprint === key.fingerprint && item.accepted === true).length === 1)))
        throw Error("ارائه‌دهنده کلید SSH سفارش را تأیید نکرد / The provider did not confirm the selected SSH key");
      if (
        !q.reference ||
        !Array.isArray(q.items) ||
        !q.items.length ||
        q.items.some(
          (i: any) =>
            typeof i.name !== "string" || !i.name.trim() ||
            !Number.isSafeInteger(i.price) ||
            i.price < 0 ||
            !Number.isSafeInteger(i.quantity) ||
            i.quantity < 1,
        ) ||
        !validExpiry(q.expiresAt)
      )
        throw Error("Invalid order quote");
      const subtotal = q.items.reduce(
        (sum: number, i: any) => sum + i.price * i.quantity,
        0,
      );
      amount(subtotal);
      const invoice = {
        issueDate: now.slice(0, 10),
        dueDate: q.expiresAt.slice(0, 10),
        status: "Unpaid",
        currency: "TOMAN",
        proforma: true,
        items: q.items,
        discountDetails: q.discounts === undefined ? [] : Array.isArray(q.discounts)
          ? q.discounts.map((d: any) => ({
              title: { fa: text(d?.title?.fa, 180), en: text(d?.title?.en, 180) },
              amount: d?.amountToman,
              ...(d?.percent === undefined ? {} : { percent: d.percent }),
            })) : null,
        quoteReference: q.reference,
        quoteExpiresAt: q.expiresAt,
        ...(fx ? {fx} : {}),
        ...(softwareSelections.length ? {softwareSelections} : {}),
        ...(requestedKeys.length ? {sshKeySelections:requestedKeys} : {}),
        ...(requestedIdentities.length ? {serverIdentities:requestedIdentities} : {}),
      };
      const { data: id } = check(
        await db.rpc("panel_create_order_invoice", {
          p_user: uid,
          p_invoice: invoice,
          p_reward_code: b.rewardCode ? text(b.rewardCode, 30) : null,
        }),
      );
      return json({ invoiceId: id });
    }
    if (a === "domain-check") {
      const domain = text(b.domain, 253).toLowerCase();
      if (
        !/^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+(?:[a-z]{2,63}|xn--[a-z0-9-]{2,59})$/.test(
          domain,
        ) ||
        !(domain.endsWith(".ir") ? [1, 5] : [1]).includes(Number(b.years)) ||
        !["register", "transfer", "existing"].includes(b.mode)
      )
        throw Error("Invalid domain request");
      const result = await provider("domain-check", {
        domain,
        years: Number(b.years),
        mode: b.mode,
        userId: uid,
      });
      if (
        typeof result.available !== "boolean" ||
        (result.available && !Number.isFinite(result.priceToman))
      )
        throw Error("Invalid domain quote");
      return json(result);
    }
    return json({ error: "Unknown action" }, 400);
  } catch (e) {
    return json(
      { error: (e as Error).message || "Account operation failed" },
      400,
    );
  }
});
