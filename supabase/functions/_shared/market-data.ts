export interface MarketSnapshot {
  receivedAt: string;
  usdToman?: number;
  eurToman?: number;
  fxAsOf?: string;
  crypto: {
    symbol: string;
    usd?: number;
    toman?: number;
    asOf?: string;
    source: string;
  }[];
  domainPrices?: {
    extension: string;
    register: number;
    renew: number;
    transfer: number | null;
    asOf: string;
    source: string;
    baselineToman: number;
    discountPercent: number;
  }[];
  errors: string[];
}
let cached: MarketSnapshot | null = null;
let pending: Promise<MarketSnapshot> | null = null;
async function json(url: string): Promise<unknown> {
  const r = await fetch(url, {
    signal: AbortSignal.timeout(8000),
    redirect: "error",
  });
  if (!r.ok) throw Error("Market source unavailable");
  return r.json();
}
function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
function record(value: unknown): Record<string, unknown> | undefined {
  return isRecord(value) ? value : undefined;
}
function positive(value: unknown): number | undefined {
  if (typeof value !== "number" && typeof value !== "string") return undefined;
  const number = Number(value);
  return Number.isFinite(number) && number > 0 ? number : undefined;
}
function unixDate(value: unknown): string | undefined {
  const seconds = positive(value);
  if (seconds === undefined) return undefined;
  const date = new Date(seconds * 1000);
  return Number.isFinite(date.getTime()) ? date.toISOString() : undefined;
}
interface DomainQuote {
  extension: string;
  baselineToman: number;
  costFloorToman: number;
  renewToman: number;
  transferToman: number | null;
  asOf: string;
  source: string;
}
function domainQuote(value: unknown): DomainQuote | undefined {
  const quote = record(value);
  if (!quote) return undefined;
  const baselineToman = positive(quote.baselineToman);
  const costFloorToman = positive(quote.costFloorToman);
  const renewToman = positive(quote.renewToman);
  const transferToman = quote.transferToman ? positive(quote.transferToman) : null;
  if (
    typeof quote.extension !== "string" || !/^[a-z0-9.-]+$/.test(quote.extension) ||
    baselineToman === undefined || costFloorToman === undefined || renewToman === undefined || transferToman === undefined ||
    typeof quote.source !== "string" || !quote.source.startsWith("https://") ||
    typeof quote.asOf !== "string" || !Number.isFinite(Date.parse(quote.asOf)) ||
    Date.now() - Date.parse(quote.asOf) >= 3600000 || Date.parse(quote.asOf) > Date.now() + 60000
  ) return undefined;
  return { extension: quote.extension, baselineToman, costFloorToman, renewToman, transferToman, asOf: quote.asOf, source: quote.source };
}
export async function fetchMarketSnapshot(domainProvider?: {
  url: string;
  key: string;
}, fxUrl = "https://open.er-api.com/v6/latest/USD"): Promise<MarketSnapshot> {
  if (cached && Date.now() - Date.parse(cached.receivedAt) < 60000)
    return cached;
  if (pending) return pending;
  pending = (async () => {
    const result: MarketSnapshot = {
      receivedAt: new Date().toISOString(),
      crypto: [],
      errors: [],
    };
    const [fx, coins, local] = await Promise.allSettled([
      fxUrl.startsWith("https://")?json(fxUrl):Promise.reject(Error("Invalid rate source")),
      json(
        "https://api.coingecko.com/api/v3/simple/price?ids=bitcoin,ethereum,tether&vs_currencies=usd&include_last_updated_at=true",
      ),
      json("https://api.wallex.ir/v1/markets"),
    ]);
    const fxBody = fx.status === "fulfilled" ? record(fx.value) : undefined;
    const fxRates = record(fxBody?.rates);
    const irr = positive(fxRates?.IRR), eur = positive(fxRates?.EUR);
    const fxAsOf = unixDate(fxBody?.time_last_update_unix);
    if (fxBody?.result === "success" && irr !== undefined && fxAsOf !== undefined) {
      result.usdToman = irr / 10;
      result.eurToman = eur !== undefined ? result.usdToman / eur : undefined;
      result.fxAsOf = fxAsOf;
    } else result.errors.push("fx");
    const coinPrices = coins.status === "fulfilled" ? record(coins.value) : undefined;
    const localBody = local.status === "fulfilled" ? record(local.value) : undefined;
    const localSymbols = record(record(localBody?.result)?.symbols);
    for (const [symbol, id] of [
      ["BTC", "bitcoin"],
      ["ETH", "ethereum"],
      ["USDT", "tether"],
    ]) {
      const usd = record(coinPrices?.[id]);
      const market = record(localSymbols?.[symbol + "TMN"]);
      result.crypto.push({
        symbol,
        usd: positive(usd?.usd),
        toman: positive(record(market?.stats)?.lastPrice),
        asOf: unixDate(usd?.last_updated_at),
        source: "CoinGecko USD / Wallex TMN",
      });
    }
    if (coins.status === "rejected") result.errors.push("crypto-usd");
    if (local.status === "rejected") result.errors.push("crypto-toman");
    if (domainProvider) {
      try {
        const url = new URL("/domain-pricing", domainProvider.url);
        if (url.protocol !== "https:") throw Error("HTTPS required");
        const response = await fetch(url, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: "Bearer " + domainProvider.key,
          },
          body: JSON.stringify({ discountPercent: 1.5, years: 1 }),
          signal: AbortSignal.timeout(8000),
          redirect: "error",
        });
        if (!response.ok) throw Error("Pricing unavailable");
        const body: unknown = await response.json();
        const payload = record(body);
        if (!payload) throw Error("Invalid domain pricing response");
        const prices: unknown = payload.prices || [];
        if (!Array.isArray(prices)) throw Error("Invalid domain pricing list");
        result.domainPrices = prices
          .map((value: unknown) => domainQuote(value))
          .filter((quote): quote is DomainQuote => quote !== undefined)
          .map((p) => ({
            extension: p.extension.replace(/^\./, ""),
            register: Math.max(
              Math.ceil(p.costFloorToman),
              Math.ceil(p.baselineToman * 0.985),
            ),
            renew: Math.ceil(p.renewToman),
            transfer: p.transferToman ? Math.ceil(p.transferToman) : null,
            asOf: p.asOf,
            source: p.source,
            baselineToman: p.baselineToman,
            discountPercent: 1.5,
          }));
      } catch {
        result.errors.push("domain-prices");
      }
    }
    cached = result;
    return result;
  })();
  try {
    return await pending;
  } finally {
    pending = null;
  }
}
