import { calendarDay } from "./panel-calendar";
import { panelDateInput } from "./panel-date";
import type { LedgerEntry } from "./panel-model";

export function walletUsageReport(ledger: LedgerEntry[], category: string, from: string, to: string, fa: boolean) {
  const start = panelDateInput(from, fa), end = panelDateInput(to, fa);
  const invalidDate = start === null || end === null;
  const reversed = Boolean(start && end && start > end);
  // Match UsageDonut. Credits and unsettled requests belong in Transactions.
  const usage = ledger.filter(r => r.amountToman < 0 && r.status === "confirmed");
  const categories = [...new Set(usage.map(r => r.category))];
  const rows = invalidDate || reversed ? [] : usage.filter(r => {
    if (category !== "all" && r.category !== category) return false;
    if (!start && !end) return true;
    if (!Number.isFinite(Date.parse(r.at))) return false;
    const day = calendarDay(r.at, "Asia/Tehran");
    return (!start || day >= start) && (!end || day <= end);
  });
  return { categories, rows, invalidDate, reversed };
}
