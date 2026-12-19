/** Read-only projection for a separately authorized billing integration. */
export function cryptoReviewSignals(state:string, postingMatched:boolean|null, unsupportedTokenSeen:boolean) {
  const flags:string[]=[];
  if(unsupportedTokenSeen || state==="wrong_asset")flags.push("unsupported-contract");
  if(state==="partially_paid" || state==="overpaid")flags.push("amount-mismatch");
  if(state==="late_payment")flags.push("outside-payment-window");
  if(state==="expired")flags.push("payment-window-closed");
  if(state==="manual_review")flags.push("settlement-requires-review");
  if(postingMatched===false)flags.push("posting-mismatch");
  return {version:1,flags,requiresHumanReview:flags.some(flag=>flag!=="payment-window-closed")};
}
