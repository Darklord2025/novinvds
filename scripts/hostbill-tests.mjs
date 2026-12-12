import test from "node:test";
import assert from "node:assert/strict";
import {
  hostbillClient,
  ownedBillingRows,
} from "../supabase/functions/_shared/hostbill.ts";
const config = {
  endpoint: "https://billing.example.test/admin/api.php",
  apiId: "test-id",
  apiKey: "test-secret",
};
const response = (value) =>
  new Response(JSON.stringify(value), {
    headers: { "Content-Type": "application/json" },
  });
test("HostBill only uses private POST credentials and rejects unknown methods", async () => {
  let calls = 0;
  const client = hostbillClient(config, async (url, options) => {
    calls++;
    assert.equal(url, config.endpoint);
    assert.equal(options.method, "POST");
    assert.equal(options.redirect, "error");
    assert.equal(options.body.get("api_key"), config.apiKey);
    assert.equal(options.body.get("id"), "42");
    return response({ success: true, call: "getClientAccounts", accounts: [] });
  });
  await client("getClientAccounts", "42");
  await assert.rejects(() => client("accountTerminate", "42"));
  await assert.rejects(() => client("getClientAccounts", "other"));
  assert.equal(calls, 1);
});
test("HostBill rejects insecure destinations, redirects, errors and malformed payloads without echoing credentials", async () => {
  for (const endpoint of [
    "http://billing.test/admin/api.php",
    "https://u:p@billing.test/admin/api.php",
    "https://billing.test/admin/api.php?x=1",
  ])
    assert.throws(() => hostbillClient({ ...config, endpoint }));
  for (const data of [
    { success: false, error: [config.apiKey] },
    { success: true, call: "deleteClient" },
    null,
  ]) {
    const call = hostbillClient(config, async () => response(data));
    await assert.rejects(
      () => call("getAPIMethods"),
      (e) => !e.message.includes(config.apiKey),
    );
  }
  const call = hostbillClient(config, async () => {
    throw Error(config.apiKey);
  });
  await assert.rejects(
    () => call("getAPIMethods"),
    (e) => !e.message.includes(config.apiKey),
  );
});
test("Billing projection rejects cross-account records and omits secrets", () => {
  const record = {
    id: "3",
    client_id: "42",
    name: "Hosting",
    total: "1200.00",
    currency_id: "1",
    password: "secret",
    firstname: "Private",
  };
  assert.deepEqual(ownedBillingRows({ accounts: [record] }, "accounts", "42"), [
    { id: "3", name: "Hosting", total: "1200.00", currency_id: "1" },
  ]);
  assert.throws(() =>
    ownedBillingRows({ accounts: [record] }, "accounts", "43"),
  );
  assert.throws(() => ownedBillingRows({ accounts: {} }, "accounts", "42"));
});
