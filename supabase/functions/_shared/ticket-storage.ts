import { duplicateTransferTicket } from "./commission-transfers.ts";
import { type admin, check } from "./panel.ts";
import { ticketBucket, ticketFileLimits, ticketFileProblem, validatedTicketMime,
  type StoredTicketFile } from "./ticket-files.ts";

type Db = ReturnType<typeof admin>;
const requestLimit = ticketFileLimits.total + 64 * 1024;

export async function ticketRequest(req: Request): Promise<{payload:any; files:File[]}> {
  const contentType = req.headers.get("content-type") || "";
  if (!/^multipart\/form-data;/i.test(contentType)) return {payload:await req.json(),files:[]};
  if (!req.body || Number(req.headers.get("content-length")) > requestLimit)
    throw Error("حجم پیوست‌ها بیش از حد مجاز است / Attachment request is too large");
  const reader = req.body.getReader();
  const chunks: Uint8Array[] = [];
  let length = 0;
  for (;;) {
    const {done,value} = await reader.read();
    if (done) break;
    length += value.byteLength;
    if (length > requestLimit) {
      await reader.cancel();
      throw Error("حجم پیوست‌ها بیش از حد مجاز است / Attachment request is too large");
    }
    chunks.push(value);
  }
  const body = new Uint8Array(length);
  let offset = 0;
  for (const chunk of chunks) { body.set(chunk,offset); offset+=chunk.byteLength; }
  const form = await new Response(body,{headers:{"Content-Type":contentType}}).formData();
  const raw = form.get("payload"), files = form.getAll("files");
  if (typeof raw !== "string" || raw.length > 30000 || !files.length ||
      !files.every((file): file is File => typeof file !== "string"))
    throw Error("Invalid attachment request");
  const payload = JSON.parse(raw);
  if (payload.action !== "ticket-create" && payload.action !== "ticket-reply")
    throw Error("Attachments require a ticket message");
  return {payload,files};
}

async function scanTicketFile(file: File, type: string) {
  const url = Deno.env.get("PANEL_ATTACHMENT_SCANNER_URL");
  const token = Deno.env.get("PANEL_ATTACHMENT_SCANNER_TOKEN");
  if (!url && !token) return;
  if (!url || !token || new URL(url).protocol !== "https:")
    throw Error("اسکن فایل در دسترس نیست / Attachment scanning unavailable");
  const response = await fetch(url,{method:"POST",headers:{
    "Content-Type":type, Authorization:"Bearer "+token,
  },body:file,redirect:"error",signal:AbortSignal.timeout(10000)});
  if (!response.ok || (await response.json())?.clean !== true)
    throw Error("فایل در بررسی امنیتی تأیید نشد / Attachment failed security screening");
}

export function publicTicketMessages(messages: any[]) {
  return messages.map((message) => ({
    ...message,
    attachments: Array.isArray(message.attachments) ? message.attachments.map(
      ({id,name,size,type}: StoredTicketFile) => ({id,name,size,type}),
    ) : undefined,
  }));
}

export async function removeExpiredTicketFiles(db: Db, userId: string) {
  const {data,error} = await db.rpc("panel_claim_expired_ticket_uploads",{p_user:userId});
  if (error) return;
  for (const batch of data || []) {
    const removed = await db.storage.from(ticketBucket).remove(batch.paths);
    if (!removed.error) await db.from("panel_ticket_upload_batches").delete().eq("id",batch.id).eq("state","cleaning");
  }
}

export async function writeTicketWithFiles(db: Db, userId: string, files: File[],
  data: { ticket?:string; subject?:string; department?:string; context?:unknown; reference?:string;
    invoice?:string; body:string; transfer?:{ id:string; confirmDuplicate:string | null }; fundingReceipt?: Record<string,unknown> }) {
  if (ticketFileProblem(files)) throw Error("نوع، اندازه یا تعداد پیوست مجاز نیست / Invalid attachment type, size or count");
  const {data: allowed} = check(await db.rpc("panel_rate_limit",{p_key:"ticket-upload:"+userId,p_seconds:2}));
  if (!allowed) throw Error("چند لحظه صبر کنید و دوباره بفرستید / Wait a moment before retrying");
  // Check every file before storing any, so a bad selection never publishes a partial message.
  const validated = [];
  for (const file of files) {
    let type;
    try { type = validatedTicketMime(file,new Uint8Array(await file.arrayBuffer())); }
    catch { throw Error("محتوای فایل با نوع مجاز مطابقت ندارد / File content does not match an allowed format"); }
    await scanTicketFile(file,type);
    validated.push({file,type});
  }
  await removeExpiredTicketFiles(db,userId);
  const batch = crypto.randomUUID();
  const entries: StoredTicketFile[] = validated.map(({file,type}) => {
    const id = crypto.randomUUID();
    return {id,path:userId+"/"+batch+"/"+id,name:file.name,size:file.size,type};
  });
  const paths = entries.map(entry=>entry.path);
  const bucket = db.storage.from(ticketBucket);
  check(await db.from("panel_ticket_upload_batches").insert({id:batch,user_id:userId,paths}));
  let commitAttempted = false;
  try {
    for (let i=0;i<entries.length;i++) {
      const stored = await bucket.upload(entries[i].path,validated[i].file,
        {contentType:entries[i].type,upsert:false,cacheControl:"60"});
      if (stored.error) throw Error("بارگذاری کامل نشد؛ دوباره تلاش کنید / Upload failed; please retry");
    }
    commitAttempted = true;
    const result = data.fundingReceipt ? await db.rpc("panel_manual_funding_receipt_v1",{
      ...data.fundingReceipt,p_user:userId,p_batch:batch,p_files:entries,
    }) : data.transfer ? await db.rpc("panel_create_commission_transfer_ticket_v1",{
      p_user:userId,p_transfer:data.transfer.id,p_subject:data.subject,p_body:data.body,
      p_reference:data.reference || null,p_confirm_duplicate:data.transfer.confirmDuplicate,p_batch:batch,p_files:entries,
    }) : await db.rpc("panel_ticket_write_with_files",{
      p_user:userId,p_batch:batch,p_ticket:data.ticket || null,p_subject:data.subject || null,
      p_department:data.department || null,p_context:data.context || {},p_reference:data.reference || null,
      p_body:data.body,p_files:entries,p_invoice:data.invoice || null,
    });
    if (result.error?.code === "PT409" && data.transfer) {
      // A known rejection rolled back the SQL write. The staged files can be removed now.
      commitAttempted = false;
      throw Error(duplicateTransferTicket);
    }
    if (result.error) throw Error("پیام و پیوست ثبت نشد / Message and attachments were not confirmed");
    return result.data as string;
  } catch (error) {
    // Once the final RPC was attempted its response may have been lost. The
    // sweeper will only remove a batch if the transaction did not commit.
    if (!commitAttempted) {
      try {
        if (!(await bucket.remove(paths)).error)
          await db.from("panel_ticket_upload_batches").delete().eq("id",batch).eq("state","pending");
      } catch { /* The pending batch can be retried by the sweeper. */ }
    }
    throw error;
  }
}
