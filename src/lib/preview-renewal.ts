import { inToman } from "./billing";
import { draftInvoiceBuyer } from "./invoice-buyer";
import { renewalAmount, withVat, type PanelSnapshot } from "./panel-model";

export const previewRenewalKey = "novinvds:preview-renewals:v1";
type DemoRenewal = { id: string; serviceId: string; unit: "days" | "months"; count: number; at: string };

function quote(data: PanelSnapshot, serviceId: string, unit: unknown, count: number) {
  const domain = data.domains.find((item) => item.id === serviceId);
  const service = data.services.find((item) => item.id === serviceId);
  if (domain && unit === "months" && (count === 12 || (count === 60 && domain.domain.endsWith(".ir"))))
    return { name: domain.domain, totals: withVat(Math.round(domain.recurringAmount * count / 12)) };
  if (!service || service.kind === "hourly") return null;
  const price = inToman(service.amount, service.currency);
  if (unit === "days" && service.billingCycle === "Daily" && [1, 7, 30, 90].includes(count))
    return { name: service.name, totals: withVat(Math.round(price * count)) };
  if (unit === "months" && ["Monthly", "Quarterly", "Annually"].includes(service.billingCycle) && [1, 3, 6, 12, 24].includes(count))
    return { name: service.name, totals: renewalAmount(price, service.billingCycle, count) };
  return null;
}

export function previewRenewalRecords() {
  try {
    const records: unknown = JSON.parse(sessionStorage.getItem(previewRenewalKey) || "[]");
    if (Array.isArray(records)) return records.slice(0, 50).filter((row): row is DemoRenewal =>
      typeof row?.id === "string" && /^demo-renewal-[\da-f-]{36}$/.test(row.id) &&
      typeof row.serviceId === "string" && ["days", "months"].includes(row.unit) &&
      Number.isInteger(row.count) && typeof row.at === "string" && Number.isFinite(Date.parse(row.at)));
  } catch { /* The browser may deny storage. Keep the in-memory preview usable. */ }
  return [];
}

export function applyPreviewRenewal(data: PanelSnapshot, record: DemoRenewal, buyer: PanelSnapshot["profile"]): PanelSnapshot {
  if (data.invoices.some((item) => item.id === record.id)) return data;
  const result = quote(data, record.serviceId, record.unit, record.count);
  if (!result || result.totals.subtotal < 1) return data;
  const { name, totals } = result;
  const { id, at, serviceId, unit, count } = record;
  const requestId = id + "-request";
  const expiresAt = new Date(Date.parse(at) + 30 * 60_000).toISOString();
  return {
    ...data,
    invoices: [{
      id, issueDate: at.slice(0, 10), dueDate: expiresAt.slice(0, 10),
      status: "Unpaid", currency: "TOMAN", tax: totals.tax, demo: true, proforma: true,
      buyer: draftInvoiceBuyer(buyer), renewal: { requestId, serviceId, unit, count, expiresAt, quoteReference: id },
      items: [{ name, description: "تمدید / Renewal", quantity: 1, price: totals.subtotal,
        period: count + (unit === "days" ? " روز / days" : " ماه / months") }],
    }, ...data.invoices],
    requests: [{ id: requestId, kind: "renewal", status: "preview", createdAt: at, amountToman: totals.total }, ...data.requests],
    notifications: [{
      id: id + "-notice", at, read: false, important: false,
      title: { fa: "پیش‌فاکتور نمونهٔ تمدید", en: "Sample renewal proforma" },
      body: { fa: "پیش‌فاکتور نمونه در بخش فاکتورهاست؛ پرداخت واقعی انجام نمی‌شود.",
        en: "The sample proforma is in Invoices. No real payment is made." },
    }, ...(data.notifications || [])],
  };
}

export function recordPreviewRenewal(data: PanelSnapshot, payload: Record<string, unknown>, records: DemoRenewal[]) {
  const { serviceId, unit } = payload;
  const count = Number(payload.months);
  if (typeof serviceId !== "string" || (unit !== "months" && unit !== "days") || !quote(data, serviceId, unit, count))
    throw Error("برای این سرویس استعلام ارائه‌دهنده لازم است / This service requires a provider quote");
  const existing = records.find((row) => row.serviceId === serviceId && row.unit === unit &&
    row.count === count && Date.parse(row.at) + 30 * 60_000 > Date.now());
  return existing || { id: "demo-renewal-" + crypto.randomUUID(), serviceId, unit, count, at: new Date().toISOString() };
}
