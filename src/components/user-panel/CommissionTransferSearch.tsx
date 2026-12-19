import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { usePanelData } from "@/contexts/PanelDataContext";
import { commissionDate } from "@/lib/commission-receipt";
import type { CommissionReceipt } from "../../../supabase/functions/_shared/commission-contract";
import { usePanelCopy } from "./PanelPrimitives";

type Result = { transfers: CommissionReceipt[]; hasMore: boolean };
export default function CommissionTransferSearch({ onSelect, selectedId, onFollowUp, revision = 0, disabled = false }: {
  onSelect: (id: string) => void;
  selectedId?: string;
  onFollowUp?: (id: string) => void;
  revision?: number;
  disabled?: boolean;
}) {
  const { action } = usePanelData();
  const { s, n, fa, rawMoney } = usePanelCopy();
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
        <Input dir="ltr" autoComplete="off" value={query} maxLength={35} disabled={disabled}
          onChange={event => { setQuery(event.target.value); setPage(0); }} />
      </Label>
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
        <ul className="divide-y rounded-xl border">
          {result.transfers.map(receipt => (
            <li key={receipt.id} className="flex flex-wrap items-center justify-between gap-3 p-3 text-sm">
              <div className="min-w-0">
                <bdi dir="ltr" className="break-all font-medium">{n(receipt.trackingNumber)}</bdi>
                <p className="text-muted-foreground">{commissionDate(receipt.at,fa)} · {rawMoney(receipt.netToman)}</p>
              </div>
              <div className="flex flex-wrap gap-2">
                <Button type="button" variant="outline" size="sm" disabled={disabled}
                  aria-pressed={onFollowUp ? undefined : selectedId === receipt.id} onClick={() => onSelect(receipt.id)}>
                  {onFollowUp ? s("مشاهده رسید","View receipt") : selectedId === receipt.id
                    ? s("انتخاب شده","Selected") : s("انتخاب تراکنش","Select transfer")}
                </Button>
                {onFollowUp && <Button type="button" size="sm" onClick={() => onFollowUp(receipt.id)}>
                  {s("پیگیری انتقال از طریق تیکت","Follow up on this transfer")}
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
