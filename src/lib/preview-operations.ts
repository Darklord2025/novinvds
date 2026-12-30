import {canPayInvoice,invoiceTotals,renewalQuoteExpired} from "./billing";
import type {FundingRequestDetail} from "./wallet-funding";
import { accountWallet, type PanelSnapshot } from "./panel-model";
import { parsePanelPublicKey } from "../../supabase/functions/_shared/ssh-public-key";
import { ipReviewRequest, readIpReview, readRecoveryReview } from "../../supabase/functions/_shared/infrastructure-review";
import { deterministicFinanceAdvisor } from "../../supabase/functions/_shared/finance-advice";
import { serviceLabel, blankServerProperties, serverProperties } from "../../supabase/functions/_shared/server-properties";

type Recovery = ReturnType<typeof readRecoveryReview>;
type RecoveryKind = keyof Recovery;
type PublicRequest = PanelSnapshot["requests"][number];
type DemoBankRequest = PublicRequest & { reference?: string; receiptTicketNumber?: number; receiptTicketId?:string;
  iban?: string; requestKey: string;
  receiptSubmittedAt?:string; updatedAt?:string; rejectionReason?:string; receipt?:{paymentAt:string;lastFour:string;notes?:string} };
type FundingDraft = {id:string;destinationId:string;method:string;requestKey:string;status:string;amountToman:number;paymentCode:string;expiresAt:string;
  destination:{name:string;beneficiary:string;card?:string;iban?:string;account?:string}};
type CampaignDraft = {createdAt?:string;id:string;code:string;label:string;enabled:boolean;expiresAt?:string;signups:number;conversions:number;commissionToman:number};
type Key = Awaited<ReturnType<typeof parsePanelPublicKey>> & { id: string; label: string; description?: string };
export const previewBankReceiptNumber = 1099;
export const previewBankIban = "IR" + "0".repeat(20) + "1001";
const keyStorage = "novinvds.review.operations.v2";

function persisted<T>(key: string, fallback: T): T {
  try {
    const existing = sessionStorage.getItem(key);
    return existing ? JSON.parse(existing) as T : fallback;
  } catch {
    return fallback;
  }
}

function save(key: string, data: unknown) {
  try { sessionStorage.setItem(key, JSON.stringify(data)); } catch { /* The active page still works. */ }
}

