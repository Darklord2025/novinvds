// Local Edge regression. Run only against the Vite development server.
// PLAYWRIGHT_MODULE may point to a local playwright/index.mjs file URL.
// Only synthetic accounts and a fixed test FX rate are used. No hosted calls.
import assert from "node:assert/strict";
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
const {chromium}=await import(process.env.PLAYWRIGHT_MODULE || "playwright");
const port=Number(process.env.OWNER_TEST_PORT || 8093);
assert.ok(Number.isInteger(port)&&port>0&&port<65536);
const origin="http://127.0.0.1:"+port;
const out=join(process.env.OWNER_EVIDENCE || join(tmpdir(),"novin-acceptance"),"/");
mkdirSync(out,{recursive:true});
const browser=await chromium.launch({channel:'msedge',headless:true});try{const open=async(lang='fa',width=1440,mock=true)=>{const page=await browser.newPage({serviceWorkers:"block",viewport:{width,height:960}});page.setDefaultTimeout(25000);await page.route('**/*',r=>{let u=new URL(r.request().url());if(u.origin!==origin || r.request().method()!=='GET')return r.abort();if(mock&&u.pathname.endsWith('/integrations/supabase/client.ts'))return r.fulfill({contentType:'text/javascript',body:`
import { previewSnapshot } from "/src/lib/panel-demo.ts";
const session={user:{id:"local-fixture",email:"sample@example.invalid"}};
const snapshot=previewSnapshot();
snapshot.testFixture=true;
if(location.search.includes('fixture=ipflags')){
  const ips=Array.from({length:6},(_,i)=>'192.0.2.'+(101+i));
  Object.assign(snapshot.services.find(s=>s.id==='MUL-7745'),{ip:ips[0],ips,ipCountries:Object.fromEntries(ips.map((ip,i)=>[ip,['de','de','fr','nl','gb','us'][i]]))});
}
if(location.search.includes("fixture=periods")){
  const date=new Intl.DateTimeFormat("sv-SE",{timeZone:"Asia/Tehran"}).format(Date.now());
  const [year,month]=date.split("-").map(Number);
  snapshot.creditLedgerComplete=new URLSearchParams(location.search).get("full")==="yes";
  snapshot.ledger=[{at:new Date().toISOString(),amountToman:-123456},{at:new Date(Date.UTC(year,month-2,10)).toISOString(),amountToman:-765432}].map((r,i)=>({...snapshot.ledger[0],...r,id:"usage-"+i,status:"confirmed",category:"vps"}));
  snapshot.walletAlerts={monthlySpendingToman:123456,belowThreshold:false,monthlyBudgetReached:false};
}
if(location.search.includes('fixture=labels'))snapshot.settingsScope='user-a';
if(location.search.includes("fixture=labels"))Object.assign(snapshot.services[0],{datacenterId:"IR-1",panelLabel:{alias:"Tehran",color:"green",favorite:true}});
if(location.search.includes("fixture=ops")||location.search.includes("operationId=")){
 snapshot.requests.push({id:"op-test-123",kind:"device-operation",serviceId:"VPS-1234",operation:"restart",createdAt:"2026-10-11T05:00:00Z",status:"completed",deviceHistory:[{status:"completed",at:"2026-10-11T05:03:00Z"}]});
}
if(location.search.includes('fixture=addresses')){
 const size=Number(new URLSearchParams(location.search).get("size"));
 const ips=Array.from({length:size},(_,i)=>(i%2?"2001:db8::":"192.0.2.")+(i+1));
 Object.assign(snapshot.services[0],{ip:ips[0],ips,ipLocations:{[ips[0]]:"Test DC"}});
}
if(location.search.includes('fixture=currency')){
  snapshot.ledger=[100000,500000,1000000,2500000,-500000,0,125050,10000000000].map((amountToman,i)=>({...snapshot.ledger[0],id:String(i+1),description:"QA-"+i,amountToman,originalAmount:amountToman}));
}
snapshot.services.find(s=>s.id==="CLD-2211").billingCycle="Daily";
snapshot.services.find(s=>s.id==="VPS-1234").availableAddonIds=["backup-50","malware","litespeed"];
if(location.search.includes("section=software"))snapshot.services.find(s=>s.id==="HRL-3456").status="suspended";
snapshot.credit={status:"NORMAL",available:500,net:-3500,debt:4000,overdue:0,needed:3500,restricted:false,events:[],rows:[{id:"12345678-1000-4000-8000-111111111111",service_id:"VPS-1234",resource_id:"disk-mock",kind:"disk",starts:"2026-01-01",ends:"2026-01-02",due_at:"2026-01-12",original:4000,outstanding:4000,updated_at:"2026-01-02"}]};
window.mockCalls=[];
snapshot.financeReview=location.search.includes("fixture=reviewer");

export const supabase={auth:{getUser:async()=>({data:{user:session.user}}),getSession:async()=>({data:{session}}),onAuthStateChange:fn=>{queueMicrotask(()=>fn("INITIAL_SESSION",session));return {data:{subscription:{unsubscribe(){}}}}},mfa:{listFactors:async()=>({data:{all:[],totp:[]}}),getAuthenticatorAssuranceLevel:async()=>({data:{currentLevel:'aal1',nextLevel:'aal1'}})}},functions:{invoke:async(name,{body})=>{window.mockCalls.push(body.action);
if(location.search.includes("fixture=funding")&&body.action==="wallet-funding-options-v1")return {data:{verified:true,destinations:["card2card","account","transfer"].map(method=>({method,id:method,bank_name:"Mock bank",beneficiary:"TEST",min_toman:10000,max_toman:10000000})),gateways:[{id:"test",label:"MOCK",min_toman:10000,max_toman:10000000,fee_toman:0}]}};
if(location.search.includes('fixture=ipinfo')&&body.action==="connection-info-v1")return {data:{status:"iran",checkedAt:new Date().toISOString(),ip:"192.0.2.123",country:"IR",version:4}};
if(body.action==="account-audit-v1")return {data:{events:[{at:new Date().toISOString(),action:"login",outcome:"success"}],sessions:[{current:true,browser:"Edge",at:new Date().toISOString()}]}};
if(body.action==='display-currency-v1'){
 if(body.currency)sessionStorage.setItem("mock.fx",body.currency);
 return {data:{currency:sessionStorage.getItem("mock.fx")}};
}if(location.search.includes('fixture=payment')&&body.action==='wallet-funding-options-v1')return {data:{checkoutConfigured:true,cryptoEnabled:false}};
if(location.search.includes('fixture=actions')){
  if(body.action==='hosting-access-v1')return {data:{enabled:['login','ftp']}};
  if(body.action==='device-details-v1'){
    const dedicated=body.serviceId==='DED-9012', windows=body.serviceId==='VPS-5678';
    return {data:{operationsEnabled:true,device:{telemetry:[{at:new Date(Date.now()-7200000).toISOString(),cpuPercent:36,memoryPercent:44},{at:new Date(Date.now()-120000).toISOString(),cpuPercent:96,memoryPercent:78}],state:windows?'stopped':'running',operations:windows?['start']:dedicated?['shutdown']:['restart','stop','shutdown'],consoleModes:[],consoleAvailable:false,changes:[],drives:[],observedAt:new Date().toISOString(),uptimeSeconds:null,datacenterId:'test-dc'}}};
  }
  if(body.action==='device-quote-v1'){
    window.actionTest={id:body.serviceId,operation:body.request.operation};
    return {data:{quoteId:'mock-quote',priceToman:0,expiresAt:new Date(Date.now()+45000).toISOString()}};
  }
}
if(body.action==='server-properties-v1')return {data:{properties:{tags:[],description:""}}};
if(body.action==='server-properties-save-v1'){
  await new Promise(resolve=>setTimeout(resolve,950));
  if(body.properties.description==="failure")return {error:{message:"offline MOCK"}};
  return {data:{properties:body.properties}};
}
if(body.action==='device-details-v1' && ["VPS-1234","VPS-5678","HRL-3456"].includes(body.serviceId) && location.search.includes("section=software")){
  return {data:{operationsEnabled:true,device:{state:"running",datacenterId:"test-dc",uptimeSeconds:null,observedAt:new Date().toISOString(),os:body.serviceId==="VPS-5678"?"Windows Server 2022":"Debian 12",compute:{cores:1,ramMiB:1024},drives:[{attached:true,bytes:15*1024**3}],operations:[],changes:[]}}};
}
if(body.action==='finance-bank-requests-v1')return {data:{merchantStatus:'DISABLED',requests:[{id:'review-mock',kind:'bank-deposit',status:'pending',data:{reference:"TEST-"+"12345678".repeat(6),amountToman:1050000,receipt:{paymentAt:"2026-01-21T11:23:00Z",lastFour:"1234",notes:"ReceiptMOCK".repeat(9)}}}]}};
if(body.action==='finance-debts-v1')return {data:body.userId?snapshot.credit:{total:1,accounts:1,outstanding:4000,overdue:4000,rows:[{...snapshot.credit.rows[0],user_id:"87654321-aaaa-1000-8080-111111111111",account_status:"NORMAL",late_days:2,warning:"unknown"}]}};
if(body.action==='loyalty-status'){
  const tiers=[{id:'base',rank:0,threshold:0,title:{fa:'پایه',en:'Base'}},{id:'silver',rank:1,threshold:50,title:{fa:'نقره‌ای',en:'Silver'}},{id:'gold',rank:2,threshold:150,title:{fa:'طلایی',en:'Gold'}},{id:'platinum',rank:3,threshold:400,title:{fa:'پلاتینیوم',en:'Platinum'}}];
  return {data:{club:{balance:12,qualifying:12,qualifyingDays:365,level:tiers[0],next:tiers[1],tiers,rules:[{event:'purchase',points:1,toman_per_unit:100000,max_points:1000,verifiedCount:2,earned:12}],history:[],claims:[],rewards:[]}}};
}
if(body.action==='ticket-create' && body.context?.issueId==='debt-review'){
  window.disputePayload={department:body.department,debtId:body.context.debtId,issueId:body.context.issueId,message:body.body};
  return {error:{message:"offline MOCK"}};
}
if(name==='account-security')return {data:{expired:false,minutes:60,remainingMs:3600000,required:false}};if(body.action==='snapshot')return {data:structuredClone(snapshot)};if(body.action==='notifications-v1')return {data:{notifications:snapshot.notifications||[]}};return {error:{message:"offline MOCK"}}}}}
`});if(u.pathname==='/api/market-rates')return r.fulfill({json:{usdToman:90000,receivedAt:new Date().toISOString(),fxAsOf:new Date().toISOString(),crypto:[]}});if(u.pathname.startsWith('/api/'))return r.abort();return r.continue()});await page.addInitScript(lang=>{if(!localStorage.getItem('novin.language'))localStorage.setItem('novin.language',lang);localStorage.setItem("nv-theme","dark")},lang);page.on('pageerror',e=>{console.error(e.message.slice(0,120));process.exitCode=1;});return page};
for(const [lang,w] of [['fa',1440],['en',390]]){
  const p=await open(lang,w),fa=lang==='fa';
  async function visit(path,pattern){
    await p.goto(origin+path);
    await p.waitForFunction(source=>new RegExp(source).test(document.body.innerText),pattern.source,{timeout:8000});
    await p.evaluate(()=>document.fonts.ready);
    await p.waitForTimeout(300);
    assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),path);
  }
  async function capture(id){
    await p.screenshot({path:out+id+'-'+lang+'.png'});
    const dir=await p.evaluate(()=>document.documentElement.dir);
    assert.equal(dir,fa?'rtl':'ltr');
  }
  await visit('/user-panel?tab=hosting-management&service=HOST-7890',/HOST-7890|HOST-۷۸۹۰/);
  assert.equal(await p.getByRole('tab').count(),9);
  await capture('hosting');
  await visit('/user-panel?tab=servers',/VPS-1234|VPS-۱۲۳۴/);
  assert.ok(await p.locator('article').count()>=8);
  await capture('services');
  await visit('/user-panel?tab=service-calculator',/NVMe/);
  const dc=p.locator("select:has(option[value='iran-asiatech'])");
  await dc.selectOption('germany-nuremberg');
  const rate=p.getByText(/Rate per USD|نرخ هر دلار/).first();
  await rate.waitFor();
  await p.getByText(/Estimated equivalent|معادل تقریبی/).first().waitFor();
  await rate.scrollIntoViewIfNeeded();
  await capture('calculator-usd');
  await dc.selectOption('iran-shatel');
  await rate.waitFor({state:'hidden'});
  await capture('calculator-iran');
  await visit('/user-panel?tab=order-licenses',/LiteSpeed/);
  assert.equal(await p.getByText(/Coming soon|به‌زودی ارائه می‌شود/).count(),5);
  await capture('licences');
  for(const family of ['linux','windows']){
    await visit('/vps-plans?profile=order-vps-'+family+'&country=ir',/Asiatech|Compute C|Windows C/);
    assert.equal(await p.locator('.nv-country-choices button[aria-pressed=true]').count(),1);
    await capture(family);
  }
  await visit('/vps-plans?profile=order-vps-multilocation&country=ir',/No verified locations|موقعیت تأییدشده‌ای/);
  assert.equal(await p.locator('.nv-configure-area').count(),0);
  await visit('/dedicated-plans?profile=order-dedicated-dc-ir-asiatech&country=ir',/Asiatech|آسیاتک/);
  assert.equal(await p.locator('.nv-country-choices button[aria-pressed=true]').count(),1);
  await capture('dedicated');
  console.log('ACC-001..007 offline checks',lang,w);
  await p.close()
}
{
const p=await open('en');const go=async tab=>{await p.goto(origin+'/user-panel?tab='+tab);await p.waitForTimeout(400)};await go('order-vps-linux');const next=p.getByRole('button',{name:'Next step'});await p.getByText(/^Compute C/).first().click();await next.click();await p.getByText("Shatel",{exact:true}).first().click();await next.click();const sel=p.locator('select');await sel.filter({has:p.locator('option[value="ubuntu"]')}).selectOption("ubuntu");await sel.filter({has:p.locator('option[value="24.04 LTS"]')}).selectOption("24.04 LTS");await next.click();await p.getByRole('button',{name:'Add to cart'}).click();await p.getByRole("dialog").waitFor();
const notice = p.locator(".nv-notice").filter({hasText:"Service added"});
await notice.waitFor();
assert.equal(await notice.evaluate(el=>getComputedStyle(el).borderTopColor),"rgb(16, 185, 129)");
await p.screenshot({path:out+'cart-modal.png'});
await p.getByRole('link',{name:'View cart'}).click();
await p.getByRole("button",{name:/Increase quantity/}).click();
await p.getByLabel("Cart items 2",{exact:true}).waitFor();
await p.reload();
await p.getByLabel("Cart items 2",{exact:true}).waitFor();
await p.screenshot({path:out+'cart.png'});
await p.getByRole("button",{name:"Review order and request quote"}).click();
await p.waitForURL(/tab=checkout/);
await p.reload();
await p.getByRole("heading",{name:"Proforma invoice",exact:true}).first().waitFor();
await p.getByRole("button",{name:"Back",exact:true}).click();
await p.getByRole("button",{name:/Decrease quantity/}).click();
await p.getByLabel("Cart items 1",{exact:true}).waitFor();
await p.getByRole("button",{name:/Remove Virtual/}).click();
await p.getByRole("button",{name:"Order a new service",exact:true}).click();
await p.getByText("Choose a new service",{exact:true}).first().waitFor();
await go('order-vps-linux');
await p.getByText(/^Compute C/).first().click();await next.click();await p.getByText("Shatel",{exact:true}).first().click();await next.click();await sel.filter({has:p.locator('option[value="ubuntu"]')}).selectOption("ubuntu");await sel.filter({has:p.locator('option[value="24.04 LTS"]')}).selectOption("24.04 LTS");await next.click();await p.getByRole('button',{name:'Add to cart'}).click();await p.getByRole("dialog").waitFor();
await p.getByRole('link',{name:"Continue shopping"}).click();
await p.getByText("Choose a new service",{exact:true}).first().waitFor();
assert.equal(new URL(p.url()).searchParams.get("tab"),"order-services");
console.log("MOCK account: both modal routes, count, remove, empty cart, checkout and reload passed");
await p.close();
}

