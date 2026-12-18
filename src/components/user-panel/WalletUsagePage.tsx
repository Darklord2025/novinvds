import BackButton from "./BackButton";
import { panelDate } from "@/lib/panel-date";
import { walletUsageReport } from "@/lib/wallet-usage-report";
import { useState } from "react";
import { Printer, Download } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { usePanelData } from "@/contexts/PanelDataContext";
import { categoryLabel } from "@/lib/panel-model";
import { PanelHeading, UsageDonut, usePanelCopy } from "./PanelPrimitives";
import { downloadCsv, printReport } from "@/lib/report-export";
export default function WalletUsagePage({ onBack }: { onBack: () => void }) {
  const { data, preview } = usePanelData();
  const { fa, s, n, money, displayUnit } = usePanelCopy();
  const [from, setFrom] = useState(""),
    [to, setTo] = useState(""),
    [category, setCategory] = useState("all"),
    [error, setError] = useState("");
  const { rows, categories, invalidDate, reversed } = walletUsageReport(data.ledger, category, from, to, fa);
  const rangeError = invalidDate
    ? s("تاریخ معتبر وارد کنید (سال/ماه/روز).", "Enter a valid date.")
    : reversed
      ? s("تاریخ شروع باید قبل از پایان یا برابر آن باشد.", "Start date must be on or before the end date.")
      : "";
  const headers = [
    s("تاریخ", "Date"),
    s("سرویس", "Service"),
    s("شرح", "Description"),
    s("معادل تومان", "Toman equivalent"),
    s("وضعیت", "Status"),
  ];
  const cells = rows.map((r) => [
    panelDate(r.at, fa),
    categoryLabel(r.category, fa),
    r.description,
    n(-r.amountToman),
    s("تاییدشده", "Confirmed"),
  ]);
  return (
    <div className="space-y-5">
      <PanelHeading
        title={s("گزارش ریز مصرف کیف پول", "Wallet usage report")}
        subtitle={s("فقط هزینه‌های تأییدشده بر اساس ساعت تهران", "Confirmed spending only, in Tehran time")}
        action={
          <BackButton variant="outline" onClick={onBack}>

            {s("بازگشت", "Back")}
          </BackButton>
        }
      />
      <div className="flex flex-wrap gap-3">
        <Input
          aria-label={s("از تاریخ", "From date")}
          type={fa ? "text" : "date"}
          placeholder={fa ? "۱۴۰۵/۰۱/۰۱" : "YYYY-MM-DD"}
          className="w-44"
          value={from}
          aria-invalid={Boolean(rangeError)}
          onChange={(e) => {setError(""); setFrom(e.target.value);}}
        />
        <Input
          aria-label={s("تا تاریخ", "To date")}
          type={fa ? "text" : "date"}
          placeholder={fa ? "۱۴۰۵/۰۱/۰۱" : "YYYY-MM-DD"}
          className="w-44"
          value={to}
          aria-invalid={Boolean(rangeError)}
          onChange={(e) => {setError(""); setTo(e.target.value);}}
        />
        <select
          aria-label={s("دسته‌بندی", "Category")}
          className="rounded-lg border bg-card px-3"
          value={category}
          onChange={(e) => setCategory(e.target.value)}
        >
          <option value="all">{s("همه", "All")}</option>
          {categories.map((c) => (
            <option key={c} value={c}>
              {categoryLabel(c, fa)}
            </option>
          ))}
        </select>
        <Button
          variant="outline"
          disabled={!rows.length}
          onClick={() => downloadCsv("wallet-usage.csv", headers, cells)}
        >
          <Download size={16} />
          {s("دانلود گزارش", "Download report")}
        </Button>
        <Button
          disabled={!rows.length}
          onClick={() => {
            setError("");
            try {
              printReport(
                s("گزارش کیف پول", "Wallet report"),
                headers,
                cells,
                fa,
                preview,
              );
            } catch {
              setError(
                s(
                  "باز شدن پنجره چاپ مسدود شده است.",
                  "The print window was blocked.",
                ),
              );
            }
          }}
        >
          <Printer size={16} />
          {s("چاپ گزارش", "Print report")}
        </Button>
      </div>
      <p role="status" className="text-sm text-rose-700 dark:text-rose-300">{rangeError || error}</p>
      {!rangeError && <div className="rounded-2xl border bg-card p-5">
        <UsageDonut ledger={rows} />
      </div>}
      <div className="nv-ledger rounded-2xl border overflow-x-auto">
        <table className="w-full text-sm text-start">
          <thead className="bg-muted">
            <tr>
              {headers.map((h,index) => (
                <th scope="col" key={h} className="p-3 text-start">
                  {index===3 && displayUnit==="USD"?"USD":h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {cells.map((row, i) => (
              <tr key={i} className="border-t">
                {row.map((v, j) => (
                  <td key={j} className="p-3">
                    <span className="nv-ledger-label text-muted-foreground" aria-hidden="true">{j===3 && displayUnit==="USD"?"USD":headers[j]}</span>
                    <bdi>{j === 3 ? money(-rows[i].amountToman) : v}</bdi>
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
        {!rangeError && !cells.length && (
          <p className="p-6 text-center text-muted-foreground">
            {s("رکوردی در این بازه نیست.", "No records in this period.")}
          </p>
        )}
      </div>
    </div>
  );
}
