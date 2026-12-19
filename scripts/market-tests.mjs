import test from "node:test";
import assert from "node:assert/strict";
import { fetchMarketSnapshot } from "../supabase/functions/_shared/market-data.ts";
test("market rates keep unavailable sources absent and apply only fresh, cost-bounded competitor quotes", async () => {
  const original = globalThis.fetch;
  const now = new Date().toISOString();
  let calls = 0;
  globalThis.fetch = async (url, options) => {
    calls++;
    const u = String(url);
    const body = u.includes("open.er-api")
      ? {
          result: "success",
          rates: { IRR: 500000, EUR: 0.9 },
          time_last_update_unix: Math.floor(Date.now() / 1000),
        }
      : u.includes("coingecko")
        ? {
            bitcoin: {
              usd: 90000,
              last_updated_at: Math.floor(Date.now() / 1000),
            },
          }
        : u.includes("wallex")
          ? {
              result: { symbols: { USDTTMN: { stats: { lastPrice: 60000 } } } },
            }
          : {
              prices: [
                {
                  extension: "com",
                  baselineToman: 1000000,
                  costFloorToman: 900000,
                  renewToman: 1100000,
                  transferToman: 1000000,
                  asOf: now,
                  source: "https://competitor.example/com",
                },
                {
                  extension: "net",
                  baselineToman: 1000000,
                  costFloorToman: 999000,
                  renewToman: 1100000,
                  asOf: now,
                  source: "https://competitor.example/net",
                },
                {
                  extension: "old",
                  baselineToman: 1000000,
                  costFloorToman: 900000,
                  renewToman: 1100000,
                  asOf: "2020-01-01T00:00:00Z",
                  source: "https://competitor.example/old",
                },
              ],
            };
    return new Response(JSON.stringify(body), { status: 200 });
  };
  try {
    const result = await fetchMarketSnapshot({
      url: "https://operator.example",
      key: "test-only",
    });
    assert.equal(result.usdToman, 50000);
    assert.equal(result.crypto.find((c) => c.symbol === "USDT").toman, 60000);
    assert.equal(result.crypto.find((c) => c.symbol === "ETH").usd, undefined);
    assert.equal(
      result.domainPrices.find((p) => p.extension === "com").register,
      985000,
    );
    assert.equal(
      result.domainPrices.find((p) => p.extension === "net").register,
      999000,
    );
    assert.ok(!result.domainPrices.some((p) => p.extension === "old"));
    assert.equal(await fetchMarketSnapshot(), result);
    assert.equal(calls, 4);
  } finally {
    globalThis.fetch = original;
  }
});

// Expire the module cache only at call entry; Date.now is restored before parsing.
function freshSnapshot(provider) {
  const originalNow = Date.now;
  Date.now = () => originalNow() + 60001;
  try {
    return fetchMarketSnapshot(provider);
  } finally {
    Date.now = originalNow;
  }
}
async function withSources({ fx, coins, local, prices }, run) {
  const originalFetch = globalThis.fetch;
  let calls = 0;
  globalThis.fetch = async (url) => {
    calls++;
    const address = String(url);
    const value = address.includes("open.er-api") ? fx
      : address.includes("coingecko") ? coins
      : address.includes("wallex") ? local : prices;
    if (value instanceof Error) throw value;
    return new Response(JSON.stringify(value), { status: 200 });
  };
  try {
    await run(() => calls);
  } finally {
    globalThis.fetch = originalFetch;
  }
}
const provider = { url: "https://operator.example", key: "test-only" };

