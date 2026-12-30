import {createPortal} from "react-dom";
import { useEffect, useRef, useState } from "react";
import { ArrowRightLeft } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { usePanelData } from "@/contexts/PanelDataContext";
import { normalizeDigits } from "@/lib/localized-number";
import { commissionTransferLimit, type CommissionBalances, type CommissionTransferDetail } from "../../../supabase/functions/_shared/commission-contract";
import { CommissionReceiptDetails, CommissionTicketLink } from "./CommissionTransferDetails";
import CommissionTransferSearch from "./CommissionTransferSearch";
import { usePanelCopy } from "./PanelPrimitives";

export default function CommissionWallet({ actionSlot,walletView=false,onNavigate, onWithdraw, onCreditWallet, revision = 0 }: {
  actionSlot?:HTMLDivElement|null;
  walletView?:boolean;
  onNavigate: (path: string) => void;
  onWithdraw?: (balance: number) => void;
  onCreditWallet?: () => void;
  revision?: number;
}) {
  const { action, preview } = usePanelData();
  const { s, n, fa, rawMoney, money } = usePanelCopy();
  const balanceMoney=walletView?money:rawMoney;
  const [balances,setBalances] = useState<CommissionBalances>();
  const [balanceError,setBalanceError] = useState(false);
  const [transferOpen,setTransferOpen] = useState(false);
  const [entered,setEntered] = useState("");
  const [confirmation,setConfirmation] = useState<{amount:number;credit:number;key:string}>();
  const [busy,setBusy] = useState(false);
  const [transferError,setTransferError] = useState("");
  const [historyRevision,setHistoryRevision] = useState(0);
  const [detailId,setDetailId] = useState("");
  const [detail,setDetail] = useState<CommissionTransferDetail>();
  const [detailError,setDetailError] = useState(false);
  const actionRef = useRef(action);
  actionRef.current = action;
  useEffect(() => {
    let active = true;
    setBalanceError(false);
    void actionRef.current("commission-wallet-v1",{}).then(({balances}) => {
      if (active) setBalances(balances);
    }).catch(() => { if (active) setBalanceError(true); });
    return () => { active = false; };
  },[revision,historyRevision]);
  useEffect(() => {
    if (!detailId) return;
    let active = true;
    setDetail(undefined);
    setDetailError(false);
    void actionRef.current("commission-transfer-detail-v1",{transferId:detailId})
      .then(result => { if (active) setDetail(result); })
      .catch(() => { if (active) setDetailError(true); });
    return () => { active = false; };
  },[detailId]);

  const maximum = Math.min(balances?.availableToman ?? 0,commissionTransferLimit);
  const normalized = normalizeDigits(entered).replace(/[٬,\s]/g,"");
  const amount = /^\d+$/.test(normalized) ? Number(normalized) : 0;
  const transferTitle = s("انتقال پورسانت به اعتبار حساب","Transfer commission to account credit");
  const followUp = (id: string) => onNavigate("/commission-transfer-ticket/"+id);
  const ticketLink = (id: string) => onNavigate("/tickets/"+id);
  async function confirmTransfer() {
    if (busy || preview || !confirmation) return;
    setBusy(true);
    setTransferError("");
    try {
      const {receipt} = await action("commission-transfer-create-v1",{
        amountToman:confirmation.amount,key:confirmation.key,confirmed:true,
      });
      setTransferOpen(false);
      setConfirmation(undefined);
      setEntered("");
      setHistoryRevision(value => value+1);
      setDetailId(receipt.id);
    } catch (error) {
      setTransferError((error as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card data-commission-wallet={walletView||undefined} className="rounded-2xl">
      <CardHeader>
        <CardTitle className="text-base">{s("کیف پول پورسانت","Commission wallet")}</CardTitle>
        {preview && !walletView && <p className="text-sm text-muted-foreground">{s("پیش‌نمایش با رسید نمونه","Preview with a sample receipt")}</p>}
      </CardHeader>
      <CardContent className="space-y-5">
        {balanceError ? (
          <div className="flex items-center gap-3">
            <p role="alert">{s("دریافت موجودی ممکن نشد.","Could not load wallet balances.")}</p>
            <Button variant="outline" onClick={() => setHistoryRevision(value => value+1)}>{s("تلاش دوباره","Try again")}</Button>
          </div>
        ) : balances ? (
          <>
            <dl className="grid grid-cols-2 gap-3 md:grid-cols-4">
              {([
                [s("اعتبار قابل‌استفاده","Available account credit"),balances.creditAvailableToman],
                [s("پورسانت قابل‌انتقال و برداشت","Available commission"),balances.availableToman],
                [s("کل پورسانت کسب‌شده","Total commission earned"),balances.confirmedToman+balances.pendingToman],
                [s("پورسانت تأییدشده","Confirmed commission"),balances.confirmedToman],
                [s("در انتظار تأیید","Pending commission"),balances.pendingToman],
                [s("رزرو برداشت","Reserved for withdrawal"),balances.reservedToman],
                [s("منتقل‌شده به اعتبار","Transferred to credit"),balances.transferredToman],
                [s("پورسانت برگشتی","Reversed commission"),balances.reversedToman],
              ] as const).map(([label,value]) => (
                <div key={label} className="rounded-xl border bg-muted/30 p-3 text-sm">
                  <dt className="text-muted-foreground">{label}</dt>
                  <dd className="mt-1 font-bold">{balanceMoney(value)}</dd>
                </div>
              ))}
            </dl>
            <div className="flex flex-wrap gap-2">
              {actionSlot && createPortal(<>
              <Button onClick={() => setTransferOpen(true)} disabled={preview || maximum < 1}>
                <ArrowRightLeft size={16} />{transferTitle}
              </Button>
              {onWithdraw && <Button variant="outline" disabled={preview || balances.availableToman < 1}
                onClick={() => onWithdraw(balances.availableToman)}>{s("درخواست برداشت پورسانت","Request commission withdrawal")}</Button>}
              </>,actionSlot)}
              {onCreditWallet && <Button variant="outline" onClick={onCreditWallet}>{s("مدیریت کیف پول اعتبار","Manage credit wallet")}</Button>}
            </div>
          </>
        ) : <p className="text-sm text-muted-foreground" role="status">{s("دریافت موجودی…","Loading balances…")}</p>}
        <div className="space-y-3 border-t pt-4">
          <h3 className="text-sm font-semibold">{s("تاریخچه انتقال‌ها","Transfer history")}</h3>
          <CommissionTransferSearch walletView={walletView} onSelect={setDetailId} onFollowUp={followUp} revision={historyRevision} />
        </div>
      </CardContent>
      <Dialog open={transferOpen} onOpenChange={value => { if (!busy) setTransferOpen(value); }}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{transferTitle}</DialogTitle>
            <DialogDescription>
              {s("موجودی قابل‌انتقال","Available commission")} · {balanceMoney(balances?.availableToman ?? 0)}
            </DialogDescription>
          </DialogHeader>
          {confirmation ? (
            <div className="space-y-4">
              <dl className="grid grid-cols-2 gap-3 text-sm">
                <dt>{s("مبلغ انتقال","Transfer amount")}</dt><dd>{balanceMoney(confirmation.amount)}</dd>
                <dt>{s("کارمزد","Fee")}</dt><dd>{balanceMoney(0)}</dd>
                <dt>{s("اعتبار دریافتی","Credit received")}</dt><dd>{balanceMoney(confirmation.amount)}</dd>
                <dt>{s("اعتبار فعلی","Current available credit")}</dt><dd>{balanceMoney(confirmation.credit)}</dd>
                <dt>{s("اعتبار تخمینی پس از انتقال","Estimated available credit after transfer")}</dt>
                <dd>{balanceMoney(confirmation.credit+confirmation.amount)}</dd>
              </dl>
              {transferError && <p role="alert" className="text-sm text-destructive">{transferError}</p>}
              <div className="flex flex-wrap gap-2">
                <Button onClick={confirmTransfer} disabled={busy}>
                  {busy ? s("در حال ثبت انتقال…","Submitting transfer…") : transferError ? s("بررسی یا تلاش دوباره","Check or retry") : s("تأیید و انتقال","Confirm transfer")}
                </Button>
                {!transferError && <Button variant="outline" disabled={busy} onClick={() => setConfirmation(undefined)}>
                  {s("ویرایش مبلغ","Edit amount")}
                </Button>}
              </div>
            </div>
          ) : (
            <form className="space-y-4" onSubmit={event => {
              event.preventDefault();
              if (amount < 1 || amount > maximum || !balances || balanceError) return;
              setConfirmation({amount,credit:balances.creditAvailableToman,key:crypto.randomUUID()});
            }}>
              <Label className="block space-y-2">
                {s("مبلغ انتقال (تومان)","Transfer amount (Toman)")}
                <Input autoComplete="off" value={entered} onChange={event => setEntered(event.target.value)}
                  inputMode="numeric" maxLength={18} required />
              </Label>
              <p className="text-sm text-muted-foreground">{s("حداکثر انتقال","Maximum transfer")} · {balanceMoney(maximum)}</p>
              <div className="flex flex-wrap gap-2">
                <Button type="submit" disabled={amount < 1 || amount > maximum || balanceError}>{s("بررسی انتقال","Review transfer")}</Button>
                <Button type="button" variant="outline" onClick={() => setEntered(n(maximum))}>{s("تمام موجودی قابل‌انتقال","Use maximum amount")}</Button>
              </div>
            </form>
          )}
        </DialogContent>
      </Dialog>
      <Dialog open={!!detailId} onOpenChange={value => { if (!value) setDetailId(""); }}>
        <DialogContent className="max-h-[90dvh] overflow-y-auto">
          <DialogHeader className={walletView&&fa?"pt-6":undefined}>
            <DialogTitle className={walletView&&fa?"text-right":undefined}>{s("رسید انتقال پورسانت","Commission transfer receipt")}</DialogTitle>
            <DialogDescription>{preview ? walletView ? <span className="inline-block rounded bg-amber-500/10 px-2 py-1 text-xs">{s("آزمایشی · فاقد اعتبار مالی","Demo · Not valid for settlement")}</span> : s("رسید نمونه","Sample receipt") : s("انتقال از پورسانت به اعتبار حساب","Transfer from commission to account credit")}</DialogDescription>
          </DialogHeader>
          {detailError ? <p role="alert">{s("رسید در دسترس نیست.","The transfer receipt is unavailable.")}</p>
            : !detail ? <p role="status">{s("دریافت رسید…","Opening receipt…")}</p> : (
              <>
                <CommissionReceiptDetails receipt={detail.receipt} displayMoney={walletView?money:undefined} />
                <div className="space-y-3 border-t pt-4">
                  {detail.tickets.length > 0 && (
                    <div className="flex flex-wrap gap-2">
                      {detail.tickets.map(ticket => <CommissionTicketLink key={ticket.id} {...ticket} onView={ticketLink} />)}
                    </div>
                  )}
                  <Button onClick={() => followUp(detail.receipt.id)}>{s("پیگیری انتقال از طریق تیکت","Follow up on this transfer")}</Button>
                </div>
              </>
            )}
        </DialogContent>
      </Dialog>
    </Card>
  );
}
