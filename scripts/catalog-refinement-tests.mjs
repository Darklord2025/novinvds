import test from 'node:test';
import assert from 'node:assert/strict';
import {publicVariants,variantsFor} from '../src/data/publicCatalog.ts';
import {publicRegions,locationCountries,offerMode,offerCountry,countriesForOffers,choicesForCountry,countryOfferHref,vpsLocationCountry} from '../src/data/publicGeography.ts';
import {locations} from '../src/data/vpsCatalog.ts';
import {routedDepartment,supportCategoryForKind,resolveSupportContext,issuesFor} from '../supabase/functions/_shared/support-routing.ts';
import {serviceAddons} from '../src/data/serviceAddons.ts';
import {completeOfficialBuyer,draftInvoiceBuyer,missingInvoiceBuyer} from '../src/lib/invoice-buyer.ts';
import {emptyProfile} from '../src/lib/panel-model.ts';
import {previewSnapshot} from '../src/lib/panel-demo.ts';
import {applyPreviewRenewal,recordPreviewRenewal} from '../src/lib/preview-renewal.ts';
import {invoiceTotals,renewalQuoteExpired} from '../src/lib/billing.ts';
import {walletAmount,walletNumberText} from '../src/lib/wallet-number.ts';
import {panelUpdateLink} from '../supabase/functions/_shared/panel-update-links.ts';
import { findVpsApp,matchVpsAppQuote,readVpsAppRequest,vpsAppCompatibility,vpsApps } from '../supabase/functions/_shared/vps-app-catalog.ts';
import {calendarDay,calendarMonth,sourceDate} from '../src/lib/panel-calendar.ts';
import {commissionTicketTemplate} from '../src/lib/commission-receipt.ts';
import {previewCommissionReceipt} from '../src/lib/preview-commission.ts';
import {commissionTransferTopic,issuesFor as departmentTopics} from '../supabase/functions/_shared/support-routing.ts';
import {canViewPanelTicket,ticketFileLimits,ticketFileProblem,ticketStaffAccess,validatedTicketMime} from '../supabase/functions/_shared/ticket-files.ts';
import {ticketGuidance,ticketTemplate} from '../src/data/ticketGuidance.ts';
test('buyer drafts include billing email and exclude the account username',()=>{
 const registered={...emptyProfile,kind:'company',name:'Company representative',company:'Registered example Ltd',nationalId:'12345678901',economicCode:'123456',registrationNumber:'42',postalCode:'1234567890',address:'Example address',email:'private@example.test',username:'private'};
 const buyer=draftInvoiceBuyer(registered);
 assert.equal(buyer.company,registered.company);
 assert.equal(buyer.email,registered.email);
 assert.equal('username' in buyer,false);
 assert.ok(completeOfficialBuyer(buyer));
 assert.equal(completeOfficialBuyer({...buyer,postalCode:'invalid'}),false);
 assert.equal(completeOfficialBuyer(undefined),false);
 assert.deepEqual(missingInvoiceBuyer(buyer),[]);
 assert.ok(missingInvoiceBuyer({...buyer,registrationNumber:''}).includes('registrationNumber'));
});
test('wallet input and grouping respect locale while the checkout amount stays numeric',()=>{
 assert.equal(walletNumberText('250,000.50',true),'۲۵۰٬۰۰۰٫۵۰');
 assert.equal(walletNumberText('۲۵۰٬۰۰۰٫۵۰',false),'250,000.50');
 assert.equal(walletAmount('٢٥٠٬٠٠٠','TOMAN'),250000);
 assert.equal(walletAmount('۱٫۲۵','USDT'),1.25);
 assert.equal(walletAmount('۲۵۰٬۰۰۰','IRR'),250000);
 assert.equal(walletAmount('۲۵۰٬۰۰۱','IRR'),0);
 assert.equal(walletAmount('1,20','TOMAN'),0);
 assert.equal(walletAmount('1e5','TOMAN'),0);
});
test('dashboard updates allow safe internal and HTTPS links only',()=>{
 assert.equal(panelUpdateLink('/knowledge?filter=renewal'),'/knowledge?filter=renewal');
 assert.equal(panelUpdateLink('https://example.net/guide'),'https://example.net/guide');
 for(const input of ['//example.net','/\\evil.net','javascript:alert(1)','https://user:pass@example.net','http://example.net']) assert.equal(panelUpdateLink(input),undefined);
});
test('attachment validation checks actual content, blocks disguised scripts and enforces batch limits',()=>{
 const validate=(name,type,body)=>{
   const bytes=new TextEncoder().encode(body);
   return validatedTicketMime({name,type,size:bytes.byteLength},bytes);
 };
 assert.equal(validate("diagnostic.log","","2026-11-08 error: timeout\n"),"text/plain");
 assert.equal(validate("report.pdf","application/pdf","%PDF-1.7\n1 0 obj << /Type /Catalog >> endobj\n%%EOF"),"application/pdf");
 assert.throws(()=>validate("invoice.pdf","application/pdf","%PDF-1.7\n/Open#41ction /J#53\n%%EOF"),/allowed safe format/);
 assert.throws(()=>validate("payload.jpg","image/jpeg","MZ executable"),/allowed safe format/);
 assert.throws(()=>validate("payload.txt","text/plain","#!/bin/sh"),/allowed safe format/);
 assert.equal(ticketFileProblem([{name:"../trace.txt",type:"text/plain",size:8}]),"type");
 assert.equal(ticketFileProblem(Array.from({length:ticketFileLimits.count+1},()=>({name:"trace.txt",type:"text/plain",size:8}))),"count");
 assert.equal(ticketFileProblem(Array.from({length:3},()=>({name:"trace.txt",type:"text/plain",size:ticketFileLimits.each}))),"total");
 assert.ok(ticketStaffAccess({panel_staff_departments:["billing"]},"billing"));
 assert.ok(!ticketStaffAccess({panel_staff_departments:["technical"]},"billing"));
 assert.ok(!ticketStaffAccess({panel_staff_departments:"billing"},"billing"));
});
test('a preview renewal can be reconstructed from a session record, with one linked sample invoice and notice',()=>{
 const seed=previewSnapshot(), service=seed.services.find(row=>row.billingCycle==='Monthly');
 const payload={serviceId:service.id,unit:'months',months:1};
 const row=recordPreviewRenewal(seed,payload,[]);
 assert.equal(recordPreviewRenewal(seed,payload,[row]).id,row.id);
 const reloaded=applyPreviewRenewal(previewSnapshot(),JSON.parse(JSON.stringify(row)),seed.profile);
 assert.equal(reloaded.invoices[0].renewal.serviceId,service.id);
 assert.equal(reloaded.requests[0].id,reloaded.invoices[0].renewal.requestId);
 assert.equal(reloaded.requests[0].amountToman,invoiceTotals(reloaded.invoices[0]).total);
 assert.equal(reloaded.notifications[0].id,row.id+'-notice');
 assert.ok(reloaded.invoices[0].demo);
 assert.equal(applyPreviewRenewal(reloaded,row,seed.profile),reloaded);
 assert.equal(renewalQuoteExpired(reloaded.invoices[0],Date.parse(row.at)+30*60_000),true);
});
test('every server/hosting catalog profile remains reachable through category, region and country',()=>{
 for(const family of ['vps','dedicated','hosting']){
  const all=variantsFor(family);
  for(const option of all){const mode=offerMode(option),countries=countriesForOffers(all,mode);if(mode==="multilocation"){assert.ok(countries.every(c=>c.id!=="ir"));if(!countries.length)continue;}assert.ok(countries.length,option.id);assert.ok(countries.some(c=>choicesForCountry(all,mode,c.id).some(v=>v.id===option.id)),option.id+' is not reachable');}
 }
 const ids=locationCountries.map(v=>v.id);assert.equal(new Set(ids).size,ids.length);
 for(const country of locationCountries)assert.ok(publicRegions.some(r=>r.id===country.region));
 for(const location of locations)assert.ok(ids.includes(vpsLocationCountry(location.id)),location.id);
});
test('location links keep exact profile/country and reject unlisted pairings',()=>{
 const hosting=publicVariants.find(v=>v.id==='order-hosting-custom-country-ir');
 assert.equal(offerCountry(hosting),'ir');assert.throws(()=>countryOfferHref(hosting,'us'));
 const linux=publicVariants.find(v=>v.id==='order-vps-linux');
 const url=new URL(countryOfferHref(linux,'de'),'https://novin.test');assert.equal(url.searchParams.get('profile'),linux.id);assert.equal(url.searchParams.get('country'),'de');
 for(const family of ['linux','windows']){
   const choices=choicesForCountry(variantsFor('vps'),family,'ir');
   assert.deepEqual(choices.map(v=>v.id),['order-vps-'+family]);
   assert.equal(new URL(countryOfferHref(choices[0],'ir'),'https://novin.test').searchParams.get('country'),'ir');
 }
 assert.deepEqual(choicesForCountry(variantsFor('vps'),'multilocation','ir'),[]);
});
test('technical tickets route to service-specific teams, and owned kind prevents misrouting',async()=>{
 for(const [kind,category] of [['vps','vps'],['cloud','vps'],['hourly','vps'],['multilocation','vps'],['dedicated','dedicated'],['hosting','hosting'],['domain','domain'],['addon','license'],['network','network']]){
  assert.equal(supportCategoryForKind(kind),category);assert.equal(routedDepartment('technical',kind),'technical-'+category);assert.equal(routedDepartment('billing',kind),'billing');
  const context=await resolveSupportContext('technical-'+category,{resourceId:'mine',issueId:'other'},async()=>({id:'mine',kind,name:'Owned service'}));assert.equal(context.resourceKind,kind);
 }
 await assert.rejects(()=>resolveSupportContext('technical-vps',{resourceId:'mine',issueId:'other'},async()=>({id:'mine',kind:'dedicated',name:'Owned dedicated'})));
 assert.equal(issuesFor('technical-hosting','hosting').some(v=>v.id==='website'),true);
});
test('ticket topics and templates follow the owned service or the selected pre-order category',async()=>{
 assert.ok(issuesFor('technical','cloud').some(row=>row.id==='firewall'));
 assert.ok(issuesFor('technical','hosting').some(row=>row.id==='wordpress'));
 assert.ok(!issuesFor('technical','hosting').some(row=>row.id==='management-access'));
 assert.ok(issuesFor('billing').some(row=>row.id==='billing-refund'));
 const context=await resolveSupportContext('technical-domain',{serviceCategory:'domain',issueId:'domain-register'},async()=>{throw Error('No inventory lookup expected')});
 assert.equal(context.resourceId,undefined);
 assert.equal(context.serviceCategory,'domain');
 await assert.rejects(()=>resolveSupportContext('technical-domain',{serviceCategory:'domain',resourceId:'mine',issueId:'domain-register'},
   async()=>({id:'mine',kind:'vps',name:'Owned VPS'})));
 assert.match(ticketGuidance('technical-domain')[1],/domain/i);
 assert.match(ticketTemplate('technical-vps','vps','network-ip',false),/Service ID or relevant IP/);
 assert.match(ticketTemplate('billing',undefined,'billing-refund',false),/Invoice number/);
});
test('IP is an add-on and public network offerings are remote work rather than VPS plans',()=>{
 for(const addon of serviceAddons.filter(v=>v.category==='network')){const v=publicVariants.find(v=>v.id==='addon-'+addon.id);assert.equal(v.family,'addons');assert.ok(v.href.startsWith('/addons?'));}
 assert.ok(variantsFor('network').length>=5);for(const v of variantsFor('network'))assert.ok(v.id.startsWith('remote-'));
});

