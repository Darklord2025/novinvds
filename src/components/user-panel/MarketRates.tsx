import { CircleDollarSign, Euro } from "lucide-react";
import { panelStamp } from "@/lib/panel-date";
import { BrandMark } from "./ServiceMark";
import { useMarketRates } from "@/hooks/useMarketRates";
import { usePanelCopy } from "./PanelPrimitives";
export default function MarketRates({finance=false}:{finance?:boolean}) {
  const { rates, error, stale } = useMarketRates();
  const { s, original, n, fa, displayUSD } = usePanelCopy();
  return (
    <section className="rounded-2xl border bg-card p-5 space-y-4">
      <header className="flex flex-wrap justify-between gap-2">
        <h2 className="font-bold">
          {s("تابلوی نرخ ارز و رمزارز", "Currency and crypto rates")}
        </h2>
        <span
          className={
            "text-xs " +
            (error || stale ? "text-amber-600" : "text-emerald-600")
          }
        >
          {error
            ? s("دریافت نرخ ممکن نیست", "Rates unavailable")
            : stale
              ? s(
                  "نرخ قبلی؛ نیازمند تازه‌سازی",
                  "Previous rates; refresh required",
                )
              : rates
                ? s("دریافت آنلاین", "Online feed")
                : s("در انتظار منبع نرخ", "Waiting for rate source")}
        </span>
      </header>
      <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-5">
        {[
          ["USD", rates?.usdToman],
          ["EUR", rates?.eurToman, rates?.eurToman && rates.usdToman ? rates.eurToman/rates.usdToman : undefined],
          ...(
            rates?.crypto ||
            ["USDT", "BTC", "ETH"].map((symbol) => ({
              symbol,
              toman: undefined,
              usd: undefined,
            }))
          ).map((c) => [c.symbol, c.toman, c.usd]),
        ].map(([symbol,toman,usd])=>{
          const name=String(symbol);
          const unavailable=finance?(error?s("دریافت نرخ از منبع ناموفق بود","Rate source failed"):!rates?s("در انتظار پاسخ منبع","Waiting for rates"):s("نرخ معتبر در پاسخ منبع موجود نیست","No valid quote in the response")):s("نرخ در دسترس نیست","Rate unavailable");
          const dollar=typeof usd==="number" && Number.isFinite(usd) && usd>0
            ? n(usd.toLocaleString("en-US",{maximumSignificantDigits:7})) : null;
          return <div key={name} className="rounded-xl bg-blue-500/5 px-3 py-2 text-sm [overflow-wrap:anywhere]">
            <strong dir="ltr" className="flex justify-start items-center gap-2 [&_img]:size-5">
              {name==="USD"?<CircleDollarSign className="text-emerald-500" size={22}/>:
               name==="EUR"?<Euro className="text-blue-500" size={22}/>:
               <BrandMark name={({BTC:"bitcoin",ETH:"ethereum",USDT:"tether"} as Record<string,string>)[name]}/>}
              {name}
            </strong>
            {displayUSD ? <p>{name==="USD"?s("ارز پایه","Base currency"):dollar?(fa?dollar+" دلار":"$"+dollar):unavailable}</p> :
              <p>{typeof toman==="number"&&Number.isFinite(toman)&&toman>0 ?
                (fa?"":"1 "+name+" ≈ ")+original(toman>=1?Math.round(toman):toman):unavailable}</p>}

          </div>
        })}
      </div>
      <p className="text-xs leading-6 text-muted-foreground">
        {s(
          "USD و EUR: نرخ مرجع ExchangeRate-API، نه دلار نقدی بازار آزاد. رمزارزها: CoinGecko و بازار تومانی والکس. نرخ نمایش برای اطلاع و برآورد است؛ نرخ معتبر درگاه هنگام پرداخت جداگانه تایید می‌شود.",
          "USD/EUR use ExchangeRate-API reference rates, not Iran cash-market USD. Crypto uses CoinGecko and Wallex Toman markets. Display rates are informational; checkout uses a separately verified provider quote.",
        )}
      </p>
      {rates && (
        <p className="text-xs text-muted-foreground">
          {s("زمان دریافت: ", "Retrieved: ")}
          {panelStamp(new Date(rates.receivedAt),fa ? "fa-IR" : "en-GB")}
          {rates.fxAsOf && (
            <>
              {" "}
              · {s("زمان منبع ارز: ", "FX source time: ")}
              {panelStamp(new Date(rates.fxAsOf),fa ? "fa-IR" : "en-GB")}
            </>
          )}
        </p>
      )}
    </section>
  );
}
