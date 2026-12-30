import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { usePanelData } from "@/contexts/PanelDataContext";
import { commissionDate, commissionReceiptFields } from "@/lib/commission-receipt";
import type { CommissionReceipt } from "../../../supabase/functions/_shared/commission-contract";
import { usePanelCopy } from "./PanelPrimitives";

export function CommissionReceiptDetails({ receipt,displayMoney }: { receipt: CommissionReceipt;displayMoney?:(value:number)=>string }) {
  const { fa, s } = usePanelCopy();
  return (
    <div className="space-y-4 text-sm">
      <dl className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        {commissionReceiptFields(receipt,fa,displayMoney).map(([label,value]) => (
          <div key={label}>
            <dt className="text-muted-foreground">{label}</dt>
            <dd className="break-words font-medium"><bdi>{value}</bdi></dd>
          </div>
        ))}
      </dl>
      <div>
        <h3 className="font-semibold">{s("سوابق وضعیت انتقال","Transfer status history")}</h3>
        <ol className="mt-2 space-y-1 text-muted-foreground">
          {receipt.history.map(({at,status}) => (
            <li key={status}>
              {status === "requested" ? s("درخواست انتقال","Transfer requested") : s("انجام شد","Completed")}
              {" · "}{commissionDate(at,fa)}
            </li>
          ))}
        </ol>
      </div>
    </div>
  );
}

export function LinkedCommissionTransfer({ ticketId }: { ticketId: string }) {
  const { action } = usePanelData();
  const { s } = usePanelCopy();
  const [state,setState] = useState<"idle"|"loading"|"failed"|CommissionReceipt>("idle");
  const actionRef = useRef(action);
  actionRef.current = action;
  useEffect(() => {
    let active = true;
    setState("loading");
    void actionRef.current("ticket-related-commission-transfer-v1",{ticketId})
      .then(({receipt}) => { if (active) setState(receipt); })
      .catch(() => { if (active) setState("failed"); });
    return () => { active = false; };
  },[ticketId]);
  return (
    <section className="rounded-xl border bg-card p-4 space-y-3">
      <h2 className="font-semibold">{s("اطلاعات ثبت‌شدهٔ انتقال مرتبط","Verified linked transfer details")}</h2>
      {state === "failed" && <p role="alert">{s("رسید انتقال در دسترس نیست.","The transfer receipt is unavailable.")}</p>}
      {state === "loading" && <p role="status">{s("دریافت رسید…","Opening receipt…")}</p>}
      {typeof state === "object" && <CommissionReceiptDetails receipt={state} />}
    </section>
  );
}

export function CommissionTicketLink({ id, number, onView }: {
  id: string; number: number; onView: (id: string) => void;
}) {
  const { s, n } = usePanelCopy();
  return (
    <Button type="button" size="sm" variant="outline" onClick={() => onView(id)}>
      {s("مشاهده تیکت","View ticket")} {n(number)}
    </Button>
  );
}