export function createPreviewOperations() {
  const stored = persisted(keyStorage, { keys: [] as Key[], requests: [] as DemoBankRequest[],
    accounts: [previewBankIban], balances: [] as PanelSnapshot["ledger"], ipOwners: {} as Record<string,string>,
    banksSettled: {} as Record<string,string>, recovery: {} as Record<string,Recovery>,
    schedules: {} as Record<string,number>, commissionCharges: 0,
    replacements: {} as Record<string,number>, lastRestore: {} as Record<string,string>,
    properties: {} as Record<string,ReturnType<typeof serverProperties>> });
  const funding = persisted("novinvds.review.funding.v1", {drafts:[] as FundingDraft[],campaigns:[] as CampaignDraft[]});
  const testIntents=persisted<Record<string,FundingRequestDetail & {requestKey:string}>>("novinvds.review.tron.v1",{});
  const destinations = [
    {id:"sample-card-a",method:"card2card",bank_name:"بانک نمونهٔ یک / Sample bank A",beneficiary:"NOVIN VDS · SAMPLE",min_toman:10000,max_toman:10000000},
    {id:"sample-card-b",method:"card2card",bank_name:"بانک نمونهٔ دو / Sample bank B",beneficiary:"NOVIN VDS · SAMPLE",min_toman:15000,max_toman:10000000},
    {id:"sample-account",method:"account",bank_name:"حساب نمونه / Sample account",beneficiary:"NOVIN VDS · SAMPLE",min_toman:10000,max_toman:10000000},
    {id:"sample-transfer",method:"transfer",bank_name:"حوالهٔ نمونه / Sample transfer",beneficiary:"NOVIN VDS · SAMPLE",min_toman:10000,max_toman:10000000},
  ];
  stored.replacements ??= {};
  stored.lastRestore ??= {};
  stored.properties ??= {};
  const ipQuotes = new Map<string,{serviceId:string;target?:string;resourceId:string;expiresAt:string;replacement?:number;result?:string}>();
  const recoveryQuotes = new Map<string,{serviceId:string;kind:RecoveryKind;operation:string;pointId?:string;
    days?:number;priceToman:number;expiresAt:string; completed?:boolean}>();

  function snapshot(data: PanelSnapshot): PanelSnapshot {
    const ids = new Set(stored.requests.map((row) => row.id));
    return {...data,services:data.services.map(v=>stored.properties[v.id]?{...v,panelLabel:serviceLabel(stored.properties[v.id])}:v),requests:[...stored.requests,...data.requests.filter((row) => !ids.has(row.id))],
      ledger:[...stored.balances,...data.ledger.filter((row) => !row.id.startsWith("demo-operation:"))]};
  }
  function owner(serviceId: unknown, data: PanelSnapshot) {
    const service = data.services.find((item) => item.id === serviceId &&
      ["vps","dedicated","cloud","hourly","multilocation"].includes(item.kind));
    if (!service) throw Error("سرویس در حساب آزمایشی پیدا نشد / Service not found in the preview account");
    const differentLocation = service.id === "DED-9012";
    return { providerId: "preview", providerServerId: service.id,
      datacenterId: differentLocation ? "test-dc-b" : "test-dc-a",
      networkScopeId: differentLocation ? "test-zone-b" : "test-zone-a" };
  }
  function getRecovery(serviceId: string, identity: ReturnType<typeof owner>) {
    stored.recovery[serviceId] ??= readRecoveryReview({
      ...identity, snapshot: { minPoints: 0, maxPoints: 5, minRetentionDays: 1, maxRetentionDays: 30,
        defaultRetentionDays: 3, initialPriceToman: 8000, retentionPriceTomanPerDay: 1000, points: [] },
      backup: { minPoints: 0, maxPoints: 8, minRetentionDays: 1, maxRetentionDays: 30,
        defaultRetentionDays: 7, initialPriceToman: 12000, retentionPriceTomanPerDay: 1500, points: [] },
    }, identity);
    return stored.recovery[serviceId];
  }

  async function action(name: string, body: Record<string, unknown>, current: PanelSnapshot) {
    const at = new Date().toISOString();
    const data = snapshot(current);
    const balance = () => accountWallet(data).balance;
    const persist = () => { save(keyStorage, stored); };
    const persistFunding = () => save("novinvds.review.funding.v1",funding);
    if (name==="server-properties-v1" || name==="server-properties-save-v1") {
      const serviceId=owner(body.serviceId,data).providerServerId;
      if (name==="server-properties-save-v1") {
        stored.properties[serviceId]=serverProperties(body.properties);
        persist();
      }
      return {properties:stored.properties[serviceId] ?? blankServerProperties};
    }
    const lab=typeof location==="undefined"?null:new URLSearchParams(location.search).get("lab");
    if(lab==="device" && (name==="device-details-v1" || name==="device-quote-v1")){
      const source=owner(body.serviceId,data);
      const review=await import("./preview-device");
      return name==="device-details-v1"?{device:review.previewDeviceDetails(source)}:review.previewDeviceQuote(source,body.request);
    }
    const previewTron=lab==="tron";
    if (name === "wallet-funding-options-v1") return {verified:true,destinations,gateways:[],cryptoEnabled:previewTron};
    if(name==="tron-intent-open-v1"){
      if(!previewTron)throw Error("Unavailable in this preview");
      const invoice=body.invoiceId?data.invoices.find(row=>row.id===body.invoiceId):undefined;
      if(body.invoiceId && (!invoice || invoice.currency!=="TOMAN" || !canPayInvoice(invoice.status) || renewalQuoteExpired(invoice)))throw Error("Invoice unavailable");
      const value=invoice?invoiceTotals(invoice).total:Number(body.amountToman),requestKey=String(body.requestKey);
      if(!Number.isSafeInteger(value)||value<=0||value>100000000000)throw Error("Invalid sample amount");
      const prior=Object.values(testIntents).find(row=>row.requestKey===requestKey || (invoice && row.crypto?.invoiceId===invoice.id && Date.parse(row.expiresAt!)>Date.now()));
      if(prior)return {id:prior.id};
      const id=crypto.randomUUID(),expiresAt=new Date(Date.now()+20*60000).toISOString();
      testIntents[id]={id,method:"crypto",status:"awaiting_payment",createdAt:at,amountToman:value,requestKey,expiresAt,
        crypto:{invoiceId:invoice?.id,address:"DEMO-TRON-"+id,units:String(value*20),receivedUnits:"0",rateToman:50000}};
      stored.requests.unshift({id,kind:"tron-payment",status:"awaiting_payment",createdAt:at,requestKey,amountToman:value});
      save("novinvds.review.tron.v1",testIntents);persist();
      return {id};
    }
    if (name === "wallet-funding-open-v1") {
      const destination=destinations.find(row=>row.id===body.destinationId);
      const amount=Number(body.amountToman);
      if (!destination || !Number.isSafeInteger(amount) || amount<destination.min_toman || amount>destination.max_toman)
        throw Error("مبلغ یا مقصد را بررسی کنید / Check amount and destination");
      const prior=funding.drafts.find(row=>row.requestKey===body.requestKey);
      if (prior) {
        if (prior.destinationId!==destination.id || prior.amountToman!==amount) throw Error("Request changed");
        return prior;
      }
      const id=crypto.randomUUID();
      const draft:FundingDraft={id,destinationId:destination.id,method:destination.method,requestKey:String(body.requestKey),status:"awaiting_payment",
        amountToman:amount,paymentCode:"SAMPLE-"+id.slice(0,8).toUpperCase(),expiresAt:new Date(Date.now()+86400000).toISOString(),
        destination:{name:destination.bank_name,beneficiary:destination.beneficiary,
          ...(destination.method==="card2card"?{card:"0000000000000000"}:{iban:previewBankIban,account:"00000000"})}};
      funding.drafts.push(draft);
      stored.requests.unshift({id,kind:"bank-deposit",status:"awaiting_payment",createdAt:at,requestKey:draft.requestKey,
        amountToman:amount,fundingVersion:1,fundingCode:draft.paymentCode,iban:previewBankIban});
      persist();persistFunding();
      return draft;
    }
    if (name==="wallet-funding-detail-v1") {
      const sample=testIntents[String(body.requestId)];
      if(sample)return {...sample,status:Date.parse(sample.expiresAt!)<=Date.now()?"expired":sample.status};
      const row=stored.requests.find(item=>item.id===body.requestId && item.kind==="bank-deposit");
      const draft=funding.drafts.find(item=>item.id===body.requestId);
      if (!row || !draft) throw Error("Funding request unavailable");
      const status=row.status==="awaiting_payment" && Date.parse(draft.expiresAt)<=Date.now() ? "expired" : row.status;
      return {id:row.id,method:draft.method,amountToman:draft.amountToman,paymentCode:draft.paymentCode,
        status,createdAt:row.createdAt,updatedAt:row.updatedAt ?? row.createdAt,reference:row.reference,receiptSubmittedAt:row.receiptSubmittedAt,
        rejectionReason:row.rejectionReason,expiresAt:draft.expiresAt,destinationName:draft.destination.name,
        beneficiary:draft.destination.beneficiary,destination:status==="awaiting_payment"?draft.destination:undefined};
    }
    if (["wallet-funding-resume-v1","wallet-funding-cancel-v1","wallet-funding-receipt-v1"].includes(name)) {
      const draft=funding.drafts.find(row=>row.id===body.requestId);
      const row=stored.requests.find(row=>row.id===body.requestId);
      if (name==="wallet-funding-cancel-v1" && (row?.receipt || row?.reference || row?.status!=="awaiting_payment"))
        throw Error("نیازمند بررسی مالی / Financial review required");
      if (draft && row && name==="wallet-funding-receipt-v1") {
        const prior=stored.requests.find(item=>item.receipt && item.reference===body.reference &&
          funding.drafts.some(d=>d.id===item.id && d.method===draft.method && d.destinationId===draft.destinationId));
        if (prior) {
          if (prior.amountToman!==body.amountToman || draft.amountToman!==body.amountToman || prior.receipt?.lastFour!==body.lastFour)
            throw Error("اطلاعات رسید مغایرت دارد / Conflicting receipt details");
          return {id:prior.id,status:prior.status,replayed:true,preview:true};
        }
      }
      if (!draft || !row || draft.status!=="awaiting_payment" || Date.parse(draft.expiresAt)<=Date.now())
        throw Error("درخواست قابل ادامه نیست / Funding request is unavailable");
      if (name==="wallet-funding-resume-v1") return draft;
      if (name==="wallet-funding-receipt-v1") {
        const reference=String(body.reference ?? "");
        const paidAt=Date.parse(String(body.paidAt));
        if (!/^[A-Z0-9-]{4,64}$/.test(reference) || !/^[0-9]{4}$/.test(String(body.lastFour)) ||
            Number(body.amountToman)!==draft.amountToman || !Number.isFinite(paidAt) ||
            paidAt<Date.parse(row.createdAt)-300000 || paidAt>Date.now()+300000)
          throw Error("اطلاعات رسید را بررسی کنید / Check receipt details");
        if (stored.requests.some(item=>item.id!==row.id && item.reference===reference && funding.drafts.some(d=>d.id===item.id && d.destinationId===draft.destinationId)))
          throw Error("شماره پیگیری تکراری است / Duplicate reference");
        row.reference=reference;row.receiptSubmittedAt=at;
        row.receipt={paymentAt:new Date(paidAt).toISOString(),lastFour:String(body.lastFour),notes:String(body.notes??"").slice(0,1000)};
      }
      draft.status=name==="wallet-funding-cancel-v1"?"cancelled":"pending";
      row.status=draft.status;
      row.updatedAt=at;
      persist();persistFunding();
      return {id:row.id,status:row.status,preview:true};
    }
    if (name==="affiliate-campaigns-v1") return {approved:true,campaigns:funding.campaigns};
    if (name==="affiliate-campaign-save-v1") {
      const label=String(body.label??"").trim();
      if (!label || label.length>80 || (body.expiresAt && !Number.isFinite(Date.parse(String(body.expiresAt)))))
        throw Error("تنظیمات کمپین را بررسی کنید / Check campaign settings");
      let row=funding.campaigns.find(item=>item.id===body.id);
      if (body.id && !row) throw Error("Campaign unavailable");
      if (!row) {
        row={createdAt:at,id:crypto.randomUUID(),code:"SAMPLE-"+crypto.randomUUID().slice(0,8).toUpperCase(),label,enabled:true,
          signups:0,conversions:0,commissionToman:0};
        funding.campaigns.push(row);
      }
      Object.assign(row,{label,enabled:body.enabled===true,expiresAt:body.expiresAt ? String(body.expiresAt) : undefined});
      persistFunding();
      return {id:row.id};
    }
    if (name === "ssh-key-list-v1") return { keys: stored.keys };
    if (name === "ssh-key-save-v1") {
      const label = String(body.label ?? "").trim();
      if (!label || label.length > 60) throw Error("نام کلید معتبر لازم است / A valid key name is required");
      const key = await parsePanelPublicKey(body.publicKey);
      if (stored.keys.some((row) => row.fingerprint === key.fingerprint))
        throw Error("این کلید قبلاً ثبت شده است / This key is already saved");
      stored.keys = [...stored.keys, {...key,label,description:String(body.description ?? "").trim().slice(0,240),id:crypto.randomUUID()}];
      persist();
      return {ok:true};
    }
    if (name === "ssh-key-delete-v1") {
      if (!stored.keys.some((key) => key.id === body.keyId)) throw Error("کلید پیدا نشد / Key not found");
      stored.keys = stored.keys.filter((key) => key.id !== body.keyId);
      persist();
      return {ok:true};
    }
    if (name === "bank-methods-v1") return {verified: !!stored.accounts.length,
      methods:["transfer","card2card"].map((method) => ({method,destination_label:"NOVIN VDS · TEST",
        destination_reference:"TEST-BENEFICIARY"}))};
    if (name === "bank-save") {
      const iban = String(body.iban ?? "").toUpperCase();
      if (!/^IR[0-9]{24}$/.test(iban) || !String(body.owner ?? "").trim())
        throw Error("نام مالک و شماره شبای آزمایشی را بررسی کنید / Check the sample owner and IBAN");
      if (stored.accounts.includes(iban) || stored.requests.some((row) =>
        row.iban === iban && row.kind === "bank-verification" && row.status === "pending"))
        throw Error("این حساب از قبل ثبت شده است / This account is already registered");
      const row: DemoBankRequest = {id: crypto.randomUUID(), kind:"bank-verification", status:"pending",
        requestKey:crypto.randomUUID(), createdAt:at, iban};
      stored.requests.unshift(row);
      persist();
      return {id:row.id,status:row.status};
    }
    if (name === "deposit" || name === "withdraw") {
      const bankDeposit = name === "deposit";
      if (bankDeposit && !["card2card","transfer"].includes(String(body.method))) return undefined;
      const amount = bankDeposit ? (body.currency === "IRR" ? Number(body.amount)/10 : Number(body.amount))
        : Number(body.amountToman);
      if (!Number.isSafeInteger(amount) || amount < 1 || (bankDeposit && !["TOMAN","IRR"].includes(String(body.currency))))
        throw Error("مبلغ معتبر وارد کنید / Enter a valid amount");
      const key = String(body.requestKey ?? "");
      if (!key) throw Error("شناسه درخواست لازم است / Request key required");
      const prior = stored.requests.find((row) => row.requestKey === key);
      if (prior) return {id:prior.id,status:prior.status};
      const reference = String(body.reference ?? "").trim().toUpperCase();
      const receiptTicketNumber = Number(body.receiptTicketNumber);
      const iban = body.source === "other" ? String(body.iban ?? "") : stored.accounts[0];
      const walletKind = body.walletKind === "commission" ? "commission" : "credit";
      if (!stored.accounts.includes(iban)) throw Error("شبای تأییدشده لازم است / A verified IBAN is required");
      if (bankDeposit) {
        if (!/^[A-Z0-9-]{4,64}$/.test(reference)) throw Error("شماره پیگیری معتبر لازم است / Enter a valid reference");
        const receipt = data.tickets.find((ticket) => ticket.number === receiptTicketNumber &&
          ticket.department === "billing" && ticket.messages.some((message) => message.attachments?.length));
        if (!receipt && receiptTicketNumber !== previewBankReceiptNumber)
          throw Error("تیکت مالی دارای رسید لازم است / A billing ticket with a receipt is required");
        if (stored.requests.some((row) => row.reference === reference && row.status !== "rejected"))
          throw Error("شماره پیگیری قبلاً ثبت شده است / Reference already registered");
      } else {
        const available = walletKind === "credit" ? balance()
          : 500_000 - stored.commissionCharges - stored.requests.reduce((sum,row) => sum +
            (row.kind === "withdraw" && row.walletKind === "commission" &&
              ["pending","approved"].includes(row.status) ? row.amountToman ?? 0 : 0), 0);
        if (amount > available) throw Error("موجودی کافی نیست / Insufficient balance");
      }
      const row: DemoBankRequest = {id:crypto.randomUUID(), kind:bankDeposit ? "bank-deposit" : "withdraw",
        status:"pending",createdAt:at,requestKey:key,amountToman:amount,iban,
        ...(bankDeposit ? {reference,receiptTicketNumber} : {walletKind})};
      stored.requests.unshift(row);
      persist();
      return {id:row.id,status:row.status,preview:true};
    }

    if (name === "finance-bank-requests-v1") return {requests:stored.requests.filter((row) =>
      row.status === "pending" || (row.status === "approved" && row.kind !== "bank-verification")).map((row) => ({
      id:row.id,kind:row.kind,status:row.status,created_at:row.createdAt, data:{
        iban:row.iban,reference:row.reference,amountToman:row.amountToman,receiptTicketNumber:row.receiptTicketNumber,
        receiptTicketId:row.receiptTicketId,receipt:row.receipt,
        destination:row.kind==="bank-deposit" ? "TEST-BENEFICIARY" : undefined,
      },
    }))};
    if (name === "finance-review-bank-v1" || name === "finance-reconcile-bank-v1" ||
      name === "finance-bank-advice-v1") {
      const evidence = (body.evidence ?? {}) as Record<string,unknown>;
      const row = stored.requests.find((item) => item.id === (body.requestId ?? evidence.requestId));
      if (!row) throw Error("درخواست پیدا نشد / Request not found");
      if (name === "finance-bank-advice-v1") return {advisoryOnly:true,advice:await deterministicFinanceAdvisor({
        version:1, requestId:row.id, kind:row.kind as "withdraw", amountToman:row.amountToman ?? null,
        requestsInPastDay:stored.requests.length,checks:{ownershipMatch:row.iban ? stored.accounts.includes(row.iban) || row.kind==="bank-verification" : false,
          referenceDuplicate:false,amountMatch:row.amountToman === body.amountToman || row.kind==="bank-verification",
          destinationMatch:row.kind!=="bank-deposit" || body.destination==="TEST-BENEFICIARY",
          evidencePresent:String(body.evidenceReference ?? "").length >= 8},
      })};
      if (name === "finance-review-bank-v1") {
        if (row.status !== "pending" || !["approved","rejected"].includes(String(body.decision)) ||
          String(body.evidenceReference ?? "").trim().length < 8)
          throw Error("وضعیت یا مدرک بررسی معتبر نیست / Review state or evidence is invalid");
        row.status = String(body.decision);
        if (row.status==="rejected" && row.kind==="bank-deposit" && typeof body.rejectionReason==="string")
          row.rejectionReason=body.rejectionReason;
        if (row.kind === "bank-verification" && row.status === "approved" && row.iban)
          stored.accounts.push(row.iban);
      } else {
        const event = String(evidence.externalId ?? "");
        if (row.status === "settled" && stored.banksSettled[event] === row.id) return {ok:true};
        if (row.status !== "approved" || row.kind === "bank-verification" || event.length < 4 ||
          stored.banksSettled[event] || evidence.amountToman !== row.amountToman ||
          evidence.iban !== row.iban || (row.kind === "bank-deposit" &&
            (evidence.reference !== row.reference || evidence.destination !== "TEST-BENEFICIARY")))
          throw Error("مدرک تسویه با درخواست منطبق نیست / Settlement evidence does not match");
        stored.banksSettled[event] = row.id;
        row.status = "settled";
        if (row.walletKind === "commission") stored.commissionCharges += row.amountToman ?? 0;
        else stored.balances.unshift({id:"demo-operation:"+row.id,status:"confirmed",at,
          category:row.kind==="withdraw" ? "withdrawal" : "deposit",
          amountToman:(row.amountToman ?? 0) * (row.kind==="withdraw" ? -1 : 1),
          description:row.kind==="withdraw" ? "برداشت آزمایشی / Sample withdrawal" : "واریز آزمایشی / Sample deposit"});
      }
      row.updatedAt=at;
      persist();
      return {ok:true};
    }
    if (name === "ip-review-v1") {
      if (body.mode==="buy" || body.mode==="add") throw Error("Provider inventory is unavailable in this preview");
      const src = owner(body.serviceId,data), target = body.mode === "reassign" ? owner(body.targetServiceId,data) : undefined;
      const request = ipReviewRequest(src,body.mode,target);
      const index = data.services.findIndex((service) => service.id===src.providerServerId);
      const ownResources = data.services.filter((service) => service.kind !== "hosting").flatMap((item) => {
        const key = "test-ip-"+item.id;
        if ((stored.ipOwners[key] ?? item.id) !== src.providerServerId) return [];
        const replacement = stored.replacements[item.id];
        return [{id:key,address:replacement == null ? "192.0.2."+String(40+data.services.indexOf(item))
          : "198.51.100."+replacement}];
      });
      const replacement = 70+index*20 + ((stored.replacements[src.providerServerId] ?? 69+index*20)-(69+index*20))%20;
      const resources = body.mode === "replace" ? [{id:"test-replacement-"+src.providerServerId,
        address:"198.51.100."+replacement}] : ownResources;
      const result = readIpReview({...request,providerId:src.providerId,sourceServerId:src.providerServerId,
        sourceDatacenterId:src.datacenterId,targetServerId:target?.providerServerId,targetDatacenterId:target?.datacenterId,
        sourceNetworkScopeId:src.networkScopeId,targetNetworkScopeId:target?.networkScopeId,
        routingCompatible:true,serviceCompatible:true,movable:true,eligible:true,resources,
        downtimeSeconds:30,costToman:0,rollback:"within-window",expiresAt:new Date(Date.now()+300_000).toISOString()},request);
      const quoteId = crypto.randomUUID();
      const resourceId = resources[0].id;
      ipQuotes.set(quoteId,{serviceId:src.providerServerId,target:target?.providerServerId,resourceId,
        replacement:target ? undefined : replacement,expiresAt:result.expiresAt});
      return {...result,resources:[resources[0]],quoteId};
    }
    if (name === "ip-confirm-v1") {
      const quote = ipQuotes.get(String(body.quoteId));
      if (!quote || quote.serviceId !== body.serviceId || quote.resourceId !== body.resourceId)
        throw Error("استعلام معتبر نیست / Quote unavailable");
      if (quote.result) return {status:"completed",message:quote.result};
      if (Date.parse(quote.expiresAt) <= Date.now()) throw Error("استعلام منقضی شده است / Quote expired");
      if (quote.target) stored.ipOwners[quote.resourceId] = quote.target;
      else if (quote.replacement !== undefined) {
        stored.replacements[quote.serviceId] = quote.replacement;
        stored.ipOwners["test-ip-"+quote.serviceId] = quote.serviceId;
      }
      quote.result = quote.target ? "reassigned" : "replaced";
      persist();
      return {status:"completed",message:quote.result};
    }
    if (name.startsWith("recovery-")) {
      const serviceId = String(body.serviceId);
      const products = getRecovery(serviceId,owner(serviceId,data));
      if (name === "recovery-review-v1") return {...structuredClone(products),scheduleDays:stored.schedules[serviceId] ?? null,
        lastRestore:stored.lastRestore[serviceId] ?? null};
      const kind = body.kind;
      if (kind !== "snapshot" && kind !== "backup") throw Error("محصول معتبر نیست / Invalid recovery product");
      const row = products[kind];
      if (!row) throw Error("محصول در دسترس نیست / Product unavailable");
      const active = row.points.filter((point) => point.status !== "deleted");
      if (name === "recovery-quote-v1") {
        const operation = String(body.operation), days = Number(body.days), pointId = String(body.pointId ?? "");
        const point = active.find((entry) => entry.id === pointId);
        let priceToman = 0;
        if (operation === "create" || operation === "schedule") {
          if (!Number.isInteger(days) || days < row.minRetentionDays || days > row.maxRetentionDays ||
            active.length >= row.maxPoints || (operation === "schedule" && kind !== "backup"))
            throw Error("مدت نگهداشت یا ظرفیت معتبر نیست / Retention or capacity is invalid");
          priceToman = operation === "create" ? row.initialPriceToman + days * row.retentionPriceTomanPerDay : 0;
        } else if (operation === "delete" || operation === "restore") {
          if (point?.status !== "ready" || (operation === "delete" && active.length <= row.minPoints))
            throw Error("نقطه بازیابی قابل تغییر نیست / Recovery point is unavailable");
        } else if (operation !== "disable-schedule" || kind !== "backup") throw Error("Invalid recovery operation");
        const quoteId = crypto.randomUUID(), expiresAt = new Date(Date.now()+300_000).toISOString();
        recoveryQuotes.set(quoteId,{serviceId,kind,operation,pointId,days,priceToman,expiresAt});
        return {quoteId,priceToman,expiresAt};
      }
      if (name === "recovery-confirm-v1") {
        const quote = recoveryQuotes.get(String(body.quoteId));
        if (!quote || quote.serviceId !== serviceId || quote.kind !== kind)
          throw Error("استعلام معتبر نیست / Quote unavailable");
        if (quote.completed) return {status:"completed"};
        if (Date.parse(quote.expiresAt) <= Date.now() || quote.priceToman > balance())
          throw Error("استعلام منقضی شده یا موجودی کافی نیست / Quote expired or insufficient balance");
        if (quote.operation === "create") {
          if (active.length >= row.maxPoints) throw Error("ظرفیت تکمیل است / Capacity reached");
          row.points.unshift({id:"test-"+crypto.randomUUID().slice(0,8),createdAt:at,status:"ready",storageBytes:10_737_418_240,
            expiresAt:new Date(Date.now()+quote.days! * 86_400_000).toISOString()});
          stored.balances.unshift({id:"demo-operation:"+String(body.quoteId),status:"confirmed",at,category:"recovery",
            amountToman:-quote.priceToman,description:"بازیابی آزمایشی / Sample recovery"});
        } else if (quote.operation === "schedule") stored.schedules[serviceId]=quote.days!;
        else if (quote.operation === "disable-schedule") delete stored.schedules[serviceId];
        else {
          const point = active.find((entry) => entry.id === quote.pointId && entry.status === "ready");
          if (!point || (quote.operation === "delete" && active.length <= row.minPoints))
            throw Error("نقطه بازیابی قابل تغییر نیست / Recovery point is unavailable");
          if (quote.operation === "delete") point.status = "deleted";
          else stored.lastRestore[serviceId] = at;
        }
        quote.completed=true;
        persist();
        return {status:"completed",operation:quote.operation};
      }
    }
    return undefined;
  }
  function linkReceipt(requestId:unknown,ticketId:string,number:number) {
    const row=stored.requests.find(item=>item.id===requestId && item.kind==="bank-deposit");
    if (!row) return;
    row.receiptTicketId=ticketId;row.receiptTicketNumber=number;
    save(keyStorage,stored);
  }
  return {action,snapshot,linkReceipt};
}
