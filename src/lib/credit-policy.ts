export type Debt={id:string;service_id:string;invoice_id?:string;resource_id:string;kind:string;starts:string;ends:string;due_at:string;original:number;outstanding:number;daily_rate?:number;updated_at:string;warning_at?:string;final_at?:string};
export type Credit={status:string;restricted:boolean;available:number;net:number;debt:number;needed:number;overdue:number;services?:{id:string;owed:number;advice?:{phase:string;decision:string;asOf:number;deadline:number;retentionUntil:number;activationToman:number};review?:string}[];rows:Debt[];events:{id:string;kind:string;amount:number;debt_id:string;at:string;ledger_id?:string}[]};
export function settlementSummary(order:number,c:Credit){
 const sum=order+c.debt;
 if(!Number.isSafeInteger(order)||order<0||!Number.isSafeInteger(sum)||c.debt<0||c.available-c.debt!==c.net) throw Error("Invalid settlement summary");
 return sum;
}
