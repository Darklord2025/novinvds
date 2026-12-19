import {admin,check,json} from "../_shared/panel.ts";
import {verifyMerchantToken} from "../_shared/faucetpay-merchant.ts";

Deno.serve(async(req:Request)=>{
  if(req.method!=="POST")return json({error:"POST required"},405);
  if(!req.headers.get("content-type")?.startsWith("application/x-www-form-urlencoded"))return json({error:"Form required"},415);
  const reader=req.body?.getReader();
  if(!reader)return json({error:"Empty callback"},400);
  let size=0,body="";
  const decoder=new TextDecoder();
  for(;;){
    const chunk=await reader.read();
    if(chunk.done)break;
    size+=chunk.value.byteLength;
    if(size>8192){await reader.cancel();return json({error:"Form too large"},413);}
    body+=decoder.decode(chunk.value,{stream:true});
  }
  const token=new URLSearchParams(body+decoder.decode()).get("token")??"";
  if(!/^[A-Za-z0-9_-]{1,256}$/.test(token))return json({error:"Invalid token"},400);
  const digest=Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(token))),b=>b.toString(16).padStart(2,"0")).join("");
  const db=admin();
  try{
    const previous=check(await db.from("panel_requests").select("id").eq("kind","faucetpay").eq("data->>callbackDigest",digest).maybeSingle());
    if(previous.data)return json({received:true});
    const evidence=await verifyMerchantToken(token);
    check(await db.rpc("panel_faucetpay_post_v1",{...evidence,p_digest:digest}));
    return json({received:true});
  }catch{return json({error:"Payment verification incomplete"},503);}
});
