import {createContext,useCallback,useContext,useEffect,useRef,useState,type ReactNode} from "react";
import {getMarketRates} from "@/hooks/useMarketRates";
import {referenceUsdRate,displayCurrencyValue,type DisplayCurrency} from "@/lib/display-currency";
import type {MarketSnapshot} from "../../supabase/functions/_shared/market-data";

type Connector=(currency?:DisplayCurrency)=>Promise<{currency?:DisplayCurrency}>;
type Sync="local"|"saving"|"saved"|"unavailable";
const DisplayCurrencyContext=createContext({
  currency:"TOMAN" as DisplayCurrency,setCurrency:(_c:DisplayCurrency)=>{},
  rate:null as number|null,asOf:undefined as string|undefined,
  value:(toman:number):number|null=>toman,
  connect:(_fn:Connector):(()=>void)=>()=>{},sync:"local" as Sync,
  refresh:()=>{},loading:false,error:false,
});
export const useDisplayCurrency=()=>useContext(DisplayCurrencyContext);
export function DisplayCurrencyProvider({children}:{children:ReactNode}){
  const [currency,select]=useState<DisplayCurrency>(()=>{
    try{return localStorage.getItem("novin.displayCurrency")==="USD"?"USD":"TOMAN"}catch{return "TOMAN"}
  });
  const [sync,setSync]=useState<Sync>("local");
  const account=useRef<Connector>();
  const sequence=useRef(0);
  const pending=useRef(Promise.resolve());
  const saving=useRef(false);
  const connect=useCallback((api:Connector)=>{
    account.current=api;
    const load=async()=>{
      if(saving.current)return;
      const request=++sequence.current;
      try{
        const {currency:choice}=await api();
        if(request!==sequence.current)return;
        if(choice==="USD"||choice==="TOMAN"){select(choice);setSync("saved")}
        else setSync("local");
      }catch{if(request===sequence.current)setSync("unavailable")}
    };
    void load();
    window.addEventListener("focus",load);
    return ()=>{++sequence.current;account.current=undefined;saving.current=false;setSync("local");window.removeEventListener("focus",load)};
  },[]);
  const setCurrency=useCallback((choice:DisplayCurrency)=>{
    select(choice);
    const api=account.current;
    if(!api)return;
    saving.current=true;
    const request=++sequence.current;
    setSync("saving");
    pending.current=pending.current.then(async()=>{
      if(request!==sequence.current)return;
      try{
        const result=await api(choice);
        if(request===sequence.current)setSync(result.currency===choice?"saved":"unavailable");
      }catch{if(request===sequence.current)setSync("unavailable")}
      finally{if(request===sequence.current)saving.current=false}
    });
  },[]);
  useEffect(()=>{try{localStorage.setItem("novin.displayCurrency",currency)}catch{}},[currency]);
  const [snapshot,setSnapshot]=useState<MarketSnapshot|null>(null);
  const [at,setAt]=useState(Date.now);
  const [loading,setLoading]=useState(true),[error,setError]=useState(false);
  const tick=useRef(0);
  const update=useCallback(async(force=false)=>{
    const seq=++tick.current;
    setAt(Date.now());setError(false);setLoading(true);
    try{
      const data=await getMarketRates(force);
      if(seq===tick.current){if(referenceUsdRate(data)) setSnapshot(data);setError(!referenceUsdRate(data))}
    }catch{if(seq===tick.current)setError(true)}
    finally{if(seq===tick.current){setAt(Date.now());setLoading(false)}}
  },[]);
  useEffect(()=>{
    const refresh=()=>{if(!document.hidden)void update()};
    refresh();
    const timer=setInterval(refresh,60000);
    document.addEventListener("visibilitychange",refresh);
    return ()=>{++tick.current;clearInterval(timer);document.removeEventListener("visibilitychange",refresh)};
  },[update]);
  useEffect(()=>{
    if(currency!=="USD" || !error || loading) return;
    const retry=()=>{if(!document.hidden) void update(true)};
    const timer=setTimeout(retry,15000);
    window.addEventListener("online",retry);
    return ()=>{clearTimeout(timer);window.removeEventListener("online",retry)};
  },[currency,error,loading,update]);
  const rate=referenceUsdRate(snapshot,Math.max(at,Date.now()));
  useEffect(()=>{
    if(!snapshot||!rate)return;
    const expiry=Math.min(Date.parse(snapshot.receivedAt)+180000,Date.parse(snapshot.fxAsOf!)+48*3600000);
    const timer=setTimeout(()=>setAt(Date.now()),Math.max(1,expiry-Date.now()+1));
    return ()=>clearTimeout(timer);
  },[snapshot,rate]);
  return <DisplayCurrencyContext.Provider value={{currency,setCurrency,rate,connect,sync,
    asOf:snapshot?.fxAsOf,loading,error,refresh:()=>void update(true),
    value:toman=>displayCurrencyValue(toman,currency,rate)}}>{children}</DisplayCurrencyContext.Provider>;
}