test("numeric strings preserve FX, crypto and domain rounding without changing stored units", async () => {
  const unix = Math.floor(Date.now() / 1000), asOf = new Date().toISOString();
  await withSources({
    fx: { result: "success", rates: { IRR: "500000", EUR: "0.9" }, time_last_update_unix: String(unix) },
    coins: { bitcoin: { usd: "90000.5", last_updated_at: String(unix) }, tether: { usd: "1", last_updated_at: unix } },
    local: { result: { symbols: { USDTTMN: { stats: { lastPrice: "60000" } } } } },
    prices: { prices: [{ extension: ".com", baselineToman: "1000000", costFloorToman: "985000.1", renewToman: "1100000.1", transferToman: "1000000.2", asOf, source: "https://prices.example/com" }] },
  }, async () => {
    const result = await freshSnapshot(provider);
    assert.equal(result.usdToman, 50000);
    assert.equal(result.eurToman, 50000 / 0.9);
    assert.equal(result.fxAsOf, new Date(unix * 1000).toISOString());
    assert.equal(result.crypto.find((coin) => coin.symbol === "BTC").usd, 90000.5);
    assert.equal(result.crypto.find((coin) => coin.symbol === "USDT").toman, 60000);
    assert.equal(result.crypto.find((coin) => coin.symbol === "ETH").usd, undefined);
    assert.deepEqual(result.domainPrices, [{ extension: "com", register: 985001, renew: 1100001, transfer: 1000001, asOf, source: "https://prices.example/com", baselineToman: 1000000, discountPercent: 1.5 }]);
    assert.deepEqual(result.errors, []);
  });
});

test("malformed JSON shapes and out-of-range timestamps cannot crash rate collection", async () => {
  await withSources({ fx: null, coins: [], local: "invalid", prices: { prices: {} } }, async () => {
    const result = await freshSnapshot(provider);
    assert.equal(result.usdToman, undefined);
    assert.equal(result.domainPrices, undefined);
    assert.deepEqual(result.errors, ["fx", "domain-prices"]);
    assert.equal(result.crypto.length, 3);
    for (const coin of result.crypto) {
      assert.equal(coin.usd, undefined);
      assert.equal(coin.toman, undefined);
    }
  });
  await withSources({
    fx: { result: "success", rates: { IRR: "500000" }, time_last_update_unix: 1e30 },
    coins: { bitcoin: { usd: true, last_updated_at: 1e30 }, ethereum: { usd: [3], last_updated_at: "invalid" } },
    local: { result: { symbols: { BTCTMN: { stats: { lastPrice: {} } } } } },
  }, async () => {
    const result = await freshSnapshot();
    assert.equal(result.fxAsOf, undefined);
    assert.deepEqual(result.errors, ["fx"]);
    for (const coin of result.crypto) {
      assert.equal(coin.usd, undefined);
      assert.equal(coin.toman, undefined);
      assert.equal(coin.asOf, undefined);
    }
  });
});

test("invalid quote rows are isolated while freshness, HTTPS, floor and absent-transfer rules remain", async () => {
  const now = Date.now(), asOf = new Date(now).toISOString();
  const valid = { extension: "net", baselineToman: 1000000, costFloorToman: 999000, renewToman: 1100000, asOf, source: "https://prices.example/net" };
  await withSources({
    fx: {}, coins: {}, local: {},
    prices: { prices: [null, [], 42, { ...valid, baselineToman: true }, { ...valid, asOf: new Date(now - 3600000).toISOString() }, { ...valid, asOf: new Date(now + 120000).toISOString() }, { ...valid, source: "http://prices.example/net" }, { ...valid, transferToman: -1 }, valid] },
  }, async () => {
    const result = await freshSnapshot(provider);
    assert.equal(result.domainPrices.length, 1);
    assert.equal(result.domainPrices[0].register, 999000);
    assert.equal(result.domainPrices[0].renew, 1100000);
    assert.equal(result.domainPrices[0].transfer, null);
    assert.ok(!result.errors.includes("domain-prices"));
  });
});

test("network failures remain partial results and concurrent reads retain the one-minute cache", async () => {
  const originalNow = Date.now;
  await withSources({ fx: new Error("offline"), coins: new Error("offline"), local: new Error("offline"), prices: new Error("offline") }, async (calls) => {
    try {
      Date.now = () => originalNow() + 60001;
      const [first, second] = await Promise.all([fetchMarketSnapshot(provider), fetchMarketSnapshot(provider)]);
      Date.now = originalNow;
      assert.equal(first, second);
      assert.deepEqual(first.errors, ["fx", "crypto-usd", "crypto-toman", "domain-prices"]);
      assert.equal(calls(), 4);
      assert.equal(await fetchMarketSnapshot(provider), first);
      assert.equal(calls(), 4);
      Date.now = () => Date.parse(first.receivedAt) + 60000;
      const expired = await fetchMarketSnapshot(provider);
      assert.notEqual(expired, first);
      assert.equal(calls(), 8);
    } finally {
      Date.now = originalNow;
    }
  });
});
