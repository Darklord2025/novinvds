type Identity={providerId:string;providerServerId:string;datacenterId:string};
const meters=["cpu","ram","disk","ip","traffic","backup","snapshot","license"] as const;
export type HourlyMeter=typeof meters[number];
export type MeterLine={meter:HourlyMeter;unit:string;quantityMilli:number;rateToman:number;amountToman:number};
export function hourlyStatement(raw:unknown,service:Identity,owner:string,agreement:string,start:string,now=Date.now()){
 if(!raw || typeof raw!=="object")throw Error("Meter data unavailable");
 const r=raw as Record<string,unknown>,begin=Date.parse(start);
 if(!Number.isFinite(begin) || begin%3600000!==0 || begin+3600000>now || r.start!==start ||
    r.end!==new Date(begin+3600000).toISOString() || r.owner!==owner || r.agreement!==agreement || r.closed!==true ||
    r.verified!==true || r.currency!=="TOMAN" || r.providerId!==service.providerId || r.datacenterId!==service.datacenterId ||
    r.providerServerId!==service.providerServerId || typeof r.reference!=="string" || !/^[a-zA-Z0-9._:-]{1,120}$/.test(r.reference) ||
    !Array.isArray(r.lines) || !r.lines.length || r.lines.length>32)throw Error("Unverified hourly statement");
 const lines:MeterLine[]=r.lines.map(value=>{
    if(!value || typeof value!=="object")throw Error("Invalid meter");
    const l=value as MeterLine;
    if(!meters.includes(l.meter) || typeof l.unit!=="string" || !/^[a-zA-Z0-9./-]{1,20}$/.test(l.unit) ||
      ![l.rateToman,l.quantityMilli,l.amountToman].every(n=>Number.isSafeInteger(n)&&n>=0) ||
      (BigInt(l.quantityMilli)*BigInt(l.rateToman)+500n)/1000n!==BigInt(l.amountToman))throw Error("Meter amount mismatch");
    return {meter:l.meter,unit:l.unit,quantityMilli:l.quantityMilli,rateToman:l.rateToman,amountToman:l.amountToman};
 });
 const subtotal=lines.reduce((sum,item)=>sum+item.amountToman,0);
 if(!Number.isSafeInteger(subtotal) || subtotal>100000000000 || subtotal!==r.subtotalToman)throw Error("Meter total mismatch");
 return {reference:r.reference,start,end:String(r.end),subtotalToman:subtotal,lines,
   billable:r.billingOwner==="novinvds" && r.externallyBilled===false && subtotal>0};
}
export type HourlyStatement=ReturnType<typeof hourlyStatement>;