test('commission transfer follow-up is a distinct Billing topic with a bilingual trusted receipt template',()=>{
 const billing=departmentTopics("billing");
 assert.ok(billing.some(topic=>topic.id===commissionTransferTopic));
 assert.ok(billing.some(topic=>topic.id==="commission-withdrawal-followup"));
 assert.ok(!departmentTopics("sales").some(topic=>topic.id===commissionTransferTopic));
 const english=commissionTicketTemplate(previewCommissionReceipt,false);
 const persian=commissionTicketTemplate(previewCommissionReceipt,true);
 assert.match(english,/DEMO-CT-20261015/);
 assert.match(english,/Transfer fee: 0/);
 assert.match(english,/Net account credit: 125,000/);
 assert.match(english,/Source wallet: Commission wallet/);
 assert.match(english,/Destination wallet: Credit wallet/);
 assert.match(persian,/DEMO-CT-۲۰۲۶۱۰۱۵/);
 assert.match(persian,/شرح مشکل/);
});

test('calendar preserves event dates across month systems and handles leap days and time zones',()=>{
 assert.deepEqual(calendarMonth("2024-02-29","gregory").slice(-1),["2024-02-29"]);
 assert.equal(calendarMonth("2026-03-20","persian",1)[0],"2026-03-21");
 assert.equal(calendarMonth("2026-03-21","persian",-1).at(-1),"2026-03-20");
 assert.equal(sourceDate("1404/12/29"),"2026-03-20");
 assert.equal(sourceDate("2026-02-29"),null);
 assert.equal(calendarDay("2026-11-13T23:00:00Z","Asia/Tehran"),"2026-11-14");
});