{
  const p=await open("en");
  const currency=p.locator("select:has(option[value='USD'])").first();
  const go=tab=>p.goto(origin+"/user-panel?tab="+tab);
  await go("invoices");
  await p.getByText("INV-1001",{exact:true}).waitFor();
  await currency.selectOption("USD");
  await p.reload();
  await p.getByText("INV-1001",{exact:true}).waitFor();
  assert.equal(await currency.inputValue(),"USD");
  assert.match(await p.locator("body").innerText(),/236,500\s+Toman/);
  await p.screenshot({path:out+"invoices-usd.png"});
  await go("wallet");
  await p.getByText("Usage overview",{exact:true}).waitFor();
  assert.match(await p.locator("body").innerText(),/\$10\.56/);
  await go("servers");
  const card=id=>p.locator("article").filter({hasText:id});
  await card("HOST-1122").getByText(/\$2\.54/).waitFor();
  assert.match(await card("HOST-7890").innerText(),/\$0\.99/);
  assert.match(await card("VPS-1234").innerText(),/\$2\.78/);
  await card("HOST-1122").scrollIntoViewIfNeeded();
  await p.screenshot({path:out+"services-usd.png"});
  await currency.selectOption("TOMAN");
  await card("HOST-1122").getByText(/Toman.*\$2\.54/).waitFor();
  assert.match(await card("VPS-5678").innerText(),/380,000\s+Toman.*\$4\.22/);
  await currency.selectOption("USD");
  assert.match(await card("VPS-5678").innerText(),/\$4\.22.*380,000\s+Toman/);
  await go("dashboard");
  await card("VPS-5678").getByText(/\$4\.22.*380,000\s+Toman/).waitFor();
  assert.match(await card("VPS-1234").innerText(),/\$2\.78/);
  console.log("P0-05 MOCK DE 3800000 IRR => 380000 Toman at 90000 => 4.22 USD; IR equivalent only on explicit USD");
  await p.close();
  console.log("MOCK account: scope of USD, invoice, wallet and preference after reload passed");
}


