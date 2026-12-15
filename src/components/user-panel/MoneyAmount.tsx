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
  const { n, s } = usePanelCopy();
  const amount = inToman(value, currency);
  return (
    <span
      className={
        stacked
          ? "inline-flex flex-col gap-1 max-w-full"
          : "inline-flex items-baseline gap-1.5"
      }
    >
      <bdi dir="ltr" className="tabular-nums whitespace-nowrap font-inherit">
        {n(amount.toLocaleString("en-US", { maximumFractionDigits: 1 }))}
      </bdi>
      <small className="font-normal text-xs whitespace-nowrap">
        {s("تومان", "Toman")}
      </small>
    </span>
  );
}
