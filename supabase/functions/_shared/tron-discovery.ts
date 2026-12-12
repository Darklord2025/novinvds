/** Informational only. This module has no database or settlement capability. */
import {tronUsdt} from "./tron-receiving.ts";
const signature="ddf252ad1be2c89b69c2b068fc378daa952ba7f163c4a11628f55a4df523b3ef";
type Row=Record<string,unknown>;
export async function discoverTronPayment(origin:string,address:string,hex:string,since:string,key?:string){
  const base=new URL(origin);
  if(base.protocol!=="https:" || base.origin!==origin)throw Error("Invalid indexer origin");
  const url=new URL("/v1/accounts/"+address+"/transactions/trc20",base);
  url.search=new URLSearchParams({limit:"10",only_to:"true",min_timestamp:String(Date.parse(since)),
    contract_address:"TR7NHqjeKQxGTCi8q8ZY4pL8otSzgjLj6t"}).toString();
  const headers:Record<string,string>={"Content-Type":"application/json"};
  if(key)headers["TRON-PRO-API-KEY"]=key;
  const opts={headers,redirect:"error" as const,signal:AbortSignal.timeout(4500)};
  const response=await fetch(url,opts);
  if(!response.ok)throw Error("Indexer unavailable");
  const page=await response.json();
  if(page.success!==true || !Array.isArray(page.data))throw Error("Indexer unavailable");
  const item=page.data.find((r:Record<string,any>)=>r.to===address && r.type==="Transfer" &&
    r.token_info?.address==="TR7NHqjeKQxGTCi8q8ZY4pL8otSzgjLj6t" && /^[a-f0-9]{64}$/.test(r.transaction_id) && /^[1-9][0-9]*$/.test(r.value));
  if(!item)return;
  const result=await fetch(new URL("/wallet/gettransactioninfobyid",base),{...opts,method:"POST",body:JSON.stringify({value:item.transaction_id})});
  if(!result.ok)throw Error("Receipt unavailable");
  const receipt=await result.json();
  if(!receipt.id)return "payment_detected";
  if(receipt.id!==item.transaction_id || receipt.result==="FAILED" || receipt.receipt?.result!=="SUCCESS")return "failed_verification";
  const valid=Array.isArray(receipt.log) && receipt.log.some((log:Row)=>{
    const topics=log.topics;
    return log.address===tronUsdt.contract && Array.isArray(topics) && topics.length===3 && topics[0]===signature &&
      topics[2]==="0".repeat(24)+hex && typeof log.data==="string" && /^[a-f0-9]{64}$/.test(log.data) &&
      BigInt("0x"+log.data)===BigInt(item.value);
  });
  return valid?"confirming":"failed_verification";
}
