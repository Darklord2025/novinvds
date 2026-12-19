import { useRef, useState } from "react";
import { Download, Paperclip, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { usePanelData } from "@/contexts/PanelDataContext";
import { ticketFileAccept, ticketFileLimits, ticketFileProblem, type TicketFile } from "../../../supabase/functions/_shared/ticket-files";
import { usePanelCopy } from "./PanelPrimitives";

const sizeLabel = (bytes: number) => bytes >= 1024 * 1024
  ? (bytes / (1024 * 1024)).toFixed(1) + " MB" : Math.max(1, Math.round(bytes / 1024)) + " KB";

export function TicketAttachmentPicker({ files, onChange, busy }: {
  files: File[]; onChange: (files: File[]) => void; busy: boolean;
}) {
  const { s, n } = usePanelCopy();
  const input = useRef<HTMLInputElement>(null);
  const [error,setError] = useState("");
  return <fieldset disabled={busy} className="rounded-xl border p-4 space-y-3">
    <legend className="px-1 text-sm font-semibold">{s("پیوست‌ها (اختیاری)", "Attachments (optional)")}</legend>
    <p className="text-xs text-muted-foreground">
      {s("فرمت مجاز: JPG، PNG، WEBP، PDF، TXT و LOG. ", "Allowed: JPG, PNG, WEBP, PDF, TXT and LOG. ")}
      {s("حداکثر ", "Up to ")}{n(ticketFileLimits.count)}
      {s(" فایل، هر فایل ", " files, ")}{n(ticketFileLimits.each/1048576)}
      {s(" مگابایت و مجموع ", " MB each, ")}{n(ticketFileLimits.total/1048576)}
      {s(" مگابایت.", " MB total.")}
    </p>
    <input ref={input} type="file" multiple accept={ticketFileAccept} className="hidden" aria-label={s("انتخاب فایل پیوست","Choose attachment files")}
      onChange={(e) => {
        const next = [...files,...Array.from(e.target.files || [])];
        e.target.value = "";
        const problem = ticketFileProblem(next);
        if (problem) {
          setError(problem === "type" ? s("نوع یا نام فایل مجاز نیست.","A file type or name is not allowed.")
            : s("تعداد یا حجم فایل‌ها از محدودیت پیوست بیشتر است.","Attachment count or size exceeds the limit."));
          return;
        }
        setError(""); onChange(next);
      }} />
    <Button type="button" variant="outline" disabled={busy} onClick={() => input.current?.click()}>
      <Paperclip size={16} />{files.length ? s("افزودن فایل دیگر","Add more files") : s("انتخاب فایل","Choose files")}
    </Button>
    {!!files.length && <ul className="space-y-2">
      {files.map((file,i) => <li key={i} className="flex items-center justify-between gap-3 rounded-lg bg-muted px-3 py-2 text-sm">
        <div className="min-w-0"><bdi className="break-all">{file.name}</bdi>
          <p className="text-xs text-muted-foreground"><bdi>{n(sizeLabel(file.size))} · {file.type || file.name.split(".").at(-1)?.toUpperCase()}</bdi></p>
          <p role={busy ? "status" : undefined} className="text-xs text-muted-foreground">
            {busy ? s("در حال بررسی و ارسال…","Validating and uploading…") : s("آمادهٔ ارسال","Ready to upload")}
          </p>
        </div>
        <Button variant="ghost" size="icon" type="button" disabled={busy} aria-label={s("حذف پیوست ", "Remove attachment ")+file.name}
          onClick={() => {setError("");onChange(files.filter((_,index) => i !== index));}}><X size={16} /></Button>
      </li>)}
    </ul>}
    {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
  </fieldset>;
}

export function TicketMessageFiles({ files, ticketId }: { files: TicketFile[]; ticketId: string }) {
  const { downloadTicketFile } = usePanelData();
  const { s,n } = usePanelCopy();
  const [busy,setBusy] = useState("");
  const [error,setError] = useState("");
  return <div className="mt-4 space-y-2">
    <h3 className="text-sm font-medium">{s("پیوست‌های پیام","Message attachments")}</h3>
    <ul className="space-y-1">{files.map(file => <li key={file.id}>
      <Button type="button" variant="outline" size="sm" className="max-w-full h-auto whitespace-normal text-start" disabled={!!busy}
        onClick={async () => {
          setBusy(file.id); setError("");
          try { await downloadTicketFile(ticketId,file); }
          catch { setError(s("دریافت فایل انجام نشد. دوباره تلاش کنید.","The file could not be downloaded. Please retry.")); }
          finally { setBusy(""); }
        }}>
        <Download size={15} className="shrink-0" />
        <bdi className="break-all">{file.name}</bdi>
        <small>{n(sizeLabel(file.size))}</small>
        {busy === file.id && <span role="status">{s("در حال دریافت…","Downloading…")}</span>}
      </Button>
    </li>)}</ul>
    {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
  </div>;
}