{
  const p=await open('en',390);
  await p.goto(origin+"/user-panel?tab=servers&fixture=actions");
  for (const [id,label] of [["VPS-1234","Restart"],["VPS-5678","Start"],["DED-9012","Graceful shutdown"],["HRL-3456","Restart"],["CLD-2211","Restart"],["MUL-7745","Restart"],["HOST-7890","FTP accounts"]]){
    const card=p.locator("article").filter({hasText:id});
    await card.getByRole("button",{name:"Operations",exact:true}).click();
    const pop=p.getByRole("dialog",{name:"Service actions"});
    const command=pop.getByRole("button",{name:label,exact:true});
    await command.waitFor();
    await p.waitForFunction(()=>document.querySelector('[aria-label="Service actions"] button:enabled'));
    assert.ok(await command.isEnabled(),id);
    assert.doesNotMatch(await pop.innerText(),/Schedules|Properties|Monitoring|Network and IP/);
    if(id.startsWith("DED")||id.startsWith("HOST")||id==="VPS-5678")assert.doesNotMatch(await pop.innerText(),/Restart|Clone server/);
    await p.screenshot({path:out+id+"-commands.png"});
    if(id==="VPS-1234"){
      await command.click();
      await p.getByText(/Quoted cost/).first().waitFor();
      assert.deepEqual(await p.evaluate(()=>window.actionTest),{id,operation:"restart"});
      await p.keyboard.press("Escape");
      await p.waitForTimeout(300);
    }
    await p.keyboard.press("Escape");
    await pop.waitFor({state:"hidden"});
    assert.equal(new URL(p.url()).searchParams.get("tab"),"servers");
  }
  assert.ok(!await p.evaluate(()=>window.mockCalls.includes("device-confirm-v1")));
  await p.goto(origin+"/user-panel?tab=servers");
  const card=p.locator("article").filter({hasText:"VPS-1234"});
  await card.getByRole("button",{name:"Operations",exact:true}).click();
  const pop=p.getByRole("dialog",{name:"Service actions"});
  await pop.getByText(/Verified device access/).waitFor();
  assert.equal(await pop.locator('button:enabled').count(),0);
  await p.keyboard.press("Escape");
  await card.getByRole("button",{name:"Manage",exact:true}).click();
  await p.getByRole('tab',{name:"Properties",exact:true}).waitFor();
  for(const name of ["Operations","Schedules"]){
    await p.getByRole("tab",{name,exact:true}).click();
    await p.waitForURL(new RegExp("section="+name.toLowerCase()));
    await p.reload();
    await p.getByRole("tab",{name,exact:true,selected:true}).waitFor();
    const content=p.getByRole("tabpanel");
    if(name==="Operations"){
      await content.getByText(/Verified device access/).waitFor();
      await content.getByText("No operations recorded for this device yet.").waitFor();
      await p.setViewportSize({width:1440,height:960});
      const pair=await p.getByLabel("Device runtime",{exact:true}).evaluate(el=>[el.offsetHeight,el.previousElementSibling.offsetHeight]);
      assert.equal(pair[0],pair[1]);
      assert.equal(await content.locator("nav").count(),0);
      assert.equal(await content.getByRole("button",{name:"Start",exact:true}).isEnabled(),false);
    }
  }
  console.log("P0-01 MOCK per-service controls, quote, unverified state, management, schedule");
  await p.close();
}



{
  const p=await open("en");
  await p.goto(origin+"/user-panel?tab=vps-management&service=VPS-1234&section=properties");
  const field=p.locator("textarea").first();
  const color=async(text,rgb)=>{
    const item=p.locator(".nv-notice").filter({hasText:text});
    await item.waitFor();
    assert.equal(await item.evaluate(el=>getComputedStyle(el).borderTopColor),rgb);
  };
  for (const [value,message,rgb] of [["owner-test","Panel properties saved","rgb(16, 185, 129)"],["failure","Request could not be confirmed","rgb(239, 68, 68)"]]){
    await field.fill(value);
    await p.getByRole("button",{name:"Save panel properties",exact:true}).click();
    await color("Submitting request","rgb(168, 85, 247)");
    await color(message,rgb);
    await p.waitForTimeout(300);
    await p.screenshot({path:out+"properties-"+value+".png"});
  }
  assert.equal(await p.evaluate(()=>window.mockCalls.filter(a=>a==="server-properties-save-v1").length),2);
  console.log("MOCK account: form submit, processing, confirmed save and rejected save");
  await p.close();
}


{
  const p=await open("en");
  await p.goto(origin+"/user-panel?tab=vps-management&service=VPS-1234&section=software");
  const button=name=>p.getByRole("button",{name:"Check installation "+name,exact:true});
  await button("Caddy").waitFor();
  assert.ok(await button("Caddy").isEnabled());
  assert.ok(await button("WordPress").isDisabled());
  const target=p.getByRole("combobox",{name:/Installation server/});
  assert.equal(await target.count(),0);
  assert.equal(await p.locator("[data-market-target]").getAttribute("data-market-target"),"VPS-1234");
  await button("Caddy").scrollIntoViewIfNeeded();
  await p.screenshot({path:out+"applications.png"});
  await p.goto(origin+"/user-panel?tab=vps-management&service=VPS-5678&section=software");
  await p.locator('[data-market-target="VPS-5678"]').waitFor();
  assert.equal(await target.count(),0);
  await p.getByText("OS outside reference profile",{exact:true}).first().waitFor();
  assert.ok(await button("Caddy").isDisabled());
  assert.equal(await p.evaluate(()=>window.mockCalls.includes("device-quote-v1")),false);
  await p.goto(origin+"/user-panel?tab=order-modules");
  await p.getByRole("combobox",{name:"Target service"}).selectOption("VPS-1234");
  assert.equal(await p.getByRole("checkbox").count(),1);
  await p.getByRole("checkbox").check();
  await p.getByRole("combobox",{name:"Target service"}).selectOption("VPS-5678");
  assert.ok(await p.getByRole("button",{name:"Add selected add-ons to cart"}).isDisabled());
  await p.close();
  console.log("MOCK applications: hardware, OS, suspension, license and target change checked");
}


for(const [lang,width] of [["en",390],["fa",1440]]) {
  const p=await open(lang,width);
  await p.goto(origin+"/user-panel?tab=loyalty");
  const progress=p.getByRole("progressbar");
  await progress.waitFor();
  assert.equal(await progress.getAttribute("aria-valuenow"),"12");
  assert.equal(await progress.getAttribute("aria-valuemax"),"50");
  const counts=p.getByText(/Verified activities|فعالیت تأییدشده/).first();
  await counts.waitFor();
  assert.match(await counts.innerText(),lang==="en"?/2.*12/:/۲.*۱۲/);
  assert.match(await p.locator(".nv-club-tier-platinum").innerText(),lang==="en"?/400/:/۴۰۰/);
  await counts.scrollIntoViewIfNeeded();
  await p.screenshot({path:out+"club-"+lang+".png"});
  assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
  assert.equal(await p.evaluate(()=>window.mockCalls.includes("loyalty-claim")),false);
  await p.close();
  console.log("MOCK club rules, level, threshold and qualifying activity",lang);
}

