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
const browser=await chromium.launch({channel:'msedge',headless:true});try{const open=async(lang='fa',width=1440,mock=true)=>{const page=await browser.newPage({serviceWorkers:"block",viewport:{width,height:960}});page.setDefaultTimeout(7500);await page.route('**/*',r=>{let u=new URL(r.request().url());if(u.origin!==origin || r.request().method()!=='GET')return r.abort();if(mock&&u.pathname.endsWith('/integrations/supabase/client.ts'))return r.fulfill({contentType:'text/javascript',body:`
import { previewSnapshot } from "/src/lib/panel-demo.ts";
const session={user:{id:"local-fixture",email:"sample@example.invalid"}};
const snapshot=previewSnapshot();
window.mockCalls=[];
export const supabase={auth:{getSession:async()=>({data:{session}}),onAuthStateChange:fn=>{queueMicrotask(()=>fn("INITIAL_SESSION",session));return {data:{subscription:{unsubscribe(){}}}}},mfa:{getAuthenticatorAssuranceLevel:async()=>({data:{currentLevel:'aal1',nextLevel:'aal1'}})}},functions:{invoke:async(name,{body})=>{window.mockCalls.push(body.action);if(name==='account-security')return {data:{expired:false,minutes:60,remainingMs:3600000,required:false}};if(body.action==='snapshot')return {data:structuredClone(snapshot)};if(body.action==='notifications-v1')return {data:{notifications:snapshot.notifications||[]}};return {error:{message:"offline MOCK"}}}}}
`});if(u.pathname==='/api/market-rates')return r.fulfill({json:{usdToman:90000,receivedAt:new Date().toISOString(),fxAsOf:new Date().toISOString(),crypto:[]}});if(u.pathname.startsWith('/api/'))return r.abort();return r.continue()});await page.addInitScript(lang=>{localStorage.setItem('novin.language',lang);localStorage.setItem("nv-theme","dark")},lang);page.on('pageerror',e=>{console.error(e.message.slice(0,120));process.exitCode=1;});return page};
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
  assert.match(await p.locator("body").innerText(),/950,000\s+Toman/);
  await go("servers");
  const card=id=>p.locator("article").filter({hasText:id});
  await card("HOST-1122").getByText(/2\.54 USD/).waitFor();
  assert.doesNotMatch(await card("HOST-7890").innerText(),/USD/);
  assert.doesNotMatch(await card("VPS-1234").innerText(),/USD/);
  await card("HOST-1122").scrollIntoViewIfNeeded();
  await p.screenshot({path:out+"services-usd.png"});
  await currency.selectOption("TOMAN");
  await card("HOST-1122").getByText(/2\.54 USD/).waitFor({state:"hidden"});
  await p.close();
  console.log("MOCK account: scope of USD, invoice, wallet and preference after reload passed");
}

} finally { await browser.close(); }
