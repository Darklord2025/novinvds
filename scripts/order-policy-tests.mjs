import test from "node:test";
import assert from "node:assert/strict";
import { checkVpsQuoteCountries, validateVpsOrder } from "../supabase/functions/_shared/vps-order.ts";
import { parseVpsIdentity } from "../supabase/functions/_shared/vps-identity.ts";
import { variantsFor } from "../src/data/publicCatalog.ts";
import { countriesForOffers } from "../src/data/publicGeography.ts";
import { walletAmount } from "../src/lib/wallet-number.ts";

const linux = {family:"linux",product:"ubuntu",version:"24.04 LTS",edition:""};
const windows = {family:"windows",product:"windows-server",version:"2025",edition:"Standard"};
const router = {family:"appliance",product:"routeros",version:"7.x stable",edition:""};
function line(profile, osSelection, extra={}) {
  const id = "order-vps-" + profile + "-vp1";
  return {id:"vps-"+id,type:"vps",meta:{mode:"virtual",plan:{id},location:"germany-nuremberg",osSelection,...extra}};
}
test("retired Iranian SKUs never reach sales or checkout, old service records remain separate",()=>{
  const options=variantsFor("vps");
  for(const key of ["linux-ir","windows-ir","ir"]) {
    assert.ok(!options.some(v=>v.id==="order-vps-"+key));
    assert.throws(()=>validateVpsOrder(line(key,linux)),/retired/);
  }
});
test("Iran is a location of standard Linux and Windows profiles, never multi-location inventory",()=>{
  const options = variantsFor("vps");
  for (const [profile, os] of [["linux",linux],["windows",windows]]) {
    assert.ok(countriesForOffers(options,profile).some(c=>c.id==="ir"));
    for (const dc of ["asiatech","pishgaman","shatel","afranet"]) {
      const location = "iran-"+dc;
      validateVpsOrder(line(profile,os,{location}));
      assert.throws(()=>validateVpsOrder(line(profile,os,{location,mode:"multilocation"})),/Invalid VPS mode/);
      assert.throws(()=>validateVpsOrder(line("multilocation",os,{location,mode:"multilocation"})),/verified multi-location/);
    }
  }
  assert.ok(!countriesForOffers(options,"multilocation").some(c=>c.id==="ir"));
});
test("checkout locks family, verifies actual image and rejects tampered VPS lines",()=>{
  for(const [profile,os] of [["linux",linux],["windows",windows],["mikrotik",router]]) {
    const valid=line(profile,os);
    validateVpsOrder(valid);
    assert.throws(()=>validateVpsOrder(line(profile,{...os,product:"proxmox"})));
    assert.throws(()=>validateVpsOrder(line(profile,{...os,version:"unknown"})));
    assert.throws(()=>validateVpsOrder(line(profile,os,{hypervisor:"KVM"})));
    assert.throws(()=>validateVpsOrder(line(profile,os,{location:"unknown"})));
    assert.throws(()=>validateVpsOrder(line(profile,os===linux?windows:linux)));
    assert.throws(()=>validateVpsOrder({...valid,type:"domain"}));
    assert.throws(()=>validateVpsOrder({...valid,id:"vps-order-vps-custom-flex"}));
  }
  validateVpsOrder({type:"dedicated",id:"dedicated-hardware"});
  const custom={type:"vps",id:"vps-flex-123",meta:{resources:{cpu:2,ram:4,disk:50},location:"germany-nuremberg",osSelection:linux}};
  validateVpsOrder(custom);
  custom.meta.resources.cpu=-1;
  assert.throws(()=>validateVpsOrder(custom));
});
test("order identity limit matches management and payment accepts only full toman",()=>{
  const identity={hostname:"web.example",displayName:"web",tags:Array.from({length:8},(_,i)=>"tag-"+i)};
  assert.equal(parseVpsIdentity(identity).tags.length,8);
  assert.throws(()=>parseVpsIdentity({...identity,tags:[...identity.tags,"overflow"]}));
  assert.equal(walletAmount("۱٬۰۰۰٬۰۰۰","IRR")/10,walletAmount("100000","TOMAN"));
  assert.equal(walletAmount("1000001","IRR"),0);
});

test("quote currency follows selected VPS datacenter, including split or reordered lines",()=>{
  const ir=line("windows",windows,{location:"iran-shatel"});
  const de=line("linux",linux);
  const usd={countryCode:"de",sourceCurrency:"USD"};
  checkVpsQuoteCountries([ir],[{sourceCurrency:"TOMAN"}]);
  checkVpsQuoteCountries([de],[usd]);
  assert.throws(()=>checkVpsQuoteCountries([ir],[usd]));
  assert.throws(()=>checkVpsQuoteCountries([ir],[{...usd,countryCode:"IR"}]));
  assert.throws(()=>checkVpsQuoteCountries([ir,de],[usd]));
  assert.throws(()=>checkVpsQuoteCountries([ir,de],[{...usd,cartItemId:ir.id}]));
  assert.throws(()=>checkVpsQuoteCountries([ir,de],[{...usd,cartItemId:"other"}]));
  checkVpsQuoteCountries([ir,de],[{...usd,cartItemId:de.id},{cartItemId:ir.id,countryCode:"IR"},{...usd,cartItemId:de.id}]);
});

import {validCartLines} from "../supabase/functions/_shared/cart-lines.ts";
test("cart and checkout reject ambiguous lines, malformed quantities and unsafe totals",()=>{
  const item={id:"vps-1",type:"vps",quantity:1,name:"Linux",period:"Monthly",price:250000};
  assert.ok(validCartLines([item],true));
  assert.ok(validCartLines([{...item,price:undefined}]));
  for (const bad of [[],[null],[item,item],[{...item,id:" "}],[{...item,type:"license"}],
    ...[0,NaN,1.2,-1,"1",Number.MAX_SAFE_INTEGER].map(quantity=>[{...item,quantity}])])
    assert.equal(validCartLines(bad),false);
  assert.equal(validCartLines([{...item,quantity:10000000}],true),false);
  assert.equal(validCartLines([{...item,meta:{serverIdentity:{hostname:"host"}},quantity:2}]),false);
});
