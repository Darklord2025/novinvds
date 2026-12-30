import {searchEdit} from "@/lib/panel-display-text";
import { useEffect, useRef, useState } from "react";
import { usePanelData } from "@/contexts/PanelDataContext";
import type { TicketReference } from "@/lib/panel-model";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { usePanelCopy } from "./PanelPrimitives";

export default function TicketReferencePicker({ value, onChange }: {
  value: TicketReference | null;
  onChange: (value: TicketReference | null) => void;
}) {
  const { action } = usePanelData();
  const actionRef = useRef(action);
  actionRef.current = action;
  const { s, n } = usePanelCopy();
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  const [status, setStatus] = useState<"loading" | "ready" | "error">("loading");
  const [results, setResults] = useState<TicketReference[]>([]);
  useEffect(() => {
    if (!open || value) return;
    let current = true;
    setStatus("loading");
    setResults([]);
    const timer = window.setTimeout(async () => {
      try {
        const result = await actionRef.current("ticket-reference-search", {query});
        if (current) { setResults(result.tickets); setStatus("ready"); }
      } catch { if (current) setStatus("error"); }
    }, 220);
    return () => { current = false; window.clearTimeout(timer); };
  }, [query, open, value]);
  return (
    <div className="space-y-2">
      <Label htmlFor="ticket-reference">{s("تیکت مرجع (اختیاری)", "Reference ticket (optional)")}</Label>
      {value ? (
        <div className="rounded-xl border p-3 flex flex-wrap gap-2 justify-between items-center text-sm">
          <span className="break-words min-w-0"><bdi dir="ltr" className="me-2">{n(value.number)}</bdi>{value.subject}</span>
          <Button type="button" variant="ghost" onClick={() => { onChange(null); setQuery(""); setOpen(true); }}>
            {s("حذف ارجاع", "Clear reference")}
          </Button>
        </div>
      ) : (
        <>
          <Input id="ticket-reference" value={n(query)} maxLength={100}
            onFocus={() => setOpen(true)} onChange={(e) => setQuery(searchEdit(e.currentTarget,n))}
            placeholder={s("جست‌وجوی شماره یا عنوان تیکت‌های شما", "Search your ticket number or subject")} />
          {open && (
            <div className="rounded-xl border p-2 text-sm max-h-52 overflow-auto">
              {status === "loading" ? <p role="status" className="p-2">{s("در حال جست‌وجو…", "Searching…")}</p>
                : status === "error" ? <p role="alert" className="p-2">{s("جست‌وجوی تیکت در دسترس نیست.", "Ticket search is unavailable.")}</p>
                : results.length ? <ul>{results.map((row) => <li key={row.id}>
                  <button type="button" className="w-full text-start p-2 rounded-md hover:bg-muted break-words"
                    onClick={() => { onChange(row); setOpen(false); }}>
                    <bdi dir="ltr" className="me-2">{n(row.number)}</bdi>{row.subject}
                  </button>
                </li>)}</ul> : <p role="status" className="p-2">{s("تیکتی پیدا نشد.", "No tickets found.")}</p>}
            </div>
          )}
        </>
      )}
    </div>
  );
}
