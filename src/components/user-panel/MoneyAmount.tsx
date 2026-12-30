import { inToman, type Currency } from "@/lib/billing";
import { usePanelCopy } from "./PanelPrimitives";
export default function MoneyAmount({
  value,
  currency = "TOMAN",
  stacked = false,
}: {
  value: number;
  currency?: Currency;
  stacked?: boolean;
}) {
  const { fa,original,money,displayUnit }=usePanelCopy();
  const amount = inToman(value, currency);
  return <span className={"inline-flex max-w-full tabular-nums gap-1 "+(stacked?"flex-col":"flex-col items-end")}>
    <bdi>{original(amount)}</bdi>
    {displayUnit==="USD" && <small className="font-normal text-muted-foreground"><bdi>{fa?"":"≈ "}{money(amount)}</bdi></small>}
  </span>;
}
