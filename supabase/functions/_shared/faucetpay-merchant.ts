const endpoint="https://faucetpay.io/merchant";
export function merchantSettings(status?:string,username?:string,callback?:string,site?:string){
  if(status!=="APPROVED" || !username || !/^[\w.-]{1,80}$/.test(username))return null;
  try{
    const urls=[new URL(callback??""),new URL(site??"")];
    if(urls.some(u=>u.protocol!=="https:" || u.username || u.password || u.search || u.hash) || urls[1].pathname!=="/")return null;
    return {username,callback:urls[0].href,site:urls[1].origin};
  }catch{return null;}
}
export function hostedMerchantForm(settings:NonNullable<ReturnType<typeof merchantSettings>>,id:string,units:string){
  const n=BigInt(units);
  const fields={merchant_username:settings.username,item_description:"NOVIN VDS wallet credit",amount1:String(n/1000000n)+"."+String(n%1000000n).padStart(6,"0"),currency1:"USDT",currency2:"USDT",custom:id,callback_url:settings.callback,success_url:settings.site+"/user-panel?tab=wallet-topup&funding="+encodeURIComponent(id)};
  return {url:endpoint+"/webscr",fields};
}
function usdtUnits(amount:unknown):bigint {
  if(typeof amount!=="string" || !/^\d{1,12}(?:\.\d{1,6}0{0,2})?$/.test(amount))throw Error("Invalid USDT amount");
  const [whole,fraction=""]=amount.split(".");
  return BigInt(whole)*1000000n + BigInt(fraction.slice(0,6).padEnd(6,"0"));
}

export async function verifyMerchantToken(token:string,read:typeof fetch=fetch){
  if(!/^[A-Za-z0-9_-]{1,256}$/.test(token))throw Error("Invalid callback token");
  const resp=await read(endpoint+"/get-payment/"+token,{redirect:"error",signal:AbortSignal.timeout(8000)});
  if(!resp.ok)throw Error("Verification unavailable");
  const v=await resp.json();
  if(v.valid!==true || typeof v.custom!=="string" || !/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(v.custom) ||
   typeof v.merchant_username!=="string" || !/^[\w.-]{1,80}$/.test(v.merchant_username) || v.currency1!=="USDT" || v.currency2!=="USDT" ||
   typeof v.transaction_id!=="string" || !/^[\w.-]{1,120}$/.test(v.transaction_id))throw Error("Invalid verified payment");
  const received=usdtUnits(v.amount2);
  if(received<=0n || received!==usdtUnits(v.amount1))throw Error("USDT amount mismatch");
  return {p_request:v.custom,p_merchant:v.merchant_username,p_reference:v.transaction_id,p_units:received.toString()};
}
