import type { InvoiceData } from "./billing";
import type { AccountProfile } from "./panel-model";

export function buyerFields(company: boolean) {
  const fields: (readonly [keyof NonNullable<InvoiceData["buyer"]>, string, string])[] = [
    ["name", company ? "نام و نام خانوادگی نماینده" : "نام و نام خانوادگی", company ? "Contact full name" : "Full name"],
  ];
  if (company)
    fields.push(
      ["company", "نام کامل شرکت", "Registered company name"],
      ["nationalId", "شناسه ملی شرکت", "Company national ID"],
      ["economicCode", "کد اقتصادی", "Economic code"],
      ["registrationNumber", "شماره ثبت", "Registration number"],
    );
  else fields.push(["nationalId", "کد ملی", "National ID"]);
  fields.push(
    ["postalCode", "کد پستی", "Postal code"],
    ["address", "نشانی کامل", "Full address"],
  );
  return fields;
}

export function missingInvoiceBuyer(profile: Partial<AccountProfile>) {
  return buyerFields(profile.kind === "company")
    .filter(([key]) => !String(profile[key] || "").trim())
    .map(([key]) => key);
}

/** Live invoices are snapshotted by the database. Used here for drafts and fixtures only. */
export function draftInvoiceBuyer(profile: AccountProfile): NonNullable<InvoiceData["buyer"]> {
  const {kind,name,company,nationalId,economicCode,registrationNumber,postalCode,address,email,phone}=profile;
  return {kind,name,nationalId,postalCode,address,email,phone,
    company:kind==="company"?company:"",
    economicCode:kind==="company"?economicCode:"",
    registrationNumber:kind==="company"?registrationNumber:""};
}

export function invoiceContactReady(buyer: InvoiceData["buyer"]) {
  return !!buyer?.name.trim() && !!buyer.email && !!buyer.address.trim() &&
    /^[+]?[0-9]{7,15}$/.test(buyer.phone || "") && /^[0-9]{10}$/.test(buyer.postalCode);
}

export function completeOfficialBuyer(buyer: InvoiceData["buyer"]) {
  return !!buyer && (buyer.kind === "personal" || buyer.kind === "company") &&
    missingInvoiceBuyer(buyer).length === 0 && /^[0-9]{10}$/.test(buyer.postalCode) &&
    (buyer.kind === "company" ? /^[0-9]{11}$/ : /^[0-9]{10}$/).test(buyer.nationalId);
}
