import RecentFinance from "./RecentFinance";
import MarketRates from "./MarketRates";
import {
  Wallet,
  ArrowDownLeft,
  ArrowUpRight,
  Receipt,
  Clock,
  ArrowLeft,
} from "lucide-react";
import { usePanelData } from "@/contexts/PanelDataContext";
import { accountWallet, categoryLabel } from "@/lib/panel-model";
import { panelDate } from "@/lib/panel-date";
import { Button } from "@/components/ui/button";
import { PanelHeading, ColorStat, usePanelCopy } from "./PanelPrimitives";
export default function BillingOverviewPage({
  navigateToServiceOrderPage: go = () => {},
  onNavigateToTransactions,
  onNavigateToInvoices,
  onBack,
}: {
  navigateToServiceOrderPage?: (path: string) => void;
  onNavigateToTransactions?: () => void;
  onNavigateToInvoices?: () => void;
  onBack?: () => void;
}) {
  const { data } = usePanelData();
  const { s, n, money, fa } = usePanelCopy();
  const wallet = accountWallet(data),
    unpaid = data.invoices.filter((i) =>
      ["Unpaid", "Overdue"].includes(i.status),
    );
  return (
    <div className="space-y-6">
      <PanelHeading
        title={s("نمای کلی امور مالی", "Financial overview")}
        subtitle={s(
          "صورت‌حساب‌ها، تراکنش‌ها و موجودی شما در یک نگاه",
          "Your invoices, transactions and account balance at a glance",
        )}
        action={
          <Button onClick={() => go("/wallet-topup")}>
            {s("افزایش موجودی", "Add funds")}
          </Button>
        }
      />
      <div className="grid sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <ColorStat
          icon={Wallet}
          title={s("موجودی قابل استفاده", "Available balance")}
          value={money(wallet.balance)}
          color="green"
        />
        <ColorStat
          icon={ArrowUpRight}
          title={s("مصرف تاییدشده", "Confirmed spending")}
          value={money(wallet.spent)}
          color="blue"
        />
        <ColorStat
          icon={Receipt}
          title={s("فاکتورهای پرداخت‌نشده", "Outstanding invoices")}
          value={n(unpaid.length)}
          color="rose"
        />
        <ColorStat
          icon={Clock}
          title={s("درخواست‌های در انتظار", "Pending requests")}
          value={n(
            data.requests.filter((r) =>
              ["pending", "approved"].includes(r.status),
            ).length,
          )}
          color="amber"
        />
      </div>
      <MarketRates finance/>
      <div className="grid lg:grid-cols-2 gap-5 items-stretch lg:[&>section:first-child_td]:py-1 lg:[&>section:first-child_th]:py-1.5 lg:[&>section:first-child_h2]:py-2">
        <RecentFinance limit={5} viewAll={onNavigateToTransactions??(()=>go("/transactions"))}/>
        <RecentFinance limit={5} viewAll={onNavigateToInvoices??(()=>go("/invoices"))} openInvoice={id=>go("/invoices/"+id)}/>
      </div>
    </div>
  );
}
