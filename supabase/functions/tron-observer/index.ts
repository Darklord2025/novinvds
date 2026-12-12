import {admin,check,json} from "../_shared/panel.ts";
import {tronReader} from "../_shared/tron-receiving.ts";

Deno.serve(async(req:Request)=>{
  if(req.method!=="POST")return json({error:"Method not allowed"},405);
  const secret=Deno.env.get("PANEL_TRON_OBSERVER_KEY"), supplied=req.headers.get("Authorization");
  if(!secret || secret.length<32 || !supplied || supplied.length>512)return json({error:"Unauthorized"},401);
  const digest=async(value:string)=>new Uint8Array(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(value)));
  const [a,b]=await Promise.all([digest(supplied),digest("Bearer "+secret)]);
  if(a.reduce((diff,n,i)=>diff|(n^b[i]),0)!==0)return json({error:"Unauthorized"},401);
  // Monitoring existing bindings continues when new invoice issuance is disabled.
  try{
    const urls=["PANEL_TRON_PRIMARY","PANEL_TRON_SECONDARY"].map(name=>Deno.env.get(name)??"");
    if(new URL(urls[0]).hostname===new URL(urls[1]).hostname)throw Error("Independent nodes required");
    const readers=urls.map((url,i)=>tronReader(url,Deno.env.get(i?"PANEL_TRON_SECONDARY_KEY":"PANEL_TRON_PRIMARY_KEY")));
    const genesis=await Promise.all(readers.map(node=>node.mainnet()));
    if(genesis[0]!==genesis[1])throw Error("Network disagreement");
    const depth=Number(Deno.env.get("PANEL_TRON_FINAL_DEPTH"));
    if(!Number.isSafeInteger(depth)||depth<1||depth>128)throw Error("Finality policy required");
    const tip=Math.min(...await Promise.all(readers.map(node=>node.tip())))-depth+1;
    const db=admin(), cursor=check(await db.from("panel_tron_cursor").select("height,hash").eq("network","tron-mainnet").single()).data;
    if(!cursor)throw Error("Approved checkpoint required");
    let height=Number(cursor.height),parent=String(cursor.hash),processed=0;
    while(height<tip && processed<24){
      const [left,right]=await Promise.all(readers.map(node=>node.block(height+1,parent)));
      if(JSON.stringify(left)!==JSON.stringify(right))throw Error("Chain evidence disagreement");
      const result=check(await db.rpc("panel_tron_block_v1",{p_height:left.height,p_parent:parent,p_hash:left.id,p_time:left.at,p_events:left.events}));
      if(result.data!==true)break;
      height=left.height;parent=left.id;processed++;
    }
    return json({version:1,height,processed,remaining:Math.max(0,tip-height)});
  }catch(error){
    const reason=error instanceof Error && ["Chain evidence disagreement","Network disagreement","Wrong TRON network","Block continuity failed","Incomplete receipt set"].includes(error.message)
      ? "chain-evidence-mismatch" : "observer-unavailable";
    console.warn(JSON.stringify({version:1,event:"payment.observer.interrupted",reason,network:"tron-mainnet"}));
    return json({error:"Observation incomplete. Retry from durable checkpoint.",reason},503);
  }
});
