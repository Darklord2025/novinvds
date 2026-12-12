// Server-only HostBill transport. Remote Admin API: https://api2.hostbillapp.com/remote.html
export const hostbillReads = [
  "getAPIMethods",
  "getClientStats",
  "getClientAccounts",
  "getClientInvoices",
] as const;
export type HostBillRead = (typeof hostbillReads)[number];
type HostBillConfig = { endpoint: string; apiId: string; apiKey: string };
export function hostbillClient(
  config: HostBillConfig,
  request: typeof fetch = fetch,
) {
  let endpoint: URL;
  try {
    endpoint = new URL(config.endpoint);
  } catch {
    throw Error("HostBill configuration incomplete");
  }
  if (
    endpoint.protocol !== "https:" ||
    endpoint.username ||
    endpoint.password ||
    endpoint.search ||
    endpoint.hash ||
    !endpoint.pathname.endsWith("/admin/api.php") ||
    !config.apiId ||
    !config.apiKey
  )
    throw Error("Invalid HostBill server configuration");
  return async (
    call: HostBillRead,
    clientId?: string,
    page = 1,
  ): Promise<Record<string, unknown>> => {
    if (!hostbillReads.includes(call))
      throw Error("HostBill method is not enabled");
    if (call !== "getAPIMethods" && !/^[1-9][0-9]{0,14}$/.test(clientId || ""))
      throw Error("Verified billing identity required");
    if (!Number.isSafeInteger(page) || page < 1 || page > 10000)
      throw Error("Invalid billing page");
    const body = new URLSearchParams({
      api_id: config.apiId,
      api_key: config.apiKey,
      call,
    });
    if (call !== "getAPIMethods") body.set("id", clientId!);
    if (call === "getClientAccounts" || call === "getClientInvoices")
      body.set("page", String(page));
    let response: Response;
    try {
      response = await request(endpoint.href, {
        method: "POST",
        redirect: "error",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body,
        signal: AbortSignal.timeout(15000),
      });
    } catch {
      throw Error("Billing provider unavailable");
    }
    if (
      !response.ok ||
      !response.headers.get("content-type")?.includes("application/json")
    )
      throw Error("Billing provider returned an invalid response");
    if (Number(response.headers.get("content-length") || 0) > 2_000_000)
      throw Error("Billing response too large");
    const reader = response.body?.getReader();
    if (!reader) throw Error("Billing response is empty");
    const chunks: Uint8Array[] = [];
    let length = 0;
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      length += value.length;
      if (length > 2_000_000) {
        await reader.cancel();
        throw Error("Billing response too large");
      }
      chunks.push(value);
    }
    const buffer = new Uint8Array(length);
    let offset = 0;
    for (const chunk of chunks) {
      buffer.set(chunk, offset);
      offset += chunk.length;
    }
    let result: Record<string, unknown>;
    try {
      result = JSON.parse(new TextDecoder().decode(buffer));
    } catch {
      throw Error("Billing response is not valid JSON");
    }
    if (!result || result.success !== true || result.call !== call)
      throw Error("Billing request was not accepted");
    return result;
  };
}
export function ownedBillingRows(
  result: Record<string, unknown>,
  field: "accounts" | "invoices",
  clientId: string,
) {
  const values = result[field];
  if (!Array.isArray(values) || values.length > 1000)
    throw Error("Unexpected billing records");
  return values.map((v) => {
    if (
      !v ||
      String(v.client_id) !== clientId ||
      !/^[1-9][0-9]{0,14}$/.test(String(v.id))
    )
      throw Error("Billing record ownership mismatch");
    // Do not forward passwords, card data, custom fields, or other clients' information.
    const keys =
      field === "accounts"
        ? [
            "id",
            "name",
            "domain",
            "status",
            "billingcycle",
            "next_due",
            "total",
            "currency_id",
          ]
        : ["id", "date", "duedate", "status", "total", "currency_id"];
    return Object.fromEntries(
      keys
        .filter((k) => typeof v[k] === "string" || typeof v[k] === "number")
        .map((k) => [k, v[k]]),
    );
  });
}
