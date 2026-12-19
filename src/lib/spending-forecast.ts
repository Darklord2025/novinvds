import type {LedgerEntry} from "./panel-model";

// Use the same civil month and categories as panel_wallet_alerts_v1.
const dateKey=new Intl.DateTimeFormat("sv-SE",{timeZone:"Asia/Tehran",year:"numeric",month:"2-digit",day:"2-digit"});
export function spendingForecast(ledger:LedgerEntry[],available:number,confirmedMonth:number|undefined,now=Date.now()){
  const date=dateKey.format(now);
  const [year,month,day]=date.split("-").map(Number);
  const days=new Date(Date.UTC(year,month,0)).getUTCDate();
  const previousMonth=dateKey.format(Date.UTC(year,month-2,15)).slice(0,7);
  const weekStart=dateKey.format(Date.UTC(year,month-1,day-6));
  let today=0,total=0,previous=0,week=0;
  for(const row of ledger){
    if(row.status!=="confirmed"||["withdraw","commission-transfer"].includes(row.category))continue;
    if(!Number.isFinite(row.amountToman))return null;
    if(row.amountToman>=0)continue;
    const at=Date.parse(row.at);
    if(!Number.isFinite(at)||at>now)return null;
    const key=dateKey.format(at);
    if(key>=weekStart)week-=row.amountToman;
    if(key.slice(0,7)===previousMonth)previous-=row.amountToman;
    if(key.slice(0,7)!==date.slice(0,7))continue;
    if(key===date)today-=row.amountToman;
    total-=row.amountToman;
  }
  if(![week,previous,total].every(Number.isSafeInteger) || total!==confirmedMonth || !Number.isFinite(available))return null;
  // Only extrapolate completed days. The current day may be a few minutes old.
  const average=day>1?(total-today)/(day-1):0;
  return {today,total,week,previous,projected:average>0?Math.round(total+Math.max(0,average-today)+average*(days-day)):null,
    remaining:average>0?Math.floor(Math.max(0,available)/average):null};
}
