import { guard, check, cors, json } from "../_shared/panel.ts";
import { hostbillClient, ownedBillingRows } from "../_shared/hostbill.ts";
Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: cors });
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);
  try {
    const { user, db } = await guard(req);
    const body = await req.json();
    if (!["accounts", "invoices"].includes(body.action))
      return json({ error: "Unsupported billing action" }, 400);
    const { data: link } = check(
      await db
        .from("panel_billing_links")
        .select("client_id")
        .eq("user_id", user.id)
        .eq("provider", "hostbill")
        .not("verified_at", "is", null)
        .maybeSingle(),
    );
    if (!link)
      return json(
        { error: "حساب مدیریت هاست متصل نیست / Billing account not linked" },
        409,
      );
    const call = hostbillClient({
      endpoint: Deno.env.get("HOSTBILL_API_URL") || "",
      apiId: Deno.env.get("HOSTBILL_API_ID") || "",
      apiKey: Deno.env.get("HOSTBILL_API_KEY") || "",
    });
    const result = await call(
      body.action === "accounts" ? "getClientAccounts" : "getClientInvoices",
      link.client_id,
      body.page ?? 1,
    );
    return json({
      provider: "hostbill",
      readOnly: true,
      page: body.page ?? 1,
      records: ownedBillingRows(result, body.action, link.client_id),
    });
  } catch {
    return json(
      { error: "اطلاعات مدیریت هاست دریافت نشد / Billing data unavailable" },
      503,
    );
  }
});
