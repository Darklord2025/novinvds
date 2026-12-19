// The existing quote provider returns Toman line prices. A USD-priced line must
// additionally carry its original minor units and the rate locked by that quote.
type Line={price:number;sourceCurrency?:string;unitUsdCents?:number;countryCode?:string};
type Quote={reference:string;expiresAt:string;currency?:string;items:Line[];fx?:{
  quoteReference:string;rateReference:string;tomanPerUsd:number;asOf:string;expiresAt:string;
}};
export function orderFx(q:Quote,now=Date.now()){
  const invalid=()=>{throw Error("Invalid or expired currency quote")};
  if((q.currency??"TOMAN")!=="TOMAN"||!Array.isArray(q.items))return invalid();
  const usd=q.items.filter(line=>{
    if(!["TOMAN","USD"].includes(line.sourceCurrency??"TOMAN")||
       (line.unitUsdCents!==undefined&&line.sourceCurrency!=="USD"))invalid();
    return line.sourceCurrency==="USD";
  });
  if(!usd.length){if(q.fx!==undefined)invalid();return undefined}
  const rate=q.fx;
  if(!rate||!q.reference||rate.quoteReference!==q.reference||
    typeof rate.rateReference!=="string"||!rate.rateReference.trim()||rate.rateReference.length>160||
    !Number.isSafeInteger(rate.tomanPerUsd)||rate.tomanPerUsd<=0||
    ![rate.asOf,rate.expiresAt,q.expiresAt].every(d=>typeof d==="string"&&Number.isFinite(Date.parse(d)))||
    Date.parse(rate.asOf)>now||Date.parse(q.expiresAt)<=now||Date.parse(rate.expiresAt)<Date.parse(q.expiresAt))return invalid();
  for(const line of usd){
    const cents=line.unitUsdCents;
    if(!/^[a-z]{2}$/i.test(line.countryCode??"")||line.countryCode?.toLowerCase()==="ir"||
      !Number.isSafeInteger(cents)||!cents||cents<=0||!Number.isSafeInteger(line.price)||
      BigInt(line.price)!==(BigInt(cents)*BigInt(rate.tomanPerUsd)+50n)/100n)invalid();
  }
  return {sourceCurrency:"USD",rateReference:rate.rateReference,tomanPerUsd:rate.tomanPerUsd,asOf:rate.asOf,expiresAt:rate.expiresAt};
}