{
  const p=await open("en");
  await p.goto(origin+"/user-panel?tab=wallet");
  await p.locator("summary").filter({hasText:"VPS-1234"}).click();
  await p.getByRole("link",{name:"Dispute charge"}).click();
  const id="12345678-1000-4000-8000-111111111111";
  await p.getByText(id,{exact:true}).waitFor();
  await p.reload();
  await p.getByText(id,{exact:true}).waitFor();
  const send=p.getByRole("button",{name:"Create ticket",exact:true});
  assert.ok(await send.isDisabled());
  await p.getByRole("textbox",{name:"Your message"}).fill("Please review this disk charge");
  assert.ok(await send.isEnabled());
  await p.screenshot({path:out+"charge-dispute.png"});
  const address=p.url();
  await send.click();
  await p.waitForFunction(()=>window.disputePayload);
  assert.deepEqual(await p.evaluate(()=>window.disputePayload),{department:"billing",debtId:id,issueId:"debt-review",message:"Please review this disk charge"});
  assert.ok(!await p.evaluate(()=>window.mockCalls.includes("debt-pay-v1")));
  await p.goto(address.replace(id,"22345678-1000-4000-8000-111111111111"));
  await p.getByText("The linked charge is unavailable for this account.",{exact:true}).waitFor();
  assert.equal(await send.count(),0);
  await p.close();
  console.log("MOCK account: reload dispute, edit message, bound request and unavailable charge");
}
for (const lang of ['fa','en']){
  const p=await open(lang,360);
  await p.goto(origin+'/user-panel?tab=finance-bank');
  await p.getByText(/This page is available to authorized|این صفحه فقط برای کارمند/).waitFor();
  assert.ok(!(await p.evaluate(()=>window.mockCalls.includes("finance-bank-requests-v1"))));
  await p.goto(origin+'/user-panel?tab=finance-bank&fixture=reviewer');
  await p.getByRole('button',{name:/Open request|باز کردن درخواست/}).click();
  await p.getByRole('button',{name:/^Search$|^جست‌وجو$/}).click();
  await p.locator('article button').filter({hasText:"VPS-"}).first().click();
  await p.locator('main details').first().waitFor({state:"attached"});
  await p.evaluate(()=>document.fonts.ready);
  await p.getByRole('button',{name:/Open request|باز کردن درخواست/}).scrollIntoViewIfNeeded();
  await p.screenshot({path:out+'staff-'+lang+'.png'});
  const overflow=await p.locator("main").evaluate(el=>el.scrollWidth-el.clientWidth);
  assert.equal(overflow,0,"Mobile review must keep the entire reference visible");
  console.log("MOCK mobile reviewer and denied customer",lang,overflow);
  assert.ok(await p.getByRole('button',{name:/Approve review|تأیید بررسی/}).isDisabled());
  await p.close();
}
for (const lang of ['fa','en']){
  const p=await open(lang,390);
  const fa=lang==="fa";
  for(const name of ["transactions","wallet-usage"]){
    const usage=name==="wallet-usage";
    await p.goto(origin+"/user-panel?tab="+name);
    const table=p.locator("main .nv-ledger");
    await table.locator("tbody tr").first().waitFor();
    await p.evaluate(()=>document.fonts.ready);
    assert.ok(await table.evaluate(el=>el.scrollWidth<=el.clientWidth+1));
    assert.equal(await table.locator("tbody tr").count(),usage?3:4);
    assert.ok(await table.locator("tbody tr").first().locator("td").last().isVisible());
    assert.equal(await table.locator("tbody tr").first().locator(".nv-ledger-label:visible").count(),usage?5:6);
    await p.screenshot({path:out+name+'-mobile-'+lang+'.png'});
    const exporting=p.waitForEvent('download');
    await p.getByRole('button',{name:usage?/^Download report$|^دانلود گزارش$/:/Export transactions|دانلود گزارش تراکنش/}).click();
    const download=await exporting;
    assert.equal(download.suggestedFilename(),name+'.csv');
    const csv=(await import('node:fs')).readFileSync(await download.path(),'utf8');
    assert.equal(csv.trim().split(/\r?\n/).length,usage?4:5);
    assert.ok(csv.includes(fa?'وضعیت':'Status'));
    if(usage){
      await p.evaluate(()=>{const popup=window.open.bind(window);window.open=(...args)=>{const win=popup(...args);win.print=()=>win.document.body.dataset.requested=(win.document.body.dataset.requested||'')+'y';return win}});
      const popup=p.waitForEvent('popup');
      await p.getByRole('button',{name:/Print report|چاپ گزارش/}).click();
      const report=await popup;
      await report.locator("body[data-requested=y]").waitFor({timeout:5000});
      assert.equal(await report.locator('table tr').count(),4);
      assert.equal(await report.locator('html').getAttribute('dir'),fa?'rtl':'ltr');
      await report.locator("img").dispatchEvent("load");
      assert.equal(await report.locator("body").getAttribute("data-requested"),"y");
      await report.close();
    }
    await p.setViewportSize({width:1440,height:960});
    assert.equal(await table.locator(".nv-ledger-label:visible").count(),0);
    assert.ok(await table.evaluate(el=>el.scrollWidth<=el.clientWidth+1));
    await p.setViewportSize({width:390,height:960});
    console.log("MOCK ledger",lang,name,"layout and CSV passed");
  }
  await p.close();
}
for(const [lang,w] of [["fa",390],["en",1440]]) {
  const page=await open(lang,w);
  for(const [tab,head] of [["order-dedicated",/Dedicated server configuration request|درخواست کانفیگ سرور اختصاصی/],["order-vps",/Order a VPS|سفارش سرور مجازی/]]){
    await page.goto(origin+"/user-panel?tab="+tab);
    await page.getByText(head).first().waitFor();
    await page.reload();
    await page.getByText(head).first().waitFor();
    assert.equal(new URL(page.url()).searchParams.get("tab"),tab);
    assert.ok(await page.locator("main").evaluate(el=>el.clientWidth+1>=el.scrollWidth));
    await page.screenshot({path:out+tab+'-'+lang+'.png'});
  }
  await page.close();
  console.log("MOCK account order roots and refresh",lang);
}
{
const p=await open("en",1480);
for(const tab of ["dashboard","servers"]){
 await p.goto(origin+"/user-panel?tab="+tab);
 const rows=p.locator("[data-service-footer]");
 await rows.first().waitFor();
 await p.evaluate(()=>document.fonts.ready);
 const measures=()=>rows.evaluateAll(items=>items.map(i=>{const box=i.closest("article").getBoundingClientRect();return [Math.round(box.y),box.height,Math.round(i.querySelector("button").getBoundingClientRect().bottom)]}));
 const compare=async()=>{const cards=await measures();assert.ok(cards.length>=8);for(const [y,h,b] of cards)for(const [other,oh,ob] of cards)if(y===other){assert.ok(Math.abs(h-oh)<=1);assert.ok(Math.abs(b-ob)<=1,JSON.stringify(cards))}};
 await compare();
 const badge=p.locator("article [data-ip-badge]").first();
 await badge.scrollIntoViewIfNeeded();
 await p.evaluate(()=>Promise.all(document.getAnimations().filter(a=>a.effect.getTiming().iterations!==Infinity).map(a=>a.finished.catch(()=>{}))));
 const before=await measures();
 await badge.click();
 await p.getByText("2001:db8::20",{exact:true}).waitFor();
 assert.deepEqual(await measures(),before);
 await p.keyboard.press("Escape");
 await rows.first().evaluate(el=>el.closest("article").scrollIntoView());
 await p.screenshot({path:out+tab+"-aligned.png"});
 console.log("P0-02",tab,await measures());
 const filters=p.getByRole("group",{name:"Service type filter"});
 await filters.waitFor();
 assert.doesNotMatch(await filters.innerText(),/Network services/);
 assert.match(await filters.innerText(),/Licen/);
 console.log("P0-06",tab,"network filter absent");
}
await p.close();
}
for(const lang of ['fa','en']){
  const p=await open(lang,1440);
  await p.addInitScript(()=>sessionStorage.setItem("novin.cart.v1",JSON.stringify([{id:"quote-test",type:"vps",name:"Compute C1",price:299000,quantity:1,period:"Monthly",meta:{country:"de"}}])));
  await p.goto(origin+"/user-panel?tab=checkout&fixture=payment");
  await p.getByRole("button",{name:/ادامه به بررسی پرداخت|Continue to payment review/}).click();
  const group=p.getByRole('radiogroup').last(),radios=group.getByRole('radio');
  await p.waitForFunction(()=>document.querySelector('[role=radio]:enabled'));
  assert.equal(await radios.count(),5);
  assert.ok(await radios.last().isDisabled());
  for(const w of [1440,390]){
    await p.setViewportSize({width:w,height:930});
    await group.scrollIntoViewIfNeeded();
    const geometry=await group.evaluate(el=>[...el.querySelectorAll("label")].map(l=>[l,...l.children].map(c=>c.getBoundingClientRect().x)));
    const sign=lang==="fa"?-1:1;
    if(w>400)assert.ok(sign*(geometry[1][0]-geometry[0][0])>0);
    for(const [,r,i,t] of geometry)assert.ok(sign*(i-r)>0 && sign*(t-i)>0,JSON.stringify(geometry));
    await p.screenshot({path:out+"payment-"+lang+w+".png"});
  }
  await radios.first().click();
  const key=lang==="fa"?"ArrowLeft":"ArrowRight";await p.keyboard.down(key);await p.waitForTimeout(120);await p.keyboard.up(key);
  await p.waitForTimeout(200);
  assert.equal(await radios.nth(1).getAttribute('aria-checked'),'true');
  await p.close();
  console.log("P0-03 payment positions, keyboard, disabled USDT",lang);
}
for (const mock of [true,false]){
 const p=await open("fa",1440,mock);
 p.setDefaultTimeout(18000);
 await p.addInitScript(()=>sessionStorage.setItem(location.pathname.startsWith('/__review/')?"novin.review.cart.v1":"novin.cart.v1",JSON.stringify([{id:"vps-c1",type:"vps",name:"سرور مجازی — C1",price:299000,quantity:1,period:"ماهانه",meta:{plan:{name:"C1"},location:"germany-nuremberg"}}])));
 await p.goto(origin+(mock?"/user-panel?tab=cart":"/__review/index.html?mode=panel&lang=fa&tab=cart"));
 await p.getByRole("button",{name:"Switch to English"}).first().click();
 for(const step of [0,1]){
  if(step)await p.reload();
  await p.getByRole("heading",{name:"Shopping cart",exact:true}).waitFor();
  await p.getByText("Virtual server — C1",{exact:true}).waitFor();
  assert.equal(await p.evaluate(()=>document.documentElement.lang+"-"+document.documentElement.dir),"en-ltr");
  const remaining=await p.evaluate(()=>document.body.innerText.split("\n").filter(t=>/[آ-ی]/.test(t)&&!t.includes("فارسی")));
  assert.deepEqual(remaining.filter(t=>!mock||!["کاربر نمونه","ک"].includes(t)),[]);
 }
 await p.screenshot({path:out+"switch-"+(mock?"account":"preview")+".png"});
 console.log("P0-04 language switch + reload, cart",mock?"MOCK":"DEMO");
 await p.close();
}
for (const lang of ['fa','en']){
 const p=await open(lang,lang==="en"?390:1440);
 await p.goto(origin+"/user-panel?tab=dashboard");
 await p.getByRole("button",{name:/Account menu|منوی حساب کاربری/}).first().click();
 await p.getByText(/Connection location unknown|موقعیت اتصال نامشخص/).first().click();
 const dialog=p.getByRole('dialog');
 await dialog.getByText(/Public IP|آی‌پی عمومی/).waitFor();
 await p.screenshot({path:out+"connection-"+lang+".png"});
 assert.equal(await p.evaluate(()=>window.mockCalls.filter(a=>a==="connection-info-v1").length),1);
 await dialog.getByRole("button",{name:/Security and sign-in history|امنیت و سابقه ورود/}).click();
 await p.waitForURL(/tab=security/);
 await p.close();
 console.log("PROPOSAL-01 unknown state, security route MOCK",lang);
}
if(process.env.OWNER_CHECK_ENGLISH==="1"){
  const p=await open("en",1440,false);
  const screens=[];
  const tabs="servers dashboard wallet wallet-usage financial-overview invoices notifications profile loyalty order-modules order-licenses vps-management&service=VPS-1234 dedicated-management&service=DED-9012 hourly-management&service=HRL-3456 cloud-management&service=CLD-2211 multilocation-management&service=MUL-7745 hosting-management&service=HOST-7890 transactions order-vps-linux tickets affiliate downloads security wallet-topup knowledge-base service-calculator order-dedicated-europe".split(" ");
  const inspect=async(tab,section)=>{
    const trace=await p.locator("main").evaluate(main=>{
      const labels=[...main.querySelectorAll("[title],[aria-label],[placeholder],option")].flatMap(el=>
        [el.getAttribute("title"),el.getAttribute("aria-label"),el.getAttribute("placeholder"),el.tagName==="OPTION"?el.textContent:""]);
      return {
        heading:main.querySelector("h1,h2,h3")?.textContent,
        leftovers:[main.innerText,...labels].join("\n").split("\n").filter(t=>/[آ-ی]/.test(t)&&t.trim()!=="فارسی"),
        overflow:main.scrollWidth-main.clientWidth
      };
    });
    screens.push({tab,section,...trace});
    assert.ok(trace.heading && trace.overflow<=1,tab+" heading or overflow");
    assert.deepEqual(trace.leftovers,[],tab+" section "+section);
  };
  for(const tab of tabs){
    await p.goto(origin+"/__review/index.html?mode=panel&lang=en&tab="+tab);
    await p.locator("main").getByRole("heading").first().waitFor();
    await p.evaluate(()=>document.fonts.ready);
    await p.waitForTimeout(300);
    await inspect(tab,0);
    if(/^(vps-management|hosting-management|profile)/.test(tab)){
      const opts=p.getByRole("tab");
      const size=await opts.count();
      for(let j=1;j<size;j++){
        await opts.nth(j).click();
        await p.waitForTimeout(180);
        await inspect(tab,j);
      }
    }
    await p.setViewportSize({width:390,height:840});
    await p.waitForTimeout(150);
    await inspect(tab,"mobile");
    await p.setViewportSize({width:1440,height:960});
  }
  (await import("node:fs")).writeFileSync(out+"scan.json",JSON.stringify(screens,null,2));
  console.log("P0-04 DEMO English/overflow checks",screens.length);
  await p.close();
}
{
const p=await open('en',1440,true);
p.setDefaultTimeout(15500);
await p.route('**/api/market-rates',r=>r.fulfill({json:{usdToman:90000,receivedAt:new Date().toISOString(),fxAsOf:new Date(Date.now()-86400000*4).toISOString(),crypto:[]}}));
await p.goto(origin+'/user-panel?tab=servers');
const currency=p.locator("select:has(option[value='USD'])").first();
await currency.selectOption('USD');
const card=p.locator('article').filter({hasText:'VPS-5678'});
await card.getByText(/USD rate unavailable/).waitFor();
assert.doesNotMatch(await card.innerText(),/\$4\.22/);
assert.match(await card.innerText(),/380,000\s+Toman/);
await p.screenshot({path:out+'expired.png'});
console.log("MOCK expired rate suppressed");await p.close();
}
if(process.env.OWNER_CHECK_FX==="1"){
const fs=await import('node:fs');
const cases=[];
for (const lang of ['en','fa'])for(const width of [1440,390])for(const dark of [true,false]){
 const p=await open(lang,width);p.setDefaultTimeout(20000);
 await p.addInitScript(d=>localStorage.setItem('nv-theme-settings',JSON.stringify({mode:d?'dark':'light',darkStart:"18:00",darkEnd:"07:00"})),dark);
 let state='valid';
 await p.route('**/api/market-rates',r=>state==='offline'?r.abort():r.fulfill({json:{usdToman:100000,fxAsOf:new Date(Date.now()-(state==='expired'?3*86400000:0)).toISOString(),receivedAt:new Date().toISOString(),crypto:[]}}));
 await p.goto(origin+'/user-panel?tab=transactions&fixture=currency');
 const control=p.locator('select:has(option[value="USD"])').first();
 const amounts=()=>p.locator("tbody tr td:nth-child(5) bdi").allTextContents();
 const read=async()=>{await p.getByText('QA-0',{exact:true}).waitFor();return (await amounts()).map(t=>t.replace(/[\u2066\u2069]/g,''))};
 const values=[100000,500000,1000000,2500000,-500000,0,125050,10000000000];
 const digits=x=>lang==='fa'?x.replace(/\d/g,d=>'۰۱۲۳۴۵۶۷۸۹'[+d]):x;
 const tomans=values.map(x=>digits(x.toLocaleString("en-US"))+'\u00a0'+(lang==='fa'?'تومان':'Toman'));
 const usd=['$1.00','$5.00','$10.00','$25.00','-$5.00','$0.00','$1.25','$100,000.00'].map(digits);
 const key=lang+width+(dark?'dark':'light');
 const before=await read();assert.deepEqual(before,tomans);assert.equal(await p.locator('html').evaluate(x=>x.classList.contains('dark')),dark);
 await p.screenshot({path:out+key+'-toman.png'});
 await control.selectOption('USD');
 await p.waitForTimeout(300);
 const after=await read();assert.deepEqual(after,usd);await p.screenshot({path:out+key+'-usd.png'});
 await p.reload();assert.deepEqual(await read(),usd);
 await p.evaluate(()=>localStorage.removeItem("novin.displayCurrency"));
 await p.reload();await p.waitForFunction(()=>document.querySelector('select:has(option[value="USD"])')?.value==='USD');assert.deepEqual(await read(),usd);
 for (state of ['expired','offline']){
  await p.reload();assert.deepEqual(await read(),tomans);assert.equal(await control.inputValue(),'USD');
  await p.getByRole('button',{name:/Expired or invalid|Rate source unavailable|نامعتبر|ارتباط با منبع/}).first().waitFor();
 }
 state='valid';await p.getByRole('button',{name:/Rate source unavailable|ارتباط با منبع/}).first().click();
 await p.getByRole('button',{name:/Refresh rate|تازه‌سازی نرخ/}).click();await p.waitForTimeout(350);assert.deepEqual(await read(),usd);
 cases.push({key,before,after,expiredAndOffline:'original',reload:true});fs.writeFileSync(out+'currency.json',JSON.stringify(cases,null,2));
 await p.close();console.log(key,'passed');
}
}
if(process.env.OWNER_CHECK_IP==="1"){
const fs=await import("node:fs"),results=[];
for(const [width,lang,dark] of [[1440,"fa",false],[390,"en",true],[1440,"en",true],[390,"fa",false]]){
 const p=await open(lang,width);p.setDefaultTimeout(20000);
 await p.context().grantPermissions(['clipboard-read','clipboard-write'],{origin});
 await p.addInitScript(d=>localStorage.setItem("nv-theme-settings",JSON.stringify({mode:d?"dark":"light",darkStart:"18:00",darkEnd:"07:00"})),dark);
 for(const tab of ["dashboard","servers"])for(const count of [1,2,5,10,50]){
  const key=tab+width+lang+"-"+count;
  await p.goto(origin+"/user-panel?tab="+tab+"&fixture=addresses&size="+count);
  const primary=p.locator('[data-service-ips="VPS-1234"]');
  await primary.waitFor();await p.evaluate(()=>document.fonts.ready);
  await primary.evaluate(el=>el.scrollIntoView({block:"center",behavior:"instant"}));await p.evaluate(()=>Promise.all(document.getAnimations().filter(a=>a.effect.getTiming().iterations!==Infinity).map(a=>a.finished.catch(()=>{}))));await p.waitForTimeout(300);
  const badge=primary.locator("[data-ip-badge]");
  const rects=()=>p.locator('[data-service-footer]').evaluateAll(footers=>footers.map(el=>{
    const rect=node=>{const {x,y,width,height}=node.getBoundingClientRect();return [x,y,width,height]};
    return [rect(el.closest("article")),...[...el.querySelectorAll("button")].map(rect)];
  }));
  const r1=await rects();assert.ok(r1.length>=8);
  assert.equal(await badge.count(),count===1?0:1);
  assert.equal(await primary.locator("bdi").first().innerText(),"192.0.2.1");
  const capture=count===50||count===5;
  if(capture)await p.screenshot({path:out+key+"-closed.png"});
  const list=p.locator("[data-ip-list]");
  if(count>1){
   await badge.click();await list.waitFor();await p.waitForTimeout(580);
   assert.equal(await list.locator(":scope > div").count(),count);
   assert.equal(await list.locator("bdi[dir=ltr]").count(),count*2);
   const bounds=await list.evaluate(el=>{const {x,y,right,bottom,height}=el.closest('[role=dialog]').getBoundingClientRect();return {x,y,right,bottom,height,scroll:el.scrollHeight>el.clientHeight}});
   assert.ok(bounds.x>=0&&bounds.y>=0&&bounds.bottom<=960&&bounds.right<=width&&bounds.height<=280,JSON.stringify(bounds));
   if(count===50)assert.ok(bounds.scroll);
  }
  const r2=await rects();
  assert.deepEqual(r2,r1,key);
  if(capture)await p.screenshot({path:out+key+"-open.png"});
  results.push({key,count,before:r1,after:r2,maxDeltaPx:Math.max(...r1.flat(2).map((v,i)=>Math.abs(v-r2.flat(2)[i])))});
  fs.writeFileSync(out+"measurements.json",JSON.stringify(results));
  if(count>1){
    if(count===5){
      await list.locator("button").first().click();
      assert.equal(await p.evaluate(()=>navigator.clipboard.readText()),"192.0.2.1");
      await p.getByRole("button",{name:/Copy all IPs|کپی همه نشانی‌ها/}).click();
      assert.deepEqual((await p.evaluate(()=>navigator.clipboard.readText())).split(/\r?\n/),["192.0.2.1","2001:db8::2","192.0.2.3","2001:db8::4","192.0.2.5"]);
    }
    if(count===10)await p.mouse.click(5,5);else await p.keyboard.press("Escape");
    await list.waitFor({state:"detached"});
  }
  console.log(key,"delta 0");
 }
 await p.close();
}
}
if(process.env.OWNER_CHECK_CONNECTION){const p=await open("en");await p.goto(origin+"/user-panel?tab=dashboard&fixture=ipinfo");await p.getByRole("button",{name:"Account menu"}).first().click();await p.getByText(/Connected from Iran/).first().click();const modal=p.getByRole("dialog");await modal.getByText(/192\.0\.2/).first().waitFor(); assert.doesNotMatch(await modal.innerText(),/192\.0\.2\.123/);await modal.getByRole("button",{name:"Active sessions"}).click();await p.getByRole('tab',{name:"Active sessions",selected:true}).waitFor();await p.close();console.log("passed")}
if(process.env.OWNER_CHECK_VERSION){const p=await open('en');await p.goto(origin+'/user-panel?tab=dashboard'); await p.getByText('DEV · MOCK').click();await p.getByText('Backend · Test data').waitFor();await p.locator("code, .select-all").filter({hasText:/^[a-f0-9]{40}$/}).first().waitFor();console.log(await p.getByRole('dialog').innerText());await p.screenshot({path:out+'version.png'});await p.close();}
if(process.env.OWNER_CHECK_OPS){const p=await open('en');await p.goto(origin+"/user-panel?tab=servers&fixture=ops");await p.getByText("Operations center").click();await p.getByText("op-test-123",{exact:true}).waitFor();await p.getByText(/Ended ·/).waitFor();await p.screenshot({path:out+'operations.png'});await p.getByText("Follow up via ticket").click();await p.locator('textarea').first().waitFor();assert.match(await p.locator('textarea').first().inputValue(),/op-test-123/);await p.close();}
if(process.env.OWNER_CHECK_LABELS){const p=await open('en');await p.goto(origin+'/user-panel?tab=servers&fixture=labels');await p.getByLabel('Country',{exact:true}).selectOption('ir');await p.getByLabel('Datacenter',{exact:true}).selectOption('IR-1');assert.equal(await p.locator('[data-service-footer]').count(),1);await p.getByRole('button',{name:/Favorites/}).click();const q=p.getByPlaceholder('Search services…');await q.fill('Tehran');await p.getByText('Tehran',{exact:true}).first().waitFor();await q.fill('VPS-۱۲۳۴');assert.equal(await p.locator('[data-service-footer]').count(),1);await p.screenshot({path:out+'labels.png'});await p.goto(origin+'/user-panel?tab=vps-management&service=VPS-1234&section=properties');await p.getByLabel('Alias').fill('Prod');await p.getByLabel('Label color').selectOption('rose');await p.getByLabel('Favorite',{exact:true}).check();await p.getByRole('button',{name:'Save panel properties'}).click();await p.getByText(/Panel properties saved/).first().waitFor();assert.equal(await p.getByLabel('Alias').inputValue(),'Prod');await p.close();console.log("labels OK")}
if(process.env.OWNER_CHECK_SEARCH){const p=await open("en",390); p.setDefaultTimeout(45000);await p.goto(origin+"/user-panel?tab=dashboard&fixture=addresses&size=5");await p.getByRole("button",{name:"Search panel"}).waitFor();await p.keyboard.press("Control+k");await p.getByRole("combobox").first().fill("2001:db8::۴");const item=p.getByRole("option").filter({hasText:"VPS-1234"});await item.waitFor();await p.screenshot({path:out+"search.png"});await item.click();await p.waitForURL(/tab=vps-management/);assert.equal(new URL(p.url()).searchParams.get("service"),"VPS-1234");await p.getByRole("button",{name:"Search panel"}).click();await p.getByRole("option").filter({hasText:/Dashboard/}).first().click();await p.locator('[data-service-ips]').first().waitFor();console.log("Ctrl K navigation OK");await p.close();}
if(process.env.OWNER_CHECK_DEMO_IP==="1"){const fs=await import('node:fs');const p=await open('fa',1480,false);p.setDefaultTimeout(35000);
await p.goto(origin+'/user-panel');await p.waitForURL(/\/auth/);console.log('signed-out redirect',new URL(p.url()).pathname);
const rows=[];
for(const tab of ['dashboard','servers']){
 await p.goto(origin+'/__review/index.html?mode=panel&lang=fa&tab='+tab);
 const badge=p.locator('[data-service-ips="MUL-7745"] button');
 await badge.waitFor();await p.evaluate(()=>document.fonts.ready);await badge.evaluate(e=>e.scrollIntoView({block:'center'}));await p.waitForTimeout(800);
 const positions=()=>p.locator('[data-service-footer]').evaluateAll(items=>items.map(el=>[el.closest('article'),...el.querySelectorAll('button')].map(e=>{const b=e.getBoundingClientRect();return [b.x,b.y,b.width,b.height]})));
 const before=await positions();await p.screenshot({path:out+"preview-"+tab+'-closed.png'});await badge.click();const list=p.locator('[data-ip-list]');await list.waitFor();await p.waitForTimeout(500);const after=await positions();assert.deepEqual(before,after);await p.screenshot({path:out+"preview-"+tab+'-open.png'});rows.push({tab,before,after});console.log('preview',tab,before.length);
 await p.keyboard.press('Escape');await list.waitFor({state:'detached'});
}
fs.writeFileSync(out+'preview.json',JSON.stringify(rows));
await p.getByText("DEV · DEMO").click();await p.locator("footer").waitFor();await p.waitForTimeout(2200);await p.screenshot({path:out+'preview-version.png'});await p.close();
const q=await open('en',1480);await q.goto(origin+'/user-panel?tab=servers&fixture=addresses&size=5');const all=q.locator('[data-ip-badge]');await all.first().click();await q.locator('[data-ip-list]').waitFor();await all.last().click();await q.getByText('2001:db8::20',{exact:true}).waitFor();assert.equal(await q.locator('[data-ip-list]').count(),1);console.log('second service OK');await q.close()}
if(process.env.OWNER_CHECK_FUNDING){for(const lang of ['fa','en']){
 const p=await open(lang);p.setDefaultTimeout(40000);
 await p.route('**/api/market-rates',r=>r.fulfill({json:{usdToman:100000,fxAsOf:new Date().toISOString(),receivedAt:new Date().toISOString(),crypto:[]}}));
 await p.goto(origin+'/user-panel?tab=wallet-topup&fixture=funding');
 const input=p.locator('#funding-amount'),methods=p.locator('[name=funding-method]'),rial=p.locator('[data-gateway-rial]');
 await methods.nth(3).waitFor();
 assert.equal(await p.locator('option[value=IRR]').count(),0);
 await p.getByRole("button",{name:/^۲۵۰,۰۰۰|^250,000/}).first().click();
 const value=()=>input.inputValue().then(s=>s.replace(/[۰-۹]/g,d=>'۰۱۲۳۴۵۶۷۸۹'.indexOf(d)).replace(/[٬,]/g,''));
 assert.equal(await value(),'250000');
 await methods.nth(3).check();await rial.waitFor();
 assert.match(await rial.innerText(),/2,500,000|۲٬۵۰۰٬۰۰۰/);
 await input.fill('٣٥٠٠٠٠');assert.match(await rial.innerText(),/3,500,000|۳٬۵۰۰٬۰۰۰/);
 await input.fill('۵۰٠00۰');assert.equal(await value(),'500000');
 await input.fill('-25');assert.equal(await input.getAttribute("aria-invalid"),"true");
 await p.getByRole('button',{name:/^Clear$|پاک‌کردن/}).click();assert.equal(await value(),'');
 await input.pressSequentially("250000",{delay:55});assert.equal(await value(),'250000');
 for(const i of [0,1,2]){await methods.nth(i).check();assert.equal(await rial.count(),0);assert.equal(await value(),'250000')}
 await methods.nth(3).check();
 const currency=p.locator('select:has(option[value=USD])').first();
 for(const c of ['TOMAN','USD']){
  await currency.selectOption(c);assert.equal(await value(),'250000');assert.match(await rial.innerText(),/2,500,000|۲٬۵۰۰٬۰۰۰/);
  if(c==='USD')await p.getByRole("button",{name:/\$2\.50|\$۲\.۵۰/}).first().waitFor();
  for(const w of [360,390,768,1024,1366,1440,1920]){
   await p.setViewportSize({width:w,height:940});await p.waitForTimeout(170);
   const overflow=await p.locator('main').evaluate(el=>el.scrollWidth-el.clientWidth);assert.ok(overflow<=1,String(w)+":"+overflow);
   if([360,768,1440].includes(w))await p.screenshot({path:out+lang+c+w+".png"});
  }
 }
 await p.goto(origin+'/user-panel?tab=servers');
 const ir=p.locator('article').filter({hasText:'VPS-1234'});await ir.getByText(/\$2\.50|\$۲\.۵۰/).waitFor();
 await currency.selectOption('TOMAN');assert.doesNotMatch(await ir.innerText(),/\$/);
 console.log(lang,'IRR, input, seven widths, FX and Iran OK');await p.close();
}}
if(process.env.OWNER_CHECK_SERVICES){
for(const [lang,w] of [["en",1440],["fa",360],["en",768],["fa",1024],["en",390],["fa",1366],["fa",1920]]){
const p=await open(lang,w,true),fa=lang==="fa";
p.setDefaultTimeout(16000);
const b=(name)=>p.getByRole("button",{name,exact:true});
await p.goto(origin+"/user-panel?tab=servers&fixture=labels");
await p.locator("article:has([data-service-footer])").first().waitFor();
const shot=async label=>{await p.waitForTimeout(380);await p.screenshot({path:out+label+w+".png"});assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth && document.getElementById("panel-main").scrollWidth<=document.getElementById("panel-main").clientWidth+1),label+w)};
await shot("cards");
await b(fa?"تنظیم کارت":"Customize cards").click();
const id=p.getByRole("checkbox",{name:fa?"شناسه":"ID",exact:true});
await id.uncheck();await b(fa?"ذخیره نمایش":"Save view").click();
await p.reload();await p.locator("article:has([data-service-footer])").first().waitFor();
assert.doesNotMatch(await p.locator("article:has([data-service-footer])").first().innerText(),/VPS-1234/);
await b(fa?"جدول":"Table").click();
const table=p.locator("[data-service-table]");
await table.waitFor();
await p.getByLabel(fa?"تعداد نتایج":"Page size",{exact:true}).selectOption("5");
await p.reload();await table.waitFor();
assert.equal(await table.locator("tbody tr").count(),5);
await b(fa?"بعدی":"Next").click();assert.ok(await table.locator("tbody tr").count()<5);
await b(fa?"قبلی":"Previous").click();
await shot("table");
await table.locator("tbody tr button").first().click();const modal=p.getByRole("dialog");await modal.waitFor();await shot("quick");
await p.keyboard.press("Escape");await modal.waitFor({state:"detached"});
await b(fa?"مقایسه":"Compare").click();
const check=table.locator('input[type=checkbox]');
for(let i=0;i<4;i++)await check.nth(i).check();assert.ok(await check.nth(4).isDisabled());
await p.getByRole("button",{name:/^(Compare|مقایسه) \(/}).click();await modal.waitFor();
assert.equal(await modal.locator("dl").count(),4);await shot("compare");
await p.keyboard.press("Escape");await modal.waitFor({state:"detached"});
await b(fa?"لغو":"Cancel").click();
await p.getByPlaceholder(fa?"جستجوی سرویس…":"Search services…").fill("Tehran");
assert.equal(await table.locator("tbody tr").count(),1);
await p.reload();await table.waitFor();assert.equal(await table.locator("tbody tr").count(),1);
await b(fa?"پاک‌کردن فیلترها":"Clear filters").click();assert.equal(await table.locator("tbody tr").count(),5);
console.log("passed",lang,w);await p.close();
}
{
const p=await open('en',1440,false);
await p.goto(origin+'/__review/index.html?mode=panel&lang=en&tab=servers');
const quick=p.getByRole('button',{name:'Quick view VPS-5678',exact:true});await quick.click();
const modal=p.getByRole("dialog");
await modal.getByLabel("Pin in list").check();
await modal.getByLabel("Personal project").fill("Project QA");
await modal.getByRole("button",{name:"Save panel properties"}).click();
await modal.getByText("Panel properties saved.").waitFor();
await p.reload();await quick.waitFor();await p.getByLabel("Project",{exact:true}).waitFor({state:"attached"});
assert.match(await p.locator("article:has([data-service-footer])").first().innerText(),/VPS-5678/);
await p.getByText(/More filters/).click();
await p.getByLabel("Project",{exact:true}).selectOption("Project QA");
assert.equal(await p.locator("article:has([data-service-footer])").count(),1);
await p.screenshot({path:out+"project.png"});
await p.close();console.log('DEMO project and pin reload passed');
}
}
if(process.env.OWNER_CHECK_SERVICES){
const p=await open('en',1440,true);
await p.goto(origin+'/user-panel?tab=servers&fixture=actions');
await p.getByRole('button',{name:'Quick view VPS-1234',exact:true}).click();
const m=p.locator("[data-telemetry]");await m.waitFor();
assert.match(await m.innerText(),/Sample average 66%/);
assert.match(await m.innerText(),/Critical/);
await m.getByLabel("Monitoring window").selectOption("1");
assert.match(await m.innerText(),/Sample average 96%/);
await m.scrollIntoViewIfNeeded();await p.screenshot({path:out+"monitor.png"});
await p.getByRole("button",{name:"Check backup"}).click();
await p.getByText("Unverified",{exact:false}).first().waitFor();
await p.close();console.log("MOCK telemetry and offline backup passed");
}
if(process.env.OWNER_CHECK_PERIODS){
for(const [lang,w,full] of [["en",1440,true],["fa",390,true],["en",390,false]]){
const p=await open(lang,w,true);
await p.goto(origin+"/user-panel?tab=wallet&fixture=periods&full="+(full?"yes":"no"));
await p.getByText(/Spending and credit forecast|مصرف و پیش‌بینی اعتبار/).first().click();
const totals=p.locator("details").filter({hasText:/Spending and credit forecast|مصرف و پیش‌بینی اعتبار/}).first();
const text=await totals.innerText();
assert.match(text,/123,456|۱۲۳[٬,]۴۵۶/);
if(full)assert.match(text,/765,432|۷۶۵[٬,]۴۳۲/);
else {assert.doesNotMatch(text,/765,432/);assert.match(text,/full credit ledger/)}
await totals.evaluate(e=>e.scrollIntoView({block:"center"}));await p.screenshot({path:out+"periods"+lang+w+".png"});
await p.close();console.log(lang,w,"complete",full,"passed");
}
}
if(process.env.OWNER_CHECK_PRIVACY){
for(const [lang,w] of [["en",1440],["fa",360]]){
const p=await open(lang,w,true);
p.setDefaultTimeout(15000);
const toggle=p.locator('[aria-keyshortcuts="Alt+Shift+P"]');
await p.goto(origin+"/user-panel?tab=servers&fixture=addresses&size=5");
const ip=p.locator('[data-service-ips="VPS-1234"] bdi').first();await ip.waitFor();
const hidden=async el=>el.evaluate(n=>getComputedStyle(n).webkitTextFillColor==="rgba(0, 0, 0, 0)");
assert.equal(await hidden(ip),false);
await toggle.click();assert.equal(await hidden(ip),true);
await p.locator('[data-service-ips="VPS-1234"] [data-ip-badge]').click();
const pop=p.locator("[data-ip-list] bdi").filter({hasText:"2001:db8::2"});await pop.waitFor();
assert.equal(await hidden(pop),true);
await p.screenshot({path:out+"masked"+w+".png"});
await p.keyboard.press("Escape");
for(const tab of ["wallet","invoices","profile","servers"]){
 await p.goto(origin+"/user-panel?tab="+tab+"&fixture=addresses&size=5");await toggle.waitFor();
 await p.getByRole("main").getByRole("heading").first().waitFor();await p.waitForTimeout(330);
 const leaks=await p.locator('main *').evaluateAll(nodes=>nodes.filter(el=>el.clientHeight&&Array.from(el.childNodes).some(t=>t.nodeType===3&&/[0-9۰-۹@]/.test(t.textContent))&&getComputedStyle(el).webkitTextFillColor!=="rgba(0, 0, 0, 0)"&&getComputedStyle(el).visibility!=="hidden").map(el=>el.tagName));
 assert.deepEqual(leaks,[],tab);
}
await p.keyboard.press("Alt+Shift+p");await p.waitForTimeout(350);assert.equal(await hidden(ip),false);await p.close();console.log(lang,w,"screen masking passed");
}
}
if(process.env.OWNER_CHECK_FLAGS){
for(const [lang,w] of [["fa",360],["en",1440]])for(const tab of ["servers","dashboard"]){
 const p=await open(lang,w,true);p.setDefaultTimeout(18000);
 await p.goto(origin+"/user-panel?tab="+tab+"&fixture=ipflags");
 const row=p.locator('[data-service-ips="MUL-7745"]');
 await row.waitFor();await p.evaluate(()=>document.fonts.ready);
 await row.evaluate(e=>e.scrollIntoView({block:"center"}));await p.waitForTimeout(600);
 const rects=()=>p.locator('[data-service-footer]').evaluateAll(items=>items.flatMap(el=>[el.closest("article"),...el.querySelectorAll("button")].map(node=>{const {x,y,width,height}=node.getBoundingClientRect();return [x,y,width,height]})));
 const before=await rects();assert.ok(before.length>=8);
 assert.equal(await row.locator("[data-ip-flags] svg").count(),3);
 assert.match(await row.locator("[data-ip-flags]").innerText(),/2|۲/);
 assert.equal(await p.locator("main").evaluate(el=>el.scrollWidth-el.clientWidth),0);
 await p.screenshot({path:out+tab+w+"-flags.png"});
 await row.locator("[data-ip-badge]").click();
 const list=p.locator("[data-ip-list]");await list.waitFor();await p.waitForTimeout(600);
 assert.equal(await list.locator("svg[role=img]").count(),6);
 assert.deepEqual(await rects(),before);await p.screenshot({path:out+tab+w+"-list.png"});
 await p.close();console.log(lang,w,tab,"6 addresses, 5 countries, delta 0");
}
}
if(process.env.OWNER_CHECK_STABILIZATION){
for(const k of ['linux','hourly','daily','storage','managed','custom','multilocation','windows','mikrotik']){
const p=await open('en',1440,false);p.setDefaultTimeout(55000);
try{await p.goto(origin+'/__review/index.html?mode=panel&lang=en&tab=order-vps-'+k);
const choose=()=>p.locator("main [role=button][aria-pressed]").first().click();
const next=p.getByRole('button',{name:'Next step'});
await choose();await next.click();await choose();await next.click();
const sel=p.locator('select:has(option[value="ubuntu"])');
if(await sel.count()){await sel.first().selectOption('ubuntu');await p.locator('select:has(option[value="24.04 LTS"])').first().selectOption('24.04 LTS')}
if(k==='windows'||k==='mikrotik'){
const choices=p.locator('main select');
for(let i=0;i<await choices.count();i++){
 const f=choices.nth(i);
 if(await f.isEnabled()&&!await f.inputValue()&&await f.locator('option').count()>1)await f.selectOption({index:1});
}}
await next.click();await p.getByRole('button',{name:'Add to cart'}).click();await p.getByRole("dialog").waitFor();
await p.locator(".nv-notice").first().waitFor();await p.screenshot({path:out+k+'.png'});
await p.getByRole("link",{name:"View cart"}).click();await p.waitForURL(/tab=cart/);await p.reload();await p.getByRole('button',{name:/Increase quantity/}).first().waitFor();console.log(k,"PASS")
}catch(e){process.exitCode=1;console.log(k,e.message.slice(0,170),(await p.locator('body').innerText()).slice(-180))}
await p.close()}
}
} finally { await browser.close(); }