test('VPS software references are allowlisted, versioned and conservative about OS and resources',()=>{
 assert.equal(new Set(vpsApps.map(app=>app.category)).size,10);
 const app=findVpsApp("nextcloud");
 assert.equal(vpsAppCompatibility(app,{product:"ubuntu",version:"24.04 LTS"},{cpu:2,ram:4,disk:40}),"compatible");
 assert.equal(vpsAppCompatibility(app,{product:"debian",version:"12"},{cpu:2,ram:2,disk:40}),"resources");
 assert.equal(vpsAppCompatibility(app,{product:"debian",version:"12"},{cpu:2,disk:40}),"unknown");
 assert.equal(vpsAppCompatibility(app,{product:"windows-server",version:"2025"},{cpu:4,ram:8,disk:60}),"os");
 assert.deepEqual(readVpsAppRequest({appId:"nextcloud",catalogVersion:1,script:"untrusted"}),{appId:"nextcloud",catalogVersion:1});
 assert.throws(()=>readVpsAppRequest({appId:"external",catalogVersion:1}),/Unknown/);
 assert.throws(()=>readVpsAppRequest({appId:"nextcloud",catalogVersion:2}),/Invalid/);
});

test('software quotes require the provider to confirm the same cart item, app, release and license fee',()=>{
 const selection={cartItemId:"item",appId:"caddy",catalogVersion:1};
 const confirmed={...selection,version:"2.10.0",licenseToman:0};
 assert.deepEqual(matchVpsAppQuote([selection],[{...confirmed,privateNotes:"removed"}]),[confirmed]);
 assert.throws(()=>matchVpsAppQuote([selection],[]),/did not confirm/);
 assert.throws(()=>matchVpsAppQuote([selection],[{...confirmed,appId:"wordpress"}]),/did not confirm/);
 assert.throws(()=>matchVpsAppQuote([selection],[{...confirmed,cartItemId:"different"}]),/did not confirm/);
 assert.throws(()=>matchVpsAppQuote([selection],[{...confirmed,licenseToman:-1}]),/did not confirm/);
 assert.deepEqual(matchVpsAppQuote([],undefined),[]);
});

test('linked transfer uses the existing ticket owner or scoped Billing staff authorization',()=>{
 const ticket={user_id:"owner",department:"billing"};
 assert.ok(canViewPanelTicket("owner",{},ticket));
 assert.ok(canViewPanelTicket("finance",{panel_staff_departments:["billing"]},ticket));
 assert.ok(!canViewPanelTicket("other",{},ticket));
 assert.ok(!canViewPanelTicket("support",{panel_staff_departments:["technical"]},ticket));
});

test("multi-location stock requires an unexpired provider approval outside Iran",async()=>{
 const {isApprovedLocation}=await import("../supabase/functions/_shared/multilocation-inventory.ts");
 const approvals=["germany-test","iran-test"].map(location=>({location,provider:"test",verifiedAt:"2026-01-01",expiresAt:"2026-02-01"}));
 const now=Date.parse("2026-01-15");
 assert.equal(isApprovedLocation("germany-test",approvals,now),true);
 assert.equal(isApprovedLocation("iran-test",approvals,now),false);
 assert.equal(isApprovedLocation("germany-test",approvals,Date.parse("2026-02-01")),false);
 assert.equal(isApprovedLocation("other",approvals,now),false);
});
