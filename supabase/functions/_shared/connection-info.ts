// Signed at a configured ingress only. Never interpret client forwarding headers.
// Conservative subset of https://www.iana.org/assignments/iana-ipv4-special-registry/
// and https://www.iana.org/assignments/iana-ipv6-special-registry/.
function publicVersion(ip:string) {
  if (/^(?:0|[1-9]\d{0,2})(?:\.(?:0|[1-9]\d{0,2})){3}$/.test(ip)) {
    const octets=ip.split(".").map(Number), [a,b,c]=octets;
    if(octets.some(n=>n>255) || [0,10,127].includes(a) || a>=224 ||
      (a===100 && b>=64 && b<=127) || (a===169 && b===254) ||
      (a===172 && b>=16 && b<=31) ||
      (a===192 && (b===168 || (b===0 && (c===0 || c===2)) || (b===88 && c===99))) ||
      (a===198 && (b===18 || b===19 || (b===51 && c===100))) ||
      (a===203 && b===0 && c===113))return;
    return 4;
  }
  if(!/^[23][a-f0-9]{3}:[a-f0-9:]{1,34}$/i.test(ip))return;
  try {
    const canonical=new URL("https://["+ip+"]/").hostname.slice(1,-1);
    const [a,b]=canonical.split(":").map(v=>parseInt(v||"0",16));
    if((a===0x2001 && (b<=0x1ff || b===0xdb8)) || a===0x2002 ||
      (a===0x3fff && b<=0xfff))return;
    return 6;
  }catch{return}
}

export async function connectionInfo(headers:Headers, secret:string|undefined, now=Date.now()) {
  const unknown={status:"unknown",checkedAt:new Date(now).toISOString()};
  const auth=headers.get("authorization"), raw=headers.get("x-novin-connection"),
    signature=headers.get("x-novin-signature");
  if(!secret || secret.length<32 || !auth || !raw || raw.length>768 ||
      !signature || !/^[a-f0-9]{64}$/.test(signature))return unknown;
  try {
    const enc=new TextEncoder();
    const key=await crypto.subtle.importKey("raw",enc.encode(secret),{name:"HMAC",hash:"SHA-256"},false,["verify"]);
    const bytes=Uint8Array.from(signature.match(/../g)!,x=>parseInt(x,16));
    if(!await crypto.subtle.verify("HMAC",key,bytes,enc.encode("connection-info-v1\n"+auth+"\n"+raw)))return unknown;
    const {at,ip,country,asn,isp}=JSON.parse(raw);
    if(!Number.isSafeInteger(at)||Math.abs(at-now)>30000||typeof ip!=="string")return unknown;
    const version=publicVersion(ip);
    if(!version)return unknown;
    const region=typeof country==="string" && /^[A-Z]{2}$/.test(country) && country!=="ZZ" &&
      new Intl.DisplayNames("en",{type:"region",fallback:"none"}).of(country) ? country : undefined;
    return {...unknown,status:region?(region==="IR"?"iran":"international"):"unknown",
      ip,version,country:region,
      asn:Number.isSafeInteger(asn) && asn>0 && asn<4294967295 ? asn:undefined,
      isp:typeof isp==="string" && /^[\p{L}\p{M}0-9 .&'()+_-]{1,80}$/u.test(isp)?isp:undefined};
  }catch{return unknown}
}
