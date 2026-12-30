import {Wallet, Landmark, Coins, CreditCard} from "lucide-react";
export default function PaymentMark({method}:{method:string}){
  const style="size-5 shrink-0";
  if(method==="wallet")return <Wallet aria-hidden className={style+" text-emerald-500"}/>;
  if(method==="crypto")return <Coins aria-hidden className={style+" text-amber-500"}/>;
  if(method==="transfer")return <Landmark aria-hidden className={style+" text-violet-500"}/>;
  if(method==="card2card")return <svg aria-hidden className={style+" text-cyan-500"} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7">
    <rect x="1" y="2" width="13" height="9" rx="2"/><path d="M1 5h13M10 16h13M17 6h4v4m-3-3 3 3 2-3"/>
    <rect x="10" y="13" width="13" height="9" rx="2"/>
  </svg>;
  return <CreditCard aria-hidden className={style+" text-blue-500"}/>;
}
