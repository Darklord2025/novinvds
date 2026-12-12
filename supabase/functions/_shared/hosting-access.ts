export const hostingFeatures=["domains","dns","files","ftp","email","database","php","cron","backup","restore","password","history","login"] as const;
export type HostingFeature=typeof hostingFeatures[number];
export function hostingAccess(raw:unknown,owner:string,service:string,panel:string,origin:string,feature?:string,now=Date.now()){
 const row=raw as Record<string,unknown>;
 if(!row||row.verified!==true||row.owner!==owner||row.serviceId!==service||row.panel!==panel||
 !["cpanel","plesk","directadmin","cyberpanel"].includes(panel.toLowerCase()) ||
 !Array.isArray(row.features)||!origin||new URL(origin).origin!==origin||!origin.startsWith("https://"))throw Error("Unverified hosting account");
 const enabled=hostingFeatures.filter(key=>(row.features as unknown[]).includes(key));
 if(!feature)return {enabled};
 const expiry=Date.parse(String(row.expiresAt));
 const target=new URL(String(row.sessionUrl));
 if(!enabled.includes(feature as HostingFeature)||row.feature!==feature||row.singleUse!==true||
 target.origin!==origin||target.username||target.password||!Number.isFinite(expiry)||expiry<=now||expiry>now+120000)
 throw Error("Invalid hosting session");
 return {url:target.href};
}