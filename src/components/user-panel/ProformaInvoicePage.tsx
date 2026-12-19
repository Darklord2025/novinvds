import { foreignCart, lineCountry } from "@/hooks/useServicePrice";
import { invoiceTotals } from "@/lib/billing";
import DollarEstimate from "./DollarEstimate";
import { draftLabels } from "@/lib/cart-display";
import BackButton from "./BackButton";
import { usePanelData } from "@/contexts/PanelDataContext";
import { useEffect, useRef, useState } from "react";
import { useCart } from "@/contexts/CartContext";
import { useLanguage } from "@/contexts/LanguageContext";
import { InvoiceData } from "@/lib/billing";
import { cartInvoice } from "@/lib/cart-invoice";
import { completeOfficialBuyer, draftInvoiceBuyer, invoiceContactReady } from "@/lib/invoice-buyer";
import { InvoiceDocument } from "./InvoiceDocument";
import InvoiceActions from "./InvoiceActions";
import PaymentOptions from "./PaymentOptions";
import { InvoicePaymentMethod } from "@/data/paymentMethods";
import { Button } from "@/components/ui/button";
import { ArrowRight, ShoppingCart } from "lucide-react";
export default function ProformaInvoicePage({
  onBack,
  onProfile,
}: {
  onBack?: () => void;
  onProfile?: () => void;
}) {
  const { data, action, preview } = usePanelData();
  const [message, setMessage] = useState("");
  const { items, reward } = useCart();
  const canAttachKeys = items.some((item) => item.type === "vps" && item.meta?.osSelection?.family === "linux");
  const [keys, setKeys] = useState<{id:string;label:string;fingerprint:string}[]>([]);
  const [selections, setSelections] = useState<Record<string,string>>({});
  const [keyError, setKeyError] = useState(false);
  const actionRef = useRef(action);
  actionRef.current = action;
  useEffect(() => {
    if (!canAttachKeys) return;
    let current = true;
    void actionRef.current("ssh-key-list-v1",{}).then((result) => {
      if (current) { setKeys(result.keys); setKeyError(false); }
    }).catch(() => { if (current) setKeyError(true); });
    return () => { current = false; };
  }, [canAttachKeys]);
  const demoOnly = items.some(
    (i) =>
      i.meta?.demo || String(i.meta?.supplierPlanId || "").startsWith("demo-"),
  );
  const { language } = useLanguage();
  const fa = language === "fa";
  const [method, setMethod] = useState<InvoicePaymentMethod>("card"),
    [payment, setPayment] = useState(false);
  const [configured,setConfigured]=useState(false);
  const [cryptoEnabled, setCryptoEnabled] = useState(false);
  const inFlight = useRef(false);
  const [submitting, setSubmitting] = useState(false);
  const issued = useRef<{cart: string; invoiceId: string; requestKey: string} | null>(null);
  useEffect(() => {
    if (!payment) return;
    let active = true;
    void actionRef.current("wallet-funding-options-v1", {}).then(result => {
      if (active) { setConfigured(result.checkoutConfigured===true); setCryptoEnabled(result.cryptoEnabled === true); if(!preview&&!result.checkoutConfigured&&result.cryptoEnabled===true)setMethod("crypto"); }
    }).catch(() => { if (active) setCryptoEnabled(false); });
    return () => { active = false; };
  }, [payment]);
  const invoice: InvoiceData = {
    ...cartInvoice(items.map(item=>draftLabels(item,fa)), new Date().toISOString().slice(0, 10), reward),
    buyer: draftInvoiceBuyer(data.profile),
    dueDate: fa ? "تعیین نشده" : "Not assigned",
  };
  return (
    <div className="space-y-5 min-w-0" dir={fa ? "rtl" : "ltr"}>
      <header className="flex flex-wrap items-center gap-3">
        {onBack && (
          <BackButton variant="outline" onClick={onBack}>
            {fa ? "بازگشت به سبد خرید" : "Back to cart"}
          </BackButton>
        )}
        <h1 className="text-xl font-bold">
          {fa ? "پیش‌فاکتور" : "Proforma invoice"}
        </h1>
      </header>
      {!items.length ? (
        <div className="py-12 text-center space-y-3">
          <ShoppingCart className="mx-auto text-muted-foreground" />
          <p>{fa ? "سبد خرید خالی است." : "Your cart is empty."}</p>
        </div>
      ) : (
        <>
          {!invoiceContactReady(invoice.buyer) && <p className="text-sm text-muted-foreground">
            {fa ? "برای صدور پیش‌فاکتور، مشخصات تماس و نشانی را در تنظیمات حساب کامل کنید." : "Complete contact and address details in Account Settings before issuing a proforma."}
            {onProfile && <Button variant="link" type="button" onClick={onProfile}>{fa ? "تنظیمات حساب" : "Account settings"}</Button>}
          </p>}
          {canAttachKeys && <section className="rounded-xl border bg-card p-4 space-y-3">
            <h2 className="font-semibold">{fa ? "کلید SSH برای سرور لینوکس" : "SSH key for Linux VPS"}</h2>
            {keyError && <p role="alert" className="text-sm">
              {fa ? "فهرست کلیدها در دسترس نیست." : "The key list is unavailable."}
            </p>}
            {items.filter((item) => item.type === "vps" && item.meta?.osSelection?.family === "linux").map((item) => (
              <label key={item.id} className="grid gap-1 text-sm">
                {draftLabels(item,fa).name}
                <select className="rounded-md border bg-background p-2" value={selections[item.id] || ""}
                  onChange={(event) => setSelections((existing) => ({...existing,[item.id]:event.target.value}))}>
                  <option value="">{fa ? "بدون کلید SSH" : "No SSH key"}</option>
                  {keys.map((key) => <option value={key.id} key={key.id}>{key.label} · {key.fingerprint}</option>)}
                </select>
              </label>
            ))}
            {onProfile && !keys.length && <Button variant="link" type="button" onClick={onProfile}>
              {fa ? "مدیریت کلیدها در تنظیمات حساب" : "Manage keys in Account settings"}
            </Button>}
          </section>}
          <InvoiceDocument invoice={invoice} />
          <DollarEstimate country={foreignCart(items)?lineCountry(items[0]):undefined} toman={invoiceTotals(invoice).total}/>
          <p className="text-sm text-muted-foreground">
            {fa
              ? "مالیات سفارش جدید ۱۰٪ است. قیمت نهایی و موجودی پیش از صدور توسط ارائه‌دهنده تایید می‌شود."
              : "New orders include 10% VAT. Final pricing and availability are confirmed by the provider."}
          </p>
          <InvoiceActions invoice={invoice} />
          {demoOnly ? (
            <p role="status" className="rounded-xl bg-amber-500/10 p-4 text-sm">
              {fa
                ? "سند این پلن فقط نمونه است. پس از تأمین و جایگزینی پلن واقعی، استعلام و پرداخت فعال می‌شود."
                : "This plan document is a sample. Quoting and payment become available after a verified supplier plan replaces it."}
            </p>
          ) : !payment ? (
            <Button
              disabled={
                !invoiceContactReady(invoice.buyer) ||
                (invoice.buyer?.kind === "company" && !completeOfficialBuyer(invoice.buyer))
              }
              onClick={() => setPayment(true)}
            >
              {fa ? "ادامه به بررسی پرداخت" : "Continue to payment review"}
            </Button>
          ) : (
            <div className="space-y-4">
              <PaymentOptions preview={preview} checkoutConfigured={configured}
                cryptoEnabled={cryptoEnabled}
                includeWallet
                value={method}
                onChange={setMethod}
              />
              <Button
                disabled={data.credit?.restricted || submitting || (method === "crypto" && !cryptoEnabled)}
                onClick={async () => {
                  if (inFlight.current) return;
                  inFlight.current = true;
                  setSubmitting(true);
                  try {
                    const payload = {
                      items: items.map(item => item.type === "vps" && item.meta?.osSelection?.family === "linux" && selections[item.id]
                        ? {...item, meta: {...item.meta, sshKeyId: selections[item.id]}} : item),
                      rewardCode: reward?.code,
                    };
                    const cart = JSON.stringify([payload, invoice.buyer]);
                    const r = issued.current?.cart === cart ? issued.current : await action("cart-invoice", payload);
                    if (!r.preview && r.invoiceId && issued.current?.cart !== cart)
                      issued.current = {cart, invoiceId: r.invoiceId, requestKey: crypto.randomUUID()};
                    if (method === "crypto" && !r.preview && issued.current?.cart === cart) {
                      const intent = await action("tron-intent-open-v1", {
                        invoiceId: issued.current.invoiceId, requestKey: issued.current.requestKey,
                      });
                      if (!intent.id) throw Error(fa ? "شناسه پرداخت دریافت نشد." : "Missing payment reference.");
                      const target = new URL(location.href);
                      target.searchParams.set("tab", "wallet-topup");
                      target.searchParams.set("funding", intent.id);
                      location.assign(target.href);
                      return;
                    }
                    setMessage(
                      r.preview
                        ? fa
                          ? "پیش‌نمایش سفارش؛ پرداخت واقعی انجام نشده است."
                          : "Order preview; no real payment was made."
                        : (fa
                            ? "پیش‌فاکتور صادر شد. از قسمت فاکتورها پرداخت کنید: "
                            : "Proforma created. Pay from Invoices: ") +
                            r.invoiceId,
                    );
                  } catch (e) {
                    setMessage((e as Error).message);
                  } finally {
                    inFlight.current = false;
                    setSubmitting(false);
                  }
                }}
              >
                {fa
                  ? "صدور پیش‌فاکتور با قیمت تاییدشده"
                  : "Create proforma with verified pricing"}
              </Button>
              <p role="status">{message}</p>
            </div>
          )}
        </>
      )}
    </div>
  );
}
