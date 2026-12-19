type Fields = Record<string,unknown>;

export function hostedGatewayUrl(raw:unknown, intent:Fields) {
  if (!raw || typeof raw!=="object") throw Error("Gateway checkout unavailable");
  const checkout=raw as Fields;
  if (checkout.requestId!==intent.id || checkout.gateway!==intent.gateway || checkout.merchant!==intent.merchant ||
      checkout.currency!==intent.currency || checkout.payableToman!==intent.payableToman || typeof checkout.url!=="string")
    throw Error("Gateway checkout does not match the request");
  const url=new URL(checkout.url);
  if (url.protocol!=="https:" || url.hostname!==intent.domain || url.username || url.password || url.port)
    throw Error("Gateway checkout domain is unavailable");
  return url.href;
}

export function hostedGatewayEvidence(raw:unknown,authority:string) {
  if (!raw || typeof raw!=="object") throw Error("Invalid hosted gateway settlement");
  const event=raw as Fields;
  if (event.kind!=="hosted-funding" || event.version!==1 || event.status!=="settled" || event.gateway!==authority ||
      event.currency!=="TOMAN" || typeof event.requestId!=="string" ||
      !/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(event.requestId) ||
      typeof event.externalId!=="string" || !/^[A-Za-z0-9:_.-]{4,120}$/.test(event.externalId) ||
      typeof event.merchant!=="string" || !event.merchant || event.merchant.length>140 ||
      typeof event.paidToman!=="number" || !Number.isSafeInteger(event.paidToman) ||
      event.paidToman<1 || event.paidToman>101_000_000_000 ||
      typeof event.verifiedPayerIban!=="string" || !/^IR[0-9]{24}$/.test(event.verifiedPayerIban))
    throw Error("Invalid hosted gateway settlement");
  return {p_request:event.requestId,p_gateway:authority,p_external_id:event.externalId,
    p_merchant:event.merchant,p_currency:event.currency,p_paid:event.paidToman,p_iban:event.verifiedPayerIban};
}
