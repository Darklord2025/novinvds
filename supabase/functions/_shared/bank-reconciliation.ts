export const MAX_BANK_EVENT_BYTES = 8192;
const eventIdentity = /^[A-Za-z0-9:_.-]{4,120}$/;
const uuidPattern = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

export function bankReconciliationEvidence(value: unknown) {
  if (!value || typeof value !== "object") throw Error("Invalid settlement evidence");
  const event = value as Record<string, unknown>;
  const {requestId, externalId, iban, amountToman, destination, reference} = event;
  if (event.version !== 1 || event.status !== "settled" ||
    typeof requestId !== "string" || !uuidPattern.test(requestId) ||
    typeof externalId !== "string" || !eventIdentity.test(externalId) ||
    typeof iban !== "string" || !/^IR[0-9]{24}$/.test(iban) ||
    typeof amountToman !== "number" || !Number.isSafeInteger(amountToman) ||
    amountToman < 1 || amountToman > 100_000_000_000 ||
    (destination != null && (typeof destination !== "string" || !destination || destination.length > 150)) ||
    (reference != null && (typeof reference !== "string" || !/^[A-Z0-9-]{4,64}$/.test(reference))))
    throw Error("Invalid settlement evidence");
  return {
    p_request: requestId, p_external_id: externalId, p_iban: iban, p_amount: amountToman,
    p_destination: destination ?? null, p_reference: reference ?? null,
  };
}

export async function verifyBankSignature(
  raw: Uint8Array,
  signedAt: string,
  signature: string,
  secret: string,
  now = Date.now(),
) {
  const encoder = new TextEncoder();
  if (!/^\d{10}$/.test(signedAt) || Math.abs(Number(signedAt) * 1000 - now) > 300_000 ||
      !/^[0-9a-f]{64}$/i.test(signature) || encoder.encode(secret).length < 32 ||
      raw.length < 1 || raw.length > MAX_BANK_EVENT_BYTES) return false;
  const header = encoder.encode(signedAt + ".");
  const message = new Uint8Array(header.length + raw.length);
  message.set(header);
  message.set(raw, header.length);
  const bytes = Uint8Array.from(signature.match(/../g) ?? [], (part) => Number.parseInt(part, 16));
  const key = await crypto.subtle.importKey(
    "raw", encoder.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["verify"],
  );
  return crypto.subtle.verify("HMAC", key, bytes, message);
}
