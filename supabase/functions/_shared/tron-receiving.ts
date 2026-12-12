/** Public address formatting and read-only TRON mainnet adapter. */
export const tronUsdt = {network:"tron-mainnet",contract:"a614f803b6fd780986a42c78ec9c7f77e6ded13c",decimals:6} as const;
const transfer = "ddf252ad1be2c89b69c2b068fc378daa952ba7f163c4a11628f55a4df523b3ef";
const hash = /^[a-f0-9]{64}$/;
export async function tronAddress(hex:string) {
  if (!/^[0-9a-f]{40}$/.test(hex)) throw Error("Invalid TRON public address");
  const payload=Uint8Array.from(("41"+hex).match(/../g)!,part=>parseInt(part,16));
  const digest=await crypto.subtle.digest("SHA-256",await crypto.subtle.digest("SHA-256",payload));
  const alphabet="123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz";
  let value=BigInt("0x41"+hex+Array.from(new Uint8Array(digest,0,4),b=>b.toString(16).padStart(2,"0")).join(""));
  let address="";
  while(value){address=alphabet[Number(value%58n)]+address;value/=58n;}
  return address;
}

type Fields=Record<string,unknown>;
function object(v:unknown):Fields {
  if (!v || typeof v!=="object" || Array.isArray(v)) throw Error("Invalid chain response");
  return v as Fields;
}
function list(v:unknown):unknown[] {
  if(!Array.isArray(v)) throw Error("Missing chain records");
  return v;
}
function blockHash(v:unknown,height:number) {
  if(typeof v!=="string" || !hash.test(v) || BigInt("0x"+v.slice(0,16))!==BigInt(height)) throw Error("Invalid block identity");
  return v;
}
export function normalizeSolidBlock(block:unknown,rawReceipts:unknown,height:number,parent:string) {
  const b=object(block), header=object(object(b.block_header).raw_data);
  const id=blockHash(b.blockID,height);
  if(header.parentHash!==parent || header.number!==height || typeof header.timestamp!=="number" ||
    !Number.isSafeInteger(header.timestamp)) throw Error("Block continuity failed");
  const txs=list(b.transactions ?? []).map(item=>object(item).txID);
  const receipts=list(Array.isArray(rawReceipts) ? rawReceipts : object(rawReceipts).transactionInfo);
  if (new Set(txs).size!==txs.length || receipts.length!==txs.length) throw Error("Incomplete receipt set");
  const remaining=new Set(txs);
  const events=[];
  for(const entry of receipts){
    const r=object(entry), tx=r.id;
    if(typeof tx!=="string" || !hash.test(tx) || !remaining.delete(tx) || r.blockNumber!==height ||
       r.blockTimeStamp!==header.timestamp) throw Error("Receipt does not match the block");
    if(r.log==null || list(r.log).length===0) continue;
    if(r.result==="FAILED" || object(r.receipt).result!=="SUCCESS") continue;
    if(r.result!=null && r.result!=="SUCESS" && r.result!=="SUCCESS") throw Error("Unknown execution result");
    for(const [index,l] of list(r.log).entries()){
      const log=object(l), topics=log.topics;
      if(!Array.isArray(topics) || topics.length!==3 || topics[0]!==transfer ||
        !topics.slice(1).every(t=>typeof t==="string" && /^0{24}[0-9a-f]{40}$/.test(t)) ||
        typeof log.address!=="string" || !/^[0-9a-f]{40}$/.test(log.address) ||
        typeof log.data!=="string" || !hash.test(log.data)) continue;
      const units=BigInt("0x"+log.data);
      if(units>0n && topics[1]!==topics[2]) events.push({tx,index,contract:log.address,to:String(topics[2]).slice(24),units:units.toString()});
    }
  }
  events.sort((a,b)=>a.tx.localeCompare(b.tx)||a.index-b.index);
  return {id,height,parent,at:new Date(header.timestamp).toISOString(),events};
}

export function tronReader(origin:string,key?:string) {
  const url=new URL(origin);
  if(url.protocol!=="https:" || url.origin!==origin) throw Error("Invalid TRON node origin");
  async function post(route:string,body:Fields){
    const response=await fetch(url.origin+"/walletsolidity/"+route,{method:"POST",redirect:"error",signal:AbortSignal.timeout(12000),
      headers:{"Content-Type":"application/json",...(key?{"TRON-PRO-API-KEY":key}:{})},body:JSON.stringify(body)});
    if(!response.ok) throw Error("TRON observation unavailable");
    return response.json();
  }
  return {
    async mainnet(){const genesis=object(await post("getblockbynum",{num:0}));
      const id=blockHash(genesis.blockID,0);if(!id.endsWith("2b6653dc"))throw Error("Wrong TRON network");return id;},
    async tip(){const block=object(await post("getnowblock",{})), height=object(object(block.block_header).raw_data).number;
      if(typeof height!=="number" || !Number.isSafeInteger(height) || height<1)throw Error("Invalid finality height");
      blockHash(block.blockID,height);return height;},
    async block(height:number,parent:string){
      const [block,receipts]=await Promise.all([post("getblockbynum",{num:height}),post("gettransactioninfobyblocknum",{num:height})]);
      return normalizeSolidBlock(block,receipts,height,parent);
    }
  };
}
