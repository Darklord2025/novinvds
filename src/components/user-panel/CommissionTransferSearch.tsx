import {searchEdit} from "@/lib/panel-display-text";
import {panelDate} from "@/lib/panel-date";
import { useId, useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { usePanelData } from "@/contexts/PanelDataContext";

import type { CommissionReceipt } from "../../../supabase/functions/_shared/commission-contract";
import { usePanelCopy } from "./PanelPrimitives";

type Result = { transfers: CommissionReceipt[]; hasMore: boolean };
export default function CommissionTransferSearch({ walletView=false,onSelect, selectedId, onFollowUp, revision = 0, disabled = false }: {
  walletView?:boolean;
  onSelect: (id: string) => void;
  selectedId?: string;
  onFollowUp?: (id: string) => void;
  revision?: number;
  disabled?: boolean;
}) {
  const { action } = usePanelData();
  const { s, n, fa, money } = usePanelCopy();
  const headers=[s("شماره پیگیری","Tracking number"),s("تاریخ","Date"),s("ساعت","Time"),s("مبلغ","Amount"),s("وضعیت","Status")];
  const listId=useId();
  const [query,setQuery] = useState("");
  const [page,setPage] = useState(0);
  const [result,setResult] = useState<Result>();
  const [failed,setFailed] = useState(false);
  const [retry,setRetry] = useState(0);
  const actionRef = useRef(action);
  actionRef.current = action;
  useEffect(() => {
    let active = true;
    setResult(undefined);
    setFailed(false);
    const timer = window.setTimeout(() => {
      void actionRef.current("commission-transfer-search-v1",{query,page})
        .then(next => { if (active) setResult(next); })
        .catch(() => { if (active) setFailed(true); });
    },query ? 220 : 0);
    return () => { active = false; window.clearTimeout(timer); };
  },[query,page,revision,retry]);

  return (
    <div className="space-y-3">
      <Label className="block space-y-2">
        {s("جست‌وجو با شماره پیگیری انتقال","Search by transfer tracking number")}
        <Input dir="ltr" autoComplete="off" list={listId} value={n(query)} maxLength={35} disabled={disabled}
          onChange={event => { setQuery(searchEdit(event.currentTarget,n)); setPage(0); }} />
      </Label>
      <datalist id={listId}>{query.trim().length>=2&&result?.transfers.map(t=><option key={t.id} value={n(t.trackingNumber)}/>)}</datalist>
      {failed ? (
        <div className="flex flex-wrap items-center gap-2">
          <p role="alert">{s("دریافت انتقال‌ها ممکن نشد.","Could not load transfers.")}</p>
          <Button type="button" variant="outline" onClick={() => setRetry(retry+1)}>
            {s("تلاش دوباره","Try again")}
          </Button>
        </div>
      ) : !result ? <p className="text-sm text-muted-foreground" role="status">{s("دریافت انتقال‌ها…","Loading transfers…")}</p>
        : !result.transfers.length && (
          <p className="text-sm text-muted-foreground" role="status">
            {query.trim() ? s("انتقالی با این شماره پیگیری پیدا نشد.","No transfer matches this tracking number.")
              : page === 0 ? s("هنوز انتقال پورسانتی ثبت نکرده‌اید.","You haven’t made a commission transfer yet.")
              : s("انتقال دیگری در این صفحه وجود ندارد.","There are no more transfers on this page.")}
          </p>
        )}
      {result && result.transfers.length > 0 && (
        <ul className="divide-y rounded-xl border" data-transfer-history="true">
          <li className="nv-transfer-head"><strong>{s("ردیف","No.")}</strong>{headers.map(h=><strong key={h}>{h}</strong>)}<strong>{s("عملیات","Actions")}</strong></li>
          {result.transfers.map((receipt,index) => (
            <li key={receipt.id} className="nv-transfer-item">
              <span data-title={s("ردیف","No.")}>{n(index+1)}</span>
                <bdi data-title={headers[0]} dir="ltr">{n(receipt.trackingNumber)}</bdi>
                <bdi data-title={headers[1]} dir="ltr">{panelDate(receipt.at,fa)}</bdi>
                <bdi data-title={headers[2]} dir="ltr">{new Date(receipt.at).toLocaleTimeString(fa?"fa-IR":"en-GB",{timeZone:"Asia/Tehran",hour:"2-digit",minute:"2-digit",hour12:false})}</bdi>
                <span data-title={headers[3]}><bdi>{money(receipt.netToman)}</bdi></span>
                <span data-title={headers[4]}>{receipt.status==="completed"?s("انجام شده","Completed"):"—"}</span>

              <div className="flex flex-nowrap justify-center gap-1">
                <Button type="button" variant="outline" size="sm" disabled={disabled}
                  aria-pressed={onFollowUp ? undefined : selectedId === receipt.id} onClick={() => onSelect(receipt.id)}>
                  {onFollowUp ? s("مشاهده رسید","View receipt") : selectedId === receipt.id
                    ? s("انتخاب شده","Selected") : s("انتخاب تراکنش","Select transfer")}
                </Button>
                {onFollowUp && <Button type="button" size="sm" onClick={() => onFollowUp(receipt.id)}>
                  {s("پیگیری","Follow up")}
                </Button>}
              </div>
            </li>
          ))}
        </ul>
      )}
      {(page > 0 || result?.hasMore) && (
        <div className="flex gap-2">
          <Button type="button" variant="outline" size="sm" disabled={disabled || page === 0}
            onClick={() => setPage(page-1)}>{s("صفحه قبل","Previous page")}</Button>
          <Button type="button" variant="outline" size="sm" disabled={disabled || !result?.hasMore}
            onClick={() => setPage(page+1)}>{s("صفحه بعد","Next page")}</Button>
        </div>
      )}
    </div>
  );
}
