import { useDisplayCurrency } from "./DisplayCurrencyContext";
import { watchInbox } from "@/lib/watch-inbox";
import {eventFeedback,shouldNotify} from "@/lib/panel-feedback";
import {notice} from "@/components/ui/panel-notice";
import {ticketFileProblem,validatedTicketMime,type TicketFile} from "../../supabase/functions/_shared/ticket-files";
import type { PersonalCalendarEvent } from "@/lib/panel-calendar";
import { previewCommissionReceipt } from "@/lib/preview-commission";
import {validateSupportContext, commissionTransferTopic, type TicketContext} from "../../supabase/functions/_shared/support-routing";
import {normalizeDigits} from "@/lib/localized-number";
import {useLanguage} from "./LanguageContext";
import {localizedPreviewSnapshot} from "@/lib/preview-locale";
import React, {
  createContext,
  useContext,
  useEffect,
  useState,
  useCallback,
  useRef,
} from "react";
import {
  accountWallet,
  emptySnapshot,
  type PanelSnapshot,
  type PanelTicket,
  type AccountProfile,
  type PanelPreferences,
} from "@/lib/panel-model";
import { previewSnapshot } from "@/lib/panel-demo";
import { applyPreviewRenewal, previewRenewalKey, previewRenewalRecords, recordPreviewRenewal } from "@/lib/preview-renewal";
interface PanelData {
  data: PanelSnapshot;
  preview: boolean;
  error: string;
  ready: boolean;
  refresh: () => Promise<void>;
  action: (name: string, payload: Record<string, unknown>, files?: File[]) => Promise<any>;
  createTicket: (
    subject: string,
    department: string,
    body: string,
    context?: TicketContext,
    referenceTicketId?: string,
    files?: File[],
    invoiceId?: string,
    transfer?: { commissionTransferId: string; confirmDuplicate?: string },
  ) => Promise<PanelTicket>;
  closeTicket: (id: string) => Promise<void>;
  reply: (id: string, body: string, files?: File[]) => Promise<void>;
  downloadTicketFile: (ticketId: string, file: TicketFile) => Promise<void>;
  saveProfile: (profile: AccountProfile) => Promise<void>;
  savePreferences: (preferences: PanelPreferences) => Promise<void>;
}
const Context = createContext<PanelData | null>(null);
const api = async (name: string, payload: Record<string, unknown>, files?: File[]) => {
  const { supabase } = await import("@/integrations/supabase/client");
  let body: Record<string,unknown> | FormData = { action: name, ...payload };
  if (files?.length) {
    const multipart = new FormData();
    multipart.append("payload",JSON.stringify(body));
    for (const file of files) multipart.append("files",file);
    body = multipart;
  }
  const { data, error } = await supabase.functions.invoke("panel-action", {body});
  if (error && (files?.length || /^(affiliate-campaign-|commission-|finance-|ssh-key-|ip-|recovery-|bank-|wallet-funding-)/.test(name) || ["withdraw","deposit"].includes(name) || (name === "ticket-create" && payload.commissionTransferId)) && error.context instanceof Response) {
    const response = await error.context.json().catch(() => null);
    if (typeof response?.error === "string" && response.error.includes(" / ")) throw Error(response.error);
  }
  if (error)
    throw Error(
      "ارتباط با سرویس حساب برقرار نشد / Account service unavailable",
    );
  if (data?.error) throw Error(data.error);
  return data;
};
export function PanelDataProvider({
  children,
  preview = false,
}: {
  children: React.ReactNode;
  preview?: boolean;
}) {
  const {language,t}=useLanguage();
  const records = useRef<ReturnType<typeof previewRenewalRecords>>([]);
  const operations = useRef<ReturnType<typeof import("@/lib/preview-operations").createPreviewOperations>>();
  const previewOperations = useCallback(async () => {
    const {createPreviewOperations} = await import("@/lib/preview-operations");
    return operations.current ??= createPreviewOperations();
  }, []);
  const previewFiles = useRef(new Map<string,File>());
  const previewEvents = useRef<PersonalCalendarEvent[]>([]);
  const [data, setData] = useState<PanelSnapshot>(() => {
      if (!preview) return emptySnapshot();
      records.current = previewRenewalRecords();
      const seed = previewSnapshot();
      return records.current.slice().reverse().reduce(
        (snapshot, row) => applyPreviewRenewal(snapshot, row, seed.profile), seed);
    }),
    [error, setError] = useState(""),
    [ready, setReady] = useState(preview);
  const {connect}=useDisplayCurrency();
  useEffect(()=>{
    if(ready && !preview && !error) return connect(currency=>api("display-currency-v1",currency?{currency}:{}));
  },[ready,preview,error,connect]);
  const snapshotRevision = useRef(0);
  const refresh = useCallback(async () => {
    if (preview) {
      const demo = await previewOperations();
      setData(demo.snapshot);
      return;
    }
    const revision = ++snapshotRevision.current;
    try {
      const result = await api("snapshot", {});
      if (revision !== snapshotRevision.current) return;
      setData(result);
      setError("");
    } catch (e) {
      if (revision === snapshotRevision.current) setError("panel.unavailable");
    } finally {
      if (revision === snapshotRevision.current) {
        snapshotRevision.current++;
        setReady(true);
      }
    }
  }, [preview, previewOperations]);
  useEffect(() => {
    void refresh();
  }, [refresh]);
  const seenNotices=useRef<Set<string>>();
  useEffect(()=>{
    if(preview || !ready || error)return;
    const rows=data.notifications??[];
    if(!seenNotices.current){seenNotices.current=new Set(rows.map(n=>n.id));return}
    const seen=seenNotices.current;
    for(const n of rows)if(!seen.has(n.id)){
      seen.add(n.id);
      if(!n.read)notice(n.id,n.severity??(n.important?"warning":"info"),language==="fa",language==="fa"?n.title.fa:n.title.en,!!n.important);
    }
  },[data.notifications,ready,error,preview,language]);
  const trackingOperation = data.requests.some(r =>
    ["pending","processing","provider-pending","awaiting_funds"].includes(r.status) &&
    (r.kind.endsWith("-operation") || r.kind === "reactivation-review-v1"));
  useEffect(() => {
    if (preview || !ready) return;
    if (trackingOperation || error) return watchInbox(document, refresh, () => {});
    return watchInbox(document, async () => {
      const revision = snapshotRevision.current;
      const response = await api("notifications-v1", {});
      if (!Array.isArray(response.notifications)) throw Error("Invalid inbox");
      return { revision, rows: response.notifications as NonNullable<PanelSnapshot["notifications"]> };
    }, ({revision, rows}) => {
      if (revision !== snapshotRevision.current) return;
      setData(current => {
        const previous = current.notifications ?? [];
        if (previous.length === rows.length && rows.every((row, i) =>
          row.id === previous[i].id && row.read === previous[i].read &&
          row.important === previous[i].important && row.severity === previous[i].severity &&
          row.title.fa === previous[i].title.fa && row.title.en === previous[i].title.en &&
          row.body.fa === previous[i].body.fa && row.body.en === previous[i].body.en)) return current;
        return {...current, notifications: rows};
      });
    });
  }, [ready, error, trackingOperation, preview, refresh]);
  const action = async (name: string, payload: Record<string, unknown>, files: File[] = []) => {
    if (ticketFileProblem(files)) throw Error("پیوست مجاز نیست / Invalid attachment");
    if (!preview) {
      const inform=shouldNotify(name,payload);
      const eventId=inform ? crypto.randomUUID() : "";
      const fa=language==="fa";
      if(inform)notice(eventId,"processing",fa,fa?"در حال ارسال درخواست":"Submitting request");
      let result;
      try{result=await api(name,payload,files)}
      catch(e){if(inform)notice(eventId,"error",fa,fa?"ثبت درخواست تأیید نشد":"Request could not be confirmed");const parts=e instanceof Error ? e.message.split(" / ") : [];
        const message=parts.length===2 && /[آ-ی]/.test(parts[0]) && !/[آ-ی]/.test(parts[1]) ? parts[fa?0:1] : t("panel.unavailable");
        throw Error(message);
      }
      if(inform){const [kind,label]=eventFeedback(name,result,fa);notice(eventId,kind,fa,label)}
      if(["connection-info-v1","hosting-access-v1","finance-debts-v1"].includes(name))return result;
      if (name === "loyalty-status" && result.club?.level) {
        const {balance,level}=result.club;
        setData(current=>({...current,loyalty:{balance,level}}));
      }
      if (["hourly-statement-v1","cloud-init-draft-v1","server-management-identity-v1","device-details-v1","device-console-v1","device-quote-v1","device-progress-v1"].includes(name)) return result;
      if(name==="server-properties-save-v1" && result.properties){
        const {alias,color,favorite,project,pinned,tags}=result.properties;
        setData(current=>({...current,services:current.services.map(v=>v.id===payload.serviceId?{...v,panelLabel:{alias,color,favorite,project,pinned,tags}}:v)}));
      }
      if (name === "panel-update-read-v1" && result.read) {
        setData(current=>({...current,updates:current.updates?.map(
          item=>item.id===payload.updateId ? {...item,read:true} : item
        )}));
        return result;
      }
      if (!["affiliate-campaigns-v1","wallet-funding-options-v1","wallet-funding-detail-v1","server-properties-v1","server-properties-save-v1","server-installed-apps-v1","bank-methods-v1","ssh-key-list-v1","ssh-key-save-v1","ssh-key-delete-v1","ip-review-v1","recovery-review-v1","calendar-events-v1","calendar-create-v1","calendar-complete-v1","ticket-reference-search","ticket-file-download","ticket-detail","ticket-related-invoice","ticket-related-commission-transfer-v1","commission-wallet-v1","commission-transfer-search-v1","commission-transfer-detail-v1","loyalty-status","loyalty-claim"].includes(name)) await refresh();
      return result;
    }
    if (name === "server-management-identity-v1") return {serverId:null};
    if (name === "device-details-v1" && new URLSearchParams(location.search).get("lab")!=="device") return {device:null};
    const demo = await previewOperations();
    const receiptFiles = name==="wallet-funding-receipt-v1"
      ? await Promise.all(files.map(async file => ({
          file,metadata:{id:crypto.randomUUID(),name:file.name,size:file.size,
            type:validatedTicketMime(file,new Uint8Array(await file.arrayBuffer()))},
        }))) : [];
    const response = await demo.action(name,payload,data);
    if (response !== undefined) {
      for (const {file,metadata} of receiptFiles) previewFiles.current.set(metadata.id,file);
      const ticketId=receiptFiles.length ? crypto.randomUUID() : undefined;
      const createdAt=new Date().toISOString();
      const number=ticketId ? Math.max(1000,...data.tickets.map(ticket=>ticket.number))+1 : undefined;
      if (ticketId && number) demo.linkReceipt(payload.requestId,ticketId,number);
      setData(current=>{
        const next=demo.snapshot(current);
        if (!ticketId || !number) return next;
        const ticket:PanelTicket={id:ticketId,number,
          subject:"مدرک واریز نمونه / Sample deposit receipt",department:"billing",status:"open",createdAt,
          messages:[{at:createdAt,sender:"customer",
            body:"شناسه درخواست / Request ID · "+payload.requestId,
            attachments:receiptFiles.map(row=>row.metadata)}]};
        return {...next,tickets:[ticket,...next.tickets]};
      });
      return response;
    }
    if (name === "calendar-events-v1") {
      return {events:previewEvents.current.filter(event=>Date.parse(event.at)>=Date.parse(String(payload.since)) &&
        Date.parse(event.at)<Date.parse(String(payload.until)))};
    }
    if (name === "calendar-create-v1") {
      const id=crypto.randomUUID();
      previewEvents.current.push({id,title:String(payload.title),at:String(payload.at),
        remindAt:typeof payload.remindAt==="string"?payload.remindAt:null,completedAt:null});
      return {id};
    }
    if (name === "calendar-complete-v1") {
      const event=previewEvents.current.find(row=>row.id===payload.id);
      if (!event) throw Error("Calendar event unavailable");
      event.completedAt=new Date().toISOString();
      return {complete:true};
    }
    if (name === "panel-update-read-v1") {
      setData(current=>({...current,updates:current.updates?.map(
        item=>item.id===payload.updateId ? {...item,read:true} : item
      )}));
      return {read:true};
    }
    if (name === "commission-wallet-v1") return {balances:{
      availableToman:0,creditAvailableToman:accountWallet(data).balance,reservedToman:0,
      confirmedToman:previewCommissionReceipt.grossToman,pendingToman:0,
      transferredToman:previewCommissionReceipt.netToman,reversedToman:0,
    }};
    if (name === "commission-transfer-search-v1") {
      const query = normalizeDigits(String(payload.query || "")).trim().toUpperCase();
      return {transfers:!payload.page && previewCommissionReceipt.trackingNumber.includes(query) ? [previewCommissionReceipt] : [],hasMore:false};
    }
    if (name === "commission-transfer-detail-v1") {
      if (payload.transferId !== previewCommissionReceipt.id) throw Error("Transfer unavailable");
      const tickets = data.tickets.filter(t => t.commissionTransferId === payload.transferId);
      return {receipt:previewCommissionReceipt,tickets,openTicket:tickets.find(t => t.status !== "closed") ?? null};
    }
    if (name === "commission-transfer-create-v1") throw Error("Real transfers are unavailable in preview");
    if (name === "loyalty-status") return {preview:true,club:{balance:0,qualifying:0,qualifyingDays:365,
      level:{id:"base",rank:0,threshold:0,title:{fa:"پایه",en:"Base"}},
      next:{id:"silver",rank:1,threshold:50,title:{fa:"نقره‌ای",en:"Silver"}},rules:[],history:[],rewards:[],claims:[]}};
    if (name === "loyalty-claim") throw Error("Real rewards are unavailable in preview");
    if (name === "official-invoice") {
      const invoice = data.invoices.find(v=>v.id===payload.invoiceId);
      if (!invoice || data.profile.kind!=="company" || invoice.buyer?.kind!=="company")
        return {state:"profile-required",preview:true};
      setData(d=>({...d,invoices:d.invoices.map(v=>v.id===invoice.id ? {...v,officialStatus:"draft"} : v)}));
      return {state:"draft",document:{...invoice,officialDraft:true},preview:true};
    }
    if (name === "domain-auto-renew") {
      if (typeof payload.enabled!=="boolean" || !data.domains.some(v=>v.id===payload.domainId))
        throw Error("Domain unavailable");
      setData(d=>({...d,domains:d.domains.map(v=>v.id===payload.domainId
        ? {...v,autoRenew:payload.enabled as boolean,autoRenewAt:new Date().toISOString()} : v)}));
      return {enabled:payload.enabled,preview:true};
    }
    const id = crypto.randomUUID();
    const attachments: TicketFile[] = [];
    const stagePreviewFiles = async () => {
      const entries = await Promise.all(files.map(async file => ({
        file, metadata:{id:crypto.randomUUID(),name:file.name,size:file.size,
          type:validatedTicketMime(file,new Uint8Array(await file.arrayBuffer()))},
      })));
      for (const {file,metadata} of entries) {
        attachments.push(metadata); previewFiles.current.set(metadata.id,file);
      }
    };
    if (name === "renewal") {
      const row = recordPreviewRenewal(data, payload, records.current);
      if (!records.current.some((item) => item.id === row.id)) {
        records.current = [row, ...records.current].slice(0, 50);
        try { sessionStorage.setItem(previewRenewalKey, JSON.stringify(records.current)); }
        catch { /* Preview still works for the current page. */ }
        const buyer = previewSnapshot().profile;
        setData((snapshot) => applyPreviewRenewal(snapshot, row, buyer));
      }
      return { invoiceId: row.id, preview: true };
    }
    if (name === "discount-preview") {
      if (payload.code !== "DEMO-REWARD") throw Error("Invalid sample code");
      return { percent: 5, capToman: 100000, preview: true };
    }
    if (name === "domain-check")
      return {
        id,
        available: true,
        priceToman: 320000 * Number(payload.years || 1),
        preview: true,
      };
    if (name === "deposit-quote") throw Error("Hosted currency checkout retired");
    if (name === "ticket-reference-search") {
      const query = normalizeDigits(String(payload.query || "")).toLowerCase().trim();
      const tickets = data.tickets.filter((ticket) =>
        !query || String(ticket.number).startsWith(query) || ticket.subject.toLowerCase().includes(query))
        .sort((a,b) => b.number - a.number).slice(0, 12)
        .map(({id,number,subject}) => ({id,number,subject}));
      return {tickets};
    }
    if (name === "ticket-detail" || name === "ticket-related-invoice" || name === "ticket-related-commission-transfer-v1") {
      const ticket = data.tickets.find(t=>t.id===payload.ticketId);
      if (!ticket) throw Error("Ticket unavailable");
      if (name === "ticket-detail") return {ticket};
      if (name === "ticket-related-commission-transfer-v1") {
        if (ticket.department !== "billing" || ticket.commissionTransferId !== previewCommissionReceipt.id)
          throw Error("Transfer unavailable");
        return {receipt:previewCommissionReceipt};
      }
      const invoice = data.invoices.find(i=>i.id===ticket.invoiceId);
      if (!invoice || ticket.department !== "billing") throw Error("Invoice unavailable");
      return {invoice};
    }
    if (name === "ticket-create") {
      const incoming = (payload.context || {}) as TicketContext;
      const resource = [...data.services.map(v=>({id:v.id,kind:v.kind,name:v.name})),...data.domains.map(v=>({id:v.id,kind:"domain",name:v.domain}))].find(v=>v.id===incoming.resourceId);
      if(incoming.resourceId && !resource) throw Error("Service not found on this account");
      const context = validateSupportContext(String(payload.department),{issueId:incoming.issueId,serviceCategory:incoming.serviceCategory,...(resource?{resourceId:resource.id,resourceKind:resource.kind,resourceName:resource.name}:{})});
      const invoice = data.invoices.find((invoice) => invoice.id === payload.invoiceId);
      if (payload.invoiceId && (!invoice || payload.department !== "billing")) throw Error("Invoice unavailable");
      const reference = data.tickets.find((ticket) => ticket.id === payload.referenceTicketId);
      if (payload.referenceTicketId && !reference) throw Error("Reference ticket unavailable");
      const commissionTransferId = context.issueId === commissionTransferTopic ? previewCommissionReceipt.id : undefined;
      if (commissionTransferId || payload.commissionTransferId != null) {
        if (!commissionTransferId || payload.commissionTransferId !== commissionTransferId || payload.department !== "billing" || invoice || resource)
          throw Error("Transfer unavailable");
        const open = data.tickets.find(t => t.commissionTransferId === commissionTransferId && t.status !== "closed");
        if (open && payload.confirmDuplicate !== open.id)
          throw Error("برای این انتقال تیکت باز وجود دارد / An open ticket already exists for this transfer");
      }
      await stagePreviewFiles();
      const t: PanelTicket = {
        id,
        number: Math.max(1000, ...data.tickets.map((t) => t.number)) + 1,
        subject: String(payload.subject),
        department: String(payload.department),
        context,
        invoiceId: invoice?.id,
        commissionTransferId,
        reference: reference && {id:reference.id,number:reference.number,subject:reference.subject},
        status: "open",
        createdAt: new Date().toISOString(),
        messages: [
          {
            body: String(payload.body),
            at: new Date().toISOString(),
            sender: "customer",
            attachments,
          },
        ],
      };
      setData((d) => ({ ...d, tickets: [t, ...d.tickets],
        notifications: commissionTransferId ? [{
          id:crypto.randomUUID(),at:t.createdAt,read:false,important:false,
          title:{fa:"درخواست پیگیری انتقال ثبت شد",en:"Transfer follow-up submitted"},
          body:{fa:"شماره تیکت: "+t.number,en:"Ticket number: "+t.number},
        },...(d.notifications ?? [])] : d.notifications,
      }));
      return t;
    }
    if (name === "ticket-close")
      setData((d) => ({
        ...d,
        tickets: d.tickets.map((t) =>
          t.id === payload.id ? { ...t, status: "closed" } : t,
        ),
      }));
    if (name === "ticket-reply") {
      const ticket = data.tickets.find((t) => t.id === payload.id);
      if (!ticket || ticket.status === "closed") throw Error("Ticket unavailable or closed");
      await stagePreviewFiles();
      setData((d) => ({
        ...d,
        tickets: d.tickets.map((t) =>
          t.id === payload.id
            ? {
                ...t,
                status: "open",
                messages: [
                  ...t.messages,
                  {
                    body: String(payload.body),
                    at: new Date().toISOString(),
                    sender: "customer",
                    attachments,
                  },
                ],
              }
            : t,
        ),
      }));
    }
    if (name === "notifications-read") {
      setData((d) => ({
        ...d,
        notifications: d.notifications?.map((n) =>
          (payload.ids as string[]).includes(n.id) ? { ...n, read: true } : n,
        ),
      }));
      return { preview: true };
    }
    if (name === "ticket-survey") {
      setData((d) => ({
        ...d,
        tickets: d.tickets.map((t) =>
          t.id === payload.id
            ? {
                ...t,
                survey: {
                  rating: Number(payload.rating),
                  comment: String(payload.comment),
                  at: new Date().toISOString(),
                },
              }
            : t,
        ),
      }));
      return { preview: true };
    }
    if (name === "profile")
      setData((d) => ({ ...d, profile: payload.profile as AccountProfile }));
    if (name === "preferences")
      setData((d) => ({
        ...d,
        preferences: payload.preferences as PanelPreferences,
      }));
    if (
      [
        "withdraw",
        "domain-order",
        "domain-request",
        "deposit",
        "account-conversion",
        "representative-change",
        "bank-save",
        "hosting-trial-request",
        "hosting-upgrade",
      ].includes(name)
    )
      setData((d) => ({
        ...d,
        requests: [
          {
            id,
            kind: name,
            status: "preview",
            createdAt: new Date().toISOString(),
          },
          ...d.requests,
        ],
      }));
    return { id, status: "preview", preview: true };
  };
  return (
    <Context.Provider
      value={{
        data:preview?localizedPreviewSnapshot(data,language==="fa"):data,
        preview,
        error: error ? t(error) : "",
        ready,
        refresh,
        action,
        createTicket: (subject, department, body, context, referenceTicketId, files, invoiceId, transfer) =>
          action("ticket-create", { subject, department, body, context, referenceTicketId, invoiceId, ...transfer },files),
        closeTicket: (id) => action("ticket-close", { id }),
        reply: (id, body, files) => action("ticket-reply", { id, body },files),
        downloadTicketFile: async (ticketId,file) => {
          let object: Blob;
          if (preview) {
            if (!data.tickets.find(t=>t.id===ticketId)?.messages.some(m=>m.attachments?.some(a=>a.id===file.id)))
              throw Error("Attachment unavailable");
            const selected = previewFiles.current.get(file.id);
            if (!selected) throw Error("Attachment unavailable");
            object = selected;
          } else {
            const {url} = await action("ticket-file-download",{ticketId,fileId:file.id});
            const signed = new URL(url);
            if (signed.protocol !== "https:" && !(import.meta.env.DEV && ["localhost","127.0.0.1"].includes(signed.hostname)))
              throw Error("Invalid download URL");
            const response = await fetch(signed,{referrerPolicy:"no-referrer"});
            if (!response.ok) throw Error("Attachment unavailable");
            object = await response.blob();
          }
          const url = URL.createObjectURL(object);
          const link = document.createElement("a"); link.href = url; link.download = file.name; link.click();
          window.setTimeout(() => URL.revokeObjectURL(url),30_000);
        },
        saveProfile: (profile) => action("profile", { profile }),
        savePreferences: (preferences) =>
          action("preferences", { preferences }),
      }}
    >
      {children}
    </Context.Provider>
  );
}
export function usePanelData() {
  const context = useContext(Context);
  if (!context) throw Error("PanelDataProvider required");
  return context;
}
export function useOptionalPanelData() { return useContext(Context); }

export function useServiceCatalog() {
  const { data, preview } = usePanelData();
  return {
    userServices: data.services,
    userDomains: data.domains,
    getServiceById: (id: string) => data.services.find((s) => s.id === id),
    getDomainById: (id: string) => data.domains.find((d) => d.id === id),
    preview,
  };
}
