// Input: two independently reviewed, offline exports of public addresses. No database access.
import {readFile} from "node:fs/promises";
import {createHash} from "node:crypto";
import {tronAddress} from "../supabase/functions/_shared/tron-receiving.ts";
const alphabet="123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz";
export async function publicAddressHex(address){
 if(typeof address!=="string" || !/^T[1-9A-HJ-NP-Za-km-z]{33}$/.test(address))throw Error("Invalid public address");
 let n=0n;
 for(const c of address)n=n*58n+BigInt(alphabet.indexOf(c));
 const raw=n.toString(16);
 if(raw.length!==50 || !raw.startsWith("41"))throw Error("Invalid TRON prefix");
 const hex=raw.slice(2,42);
 if(await tronAddress(hex)!==address)throw Error("Invalid public address checksum");
 return hex;
}
async function load(path){
 const input=JSON.parse(await readFile(path,"utf8"));
 if(!Array.isArray(input) || input.length===0 || input.length>10000)throw Error("Expected an array of public addresses");
 const rows=await Promise.all(input.map(publicAddressHex));
 if(new Set(rows).size!==rows.length)throw Error("Repeated destination");
 return rows.sort();
}
const [source,review]=process.argv.slice(2);
if(!source || !review || source===review)throw Error("Supply two distinct public-export files");
const [first,second]=await Promise.all([load(source),load(review)]);
if(JSON.stringify(first)!==JSON.stringify(second))throw Error("Public address exports disagree");
const manifestRef=createHash("sha256").update(first.join("\n")).digest("hex");
console.log(JSON.stringify({version:1,network:"tron-mainnet",manifestRef,addresses:first},null,2));
