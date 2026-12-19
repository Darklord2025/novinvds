import { admin, json } from "../_shared/panel.ts";
import { hostedGatewayEvidence } from "../_shared/hosted-funding.ts";
import {
  bankReconciliationEvidence, MAX_BANK_EVENT_BYTES, verifyBankSignature,
} from "../_shared/bank-reconciliation.ts";

Deno.serve(async (req: Request) => {
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);
  const authority = Deno.env.get("PANEL_BANK_RECONCILIATION_SOURCE") ?? "";
  const secret = Deno.env.get("PANEL_BANK_RECONCILIATION_SECRET") ?? "";
  const timestamp = req.headers.get("x-bank-timestamp") ?? "";
  const signature = req.headers.get("x-bank-signature") ?? "";
  if (!/^[a-z0-9-]{1,40}$/.test(authority) || !secret)
    return json({ error: "Reconciliation unavailable" }, 503);
  if (!req.body || !signature || !timestamp) return json({ error: "Signature required" }, 403);

  try {
    const reader = req.body.getReader();
    const buffer = new Uint8Array(MAX_BANK_EVENT_BYTES);
    let size = 0;
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      if (size + value.length > buffer.length) {
        await reader.cancel();
        return json({ error: "Payload too large" }, 413);
      }
      buffer.set(value, size);
      size += value.length;
    }
    const raw = buffer.subarray(0, size);
    if (!(await verifyBankSignature(raw, timestamp, signature, secret)))
      return json({ error: "Signature invalid" }, 403);
    const event = JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(raw));
    if (event?.kind==="hosted-funding" && Deno.env.get("PANEL_FUNDING_GATEWAY_ENABLED")!=="true")
      return json({error:"Hosted funding unavailable"},503);
    const db = admin();
    const {error} = event?.kind==="hosted-funding"
      ? await db.rpc("panel_gateway_funding_settle_v1",hostedGatewayEvidence(event,authority))
      : await db.rpc("panel_reconcile_bank_v1",{...bankReconciliationEvidence(event),p_source:"provider:"+authority});
    if (error) return json({ error: "Evidence did not reconcile" }, 409);
    return json({ ok: true });
  } catch {
    return json({ error: "Invalid settlement event" }, 400);
  }
});
