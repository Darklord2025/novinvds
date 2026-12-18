import { readFile } from "node:fs/promises";
import assert from "node:assert/strict";
const modulePath = process.env.PGLITE_MODULE;
if (!modulePath)
  throw Error(
    "Set PGLITE_MODULE to the installed @electric-sql/pglite module path",
  );
const { PGlite } = await import(modulePath);
const db = new PGlite();
await db.exec(
  "create role anon;create role authenticated;create role service_role;create schema auth;create table auth.users(id uuid primary key,email text,email_confirmed_at timestamptz,raw_user_meta_data jsonb);",
);
await db.exec(
  await readFile("supabase/migrations/20261018090000_client_panel.sql", "utf8"),
);
await db.exec(
  await readFile(
    "supabase/migrations/20261018100000_reward_checkout.sql",
    "utf8",
  ),
);
await db.exec(
  await readFile(
    "supabase/migrations/20261021120000_hosting_trial.sql",
    "utf8",
  ),
);
await db.exec(
  await readFile(
    "supabase/migrations/20261021130000_affiliate_wallet.sql",
    "utf8",
  ),
);
await db.exec(await readFile('supabase/migrations/20261022120000_order_locations.sql','utf8'));
await db.exec(await readFile('supabase/migrations/20261026120000_ticket_context.sql','utf8'));
const u = "00000000-0000-0000-0000-000000000001",
  v = "00000000-0000-0000-0000-000000000002",
  session = "00000000-0000-0000-0000-000000000011";
await db.query(
  "insert into auth.users(id,email,email_confirmed_at) values($1,$2,now()),($3,$4,now())",
  [u, "owner@example.com", v, "other@example.com"],
);
const scalar = async (sql, args = []) =>
  Object.values((await db.query(sql, args)).rows[0])[0];
assert.equal(await scalar("select panel_rate_limit('test',300)"), true);
assert.equal(await scalar("select panel_rate_limit('test',300)"), false);
await db.query(
  "insert into panel_ledger(user_id,category,description,amount_toman,status) values($1,'deposit','confirmed',1000,'confirmed'),($1,'deposit','pending',5000,'pending')",
  [u],
);
await db.query("select panel_request_withdrawal($1,700,'{}')", [u]);
await assert.rejects(
  db.query("select panel_request_withdrawal($1,400,'{}')", [u]),
);
await assert.rejects(
  db.query("select panel_request_withdrawal($1,-1,'{}')", [u]),
);
assert.equal(
  Number(
    await scalar(
      "select sum(amount_toman) from panel_ledger where user_id=$1 and status='confirmed'",
      [u],
    ),
  ),
  1000,
);
const ticket = await scalar(
  "insert into panel_tickets(user_id,subject,department) values($1,'subject','technical') returning id",
  [u],
);
await assert.rejects(
  db.query("select panel_ticket_reply($1,$2,$3)", [v, ticket, "other account"]),
);
await db.query("select panel_ticket_reply($1,$2,$3)", [
  u,
  ticket,
  "owner reply",
]);
assert.equal(
  await scalar(
    "select jsonb_array_length(messages) from panel_tickets where id=$1",
    [ticket],
  ),
  1,
);
await db.query("update panel_tickets set status='closed' where id=$1", [
  ticket,
]);
await assert.rejects(
  db.query("select panel_ticket_reply($1,$2,$3)", [u, ticket, "closed reply"]),
);
await db.query(
  "insert into panel_email_challenges(user_id,session_id,purpose,code_hash,expires_at) values($1,$2,'enable','good',now()+interval '5 minutes')",
  [u, session],
);
for (let i = 0; i < 5; i++)
  assert.equal(
    await scalar("select panel_consume_email_code($1,$2,'enable','wrong')", [
      u,
      session,
    ]),
    false,
  );
assert.equal(
  await scalar("select panel_consume_email_code($1,$2,'enable','good')", [
    u,
    session,
  ]),
  false,
);
await db.query(
  "update panel_email_challenges set attempts=0 where user_id=$1",
  [u],
);
assert.equal(
  await scalar("select panel_consume_email_code($1,$2,'enable','good')", [
    u,
    session,
  ]),
  true,
);
assert.equal(
  await scalar("select panel_consume_email_code($1,$2,'enable','good')", [
    u,
    session,
  ]),
  false,
);
assert.equal(
  await scalar("select email_enabled from panel_security where user_id=$1", [
    u,
  ]),
  true,
);
assert.equal(
  await scalar(
    "select count(*)::int from panel_email_grants where user_id=$1 and session_id=$2",
    [u, session],
  ),
  1,
);
const invoice = await scalar(
  "insert into panel_invoices(user_id,data) values($1,'{}') returning id",
  [u],
);
await assert.rejects(
  db.query("select panel_official_request($1,$2,'{}')", [v, invoice]),
);
const number = await scalar("select panel_official_request($1,$2,'{}')", [
  u,
  invoice,
]);
assert.ok(Number(number) >= 1001);
assert.equal(
  await scalar(
    "select count(*)::int from panel_requests where user_id=$1 and kind='official-invoice'",
    [u],
  ),
  1,
);

// One-way identity conversion requires a private, evidence-backed approval.
await db.query("insert into panel_profiles(user_id,data) values($1,$2)", [
  u,
  {
    kind: "personal",
    name: "Owner",
    email: "owner@example.com",
    username: "owner",
  },
]);
await db.query("select panel_identity_request($1,'account-conversion',$2)", [
  u,
  { kind: "company", company: "Example", name: "Representative" },
]);
await assert.rejects(
  db.query("select panel_identity_request($1,'account-conversion','{}')", [u]),
);
const review = await scalar(
  "select id from panel_requests where user_id=$1 and kind='account-conversion'",
  [u],
);
await assert.rejects(
  db.query("select panel_approve_identity_request($1,'short')", [review]),
);
await db.query(
  "select panel_approve_identity_request($1,'private-evidence-123')",
  [review],
);
assert.equal(
  await scalar("select data->>'kind' from panel_profiles where user_id=$1", [
    u,
  ]),
  "company",
);
await assert.rejects(
  db.query("select panel_identity_request($1,'account-conversion','{}')", [u]),
);
// Only immutable, assigned referral codes create a referral at signup.
await db.query("insert into panel_affiliates values($1,$2)", [
  v,
  { code: "VERIFIED123" },
]);
const referred = "00000000-0000-0000-0000-000000000003";
await db.query(
  "insert into auth.users(id,email,raw_user_meta_data) values($1,'referred@example.com',$2)",
  [referred, { referral_code: "VERIFIED123" }],
);
assert.equal(
  await scalar("select sponsor_id from panel_referrals where referred_id=$1", [
    referred,
  ]),
  v,
);
await assert.rejects(
  db.query("select panel_claim_referral_reward($1,10)", [referred]),
);
await db.query(
  "insert into panel_invoices(user_id,data,settled_toman) values($1,$2,999999)",
  [referred, { status: "Paid" }],
);
await assert.rejects(
  db.query("select panel_claim_referral_reward($1,10)", [referred]),
);
await db.query(
  "insert into panel_invoices(user_id,data,settled_toman) values($1,$2,1)",
  [referred, { status: "Paid" }],
);
const reward = await scalar(
  "select row_to_json(panel_claim_referral_reward($1,7))",
  [referred],
);
const same = await scalar(
  "select row_to_json(panel_claim_referral_reward($1,10))",
  [referred],
);
assert.equal(reward.percent, 7);
assert.equal(same.percent, 7);
assert.equal(same.code, reward.code);
const draft = {
  status: "Unpaid",
  currency: "TOMAN",
  items: [{ name: "Plan", price: 2000000, quantity: 1 }],
  tax: 0,
  discount: 1999999,
};
const order = await scalar("select panel_create_order_invoice($1,$2,$3)", [
  referred,
  draft,
  reward.code,
]);
assert.equal(
  await scalar("select panel_create_order_invoice($1,$2,$3)", [
    referred,
    draft,
    reward.code,
  ]),
  order,
);
const priced = await scalar("select data from panel_invoices where id=$1", [
  order,
]);
assert.equal(priced.discount, 100000);
assert.equal(priced.tax, 190000);
await assert.rejects(
  db.query("select panel_create_order_invoice($1,$2,$3)", [
    u,
    draft,
    reward.code,
  ]),
);
await assert.rejects(
  db.query("select panel_settle_invoice($1,$2,1,'gateway-verified-123')", [
    referred,
    order,
  ]),
);
await assert.rejects(
  db.query(
    "select panel_settle_invoice($1,$2,2090000,'gateway-verified-123')",
    [u, order],
  ),
);
await db.query(
  "select panel_settle_invoice($1,$2,2090000,'gateway-verified-123')",
  [referred, order],
);
await db.query(
  "select panel_settle_invoice($1,$2,2090000,'gateway-verified-123')",
  [referred, order],
);
assert.equal(
  await scalar("select count(*)::int from panel_payment_settlements"),
  1,
);
assert.equal(
  await scalar(
    "select redeemed_invoice from panel_referral_rewards where user_id=$1",
    [referred],
  ),
  order,
);
await assert.rejects(
  db.query("select panel_create_order_invoice($1,$2,$3)", [
    referred,
    draft,
    reward.code,
  ]),
);
await db.exec("set role authenticated");
await assert.rejects(db.query("select * from panel_ledger"));
await assert.rejects(
  db.query("select panel_request_withdrawal($1,1,'{}')", [u]),
);
await assert.rejects(db.query("select * from panel_email_challenges"));
await assert.rejects(
  db.query("select panel_settle_invoice($1,$2,2090000,'forged-payment')", [
    referred,
    order,
  ]),
);
await assert.rejects(
  db.query("select panel_approve_identity_request($1,'forged-evidence-123')", [
    review,
  ]),
);
await db.exec("reset role");
// An unapproved program earns nothing. A verified later purchase credits once.
assert.equal(
  await scalar(
    "select count(*)::int from panel_ledger where category='affiliate'",
  ),
  0,
);
await db.query(
  "update panel_affiliates set data=data||jsonb_build_object('approved',true,'ratePercent',5) where user_id=$1",
  [v],
);
const commissionOrder = await scalar(
  "select panel_create_order_invoice($1,$2,null)",
  [referred, draft],
);
await db.query(
  "select panel_settle_invoice($1,$2,2200000,'gateway-commission-verified')",
  [referred, commissionOrder],
);
await db.query(
  "select panel_settle_invoice($1,$2,2200000,'gateway-commission-verified')",
  [referred, commissionOrder],
);
assert.equal(
  await scalar(
    "select amount_toman from panel_ledger where provider_reference=$1",
    ["affiliate:" + commissionOrder],
  ),
  100000,
);
assert.equal(
  await scalar(
    "select count(*)::int from panel_ledger where category='affiliate'",
  ),
  1,
);
assert.equal(
  await scalar(
    "select jsonb_array_length(data->'commissions') from panel_affiliates where user_id=$1",
    [v],
  ),
  1,
);
const depositOrder = await scalar(
  "select panel_create_order_invoice($1,$2,null)",
  [referred, { ...draft, kind: "wallet-topup" }],
);
await db.query(
  "select panel_settle_invoice($1,$2,2200000,'gateway-deposit-verified')",
  [referred, depositOrder],
);
assert.equal(
  await scalar(
    "select count(*)::int from panel_ledger where category='affiliate'",
  ),
  1,
);
console.log(
  "Affiliate SQL passed: approved rate only, before-VAT commission, wallet credit, idempotence and no commission on wallet funding.",
);
const trialId = await scalar(
  "select panel_request_hosting_trial($1,'ir','linux')",
  [u],
);
assert.equal(
  await scalar("select panel_request_hosting_trial($1,'eu','wordpress')", [u]),
  trialId,
);
assert.equal(
  await scalar("select count(*) from panel_hosting_trials where user_id=$1", [
    u,
  ]),
  1,
);
assert.equal(
  await scalar("select location from panel_hosting_trials where id=$1", [
    trialId,
  ]),
  "ir",
);
await assert.rejects(
  db.query("select panel_request_hosting_trial($1,'moon','linux')", [v]),
);
await assert.rejects(
  db.query("select panel_request_hosting_trial($1,'ir','windows')", [v]),
);
await assert.rejects(
  db.query("update panel_hosting_trials set status='active' where id=$1", [
    trialId,
  ]),
);
await assert.rejects(
  db.query(
    "update panel_hosting_trials set status='active',activated_at=now(),provider_reference='device-test' where id=$1",
    [trialId],
  ),
);
await assert.rejects(
  db.query(
    "update panel_hosting_trials set status='active',activated_at=now(),expires_at=now()+interval '48 hours',provider_reference='device-test' where id=$1",
    [trialId],
  ),
);
await db.query(
  "update panel_hosting_trials set status='active',activated_at=now(),expires_at=now()+interval '24 hours',provider_reference='device-test' where id=$1",
  [trialId],
);
await assert.rejects(
  db.query("update panel_hosting_trials set resources='{}' where id=$1", [
    trialId,
  ]),
);
await db.exec("set role authenticated");
await assert.rejects(db.query("select * from panel_hosting_trials"));
await assert.rejects(
  db.query("select panel_request_hosting_trial($1,'ir','linux')", [v]),
);
await db.exec("reset role");
console.log(
  "Hosting trial SQL passed: one entitlement per account, exact resource cap, 24-hour activation and no browser table/RPC access.",
);
console.log(
  "SQL verification passed: private tables, ownership, withdrawal reserves, ticket closure, MFA lockout/replay, invoice tickets, reviewed one-way conversion, referral threshold/no reroll/cap/reservation/single redemption/idempotent settlement.",
);
const locationUser='00000000-0000-0000-0000-000000000099';
await db.query("insert into auth.users(id) values($1)",[locationUser]);
await assert.rejects(db.query("select panel_request_hosting_trial($1,'ir','linux','de','de-fsn')",[locationUser]));
const located=await scalar("select panel_request_hosting_trial($1,'eu','linux','de','de-fsn')",[locationUser]);
assert.equal(await scalar("select datacenter_id from panel_hosting_trials where id=$1",[located]),'de-fsn');
assert.equal(await scalar("select panel_request_hosting_trial($1,'ir','linux','ir','ir-asiatech')",[locationUser]),located);
assert.equal(await scalar("select datacenter_id from panel_hosting_trials where id=$1",[located]),'de-fsn');
console.log('Location SQL passed: paired country/datacenter, geographic scope and immutable first trial preference.');


await db.exec(`insert into panel_tickets(user_id,subject,department) values('${u}','Legacy ticket','billing')`);
const legacyContext=await db.query("select context from panel_tickets where subject='Legacy ticket'");
assert.deepEqual(legacyContext.rows[0].context,{});
await db.exec(`insert into panel_tickets(user_id,subject,department,context) values('${u}','Routed ticket','technical','{"resourceId":"demo","resourceKind":"hosting","issueId":"website"}')`);
const routedContext=await db.query("select context from panel_tickets where subject='Routed ticket'");
assert.equal(routedContext.rows[0].context.resourceKind,'hosting');
await assert.rejects(()=>db.exec(`update panel_tickets set context='[]' where subject='Routed ticket'`));
console.log('Ticket routing migration: legacy default, structured context and object constraint passed.');

await db.exec(await readFile('supabase/migrations/20261026130000_shop_account.sql','utf8'));
const shopRequest=(await db.query("insert into shop_orders(user_id,description,quantity) values($1,'Equipment enquiry only',2) returning id,status,total_toman",[u])).rows[0];
assert.equal(shopRequest.status,'requested');assert.equal(shopRequest.total_toman,null);
await db.query("insert into shop_addresses(user_id,data) values($1,'{\"city\":\"Example\"}')",[u]);
await db.exec('set role authenticated');
for(const table of ['shop_orders','shop_addresses','shop_products','shop_favorites'])await assert.rejects(()=>db.query('select * from '+table));
await db.exec('reset role');
assert.equal((await db.query('select count(*)::int as n from shop_orders where user_id=$1',[v])).rows[0].n,0);
await assert.rejects(()=>db.query("update shop_orders set status='made-up' where id=$1",[shopRequest.id]));
await assert.rejects(()=>db.query('update shop_orders set quantity=0 where id=$1',[shopRequest.id]));
console.log('Shop SQL passed: shared auth user IDs, quote-only default, no direct client table access and separate equipment order namespace.');
await db.exec(await readFile('supabase/migrations/20261028090000_shop_documents.sql','utf8'));
const doc={invoice:{id:'test-proforma',status:'Unpaid',buyer:{kind:'company',name:'Representative',company:'Example Ltd',nationalId:'12345678901',economicCode:'1234',registrationNumber:'42',postalCode:'1234567890',address:'Example address'}},retail:{lines:[]}};
await db.query("insert into shop_documents(user_id,order_id,kind,document) values($1,$2,'proforma',$3)",[u,shopRequest.id,doc]);
await assert.rejects(()=>db.query("insert into shop_documents(user_id,order_id,kind,document) values($1,$2,'proforma',$3)",[v,shopRequest.id,doc]));
await assert.rejects(()=>db.query("insert into shop_documents(user_id,order_id,kind,document) values($1,$2,'official',$3)",[u,shopRequest.id,doc]));
await assert.rejects(()=>db.query("insert into shop_documents(user_id,order_id,kind,document) values($1,$2,'proforma',$3)",[u,shopRequest.id,{...doc,invoice:{...doc.invoice,buyer:{kind:'company'}}}]));
await db.exec('set role authenticated');
await assert.rejects(()=>db.query('select * from shop_documents'));
await assert.rejects(()=>db.query("insert into shop_documents(user_id,order_id,kind,document) values($1,$2,'proforma',$3)",[u,shopRequest.id,doc]));
await db.exec('reset role');
console.log('Shop document SQL passed: owner/order binding, company fields, paid official requirement and no direct browser access.');
await db.exec(await readFile('supabase/migrations/20261107100000_panel_renewal.sql','utf8'));
await db.query("insert into panel_inventory(id,user_id,kind,data,verified_at) values('renewal-test',$1,'vps',$2,now()),('renewal-domain',$1,'domain',$3,now())",
  [u, { name: "Reference service", billingCycle: "Monthly" }, { domain: "example.net" }]);
const renewal = (user, term, reference = "verified-quote", service = "renewal-test") =>
  scalar("select panel_create_renewal($1,$2,'months',$3,$4,now()+interval '10 min',105,$5)", [user, service, term, reference, {}]);
await assert.rejects(() => renewal(v, 1), /Service unavailable/);
await assert.rejects(() => renewal(u, 2), /Invalid renewal term/);
await assert.rejects(() => renewal(u, 60, "quote", "renewal-domain"), /Invalid renewal term/);
const renewalId = await renewal(u, 1);
assert.equal(await renewal(u, 1, "different-provider-quote"), renewalId);
assert.equal(await scalar("select panel_find_renewal($1,'renewal-test','months',1)", [v]), null);
const request = (await db.query("select * from panel_requests where data->>'invoiceId'=$1::text", [renewalId])).rows[0];
const renewalInvoice = await scalar("select data from panel_invoices where id=$1", [renewalId]);
assert.equal(request.data.amountToman, 116);
assert.equal(request.data.quoteReference, "verified-quote");
assert.equal(renewalInvoice.renewal.requestId, request.id);
assert.equal(renewalInvoice.status, "Unpaid");
assert.equal(renewalInvoice.tax, 11);
assert.equal(await scalar("select user_id from panel_notifications where id=$1", [request.data.notificationId]), u);
await db.exec("alter table panel_requests add constraint simulated_renewal_failure check (data->>'count' is distinct from '3') not valid");
await assert.rejects(() => renewal(u, 3), /simulated_renewal_failure/);
assert.equal(await scalar("select count(*)::int from panel_invoices where data->'renewal'->>'count'='3'"), 0);
assert.equal(await scalar("select count(*)::int from panel_notifications where title->>'en'='Renewal proforma created'"), 1);
await db.exec("alter table panel_requests drop constraint simulated_renewal_failure");
await db.query("update panel_invoices set data=jsonb_set(data,'{status}',to_jsonb('Paid'::text)) where id=$1", [renewalId]);
assert.equal(await scalar("select status from panel_requests where id=$1", [request.id]), "payment-confirmed");
assert.notEqual(await renewal(u, 1), renewalId);
await db.exec('set role authenticated');
await assert.rejects(() => renewal(u, 1), /permission denied/);
await db.exec('reset role');
console.log('Renewal SQL passed: ownership, term validation, idempotency, VAT, linked notification, rollback and payment state.');

await db.exec(await readFile('supabase/migrations/20261107110000_panel_invoice_buyer.sql','utf8'));
const personal = {kind:"personal",name:"Registered individual",nationalId:"1234567890",postalCode:"1234567890",address:"Registered address",email:"not-on-documents@example.test"};
const company = {kind:"company",name:"Approved representative",company:"Approved company",nationalId:"12345678901",economicCode:"12345",registrationNumber:"42",postalCode:"1234567890",address:"Approved address"};
const foreignBuyer = {...company, name:"Injected buyer"};
const saveBuyer = (user, profile) => db.query(
  "insert into panel_profiles(user_id,data) values($1,$2) on conflict(user_id) do update set data=excluded.data", [user,profile]);
const orderDocument = (user) => scalar("select panel_create_order_invoice($1,$2,null)", [user,
  {status:"Unpaid",currency:"TOMAN",customer:"Injected customer",buyer:foreignBuyer,items:[{price:200,quantity:1}]}]);
await saveBuyer(u, personal);
const issued = await orderDocument(u);
const buyerOf = (id) => scalar("select data->'buyer' from panel_invoices where id=$1",[id]);
const originalBuyer = await buyerOf(issued);
assert.equal(originalBuyer.name, personal.name);
assert.equal(originalBuyer.kind, "personal");
assert.equal("email" in originalBuyer,false);
assert.equal(await scalar("select data ? 'customer' from panel_invoices where id=$1",[issued]),false);
await saveBuyer(u, company);
assert.deepEqual(await buyerOf(issued), originalBuyer);
await assert.rejects(() => db.query("update panel_invoices set data=jsonb_set(data,'{buyer,name}',to_jsonb('tampered'::text)) where id=$1",[issued]),/buyer cannot be changed/);
await assert.rejects(() => db.query("update panel_invoices set data=data||'{\"officialNumber\":\"TOO-EARLY\"}'::jsonb where id=$1",[issued]),/requires payment/);
await assert.rejects(() => scalar("select panel_official_request($1,$2,$3)",[v,issued,foreignBuyer]),/Invoice unavailable/);
const officialTicket = await scalar("select panel_official_request($1,$2,$3)",[u,issued,foreignBuyer]);
assert.equal(await scalar("select panel_official_request($1,$2,null)",[u,issued]),officialTicket);
assert.deepEqual(await scalar("select data->'profile' from panel_requests where data->>'ticketNumber'=$1::text",[String(officialTicket)]),originalBuyer);
await db.query("select panel_settle_invoice($1,$2,220,'verified-buyer-payment')",[u,issued]);
await db.query("update panel_invoices set data=data||'{\"officialNumber\":\"APPROVED-LOCAL\"}'::jsonb where id=$1",[issued]);
assert.deepEqual(await buyerOf(issued),originalBuyer);
const companyRenewal = await renewal(u, 6);
assert.equal((await buyerOf(companyRenewal)).company, company.company);
await saveBuyer(v, {...company, registrationNumber:""});
await assert.rejects(() => orderDocument(v), /approved company billing profile/);
assert.equal(await buyerOf(renewalId),null); // pre-migration record: no backfill
await assert.rejects(() => scalar("select panel_official_request($1,$2,$3)",[u,renewalId,foreignBuyer]),/snapshot is incomplete/);
console.log('Invoice buyer SQL passed: server ownership, immutable snapshots, approved company details, legacy preservation, verified payment and official request/issuance guards.');
await db.exec(await readFile('supabase/migrations/20261108090000_panel_invoice_document.sql','utf8'));
await saveBuyer(u, {...personal,phone:"+12025550101"});
const discounts=[{title:{fa:"تخفیف ثابت",en:"Fixed discount"},amount:100},
 {title:{fa:"تخفیف درصدی",en:"Rate discount"},amount:200,percent:20}];
const adjusted = await scalar("select panel_create_order_invoice($1,$2,null)", [u,{
  status:"Unpaid",currency:"TOMAN",buyer:foreignBuyer,items:[{price:1000,quantity:1}],discountDetails:discounts}]);
const adjustedData = await scalar("select data from panel_invoices where id=$1",[adjusted]);
assert.equal(adjustedData.discount,300);
assert.equal(adjustedData.tax,70);
assert.deepEqual(adjustedData.discountDetails,discounts);
assert.equal(adjustedData.buyer.email,"owner@example.com");
assert.equal(adjustedData.buyer.phone,"+12025550101");
await assert.rejects(() => db.query("update panel_invoices set data=data||'{\"discount\":90}' where id=$1",[adjusted]),/amounts cannot be changed/);
await assert.rejects(() => scalar("select panel_create_order_invoice($1,$2,null)", [u,{
  status:"Unpaid",currency:"TOMAN",items:[{price:1000,quantity:1}],discountDetails:[{...discounts[0],amount:1200}]}]),/exceeds invoice subtotal/);
const captures=[{method:"wallet",amountToman:370,paidAt:new Date().toISOString()},
  {method:"online",amountToman:400,paidAt:new Date().toISOString(),reference:"gateway-001"}];
const settleDetails = (user, rows) => db.query("select panel_settle_invoice_detailed($1,$2,'verified-mixed-payment',$3::jsonb)",[user,adjusted,JSON.stringify(rows)]);
await assert.rejects(() => settleDetails(v,captures),/Invoice not payable/);
await assert.rejects(() => settleDetails(u,[captures[0]]),/amount mismatch/);
await settleDetails(u,captures);
await settleDetails(u,captures);
assert.equal(await scalar("select jsonb_array_length(payment_details) from panel_payment_settlements where invoice_id=$1",[adjusted]),2);
await assert.rejects(() => settleDetails(u,[{...captures[0],method:"card"},captures[1]]),/cannot be changed/);
assert.deepEqual(await buyerOf(issued),originalBuyer);
console.log('Invoice document SQL passed: confirmed contact snapshot, combined discounts, frozen totals, and verified split payment.');
await db.exec(await readFile('supabase/migrations/20261108100000_panel_ticket_reference.sql','utf8'));
const closedReference = (await db.query("insert into panel_tickets(user_id,subject,department,status) values($1,'VPN tunnel followup','technical','closed') returning id,number",[u])).rows[0];
const foreignReference = (await db.query("insert into panel_tickets(user_id,subject,department) values($1,'VPN tunnel followup','technical') returning id,number",[v])).rows[0];
const findReference = async (user,q) => (await db.query("select * from panel_ticket_reference_search($1,$2)",[user,q])).rows;
assert.deepEqual((await findReference(u,"vpn tunnel")).map(row=>row.id),[closedReference.id]);
// The search also matches subject substrings; an exact number must rank first.
const byExactNumber=await findReference(u,String(closedReference.number));
assert.equal(byExactNumber[0].id,closedReference.id);
assert.ok(!byExactNumber.some(row=>row.id===foreignReference.id));
assert.deepEqual(await findReference(u,"%"),[]);
await assert.rejects(() => db.query("insert into panel_tickets(user_id,subject,department,reference_ticket_id) values($1,'Cross account','technical',$2)",[u,foreignReference.id]),/panel_ticket_reference_fk/);
const followUp = await scalar("insert into panel_tickets(user_id,subject,department,reference_ticket_id) values($1,'Continue request','technical',$2) returning number",[u,closedReference.id]);
assert.notEqual(String(followUp),String(closedReference.number));
assert.equal(await scalar("select status from panel_tickets where id=$1",[closedReference.id]),"closed");
await db.exec('set role authenticated');
await assert.rejects(() => findReference(u,"vpn tunnel"),/permission denied/);
await db.exec('reset role');
console.log('Ticket reference SQL passed: search by number/title, account isolation, private RPC, independent follow-up and preservation of closed status.');
await db.exec(`create schema storage;
 create table storage.buckets(id text primary key,name text,public boolean,file_size_limit bigint,allowed_mime_types text[]);
 create table storage.objects(id uuid primary key default gen_random_uuid(),bucket_id text);
 alter table storage.objects enable row level security;
 grant usage on schema storage to authenticated;
 grant select,insert on storage.objects to authenticated;
 create policy simulate_other_bucket_policy on storage.objects to authenticated using (true) with check (true);`);
await db.exec(await readFile('supabase/migrations/20261108110000_panel_ticket_attachments.sql','utf8'));
assert.equal(await scalar("select public from storage.buckets where id='panel-ticket-attachments'"),false);
const batch = "2a000000-0000-0000-0000-000000000001", fileId = "2b000000-0000-0000-0000-000000000001";
const attachment={id:fileId,path:u+"/"+batch+"/"+fileId,name:"diagnostics.txt",size:50,type:"text/plain"};
await db.query("insert into panel_ticket_upload_batches(id,user_id,paths) values($1,$2,$3)",[batch,u,[attachment.path]]);
const writeAttachment=(user,ticket,files=[attachment])=>scalar(
 "select panel_ticket_write_with_files($1,$2,$3,'Attachment report','technical','{}',null,'Additional report',$4::jsonb)",
 [user,batch,ticket,JSON.stringify(files)]);
await assert.rejects(()=>writeAttachment(v,null),/batch unavailable/);
await assert.rejects(()=>writeAttachment(u,closedReference.id),/unavailable or closed/);
await assert.rejects(()=>writeAttachment(u,null,[{...attachment,path:attachment.path+"/forged"}]),/attachment ownership/);
const attachedTicket=await writeAttachment(u,null);
assert.equal(await scalar("select messages->0->'attachments'->0->>'id' from panel_tickets where id=$1",[attachedTicket]),fileId);
assert.equal(await scalar("select state from panel_ticket_upload_batches where id=$1",[batch]),"committed");
await assert.rejects(()=>writeAttachment(u,null),/batch unavailable/);
const orphan="2a000000-0000-0000-0000-000000000002";
await db.query("insert into panel_ticket_upload_batches(id,user_id,paths,created_at) values($1,$2,$3,now()-interval '16 min')",[orphan,u,["orphan"]]);
assert.equal((await db.query("select * from panel_claim_expired_ticket_uploads($1)",[v])).rows.length,0);
assert.equal(await scalar("select id from panel_claim_expired_ticket_uploads($1)",[u]),orphan);
await db.exec("insert into storage.objects(bucket_id) values('panel-ticket-attachments'),('public-example'); set role authenticated");
assert.equal(await scalar("select count(*)::int from storage.objects"),1);
await assert.rejects(()=>db.exec("insert into storage.objects(bucket_id) values('panel-ticket-attachments')"),/row-level security/);
await assert.rejects(()=>db.query("select * from panel_ticket_upload_batches"),/permission denied/);
await db.exec("reset role");
console.log("Ticket attachments SQL passed: private bucket, account and batch checks, atomic publication and cleanup of expired pending files.");
await db.exec(await readFile('supabase/migrations/20261108120000_panel_ticket_invoice.sql','utf8'));
await assert.rejects(()=>db.query("insert into panel_tickets(user_id,subject,department,invoice_id) values($1,'Foreign invoice','billing',$2)",[v,adjusted]),/panel_ticket_invoice_fk/);
await assert.rejects(()=>db.query("insert into panel_tickets(user_id,subject,department,invoice_id) values($1,'Wrong queue','technical',$2)",[u,adjusted]),/panel_ticket_invoice_billing/);
const invoiceTicket=await scalar("insert into panel_tickets(user_id,subject,department,invoice_id) values($1,'Owned invoice','billing',$2) returning id",[u,adjusted]);
assert.equal(await scalar("select invoice_id from panel_tickets where id=$1",[invoiceTicket]),adjusted);
const formalNumber=await scalar("select panel_official_request($1,$2,null)",[u,adjusted]);
assert.equal(await scalar("select invoice_id from panel_tickets where number=$1",[formalNumber]),adjusted);
const billingBatch="2a000000-0000-0000-0000-000000000003";
const billingAttachment={...attachment,path:u+"/"+billingBatch+"/"+fileId};
await db.query("insert into panel_ticket_upload_batches(id,user_id,paths) values($1,$2,$3)",[billingBatch,u,[billingAttachment.path]]);
const writeBillingFiles=(invoice)=>scalar("select panel_ticket_write_with_files($1,$2,null,'Invoice evidence','billing','{}',null,'Please reconcile this payment',$3::jsonb,$4)",[u,billingBatch,JSON.stringify([billingAttachment]),invoice]);
await assert.rejects(()=>writeBillingFiles("2a000000-0000-0000-0000-000000000009"),/panel_ticket_invoice_fk/);
assert.equal(await scalar("select state from panel_ticket_upload_batches where id=$1",[billingBatch]),"pending");
const billingWithFile=await writeBillingFiles(adjusted);
assert.equal(await scalar("select invoice_id from panel_tickets where id=$1",[billingWithFile]),adjusted);
console.log("Invoice ticket SQL passed: composite ownership, billing queue, official ticket link and atomic invoice binding with files.");
await db.exec(await readFile('supabase/migrations/20261108130000_domain_auto_renew.sql','utf8'));
const autoDomain='auto.example.net';
await db.query("insert into panel_inventory(id,user_id,kind,data,verified_at) values($1,$2,'domain',jsonb_build_object('domain',$1::text,'status','active','expiry',current_date+5),now())",[autoDomain,u]);
await assert.rejects(()=>scalar("select panel_set_domain_auto_renew($1,$2,true)",[v,autoDomain]),/Domain unavailable/);
assert.equal(await scalar("select panel_set_domain_auto_renew($1,$2,true)",[u,autoDomain]),true);
assert.equal(await scalar("select panel_set_domain_auto_renew($1,$2,true)",[u,autoDomain]),true);
assert.equal(await scalar("select count(*)::int from panel_requests where kind='domain-auto-renew-setting'"),1);
const claim=async fulfill=>(await db.query("select * from panel_claim_domain_renewals(14,4,$1)",[fulfill])).rows;
const job=(await claim(false))[0];
assert.equal(job.phase,'quote');
assert.equal((await claim(false)).length,0);
const finish=(item,step,data)=>scalar("select panel_finish_domain_renewal($1,$2,$3,$4)",[item.id,item.lease,step,data]);
await assert.rejects(()=>finish(job,'renewed',{expiry:"2099-01-01",status:"renewed"}),/Invalid domain renewal transition/);
const autoInvoice=await finish(job,"quote",{eligible:true,reference:"registrar-quote",expiresAt:new Date(Date.now()+3600000).toISOString(),subtotalToman:1000});
assert.equal((await claim(true)).length,0);
await db.query("select panel_settle_invoice($1,$2,1100,'verified-domain-payment')",[u,autoInvoice]);
assert.equal((await claim(false)).length,0);
const paidJob=(await claim(true))[0];
assert.equal(paidJob.payment_reference,"verified-domain-payment");
await assert.rejects(()=>finish(paidJob,"renewed",{status:"renewed",expiry:"2020-01-01",reference:"bad"}),/registrar confirmation required/);
const newExpiry=await scalar("select (current_date+370)::text");
await finish(paidJob,"renewed",{status:"renewed",expiry:newExpiry,reference:"registrar-confirmed"});
assert.equal(await scalar("select data->>'expiry' from panel_inventory where id=$1",[autoDomain]),newExpiry);
assert.equal(await scalar("select count(*)::int from panel_domain_renewal_jobs where domain_id=$1",[autoDomain]),1);
console.log("Domain auto renewal SQL passed: ownership and audit, invoice deduplication, verified settlement and registrar-gated expiry.");
await db.exec(await readFile('supabase/migrations/20261108140000_company_official_documents.sql','utf8'));
const companyUser="00000000-0000-0000-0000-000000000084";
await db.query("insert into auth.users(id,email,email_confirmed_at) values($1,'company@example.test',now())",[companyUser]);
await saveBuyer(companyUser,{...personal,phone:"+12025550101"});
const reviewed=await scalar("select panel_identity_request($1,'account-conversion',$2)",[companyUser,company]);
const reviewRequest=await scalar("select id from panel_requests where user_id=$1 and kind='account-conversion'",[companyUser]);
assert.ok(reviewed);
await db.query("select panel_approve_identity_request($1,'test-company-evidence')",[reviewRequest]);
const companyInvoice=await orderDocument(companyUser);
const ticketsBefore=await scalar("select count(*)::int from panel_tickets where user_id=$1",[companyUser]);
const prepare=(owner,id)=>scalar("select panel_prepare_official_document($1,$2)",[owner,id]);
assert.equal((await prepare(u,adjusted)).state,"profile-required");
await assert.rejects(()=>prepare(u,companyInvoice),/Invoice unavailable/);
const officialDraft=await prepare(companyUser,companyInvoice);
assert.equal(officialDraft.document.officialDraft,true);assert.equal(officialDraft.ready,false);
assert.equal((await prepare(companyUser,companyInvoice)).id,officialDraft.id);
assert.equal(await scalar("select count(*)::int from panel_tickets where user_id=$1",[companyUser]),ticketsBefore);
await db.query("insert into panel_financial_seller(data) values($1)",[{...company,company:"Seller example",email:"seller@example.test",phone:"+12025550101"}]);
const finalize=(doc,number="FISCAL-1234")=>scalar("select panel_finalize_official_document($1,$2,$3,'verified-tax-confirmation',$4)",[companyUser,doc.id,number,doc.document]);
await assert.rejects(()=>finalize(officialDraft),/prerequisites/);
await db.query("select panel_settle_invoice($1,$2,220,'company-official-payment')",[companyUser,companyInvoice]);
const readyDoc=await prepare(companyUser,companyInvoice);
assert.equal(readyDoc.ready,true);
const finalDoc=await finalize(readyDoc);
assert.equal(finalDoc.officialNumber,"FISCAL-1234");
assert.equal(finalDoc.seller.company,"Seller example");
await db.query("update panel_financial_seller set data=data||'{\"company\":\"Changed seller\"}'");
assert.deepEqual((await prepare(companyUser,companyInvoice)).document,finalDoc);
await assert.rejects(()=>finalize(readyDoc,"FISCAL-OTHER"),/immutable/);
assert.equal(await scalar("select count(*)::int from panel_tickets where user_id=$1",[companyUser]),ticketsBefore);
console.log("Official document SQL passed: reviewed company only, no tickets, verified payment, unique idempotent issuance and immutable seller/buyer.");
await db.exec(await readFile('supabase/migrations/20261108150000_panel_updates.sql','utf8'));
await db.exec(`insert into panel_updates(kind,title,body,priority,state,publish_at,expires_at) values
 ('offer','{"fa":"Offer","en":"Offer"}','{"fa":"Body","en":"Body"}',100,'published',now()-interval '1 day',null),
 ('urgent','{"fa":"Notice","en":"Notice"}','{"fa":"Body","en":"Body"}',0,'published',now()-interval '1 day',null),
 ('guide','{"fa":"Future","en":"Future"}','{"fa":"Body","en":"Body"}',0,'published',now()+interval '1 day',null),
 ('service','{"fa":"Expired","en":"Expired"}','{"fa":"Body","en":"Body"}',0,'published',now()-interval '2 days',now()-interval '1 day'),
 ('feature','{"fa":"Draft","en":"Draft"}','{"fa":"Body","en":"Body"}',0,'draft',now()-interval '1 day',null)`);
assert.deepEqual((await db.query("select kind from panel_live_updates()")).rows.map(v=>v.kind),["urgent","offer"]);
await db.exec("set role authenticated");
await assert.rejects(()=>db.query("select * from panel_live_updates()"),/permission denied/);
await db.exec("reset role");
console.log("Dashboard updates SQL passed: only active published rows, urgency before commercial priority and private publication access.");
await db.exec(await readFile('supabase/migrations/20261108160000_loyalty_ledger.sql','utf8'));
const loyalty=(owner)=>scalar("select panel_loyalty_snapshot($1)",[owner]);
const loyalInvoice=await scalar("select panel_create_order_invoice($1,$2,null)",[companyUser,{
  status:"Unpaid",currency:"TOMAN",quoteReference:"verified-service-quote",items:[{price:5500000,quantity:1}]}]);
assert.equal((await loyalty(companyUser)).balance,0);
await db.query("insert into panel_referrals(referred_id,sponsor_id) values($1,$2)",[companyUser,u]);
await db.query("select panel_settle_invoice($1,$2,6050000,'club-verified-purchase')",[companyUser,loyalInvoice]);
await db.query("select panel_settle_invoice($1,$2,6050000,'club-verified-purchase')",[companyUser,loyalInvoice]);
assert.equal((await loyalty(companyUser)).balance,55);
assert.equal((await loyalty(companyUser)).level.id,"silver");
assert.equal((await loyalty(u)).balance,5);
assert.equal((await loyalty(v)).history.length,0);
const addReward=kind=>scalar("insert into panel_loyalty_rewards(kind,title,body,points,active,stock,validity_days) values($1,$2,$2,10,true,1,7) returning id",
 [kind,{fa:"نمونهٔ تست",en:"Test offer"}]);
const accessReward=await addReward("access"), billingReward=await addReward("billing");
const claimReward=(owner,reward,key)=>scalar("select panel_claim_loyalty_reward($1,$2,$3)",[owner,reward,key]);
const claimKey="e1000000-0000-0000-0000-000000000001";
await assert.rejects(()=>claimReward(companyUser,billingReward,claimKey),/Reward unavailable/);
await assert.rejects(()=>claimReward(v,accessReward,claimKey),/Reward unavailable/);
const claimId=await claimReward(companyUser,accessReward,claimKey);
assert.equal(await claimReward(companyUser,accessReward,claimKey),claimId);
assert.equal((await loyalty(companyUser)).balance,45);
assert.equal((await loyalty(companyUser)).qualifying,55);
await db.query("select panel_resolve_loyalty_claim($1,'cancelled','test-cancel-reward')",[claimId]);
assert.equal((await loyalty(companyUser)).balance,55);
const earnId=(await loyalty(companyUser)).history.find(x=>x.event==="purchase").id;
await db.query("select panel_reverse_loyalty_event($1,'refund','verified-refund-123')",[earnId]);
await db.query("select panel_reverse_loyalty_event($1,'refund','verified-refund-123')",[earnId]);
assert.equal((await loyalty(companyUser)).balance,0);
assert.equal((await loyalty(companyUser)).level.id,"base");
const loyaltyDomain="club-renew.example.net";
await db.query("insert into panel_inventory(id,user_id,kind,domain_auto_renew,data,verified_at) values($1,$2,'domain',true,jsonb_build_object('domain',$1::text,'status','active','expiry',current_date+4),now())",[loyaltyDomain,companyUser]);
const loyaltyJob=(await claim(false)).find(item=>item.domain_id===loyaltyDomain);
const loyaltyDomainInvoice=await finish(loyaltyJob,"quote",{eligible:true,reference:"club-renew-quote",expiresAt:new Date(Date.now()+3600000).toISOString(),subtotalToman:100000});
await db.query("select panel_settle_invoice($1,$2,110000,'club-renew-paid')",[companyUser,loyaltyDomainInvoice]);
assert.equal((await loyalty(companyUser)).balance,0);
const loyaltyRenewed=(await claim(true)).find(item=>item.domain_id===loyaltyDomain);
await finish(loyaltyRenewed,"renewed",{status:"renewed",expiry:newExpiry,reference:"REG-7"});
assert.equal((await loyalty(companyUser)).balance,1);
await db.exec("set role authenticated");
await assert.rejects(()=>loyalty(companyUser),/permission denied/);
await assert.rejects(()=>db.query("select * from panel_loyalty_ledger"),/permission denied/);
await db.exec("reset role");
console.log("Loyalty SQL passed: verified settlement awards, referrals, levels, idempotent claim and reversal, and billing reward gate.");
await db.exec(await readFile("supabase/migrations/20261113120000_commission_wallet.sql","utf8"));
await db.exec(await readFile("supabase/migrations/20261113121000_commission_transfer_tickets.sql","utf8"));
assert.equal(await scalar("select wallet_kind from panel_ledger where provider_reference=$1",["affiliate:"+commissionOrder]),"credit");
await db.query("insert into panel_affiliates values($1,$2)",[u,{approved:true,ratePercent:5}]);
const commissionOrderNew=await scalar("select panel_create_order_invoice($1,$2,null)",[companyUser,{
  status:"Unpaid",currency:"TOMAN",quoteReference:"commission-wallet-purchase",items:[{price:2000000,quantity:1}],
}]);
await db.query("select panel_settle_invoice($1,$2,2200000,'commission-wallet-settlement')",[companyUser,commissionOrderNew]);
assert.equal(await scalar("select wallet_kind from panel_ledger where provider_reference=$1",["affiliate:"+commissionOrderNew]),"commission");
const balances=owner=>scalar("select panel_commission_balances_v1($1)",[owner]);
const transfer=(owner,value,key)=>scalar("select panel_transfer_commission_v1($1,$2,$3)",[owner,value,key]);
const transferKey="e2000000-0000-0000-0000-000000000001";
const nextKey="e2000000-0000-0000-0000-000000000002";
const extraKey="e2000000-0000-0000-0000-000000000003";
const failedKey="e2000000-0000-0000-0000-000000000004";
const ledgerTotal=owner=>scalar("select coalesce(sum(amount_toman),0)::bigint from panel_ledger where user_id=$1",[owner]);
const initial=await balances(u);
const before=await ledgerTotal(u);
assert.equal(initial.availableToman,100000);
assert.equal((await balances(v)).availableToman,0);
await db.query("select panel_request_withdrawal($1,20000,$2)",[u,{walletKind:"commission"}]);
assert.equal((await balances(u)).reservedToman,20000);
assert.equal((await balances(u)).creditAvailableToman,initial.creditAvailableToman);
await assert.rejects(()=>transfer(u,80001,transferKey),/Insufficient available commission/);
await assert.rejects(()=>transfer(v,1,transferKey),/Insufficient available commission/);
await assert.rejects(()=>transfer(u,-1,transferKey),/Invalid transfer amount/);
const transferId=await transfer(u,30000,transferKey);
assert.equal(await transfer(u,30000,transferKey),transferId);
await assert.rejects(()=>transfer(u,30001,transferKey),/different amount/);
assert.deepEqual(await balances(u),{...initial,reservedToman:20000,availableToman:50000,
  creditAvailableToman:initial.creditAvailableToman+30000,transferredToman:30000});
assert.equal(await ledgerTotal(u),before);
const receipt=(await db.query("select * from panel_commission_transfers where id=$1",[transferId])).rows[0];
assert.match(receipt.tracking_number,/^CT-[A-F0-9]{32}$/);
assert.equal(Number(receipt.net_toman),30000);
assert.equal(Number(receipt.fee_toman),0);
assert.ok(new Date(receipt.completed_at) >= new Date(receipt.requested_at));
assert.equal(await scalar("select count(*)::int from panel_ledger where category='commission-transfer' and description=$1",[receipt.tracking_number]),2);
assert.equal(await scalar("select count(*)::int from panel_notifications where user_id=$1 and body->>'en' like '%'||$2||'%'",[u,receipt.tracking_number]),1);

await db.exec("create function test_transfer_rollback() returns trigger language plpgsql as $$ begin raise exception 'test receipt error'; end $$; create trigger test_transfer_rollback before insert on panel_commission_transfers for each row execute function test_transfer_rollback()");
const beforeFailure=await balances(u);
await assert.rejects(()=>transfer(u,1,failedKey),/test receipt error/);
assert.deepEqual(await balances(u),beforeFailure);
assert.equal(await scalar("select count(*)::int from panel_commission_transfers where request_key=$1",[failedKey]),0);
await db.exec("drop trigger test_transfer_rollback on panel_commission_transfers; drop function test_transfer_rollback()");
const contending=await Promise.allSettled([transfer(u,40000,nextKey),transfer(u,40000,extraKey)]);
assert.equal(contending.filter(row=>row.status==="fulfilled").length,1);
assert.match(contending.find(row=>row.status==="rejected").reason.message,/Insufficient available commission/);
assert.equal((await balances(u)).availableToman,10000);
assert.equal(await ledgerTotal(u),before);

const createTransferFollowUp=(owner,receiptId,confirm=null,batchId=null,files=[])=>scalar(
  "select panel_create_commission_transfer_ticket_v1($1,$2,$3,$4,null,$5,$6,$7)",
  [owner,receiptId,"Follow up on transfer","Customer can edit tracking text; the transfer link remains canonical.",confirm,batchId,JSON.stringify(files)]);
const ledgerRows=await scalar("select count(*)::int from panel_ledger");
const balancesBeforeTicket=await balances(u);
await assert.rejects(()=>createTransferFollowUp(v,transferId),/Transfer unavailable/);
await assert.rejects(()=>db.query("insert into panel_tickets(user_id,subject,department,commission_transfer_id,context) values($1,'spoof','billing',$2,'{\"issueId\":\"commission-transfer-followup\"}')",[v,transferId]),/foreign key constraint/);
await assert.rejects(()=>db.query("insert into panel_tickets(user_id,subject,department,context) values($1,'missing link','billing','{\"issueId\":\"commission-transfer-followup\"}')",[u]),/check constraint/);
const followTicket=await createTransferFollowUp(u,transferId);
const followNumber=await scalar("select number from panel_tickets where id=$1 and commission_transfer_id=$2 and user_id=$3 and department='billing'",[followTicket,transferId,u]);
assert.ok(Number(followNumber)>1000);
assert.equal(await scalar("select count(*)::int from panel_notifications where user_id=$1 and body->>'en' like '%#'||$2||'.'",[u,String(followNumber)]),1);
await assert.rejects(()=>createTransferFollowUp(u,transferId),/An open ticket already exists/);
await assert.rejects(()=>createTransferFollowUp(u,transferId,transferId),/An open ticket already exists/);
const ticketBatch="e3000000-0000-0000-0000-000000000001";
const followFiles=["e3000000-0000-0000-0000-000000000002","e3000000-0000-0000-0000-000000000003"].map((id,index)=>({
  id,path:[u,ticketBatch,id].join("/"),name:"sample-"+index+".txt",type:"text/plain",size:12,
}));
await db.query("insert into panel_ticket_upload_batches(id,user_id,paths) values($1,$2,$3)",[ticketBatch,u,followFiles.map(file=>file.path)]);
await assert.rejects(()=>createTransferFollowUp(u,transferId,followTicket,ticketBatch,[followFiles[0]]),/Invalid ticket files/);
assert.equal(await scalar("select state from panel_ticket_upload_batches where id=$1",[ticketBatch]),"pending");
const attachedFollowUp=await createTransferFollowUp(u,transferId,followTicket,ticketBatch,followFiles);
assert.equal(await scalar("select ticket_id from panel_ticket_upload_batches where id=$1 and state='committed'",[ticketBatch]),attachedFollowUp);
assert.equal(await scalar("select jsonb_array_length(messages->0->'attachments') from panel_tickets where id=$1 and commission_transfer_id=$2",[attachedFollowUp,transferId]),2);
await assert.rejects(()=>createTransferFollowUp(u,transferId,followTicket),/An open ticket already exists/);
await db.query("update panel_tickets set status='closed' where commission_transfer_id=$1",[transferId]);
assert.ok(await createTransferFollowUp(u,transferId));
assert.equal(await scalar("select count(*)::int from panel_ledger"),ledgerRows);
assert.deepEqual(await balances(u),balancesBeforeTicket);
await db.exec("set role authenticated");
await assert.rejects(()=>db.query("select * from panel_commission_transfers"),/permission denied/);
await assert.rejects(()=>transfer(u,1,failedKey),/permission denied/);
await assert.rejects(()=>createTransferFollowUp(u,transferId),/permission denied/);
await db.exec("reset role");
console.log("Commission SQL passed: historical credit, verified earnings, reservations, idempotency, rollback, receipts, owner-bound tickets, duplicate control, notifications and two attachments without wallet changes.");
await db.exec(await readFile("supabase/migrations/20261114100000_panel_update_reads.sql","utf8"));
const liveUpdate=await scalar("select id from panel_live_updates() where kind='urgent'");
const futureUpdate=await scalar("select id from panel_updates where kind='guide'");
const expiredUpdate=await scalar("select id from panel_updates where kind='service'");
const markUpdate=(owner,id)=>scalar("select panel_mark_update_read_v1($1,$2)",[owner,id]);
assert.equal(await markUpdate(u,futureUpdate),false);
assert.equal(await markUpdate(u,expiredUpdate),false);
assert.equal(await markUpdate(u,liveUpdate),true);
assert.equal(await markUpdate(u,liveUpdate),true);
assert.equal(await scalar("select count(*)::int from panel_update_reads where update_id=$1 and user_id=$2",[liveUpdate,u]),1);
assert.equal(await scalar("select count(*)::int from panel_update_reads where update_id=$1 and user_id=$2",[liveUpdate,v]),0);
await db.exec("set role authenticated");
await assert.rejects(()=>markUpdate(v,liveUpdate),/permission denied/);
await assert.rejects(()=>db.query("select * from panel_update_reads"),/permission denied/);
await db.exec("reset role");
console.log("Dashboard update read tracking passed: isolated accounts, idempotence, publication gate and private writes.");
await db.exec(await readFile("supabase/migrations/20261114101000_loyalty_header.sql","utf8"));
const clubHeader=owner=>scalar("select panel_loyalty_header_v1($1)",[owner]);
for (const owner of [u,v,companyUser]) {
  const summary=await loyalty(owner);
  assert.deepEqual(await clubHeader(owner),{balance:summary.balance,level:summary.level});
}
await db.exec("set role authenticated");
await assert.rejects(()=>clubHeader(v),/permission denied/);
await db.exec("reset role");
console.log("Loyalty header matches the existing ledger, levels and account isolation.");
await db.exec(await readFile("supabase/migrations/20261114102000_panel_calendar.sql","utf8"));
const eventId=await scalar("insert into panel_calendar_events(user_id,title,event_at,remind_at) values($1,'Upcoming local event',now()+interval '1 day',now()-interval '1 minute') returning id",[u]);
assert.equal(await scalar("select panel_complete_calendar_event_v1($1,$2)",[v,eventId]),false);
assert.equal(await scalar("select panel_emit_due_calendar_v1()"),1);
assert.equal(await scalar("select panel_emit_due_calendar_v1()"),0);
assert.equal(await scalar("select count(*)::int from panel_notifications where user_id=$1 and body->>'en'='Upcoming local event'",[u]),1);
assert.equal(await scalar("select panel_complete_calendar_event_v1($1,$2)",[u,eventId]),true);
await db.exec("set role authenticated");
await assert.rejects(()=>db.query("select * from panel_calendar_events"),/permission denied/);
await assert.rejects(()=>db.query("select panel_emit_due_calendar_v1()"),/permission denied/);
await db.exec("reset role");
console.log("Calendar SQL passed: account ownership, durable notifications, deduplication and private scheduling.");
await db.exec("create table auth.sessions(id uuid primary key,user_id uuid references auth.users(id),created_at timestamptz)");
await db.exec(await readFile("supabase/migrations/20261121100000_panel_idle_session.sql","utf8"));
const otherDevice = "00000000-0000-0000-0000-000000000012";
await db.query("insert into auth.sessions values($1,$2,clock_timestamp()),($3,$2,clock_timestamp())",[session,u,otherDevice]);
const idle = (user, id, touch = false, minutes = null) =>
  scalar("select panel_idle_state($1,$2,$3,$4)",[user,id,touch,minutes]);
const initialIdle = await idle(u,session);
assert.equal(initialIdle.minutes,60);
assert.ok(initialIdle.remainingMs > 3_590_000);
assert.deepEqual(await idle(v,session,true),{expired:true});
await db.query("update panel_idle_sessions set last_activity_at=clock_timestamp()-interval '10 minutes' where session_id=$1",[session]);
assert.ok((await idle(u,session)).remainingMs < 3_001_000);
assert.ok((await idle(u,session,true)).remainingMs > 3_590_000);
assert.equal((await idle(u,session,false,5)).minutes,5);
await assert.rejects(() => idle(u,session,false,181),/Invalid idle timeout/);
await idle(u,otherDevice);
await db.query("update panel_idle_sessions set last_activity_at=clock_timestamp()-interval '6 minutes' where session_id=$1",[otherDevice]);
await idle(u,session,false,180);
assert.deepEqual(await idle(u,otherDevice,true),{expired:true});
await db.query("update panel_idle_sessions set last_activity_at=clock_timestamp()-interval '181 minutes' where session_id=$1",[session]);
assert.deepEqual(await idle(u,session,true),{expired:true});
assert.deepEqual(await idle(u,session,false,5),{expired:true});
await db.query("delete from auth.sessions where id=$1",[session]);
assert.equal(await scalar("select count(*)::int from panel_idle_sessions where session_id=$1",[session]),0);
await db.exec("set role authenticated");
await assert.rejects(() => idle(u,otherDevice,true),/permission denied/);
await assert.rejects(() => db.query("select * from panel_idle_sessions"),/permission denied/);
await db.exec("reset role");
console.log("Idle sessions SQL passed: owner isolation, inactivity vs polling, account limits, no revival, and revoked-session cleanup.");
await db.exec(await readFile("supabase/migrations/20261121101000_panel_bank_review.sql","utf8"));
const financeUser = "00000000-0000-0000-0000-000000000034";
await db.query("insert into auth.users(id) values($1)",[financeUser]);
const bankIban = "IR" + "0".repeat(20) + "1001";
const otherIban = "IR" + "0".repeat(20) + "1002";
const personalId = "0000001001";
const depositKey = "00000000-0000-0000-0000-000000000071";
const bankReq = (owner,kind,value,key,method=null,reference=null,number=null,wallet="credit",iban=null) =>
  scalar("select panel_bank_request_v1($1,$2,$3,$4,$5,$6,$7,$8,$9)",[owner,kind,value,key,method,reference,number,wallet,iban]);
await db.query("insert into panel_profiles(user_id,data) values($1,$2) on conflict(user_id) do update set data=excluded.data",
  [u,{kind:"personal",name:"Local bank test",nationalId:personalId}]);
await db.query("insert into panel_bank_accounts(user_id,iban,owner_name,verified_at) values($1,$2,'Legacy placeholder',now()) on conflict do nothing",[u,bankIban]);
await assert.rejects(() => bankReq(u,"withdraw",10,depositKey),/Verified bank owner required/);
const verification = await scalar("insert into panel_requests(user_id,kind,data) values($1,'bank-verification',$2) returning id",[u,{iban:bankIban}]);
const approveOwner = (reviewer,request,ownerKind,legalId,representative,bankOwner,iban) =>
  db.query("select panel_review_bank_v1($1,$2,'approved','trusted-local-evidence',$3,$4,$5,$6,$7)",
    [reviewer,request,ownerKind,legalId,representative,bankOwner,iban]);
await assert.rejects(() => approveOwner(u,verification,"personal",personalId,null,personalId,bankIban),/Bank request unavailable/);
await assert.rejects(() => approveOwner(financeUser,verification,"personal",personalId,null,"0000001002",bankIban),/Ownership does not match/);
await approveOwner(financeUser,verification,"personal",personalId,null,personalId,bankIban);
await assert.rejects(() => bankReq(u,"withdraw",10,depositKey,null,null,null,"credit",otherIban),/Verified bank owner required/);
const companyId = "00000001001", companyRep = "0000002111";
await db.query("insert into panel_profiles(user_id,data) values($1,$2) on conflict(user_id) do update set data=excluded.data",
  [v,{kind:"company",name:"Company rep",company:"Bank test company",nationalId:companyId,representativeNationalId:companyRep}]);
const companyProof = await scalar("insert into panel_requests(user_id,kind,data) values($1,'bank-verification',$2) returning id",[v,{iban:otherIban}]);
await assert.rejects(() => approveOwner(financeUser,companyProof,"company",companyId,"0000002112",companyId,otherIban),/Ownership does not match/);
await approveOwner(financeUser,companyProof,"company",companyId,companyRep,companyId,otherIban);
assert.equal(await scalar("select panel_bank_owner_v1($1)",[v]),otherIban);
{
const receipt = (await db.query("insert into panel_tickets(user_id,subject,department) values($1,'Bank receipt','billing') returning id,number",[u])).rows[0];
await db.query("insert into panel_ticket_upload_batches(id,user_id,paths,state,ticket_id) values(gen_random_uuid(),$1,array['receipt.pdf'],'committed',$2)",[u,receipt.id]);
await assert.rejects(() => bankReq(u,"bank-deposit",125,depositKey,"transfer","TEST-001",receipt.number),/method or payment reference unavailable/);
await db.exec("insert into panel_bank_methods values('transfer',true,'Local mock bank','mock-beneficiary')");
await assert.rejects(() => bankReq(v,"bank-deposit",125,depositKey,"transfer","TEST-001",receipt.number),/billing ticket with a receipt/);
const beforeBank = await scalar("select panel_wallet_available_v1($1,'credit')::int",[u]);
const bankDeposit = await bankReq(u,"bank-deposit",125,depositKey,"transfer","TEST-001",receipt.number);
assert.equal(await bankReq(u,"bank-deposit",125,depositKey,"transfer","TEST-001",receipt.number),bankDeposit);
await assert.rejects(() => bankReq(u,"bank-deposit",126,depositKey,"transfer","TEST-001",receipt.number),/request key already used/);
await assert.rejects(() => bankReq(u,"bank-deposit",125,session,"transfer","TEST-001",receipt.number),/duplicate key/);
await assert.rejects(() => db.query("select panel_reconcile_bank_v1($1,'provider:test','bank:evt001',$2,124,'mock-beneficiary','TEST-001')",[bankDeposit,bankIban]),/does not match/);
assert.equal(await scalar("select panel_wallet_available_v1($1,'credit')::int",[u]),beforeBank);
const ledgerResult = await scalar("select panel_reconcile_bank_v1($1,'provider:test','bank:evt001',$2,125,'mock-beneficiary','TEST-001')",[bankDeposit,bankIban]);
assert.equal(await scalar("select panel_reconcile_bank_v1($1,'provider:test','bank:evt001',$2,125,'mock-beneficiary','TEST-001')",[bankDeposit,bankIban]),ledgerResult);
assert.equal(await scalar("select panel_wallet_available_v1($1,'credit')::int",[u]),beforeBank+125);
const cashOut = await bankReq(u,"withdraw",15,session);
assert.equal(await bankReq(u,"withdraw",15,session),cashOut);
const availableAfterReservation = await scalar("select panel_wallet_available_v1($1,'credit')::int",[u]);
assert.equal(availableAfterReservation,beforeBank+110);
await assert.rejects(() => db.query("select panel_reconcile_bank_v1($1,'manual','bank:evt002',$2,15,null,null,$3)",[cashOut,bankIban,financeUser]),/not eligible/);
await db.query("select panel_review_bank_v1($1,$2,'approved','manual-payout-evidence',null,null,null,null,$3,15)",[financeUser,cashOut,bankIban]);
await assert.rejects(() => db.query("select panel_reconcile_bank_v1($1,'manual','bank:evt001',$2,15,null,null,$3)",[cashOut,bankIban,financeUser]),/duplicate key/);
await db.query("select panel_reconcile_bank_v1($1,'manual','bank:evt002',$2,15,null,null,$3)",[cashOut,bankIban,financeUser]);
assert.equal(await scalar("select panel_wallet_available_v1($1,'credit')::int",[u]),availableAfterReservation);
await db.exec("set role authenticated");
await assert.rejects(() => db.query("select * from panel_bank_owner_proofs"),/permission denied/);
await assert.rejects(() => db.query("select panel_bank_owner_v1($1)",[u]),/permission denied/);
await db.exec("reset role");
console.log("Bank SQL passed: personal/company ownership, receipt isolation, approved methods, reviewer attribution, exact matching, replay and wallet reservation.");
}
await db.exec(await readFile("supabase/migrations/20261121102000_panel_ssh_keys.sql","utf8"));
const sshFingerprint = "SHA256:" + "A".repeat(43);
const sshWire = "ssh-ed25519 " + "A".repeat(68);
await db.query("insert into panel_ssh_keys(user_id,label,public_key,fingerprint) values($1,'fixture',$2,$3)",[u,sshWire,sshFingerprint]);
await assert.rejects(() => db.query("insert into panel_ssh_keys(user_id,label,public_key,fingerprint) values($1,'again',$2,$3)",[u,sshWire,sshFingerprint]),/duplicate key/);
await db.query("insert into panel_ssh_keys(user_id,label,public_key,fingerprint) values($1,'another account',$2,$3)",[v,sshWire,sshFingerprint]);
await db.exec("set role authenticated");
await assert.rejects(() => db.query("select * from panel_ssh_keys"),/permission denied/);
await db.exec("reset role");
console.log("SSH SQL passed: per-account fingerprints and no direct browser access.");
await db.exec(await readFile("supabase/migrations/20261121103000_panel_infrastructure_requests.sql","utf8"));
{
  const source = {providerId:"isolated-host",providerServerId:"lab-1",datacenterId:"zone-one"};
  const target = {providerId:"isolated-host",providerServerId:"lab-2",datacenterId:"zone-one"};
  await db.query("insert into panel_inventory(id,user_id,kind,data,verified_at) values('lab-1',$1,'vps',$2,now()),('lab-2',$1,'vps',$3,now())",
    [u,{providerOperationsV1:source},{providerOperationsV1:target}]);
  const expiresAt = new Date(Date.now()+60000).toISOString();
  const quoteData = {serviceId:"lab-1",sourceIdentity:source,targetId:"lab-2",targetIdentity:target,
    selections:["address-1","address-2"],expiresAt};
  const storeQuote = (data) => scalar("insert into panel_requests(user_id,kind,status,data) values($1,'ip-operation','quoted',$2) returning id",[u,data]);
  const confirm = (user,id,resource="address-1") =>
    scalar("select panel_confirm_infrastructure_v1($1,$2,'ip-operation','lab-1',$3)",[user,id,resource]);
  const quote = await storeQuote(quoteData);
  await assert.rejects(() => confirm(v,quote),/Quote unavailable/);
  await assert.rejects(() => confirm(u,quote,"outside-quote"),/Quote unavailable/);
  const expired = await storeQuote({...quoteData,expiresAt:new Date(0).toISOString()});
  await assert.rejects(() => confirm(u,expired),/Quote expired/);
  assert.deepEqual(await confirm(u,quote),{id:quote,status:"pending"});
  assert.deepEqual(await confirm(u,quote),{id:quote,status:"pending"});
  await assert.rejects(() => confirm(u,quote,"address-2"),/already confirmed/);
  const moved = await storeQuote(quoteData);
  await db.query("update panel_inventory set user_id=$1 where id='lab-2'",[v]);
  await assert.rejects(() => confirm(u,moved),/ownership or verified network changed/);
  await db.exec("set role authenticated");
  await assert.rejects(() => confirm(u,quote),/permission denied/);
  await db.exec("reset role");
  console.log("Infrastructure confirmation SQL passed: exact owner/network, selection, expiry, replay and private access.");
}
await db.exec(await readFile("supabase/migrations/20261121104000_panel_infrastructure_worker.sql","utf8"));
{
  const source = {providerId:"isolated-host",providerServerId:"lab-1",datacenterId:"zone-one"};
  const savedFunds = await scalar("select panel_wallet_available_v1($1,'credit')::int",[u]);
  const createQuote = (cost) => scalar("insert into panel_requests(user_id,kind,status,data) values($1,'recovery-operation','quoted',$2) returning id",
    [u,{serviceId:"lab-1",sourceIdentity:source,request:{kind:"snapshot",operation:"create",days:3},
      selections:["snapshot"],expiresAt:new Date(Date.now()+60_000).toISOString(),priceToman:cost}]);
  const confirm = (id) => scalar("select panel_confirm_infrastructure_v1($1,$2,'recovery-operation','lab-1','snapshot')",[u,id]);
  await assert.rejects(() => createQuote(savedFunds+1).then(confirm),/Insufficient available funds/);
  const paidJob = await createQuote(12);
  await confirm(paidJob);
  assert.equal(await scalar("select panel_wallet_available_v1($1,'credit')::int",[u]),savedFunds-12);
  const jobs = (await db.query("select * from panel_claim_infrastructure_v1(10)")).rows;
  const job = jobs.find((job) => job.id===paidJob);
  assert.ok(job?.data.lease);
  assert.equal((await db.query("select * from panel_claim_infrastructure_v1(10)")).rows.length,0);
  const finish = (outcome,result=null,lease=job.data.lease) =>
    scalar("select panel_finish_infrastructure_v1($1,$2,$3,'test-provider-reference',$4)",[paidJob,lease,outcome,result]);
  assert.equal(await finish("completed","point-1",session),false);
  await assert.rejects(() => finish("completed"),/Verified recovery point required/);
  assert.equal(await scalar("select count(*)::int from panel_ledger where provider_reference=$1",["infrastructure-v1:"+paidJob]),0);
  assert.equal(await finish("completed","point-1"),true);
  assert.equal(await finish("completed","point-1"),false);
  assert.equal(await scalar("select count(*)::int from panel_ledger where provider_reference=$1",["infrastructure-v1:"+paidJob]),1);
  assert.equal(await scalar("select panel_wallet_available_v1($1,'credit')::int",[u]),savedFunds-12);

  const rejected = await createQuote(18);
  await confirm(rejected);
  const retryJob = (await db.query("select * from panel_claim_infrastructure_v1(10)")).rows.find((job) => job.id===rejected);
  assert.equal(await scalar("select panel_finish_infrastructure_v1($1,$2,'provider-pending')",[rejected,retryJob.data.lease]),true);
  assert.equal(await scalar("select panel_wallet_available_v1($1,'credit')::int",[u]),savedFunds-30);
  await db.query("update panel_requests set data=data||jsonb_build_object('retryAt','2026-01-01T00:00:00Z') where id=$1",[rejected]);
  const rejectedJob = (await db.query("select * from panel_claim_infrastructure_v1(10)")).rows.find((job) => job.id===rejected);
  assert.notEqual(retryJob.data.lease,rejectedJob.data.lease);
  assert.equal(await scalar("select panel_finish_infrastructure_v1($1,$2,'failed')",[rejected,rejectedJob.data.lease]),true);
  assert.equal(await scalar("select panel_wallet_available_v1($1,'credit')::int",[u]),savedFunds-12);
  console.log("Infrastructure worker SQL passed: wallet holds, leases, retry, verified recovery point, debit exactly once, and release.");
}
await db.exec(await readFile("supabase/migrations/20261128100000_panel_manual_funding.sql","utf8"));
{
  const bankIban = "IR000000000000000000001001";
  const destination=await scalar("insert into panel_funding_destinations(method,active,bank_name,beneficiary,account_number,reference,min_toman,max_toman) values('account',true,'Demo bank','Lab merchant','1234','demo:new-destination',10,10000) returning id");
  const second=await scalar("insert into panel_funding_destinations(method,active,bank_name,beneficiary,account_number,reference,min_toman,max_toman) values('account',true,'Demo bank','Second lab merchant','5678','demo:second-destination',10,10000) returning id");
  const open = (owner,key,target=destination,value=500) =>
    scalar("select panel_manual_funding_open_v1($1,$2,$3,$4,null)",[owner,key,target,value]);
  const key = await scalar("select gen_random_uuid()");
  const intent = await open(u,key);
  assert.equal(intent.status,"awaiting_payment");
  assert.equal(intent.destination.account,"1234");
  assert.equal((await open(u,key)).id,intent.id);
  await assert.rejects(() => open(u,key,second),/key reused/);
  await assert.rejects(() => open(u,key,destination,3),/key reused/);
  const before = await scalar("select panel_wallet_available_v1($1,'credit')::int",[u]);
  const time = new Date().toISOString();
  const receive = (owner,id,ref="TRACE-20261128",amount=500) =>
    scalar("select panel_manual_funding_receipt_v1($1,$2,$3,$4,$5,'1234')",[owner,id,ref,time,amount]);
  await assert.rejects(() => receive(v,intent.id),/unavailable/);
  await assert.rejects(() => receive(u,intent.id,"BAD-TRACE",499),/does not match/);
  assert.equal(await receive(u,intent.id),intent.id);
  assert.equal(await receive(u,intent.id),intent.id);
  const another=await open(u,await scalar("select gen_random_uuid()"));
  await assert.rejects(() => receive(u,another.id),/duplicate key/);
  assert.equal(await scalar("select panel_manual_funding_cancel_v1($1,$2)",[v,another.id]),false);
  assert.equal(await scalar("select panel_manual_funding_cancel_v1($1,$2)",[u,another.id]),true);
  await assert.rejects(() => receive(u,another.id,"CANCEL-TEST"),/closed or expired/);
  assert.equal(await scalar("select panel_wallet_available_v1($1,'credit')::int",[u]),before);
  const reconcile = () => scalar("select panel_reconcile_bank_v1($1,'provider:lab','funding-20261128-test',$2,500,'demo:new-destination','TRACE-20261128')",[intent.id,bankIban]);
  const credit=await reconcile();
  assert.equal(await reconcile(),credit);
  assert.equal(await scalar("select panel_wallet_available_v1($1,'credit')::int",[u]),before+500);
  assert.equal(await scalar("select count(*)::int from panel_notifications where user_id=$1 and body->>'en' like $2",[u,"%"+intent.id]),2);
  await db.exec("set role authenticated");
  await assert.rejects(() => db.query("select * from panel_funding_destinations"),/permission denied/);
  await assert.rejects(() => open(u,key),/permission denied/);
  await db.exec("reset role");
  console.log("Multi-step funding SQL passed: fixed destination, ownership, receipt vs credit, replay, cancel, notifications and RLS.");
}
await db.exec(await readFile("supabase/migrations/20261128101000_panel_ssh_key_description.sql","utf8"));
assert.equal(await scalar("select description from panel_ssh_keys where user_id=$1 limit 1",[u]),"");
await db.exec(await readFile("supabase/migrations/20261128102000_panel_funding_continuation.sql","utf8"));
await db.exec(await readFile("supabase/migrations/20261128103000_panel_hosted_funding.sql","utf8"));
{
  const bankIban="IR000000000000000000001001";
  await db.query("insert into panel_funding_gateways values ('test-gateway',true,'Test gateway','merchant-lab','payment.example',10,10000,15)");
  const before=await scalar("select panel_wallet_available_v1($1,'credit')::int",[u]);
  const quote=await scalar("insert into panel_requests(user_id,kind,status,data) values($1,'recovery-operation','quoted',$2) returning id",
    [u,{serviceId:"lab-1",sourceIdentity:{providerId:"isolated-host",providerServerId:"lab-1",datacenterId:"zone-one"},
      request:{kind:"snapshot",operation:"create",days:3},selections:["snapshot"],expiresAt:new Date(Date.now()+60_000).toISOString(),priceToman:before+75}]);
  const requestContinuation=(authorize)=>scalar("select panel_infrastructure_funding_v1($1,$2,'recovery-operation','lab-1','snapshot',$3)",[u,quote,authorize]);
  assert.equal((await requestContinuation(false)).shortfallToman,75);
  assert.equal(await scalar("select status from panel_requests where id=$1",[quote]),"quoted");
  assert.equal((await requestContinuation(true)).status,"awaiting_funds");
  assert.equal(await scalar("select count(*)::int from panel_ready_funded_infrastructure_v1(12) where id=$1",[quote]),0);
  assert.equal(await scalar("select panel_cancel_funded_infrastructure_v1($1,$2)",[v,quote]),false);
  assert.equal(await scalar("select panel_resume_funded_infrastructure_v1($1)",[quote]),"awaiting_funds");
  const key=await scalar("select gen_random_uuid()");
  const gateway=()=>scalar("select panel_gateway_funding_open_v1($1,'test-gateway',$2,100)",[u,key]);
  const intent=await gateway();
  assert.equal(intent.payableToman,115);
  assert.equal((await gateway()).id,intent.id);
  const settle=(merchant="merchant-lab",paid=115)=>scalar("select panel_gateway_funding_settle_v1($1,'test-gateway','rail:test-1',$2,'TOMAN',$3,$4)",[intent.id,merchant,paid,bankIban]);
  await assert.rejects(()=>settle("foreign-merchant"),/does not match/);
  await assert.rejects(()=>settle("merchant-lab",100),/does not match/);
  assert.equal(await scalar("select panel_wallet_available_v1($1,'credit')::int",[u]),before);
  const ledger=await settle();
  assert.equal(await settle(),ledger);
  assert.equal(await scalar("select panel_wallet_available_v1($1,'credit')::int",[u]),before+100);
  assert.equal(await scalar("select count(*)::int from panel_ready_funded_infrastructure_v1(12) where id=$1",[quote]),1);
  assert.equal(await scalar("select panel_resume_funded_infrastructure_v1($1)",[quote]),"pending");
  assert.equal(await scalar("select panel_resume_funded_infrastructure_v1($1)",[quote]),"unavailable");
  assert.equal(await scalar("select panel_wallet_available_v1($1,'credit')::int",[u]),25);
  assert.equal(await scalar("select panel_cancel_funded_infrastructure_v1($1,$2)",[u,quote]),false);
  await db.exec("set role authenticated");
  await assert.rejects(()=>db.query("select * from panel_funding_gateways"),/permission denied/);
  await assert.rejects(()=>settle(),/permission denied/);
  await db.exec("reset role");
  console.log("Hosted gateway and funding continuation SQL passed: merchant/amount binding, idempotent credit, opt-in, and one reservation.");
}
await db.exec(await readFile("supabase/migrations/20261128104000_panel_affiliate_campaigns.sql","utf8"));
{
  await db.query("insert into panel_affiliates(user_id,data) values($1,$2) on conflict(user_id) do update set data=excluded.data",
    [u,{approved:true,code:"LEGACY-CODE",ratePercent:10}]);
  const campaign=await scalar("select panel_affiliate_campaign_save_v1($1,null,'First campaign',true,null)",[u]);
  const code=await scalar("select code from panel_affiliate_campaigns where id=$1",[campaign]);
  const createReferral=(ref)=>scalar("insert into auth.users(id,raw_user_meta_data) values(gen_random_uuid(),$1) returning id",[{referral_code:ref}]);
  const first=await createReferral(code);
  assert.equal(await scalar("select campaign_id from panel_referrals where referred_id=$1",[first]),campaign);
  assert.equal((await scalar("select panel_affiliate_campaigns_v1($1)",[u])).campaigns[0].signups,1);
  await assert.rejects(()=>db.query("select panel_affiliate_campaign_save_v1($1,$2,'Other owner',true,null)",[v,campaign]),/Approved affiliate program required|Campaign unavailable/);
  await db.query("select panel_affiliate_campaign_save_v1($1,$2,'First campaign',false,null)",[u,campaign]);
  const disabled=await createReferral(code);
  assert.equal(await scalar("select count(*)::int from panel_referrals where referred_id=$1",[disabled]),0);
  const legacy=await createReferral("LEGACY-CODE");
  assert.equal(await scalar("select sponsor_id from panel_referrals where referred_id=$1",[legacy]),u);
  await db.exec("set role authenticated");
  await assert.rejects(()=>db.query("select * from panel_affiliate_campaigns"),/permission denied/);
  await db.exec("reset role");
  console.log("Affiliate campaign SQL passed: one attribution, disabled code, account boundary, legacy fallback and RLS.");
}
await db.exec(await readFile("supabase/migrations/20261128105000_panel_wallet_alerts.sql","utf8"));
{
  const customer=await scalar("insert into auth.users(id) values(gen_random_uuid()) returning id");
  await db.query("insert into panel_preferences(user_id,data) values($1,$2)",
    [customer,{wallet:true,inPanel:true,thresholdToman:300,monthlyBudgetToman:100}]);
  const alerts=()=>scalar("select panel_wallet_alerts_v1($1)",[customer]);
  const ledger=(amount,category,status="confirmed")=>db.query(
    "insert into panel_ledger(user_id,category,description,amount_toman,status) values($1,$2,'Local test',$3,$4)",
    [customer,category,amount,status]);
  const notices=()=>scalar("select count(*)::int from panel_notifications where user_id=$1",[customer]);
  assert.equal((await alerts()).belowThreshold,true);
  await alerts();
  assert.equal(await notices(),1);
  await ledger(500,"deposit");
  await ledger(-125,"withdraw");
  await ledger(-250,"payment","pending");
  assert.deepEqual(await alerts(),{belowThreshold:false,monthlyBudgetReached:false,monthlySpendingToman:0});
  await ledger(-150,"payment");
  assert.deepEqual(await alerts(),{belowThreshold:true,monthlyBudgetReached:true,monthlySpendingToman:150});
  await alerts();
  assert.equal(await notices(),3);
  await db.exec("set role authenticated");
  await assert.rejects(alerts,/permission denied/);
  await db.exec("reset role");
  console.log("Wallet alert SQL passed: verified spending, withdrawal/pending exclusion, limits, deduplication and access.");
}
await db.exec(await readFile("supabase/migrations/20261129100000_panel_ip_datacenter_boundary.sql","utf8"));
{
  const source={providerId:"isolated-host",providerServerId:"source",datacenterId:"zone-one",networkScopeId:"shared"};
  const target={...source,providerServerId:"target",datacenterId:"zone-two"};
  const request={mode:"reassign",targetId:"target",sourceIdentity:source,targetIdentity:target,heldToman:10};
  const add=(data)=>scalar("insert into panel_requests(user_id,kind,status,data) values($1,'ip-operation','quoted',$2) returning id",[u,data]);
  const boundary=await add(request);
  const update=(id,status)=>db.query("update panel_requests set status=$2 where id=$1",[id,status]);
  await assert.rejects(()=>update(boundary,"pending"),/same verified provider, datacenter/);
  await assert.rejects(()=>update(boundary,"awaiting_funds"),/same verified provider, datacenter/);
  assert.equal(await scalar("select status from panel_requests where id=$1",[boundary]),"quoted");
  const allowed=await add({...request,targetIdentity:{...target,datacenterId:"zone-one"}});
  await update(allowed,"pending");
  assert.equal(await scalar("select status from panel_requests where id=$1",[allowed]),"pending");
  console.log("Datacenter policy SQL passed: cross-datacenter quotes cannot reserve or resume, compatible quotes still queue.");
}
await db.exec(await readFile("supabase/migrations/20261129101000_panel_ux_workflows.sql","utf8"));
{
  const destination=await scalar("select id from panel_funding_destinations where reference='demo:new-destination'");
  const request=await scalar("select panel_manual_funding_open_v1($1,gen_random_uuid(),$2,525,null)",[u,destination]);
  const detail=(owner,id=request.id)=>scalar("select panel_funding_detail_v1($1,$2)",[owner,id]);
  const balance=()=>scalar("select panel_wallet_available_v1($1,'credit')::int",[u]);
  const before=await balance();
  const early=await detail(u);
  assert.equal((await detail(v)),null);
  assert.equal(early.status,"awaiting_payment");
  assert.equal(early.destination.account,"1234");
  assert.equal(early.amountToman,525);
  const stamp=new Date().toISOString();
  const proofBatch=await scalar("select gen_random_uuid()");
  const proofId=await scalar("select gen_random_uuid()");
  const proof={id:proofId,path:[u,proofBatch,proofId].join("/"),name:"receipt.pdf",size:150,type:"application/pdf"};
  await db.query("insert into panel_ticket_upload_batches(id,user_id,paths) values($1,$2,$3)",[proofBatch,u,[proof.path]]);
  const submit=(actor)=>scalar(
    "select panel_manual_funding_receipt_v1($1,$2,'TRACK-UX-01',$3,525,'1234',null,$4,$5::jsonb)",
    [actor,request.id,stamp,proofBatch,JSON.stringify([proof])]);
  await assert.rejects(()=>submit(v),/Funding request unavailable/);
  assert.equal(await scalar("select state from panel_ticket_upload_batches where id=$1",[proofBatch]),"pending");
  assert.equal(await submit(u),request.id);
  assert.equal(await submit(u),request.id);
  const receiptTicket=await scalar("select data->>'receiptTicketId' from panel_requests where id=$1",[request.id]);
  assert.equal(await scalar("select messages->0->'attachments'->0->>'id' from panel_tickets where id=$1 and user_id=$2 and department='billing'",
    [receiptTicket,u]),proofId);
  assert.equal(await scalar("select state from panel_ticket_upload_batches where id=$1",[proofBatch]),"committed");
  const received=await detail(u);
  assert.equal(received.status,"pending");
  assert.equal(received.reference,"TRACK-UX-01");
  assert.equal(received.beneficiary,"Lab merchant");
  assert.equal(received.destination,null);
  assert.ok(Date.parse(received.updatedAt)>=Date.parse(early.createdAt));
  assert.equal(await balance(),before);
  const reject=(reviewer,reason)=>db.query(
    "select panel_reject_bank_with_reason_v1($1,$2,'private-evidence-review-ux',$3)",[reviewer,request.id,reason]);
  await assert.rejects(()=>reject(u,"amount_mismatch"),/Bank request unavailable/);
  await assert.rejects(()=>reject(financeUser,"unsupported"),/supported rejection reason/);
  await reject(financeUser,"amount_mismatch");
  await reject(financeUser,"evidence_unverified");
  const rejected=await detail(u);
  assert.equal(rejected.status,"rejected");
  assert.equal(rejected.rejectionReason,"amount_mismatch");
  assert.ok(!JSON.stringify(rejected).includes("private-evidence"));
  assert.equal(await scalar("select count(*)::int from panel_bank_review_log where request_id=$1",[request.id]),1);
  assert.equal(await balance(),before);
  const hosted=await scalar("select id from panel_requests where user_id=$1 and kind='wallet-gateway' and status='settled' limit 1",[u]);
  assert.equal((await detail(u,hosted)).reference,"rail:test-1");
  assert.equal((await detail(v,hosted)),null);
  await db.exec("set role authenticated");
  await assert.rejects(()=>detail(u),/permission denied/);
  await db.exec("reset role");
  assert.deepEqual(await scalar("select panel_properties from panel_inventory where id='lab-1'"),{});
  const unscoped={providerId:"isolated-host",providerServerId:"source",datacenterId:"zone-one"};
  const unscopedQuote=await scalar("insert into panel_requests(user_id,kind,status,data) values($1,'ip-operation','quoted',$2) returning id",
    [u,{mode:"reassign",targetId:"target",sourceIdentity:unscoped,targetIdentity:{...unscoped,providerServerId:"target"}}]);
  await assert.rejects(()=>db.query("update panel_requests set status='pending' where id=$1",[unscopedQuote]),/explicit verified IP network scope/);
  console.log("Wallet UX SQL passed: owner-only tracking, atomic receipt attachment, private evidence, idempotent rejection, hosted references, and explicit IP network scope.");
}
await db.exec(await readFile("supabase/migrations/20261203090000_panel_device_operations.sql","utf8"));
await db.exec(await readFile("supabase/migrations/20261212090000_panel_device_history.sql","utf8"));
{
  const owner=await scalar("insert into auth.users(id) values(gen_random_uuid()) returning id");
  const sourceIdentity={providerId:"local-test",providerServerId:"vm-operations",datacenterId:"test-dc"};
  await db.query("insert into panel_inventory(id,user_id,kind,verified_at,data) values('test-device-vm',$1,'vps',now(),$2)",
    [owner,{providerOperationsV1:sourceIdentity}]);
  const available=()=>scalar("select panel_wallet_available_v1($1,'credit')::int",[owner]);
  const addCredit=()=>db.query("insert into panel_ledger(user_id,category,description,amount_toman,status) values($1,'deposit','Fixture credit',100,'confirmed')",[owner]);
  const makeQuote=()=>scalar("insert into panel_requests(user_id,kind,status,data) values($1,'device-operation','quoted',$2) returning id",
    [owner,{sourceIdentity,serviceId:"test-device-vm",selections:["device"],request:{operation:"start"},
      providerQuoteId:"provider-test",expiresAt:new Date(Date.now()+60_000).toISOString(),priceToman:50}]);
  const quote=await makeQuote();
  const confirm=(user,id,authorize=false)=>scalar("select panel_infrastructure_funding_v1($1,$2,'device-operation','test-device-vm','device',$3)",
    [user,id,authorize]);
  const destructive=await scalar("insert into panel_requests(user_id,kind,status,data) select user_id,kind,status,jsonb_set(data,'{request}',$2) from panel_requests where id=$1 returning id",
    [quote,{operation:"delete-drive",resourceId:"disk-a"}]);
  await assert.rejects(()=>confirm(owner,destructive,true),/fresh confirmation/);
  const detachNic=await scalar("insert into panel_requests(user_id,kind,status,data) select user_id,kind,status,data || $2::jsonb from panel_requests where id=$1 returning id",
    [quote,{request:{operation:"configure-vm",change:"network-interface"},configurationTarget:{action:"disconnect"}}]);
  await assert.rejects(()=>confirm(owner,detachNic,true),/fresh confirmation/);
  await assert.rejects(()=>db.query("update panel_requests set data=data-'configurationTarget' where id=$1",[detachNic]),/identity changed/);
  await assert.rejects(()=>confirm(v,quote),/Quote unavailable/);
  assert.equal((await confirm(owner,quote,true)).status,"awaiting_funds");
  await addCredit();
  assert.equal(await scalar("select panel_resume_funded_infrastructure_v1($1)",[quote]),"pending");
  assert.equal(await scalar("select panel_resume_funded_infrastructure_v1($1)",[quote]),"unavailable");
  assert.equal(await available(),50);
  await assert.rejects(()=>makeQuote().then(id=>confirm(owner,id)),/device request is already in progress/);
  const lease=await scalar("select (data->>'lease')::uuid from panel_claim_infrastructure_v1(10) where id=$1",[quote]);
  const finish=()=>scalar("select panel_finish_infrastructure_v1($1,$2,'completed','test-reference','running')",[quote,lease]);
  await assert.rejects(finish,/revalidation required/);
  assert.equal(await scalar("select panel_mark_infrastructure_revalidated_v1($1,gen_random_uuid())",[quote]),false);
  assert.equal(await scalar("select panel_mark_infrastructure_revalidated_v1($1,$2)",[quote,lease]),true);
  assert.equal(await finish(),true);
  assert.equal(await finish(),false);
  assert.equal(await available(),50);
  assert.equal(await scalar("select count(*)::int from panel_ledger where provider_reference='infrastructure-v1:'||$1::text",[quote]),1);
  await db.query("update panel_requests set data=data-'deviceHistory' where id=$1",[quote]);
  const history=await scalar("select data->'deviceHistory' from panel_requests where id=$1",[quote]);
  assert.deepEqual(history.map(event=>event.status),["quoted","awaiting_funds","quoted","pending","processing","completed"]);
  assert.ok(history.every(event=>Object.keys(event).length===2 && Number.isFinite(Date.parse(event.at))));
  await assert.rejects(()=>db.query("update panel_requests set data=data-'request' where id=$1",[quote]),/identity changed/);
  await db.exec("set role authenticated");
  await assert.rejects(()=>confirm(owner,quote),/permission denied/);
  await db.exec("reset role");
  console.log("Device queue SQL passed: ownership, serialized operations, funding continuation, mandatory verification, exact-once debit and restricted grants.");
}
await db.exec(await readFile("supabase/migrations/20261203091000_panel_dormancy_policy.sql","utf8"));
{
  const owner=await scalar("insert into auth.users(id) values(gen_random_uuid()) returning id");
  const policy=(days=null)=>scalar("select panel_dormancy_policy_v1($1,$2)",[owner,days]);
  assert.deepEqual(await policy(),{days:30,enforced:false});
  await assert.rejects(()=>policy(29),/Invalid account dormancy period/);
  await assert.rejects(()=>policy(181),/Invalid account dormancy period/);
  await db.query("insert into panel_security(user_id,email_enabled) values($1,true)",[owner]);
  assert.deepEqual(await policy(180),{days:180,enforced:false});
  await policy(180);
  assert.equal(await scalar("select email_enabled from panel_security where user_id=$1",[owner]),true);
  assert.equal(await scalar("select count(*)::int from panel_requests where user_id=$1 and kind='dormancy-policy'",[owner]),1);
  await db.exec("set role authenticated");
  await assert.rejects(policy,/permission denied/);
  await db.exec("reset role");
  console.log("Dormancy policy SQL passed: defaults, bounds, audit deduplication, MFA preservation, and restricted grants.");
}
await db.exec(await readFile("supabase/migrations/20261204090000_tron_receiving.sql","utf8"));
{
  const open=(key,amount=50000,invoice=null)=>scalar("select panel_tron_open_v1($1,$2,$3,$4)",[u,key,amount,invoice]);
  const detail=(owner,id)=>scalar("select panel_tron_detail_v1($1,$2)",[owner,id]);
  const key=crypto.randomUUID();
  await assert.rejects(open(key),/unavailable/);
  const marker="11".repeat(32), contract="a614f803b6fd780986a42c78ec9c7f77e6ded13c";
  await db.query("insert into panel_tron_cursor(network,height,hash,block_at) values('tron-mainnet',99,$1,now()-interval '12 seconds')",[marker]);
  assert.equal(await scalar("select panel_tron_block_v1(100,$1,$1,now()-interval '10 seconds','[]')",[marker]),true);
  await db.exec("insert into panel_tron_rates(source_reference,toman,starts_at,expires_at) values('offline-fixture',50000,now()-interval '1 minute',now()+interval '20 minutes')");
  for(let n=1;n<=6;n++) await db.query("insert into panel_tron_addresses(hex,manifest_ref,approved_by,reviewed_by) values($1,'fixture','a','b')",[n.toString(16).padStart(40,'0')]);
  const id=await open(key), part=await detail(u,id);
  assert.equal(await open(key),id);assert.equal(part.crypto.units,"1000000");assert.equal(await detail(v,id),null);
  await assert.rejects(open(key,60000),/Changed/);
  const other=await open(crypto.randomUUID());assert.notEqual((await detail(u,other)).crypto.hex,part.crypto.hex);
  await saveBuyer(u,{...personal,phone:"+12025550101"});
  const invoice=await scalar("select panel_create_order_invoice($1,$2,null)",[u,{currency:"TOMAN",status:"Unpaid",items:[{price:40000,quantity:1}]}]);
  const intent=await open(crypto.randomUUID(),null,invoice), bill=await detail(u,intent);
  assert.equal(await open(crypto.randomUUID(),null,invoice),intent);assert.equal(bill.amountToman,44000);
  const event=(tx,to,units,token=contract)=>({tx:tx.toString(16).padStart(64,"0"),index:0,contract:token,to,units:String(units)});
  const base=Date.now()+1000;
  let height=100,parent=marker;
  async function block(events){
    const hash=(height+1).toString(16).padStart(64,"0");
    const args=[height+1,parent,hash,new Date(base+(height-100)*1000),JSON.stringify(events)];
    const query="select panel_tron_block_v1($1,$2,$3,$4,$5)";
    assert.equal(await scalar(query,args),true);
    assert.equal(await scalar(query,args),false);
    height++;parent=hash;
  }
  await block([event(1,part.crypto.hex,1000000,"bb".repeat(20))]);assert.equal((await detail(u,id)).status,"wrong_asset");
  await block([event(2,part.crypto.hex,300000)]);assert.equal((await detail(u,id)).status,"partially_paid");
  const credit=()=>scalar("select count(*)::int from panel_ledger where provider_reference=$1",["tron-v1:"+id]);
  const report=owner=>scalar("select panel_tron_review_ticket_v1($1,$2,'ethereum',$3)",[owner,id,"f".repeat(64)]);
  await assert.rejects(report(v),/unavailable/);
  const number=await report(u);assert.equal(await report(u),number);
  assert.equal(await scalar("select department from panel_tickets where number=$1 and tron_intent_id=$2",[number,id]),"billing");
  assert.equal((await detail(u,id)).crypto.reviewTicket,number);
  assert.equal((await detail(u,id)).status,"partially_paid");
  assert.equal(await credit(),0);
  await block([event(3,part.crypto.hex,700000),event(4,bill.crypto.hex,880000)]);
  const record=await scalar("select panel_tron_reconciliation_v1($1)",[id]);
  assert.equal(record.postingMatched,true);assert.equal(record.events.length,3);assert.equal(record.audit.at(-1).state,"paid");
  for(const name of ["Perfect-Money","Payeer","WebMoney"])await assert.rejects(db.query("insert into panel_requests(user_id,kind,data) values($1,'wallet-gateway',$2)",[u,JSON.stringify({gateway:name})]),/retired/);
  assert.equal((await detail(u,id)).status,"paid");assert.equal(await credit(),1);
  assert.equal(await scalar("select data->>'status' from panel_invoices where id=$1",[invoice]),"Paid");
  assert.equal(await scalar("select count(*)::int from panel_ledger where provider_reference=$1",["tron-v1:"+intent]),0);
  await block([event(5,part.crypto.hex,1)]);assert.equal((await detail(u,id)).status,"overpaid");assert.equal(await credit(),1);
  await db.query("update panel_requests set data=jsonb_set(data,'{expiresAt}',to_jsonb(now()-interval '1 second')) where id=$1",[other]);
  assert.equal((await detail(u,other)).status,"expired");
  await block([event(6,(await detail(u,other)).crypto.hex,1000000)]);assert.equal((await detail(u,other)).status,"late_payment");
  await db.exec("set role authenticated");
  await assert.rejects(detail(u,id),/permission denied/); await assert.rejects(db.exec("select * from panel_tron_events"),/permission denied/);
  await db.exec("reset role");
  console.log("TRON payment tests passed: availability, unique addresses, immutable quote, owner isolation, exact-chain-event settlement, invoice routing, partial, excess, late and replay.");
}
await db.exec(await readFile("supabase/migrations/20261204091000_account_audit_read.sql","utf8"));
{
 const sid=crypto.randomUUID();
 await db.query("insert into auth.sessions(id,user_id,created_at) values($1,$2,now())",[sid,u]);
 const get=(owner)=>scalar("select panel_account_audit_v1($1,$2)",[owner,sid]);
 assert.equal((await get(u)).sourcePresent,false);
 await db.exec("create table auth.audit_log_entries(created_at timestamptz default now(),payload jsonb)");
 for(const owner of [u,v])await db.query("insert into auth.audit_log_entries(payload) values($1)",[JSON.stringify({actor_id:owner,action:"login",result:"failure",token:"test-secret"})]);
 const audit=await get(u);
 assert.equal(audit.events.length,1);assert.equal(audit.events[0].outcome,"failure");
 assert.equal(audit.sessions.filter(s=>s.current).length,1);assert.ok(!JSON.stringify(audit).includes("test-secret"));
 await assert.rejects(get(v),/unavailable/);
}
await db.exec(await readFile("supabase/migrations/20261204092000_hourly_invoice_binding.sql","utf8"));
{
 const source={providerId:"sample-p",providerServerId:"sample-hourly-1",datacenterId:"sample-dc"};
 await db.query("insert into panel_inventory(id,user_id,kind,data,verified_at) values('sample-hourly-1',$1,'hourly',$2,now())",
 [u,{billingCycle:"Hourly",meterAgreementV1:"test-agreement",providerOperationsV1:source}]);
 const statement={reference:"sample-meter-1",start:"2025-01-01T10:00:00.000Z",end:"2025-01-01T11:00:00.000Z",subtotalToman:1050,billable:true,
 lines:[{meter:"cpu",unit:"core-hour",quantityMilli:1050,rateToman:1000,amountToman:1050}]};
 const issue=(owner,report)=>scalar("select panel_hourly_invoice_v1($1,'sample-hourly-1','test-agreement',$2,$3)",[owner,source,report]);
 await assert.rejects(issue(v,statement),/unavailable/);await assert.rejects(issue(u,{...statement,billable:false}),/unavailable/);
 const id=await issue(u,statement);assert.equal(await issue(u,statement),id);
 assert.equal(await scalar("select data->>'tax' from panel_invoices where id=$1",[id]),"105");
 await assert.rejects(issue(u,{...statement,reference:"sample-meter-2"}),/changed/);
 console.log("Hourly invoice tests passed: account, closed UTC interval, billing ownership, replay and existing invoice VAT.");
}
await db.exec(await readFile("supabase/migrations/20261205090000_faucetpay_merchant.sql","utf8"));
{
 const key=crypto.randomUUID();
 const open=()=>scalar("select panel_faucetpay_open_v1($1,$2,50000,'test-merchant')",[u,key]);
 const request=await open();assert.deepEqual(await open(),request);
 const post=(id,merchant,reference,units)=>scalar("select panel_faucetpay_post_v1($1,$2,$3,$4,$5)",[id,merchant,reference,units,"b".repeat(64)]);
 await assert.rejects(post(request.id,"other","test-capture",request.units),/mismatch/);
 assert.equal(await post(request.id,"test-merchant","test-capture",request.units),"paid");
 assert.equal(await post(request.id,"test-merchant","test-capture",request.units),"paid");
 assert.equal(await scalar("select count(*)::int from panel_ledger where provider_reference='faucetpay:test-capture'"),1);
 const second=await scalar("select panel_faucetpay_open_v1($1,$2,50000,'test-merchant')",[v,crypto.randomUUID()]);
 await assert.rejects(post(second.id,"test-merchant","test-capture",request.units),/unique/);
 assert.equal(await post(second.id,"test-merchant","test-other",1),"manual_review");
 assert.equal(await scalar("select count(*)::int from panel_ledger where provider_reference='faucetpay:test-other'"),0);
 console.log("Hosted Merchant SQL passed: immutable quote, merchant binding, duplicate protection, mismatch review and exact-once credit.");
}
await db.exec(await readFile("supabase/migrations/20261212103000_panel_recovery_guards.sql","utf8"));
{
  const owner=await scalar("insert into auth.users(id) values(gen_random_uuid()) returning id");
  const sourceIdentity={providerId:"local-test",providerServerId:"vm-recovery",datacenterId:"local-dc"};
  await db.query("insert into panel_inventory(id,user_id,kind,verified_at,data) values('test-recovery',$1,'vps',now(),$2)",
    [owner,{providerOperationsV1:sourceIdentity,status:"active"}]);
  const quote=(operation="create")=>scalar("insert into panel_requests(user_id,kind,status,data) values($1,'recovery-operation','quoted',$2) returning id",
    [owner,{sourceIdentity,serviceId:"test-recovery",selections:["backup"],recoveryContract:1,
      request:{operation,kind:"backup",...(operation==="create"?{days:3}:{pointId:"point-a"})},
      providerQuoteId:crypto.randomUUID(),expiresAt:new Date(Date.now()+60_000).toISOString(),priceToman:20}]);
  const confirm=(user,id,authorize=false)=>scalar("select panel_infrastructure_funding_v1($1,$2,'recovery-operation','test-recovery','backup',$3)",
    [user,id,authorize]);
  for(const operation of ["restore","delete"]) {
    const id=await quote(operation);
    await assert.rejects(confirm(owner,id,true),/fresh confirmation/);
  }
  const first=await quote(),second=await quote();
  await assert.rejects(confirm(v,first),/Quote unavailable/);
  await db.query("insert into panel_ledger(user_id,category,description,amount_toman,status) values($1,'deposit','Fixture credit',100,'confirmed')",[owner]);
  const claim=id=>scalar("select (data->>'lease')::uuid from panel_claim_infrastructure_v1(10) where id=$1",[id]);
  const verify=(id,lease)=>scalar("select panel_mark_infrastructure_revalidated_v1($1,$2)",[id,lease]);
  const finish=(id,lease)=>scalar("select panel_finish_infrastructure_v1($1,$2,'completed','test-reference','point-a')",[id,lease]);
  assert.equal((await confirm(owner,first)).status,"pending");
  await assert.rejects(confirm(owner,second),/already in progress/);
  await assert.rejects(db.query("update panel_requests set data=data-'request' where id=$1",[first]),/Recovery quote changed/);
  const lease=await claim(first);
  await assert.rejects(finish(first,lease),/revalidation required/);
  assert.equal(await verify(first,lease),true);
  assert.equal(await finish(first,lease),true);
  assert.equal(await finish(first,lease),false);
  assert.equal((await confirm(owner,second)).status,"pending");
  const next=await claim(second);
  assert.equal(await verify(second,next),true);
  await assert.rejects(finish(second,next),/already billed/);
  assert.equal(await scalar("select count(*)::int from panel_ledger where user_id=$1 and category='infrastructure'",[owner]),1);
  assert.equal(await scalar("select panel_finish_infrastructure_v1($1,$2,'failed')",[second,next]),true);
  assert.equal(await scalar("select panel_wallet_available_v1($1,'credit')::int",[owner]),80);
  assert.equal(await scalar("select count(*)::int from panel_notifications where user_id=$1 and title->>'en'='Recovery request needs attention'",[owner]),1);
  console.log("Recovery SQL passed: ownership, concurrent holds, revalidation, destructive consent, duplicate provider point rollback and failure notification.");
}
await db.exec(await readFile("supabase/migrations/20261213090000_panel_financial_policy.sql","utf8"));
await db.exec(await readFile("supabase/migrations/20261213100000_panel_debt_queue.sql","utf8"));
{
 const owner=crypto.randomUUID(),other=crypto.randomUUID(),service="test-debt",request=crypto.randomUUID();
 const scalar=async(sql,args=[])=>Object.values((await db.query(sql,args)).rows[0])[0];
 const state=()=>scalar("select panel_credit_state_v1($1)",[owner]);
 await db.query("insert into auth.users(id) values($1),($2)",[owner,other]);
 await db.query("insert into panel_inventory values ($1,$2,'vps','{}',now())",[service,owner]);
 await db.query("insert into panel_credit_policy_v1(user_id,approval,accepted_at,auto_allocate,restrict_after,lock_after,retention_days,cap_toman,enabled) values($1,'local fixture',now()-interval '30 days',true,'1 day','3 days',30,1000000,true)",[owner]);
 const open=(res,amt)=>scalar("insert into panel_debts_v1(user_id,service_id,resource_id,kind,starts,ends,due_at,original,outstanding,evidence,warning_at,warning_ref,final_at,final_ref) values ($1,$2,$3,'disk',current_date-10,current_date-9,current_date-8,$4,$4,$5,current_date-9,'warn',current_date-6,'final') returning id",[owner,service,res,amt,crypto.randomUUID()]);
 await db.query("update auth.users set email='billing@example.test',email_confirmed_at=now() where id=$1",[owner]);
 await db.query("insert into panel_profiles(user_id,data) values($1,$2)",[owner,{kind:"personal",name:"Local buyer",phone:"0000000000",address:"Test street",postalCode:"0000000000",nationalId:"0000000000"}]);
 const debt=await open('disk-a',60000);
 const queue=(search="",filter="all",offset=0)=>scalar("select panel_debt_queue_v1($1,$2,$3)",[search,filter,offset]);
 const locked=await queue(owner,'locked');
 assert.equal(locked.total,1);
 assert.equal(locked.accounts,1);
 assert.equal(locked.overdue,60000);
 assert.equal(locked.rows[0].warning,"final");
 assert.equal((await queue("DISK-A","overdue")).rows[0].id,debt);
 assert.equal((await queue("%")).total,0);
 assert.equal((await queue(other)).total,0);
 await assert.rejects(queue(owner,"unknown"),/Invalid debt filter/);
 await assert.rejects(queue(owner,"all",-1),/Invalid debt filter/);
 await db.exec("set role authenticated");
 await assert.rejects(queue(),/permission denied/);
 await db.exec("reset role");
 assert.equal((await state()).net,-60000);
 for(let i=0;i<2;i++)assert.equal(await scalar("select panel_review_debt_v1($1,$2)",[owner,debt]),"locked");
 assert.equal(await scalar("select count(*)::int from panel_debt_events_v1 where debt_id=$1 and kind='locked'",[debt]),1);
 await assert.rejects(db.query("insert into panel_invoices(user_id,data) values($1,'{\"quoteReference\":\"new\"}')",[owner]),/Financial restriction/);
 assert.equal((await state()).status,"FINANCIAL_LOCKED");
 await assert.rejects(open('disk-a',60000),/overlapping/);
 await assert.rejects(open('disk-b',999999),/over-limit/);
 await assert.rejects(db.query("insert into panel_requests(user_id,kind,data) values($1,'device-operation','{\"heldToman\":40}')",[owner]),/Financial restriction/);
 await db.query("insert into panel_requests(user_id,kind,data) values($1,'deposit','{}')",[owner]);
 await db.query("insert into panel_ledger(user_id,amount_toman,status,category,description,provider_reference) values ($1,20000,'pending','deposit','test','localdeposit1')",[owner]);
 assert.equal((await state()).debt,60000);
 await db.exec("update panel_ledger set status='confirmed' where provider_reference='localdeposit1'");
 assert.equal((await state()).debt,40000);
 assert.equal((await state()).restricted,true);
 await db.exec("update panel_ledger set status='confirmed' where provider_reference='localdeposit1'");
 assert.equal((await state()).debt,40000);
 await db.query("insert into panel_ledger(user_id,amount_toman,status,category,description,provider_reference) values ($1,80000,'confirmed','deposit','test','localdeposit2')",[owner]);
 assert.equal((await state()).net,40000);
 assert.equal((await state()).status,'NORMAL');
 assert.equal(await scalar("select count(*)::int from panel_debt_events_v1 where user_id=$1 and kind='unlocked'",[owner]),1);
 const second=await open('disk-b',10000);
 const pay=(id)=>scalar("select panel_allocate_debt_v1($1,$2,10000,false,$3)::int",[owner,request,id]);
 await assert.rejects(pay(crypto.randomUUID()),/Debt unavailable/);
 assert.equal(await pay(second),10000);
 assert.equal(await pay(second),0);
 assert.equal((await state()).net,30000);
 assert.equal(await scalar("select count(*)::int from panel_debt_events_v1 where user_id=$1 and ledger_id is not null",[owner]),3);
 await db.exec("set time zone 'UTC'");
 const term=await scalar("insert into panel_retention_terms_v1(user_id,service_id,resource_id,kind,tariff_ref,policy_ref,daily_toman,accepted_at,stopped_at,until_at,grace,rounding) values($1,$2,'ip-1','ip','test-tariff','local fixture',10001,current_date-8,current_date-5,current_date+1,'7 days','UTC_PRORATED_HALF_UP') returning id",[owner,service]);
 const meter=(day,kept=true)=>scalar("insert into panel_retention_meter_v1(term_id,provider_ref,starts,ends,verified_at,retained,stopped) values($1,$2,current_date-$3::int,current_date-$3::int+interval '12 hours',now(),$4,true) returning id",[term,crypto.randomUUID(),day,kept]);
 const post=id=>scalar("select panel_record_retention_v1($1)",[id]);
 const usage=await meter(4);
 const charge=await post(usage);
 assert.equal(await post(usage),charge);
 assert.equal((await state()).debt,5001);
 await assert.rejects(post(await meter(3,false)),/not authorised/);
 await db.query("update panel_retention_terms_v1 set released_at=current_date-3 where id=$1",[term]);
 await assert.rejects(post(await meter(2)),/not authorised/);
 await db.query(`update panel_inventory set data='{"status":"suspended","suspensionReason":"billing"}' where id=$1`,[service]);
 const resume=u=>scalar("select panel_request_resume_v1($1,$2)",[u,service]);
 await assert.rejects(resume(owner),/not eligible/);
 await assert.rejects(resume(other),/not eligible/);
 await db.query("select panel_allocate_debt_v1($1,$2,5001,false,$3)",[owner,crypto.randomUUID(),charge]);
 const review=await resume(owner);
 assert.equal(await resume(owner),review);
 assert.equal(await scalar("select data->>'status' from panel_inventory where id=$1",[service]),"suspended");
 assert.equal(await scalar("select count(*)::int from panel_notifications where user_id=$1 and event->>'eventId'=$2",[owner,review]),1);
 await db.exec("set role authenticated");
 await assert.rejects(post(usage),/permission denied/);
 await assert.rejects(resume(owner),/permission denied/);
 console.log("Retention SQL passed: partial UTC day, duplicate, released resource, ownership, outstanding debt, one pending review, notification and no automatic restart.");
 await assert.rejects(state(),/permission denied/);
 await db.exec("reset role");
 await db.query("insert into panel_debts_v1(user_id,service_id,resource_id,kind,starts,ends,due_at,original,outstanding,evidence) select $1,$2,'test-disk-'||x,'disk',current_date-6,current_date-5,current_date-1,1,1,'test-evidence-'||x from generate_series(1,501) x",[owner,service]);
 const firstPage=await queue(service,"suspended");
 const lastPage=await queue(service,"suspended",480);
 assert.equal(firstPage.total,501);
 assert.equal(firstPage.rows.length,40);
 assert.equal(lastPage.rows.length,21);
 assert.equal(lastPage.overdue,501);
 assert.equal((await queue("test-disk-501","warning")).total,1);
 assert.equal((await queue(owner,"locked")).total,0);
 assert.ok(!firstPage.rows.some(r=>lastPage.rows.some(t=>t.id===r.id)));
 console.log("Debt queue SQL passed: staff gate at RPC, full filtered sums, literal search, lock, suspension, warning and 501 entries.");
 console.log("Debt SQL passed: isolated policy, exposure, limits, overdue lock, allowed funding, partial, manual, replay, unlock and audit.");
}
await db.exec(await readFile("supabase/migrations/20261213093000_panel_notification_events.sql","utf8"));
{
 const owner=crypto.randomUUID();
 await db.query("insert into auth.users(id) values($1)",[owner]);
 await db.query("insert into panel_security(user_id,email_enabled) values($1,true)",[owner]);
 await db.query("update panel_security set email_enabled=true where user_id=$1",[owner]);
 await db.query("update panel_security set email_enabled=false where user_id=$1",[owner]);
 await db.query("insert into panel_ssh_keys(user_id,label,public_key,fingerprint) values($1,'sensitive-name','ssh-ed25519 abc','SHA256:'||repeat('a',43))",[owner]);
 await db.query("delete from panel_ssh_keys where user_id=$1",[owner]);
 const rows=(await db.query("select * from panel_notifications where user_id=$1",[owner])).rows;
 assert.equal(rows.length,4);
 assert.ok(rows.every(n=>n.important&&n.event.severity==="security"));
 assert.equal(new Set(rows.map(n=>n.event.eventId)).size,4);
 assert.doesNotMatch(JSON.stringify(rows),/sensitive-name|ssh-ed25519|SHA256:/);
 console.log("Security events SQL passed: email and SSH changes persisted, duplicate avoided and payload redacted.");
}
await db.exec(await readFile("supabase/migrations/20261213103000_panel_ticket_events.sql","utf8"));
{
  const owner=crypto.randomUUID();
  await db.query("insert into auth.users(id) values($1)",[owner]);
  const ticket=await scalar("insert into panel_tickets(user_id,department,subject) values($1,'technical','private-subject') returning id",[owner]);
  const events=async()=> (await db.query("select * from panel_notifications where event->>'resourceId'=$1",[ticket])).rows;
  const reply=sender=>db.query("update panel_tickets set status=$1,messages=messages||$2::jsonb where id=$3",
    [sender==="support"?"answered":"open",JSON.stringify([{sender,body:"private-reply",attachments:["private-file"]}]),ticket]);
  await reply("support");
  await reply("customer");
  await db.query("update panel_tickets set status='closed' where id=$1",[ticket]);
  await db.query("update panel_tickets set status='closed',messages=messages where id=$1",[ticket]);
  await db.query("update panel_tickets set status='open' where id=$1",[ticket]);
  const rows=await events();
  assert.equal(rows.length,5);
  assert.deepEqual(rows.map(n=>n.event.messageKey).sort(),
    ["ticket.closed","ticket.created","ticket.customer_reply","ticket.status_changed","ticket.support_reply"]);
  assert.ok(rows.every(n=>n.user_id===owner&&n.event.userId===owner&&/[۰-۹]/.test(n.body.fa)&&/#[0-9]/.test(n.body.en)));
  assert.doesNotMatch(JSON.stringify(rows),/private-/);
  await db.query("insert into panel_preferences(user_id,data) values($1,$2)",[owner,{ticket:false}]);
  await reply("support");
  await db.query("update panel_preferences set data=$2 where user_id=$1",[owner,{inPanel:false}]);
  await reply("customer");
  assert.equal((await events()).length,5);
  const batch=crypto.randomUUID();
  const files=followFiles.map(file=>({...file,path:[u,batch,file.id].join("/")}));
  await db.query("insert into panel_ticket_upload_batches(id,user_id,paths) values($1,$2,$3)",[batch,u,files.map(file=>file.path)]);
  const count=()=>scalar("select count(*)::int from panel_notifications where user_id=$1",[u]);
  const prior=await count(), balance=await ledgerTotal(u);
  const existing=await scalar("select id from panel_tickets where user_id=$1 and commission_transfer_id=$2 and status<>'closed' order by number desc limit 1",[u,transferId]);
  const linked=await createTransferFollowUp(u,transferId,existing??null,batch,files);
  assert.equal(await count(),prior+1);
  assert.equal(await scalar("select commission_transfer_id from panel_tickets where id=$1",[linked]),transferId);
  assert.equal(await ledgerTotal(u),balance);
  console.log("Ticket inbox SQL passed: persisted owner events, status, both replies, privacy, preferences, single transfer notice with files, unchanged balance.");
}
await db.exec(await readFile("supabase/migrations/20261215090000_panel_operation_events.sql","utf8"));
{
  const owner=await scalar("insert into auth.users(id) values(gen_random_uuid()) returning id");
  const balance=await ledgerTotal(owner);
  const create=kind=>scalar("insert into panel_requests(user_id,kind,status,data) values($1,$2,'quoted',$3) returning id",
    [owner,kind,{serviceId:"test-service",secret:"do-not-expose",deviceHistory:[{status:"fake"}]}]);
  const transition=(id,status)=>db.query("update panel_requests set status=$2 where id=$1",[id,status]);
  const events=async id=>(await db.query("select event from panel_notifications where user_id=$1 and event->>'operationId'=$2 order by created_at",[owner,id])).rows.map(r=>r.event);
  for(const kind of ["ip-operation","recovery-operation","device-operation"]){
    const id=await create(kind);
    await transition(id,"awaiting_funds");
    await transition(id,"awaiting_funds");
    await transition(id,"requote");
    const rows=await events(id);
    assert.deepEqual(rows.map(e=>e.status),["awaiting_funds","requote"]);
    assert.ok(rows.every(e=>e.userId===owner&&e.resourceId==="test-service"&&e.eventId&&e.messageKey&&e.severity==="warning"));
    assert.ok(!JSON.stringify(rows).includes("do-not-expose"));
    const history=await scalar("select data->'deviceHistory' from panel_requests where id=$1",[id]);
    assert.deepEqual(history.map(e=>e.status),["quoted","awaiting_funds","requote"]);
    assert.ok(history.every(e=>Object.keys(e).length===2&&Date.parse(e.at)));
  }
  const id=await create("ip-operation");
  await transition(id,"failed");
  assert.equal((await events(id))[0].severity,"error");
  await db.query("insert into panel_preferences(user_id,data) values($1,$2)",[owner,{inPanel:false}]);
  await transition(id,"review-required");
  assert.equal((await events(id)).length,1);
  assert.equal(await ledgerTotal(owner),balance);
  console.log("Operation SQL passed: scoped history, attention events, no duplicate, preference, redaction, unchanged balance.");
}
await db.exec(await readFile("supabase/migrations/20261215100000_panel_loyalty_progress.sql","utf8"));
{
  const owner=await scalar("insert into auth.users(id) values(gen_random_uuid()) returning id");
  const other=await scalar("insert into auth.users(id) values(gen_random_uuid()) returning id");
  const balance=await ledgerTotal(owner);
  const progress=user=>scalar("select panel_loyalty_progress_v1($1)",[user]);
  const earn=()=>scalar("select panel_record_loyalty_event($1,'purchase','local-test',200000,'synthetic evidence')",[owner]);
  const first=await earn();
  assert.equal(first,await earn());
  const purchase=async user=>(await progress(user)).rules.find(r=>r.event==="purchase");
  assert.equal((await purchase(owner)).verifiedCount,1);
  assert.equal((await purchase(owner)).earned,2);
  assert.equal((await purchase(other)).verifiedCount,0);
  assert.equal((await progress(owner)).tiers.length,4);
  await db.query("select panel_reverse_loyalty_event($1,'refund','synthetic evidence')",[first]);
  assert.equal((await purchase(owner)).earned,0);
  assert.equal((await purchase(owner)).verifiedCount,0);
  assert.equal(await ledgerTotal(owner),balance);
  assert.equal(await scalar("select has_function_privilege('authenticated','public.panel_loyalty_progress_v1(uuid)','execute')"),false);
  console.log("Club SQL passed: scoped progress, reversal, repeated evidence, unchanged wallet, service-only read.");
}
await db.exec(await readFile("supabase/migrations/20261215110000_panel_ticket_debt_guard.sql","utf8"));
{
  const owner=crypto.randomUUID(), other=crypto.randomUUID(), service="test-dispute-"+crypto.randomUUID();
  await db.query("insert into auth.users(id) values($1),($2)",[owner,other]);
  await db.query("insert into panel_inventory values ($1,$2,'vps','{}',now())",[service,owner]);
  await db.query("insert into panel_credit_policy_v1(user_id,approval,accepted_at,auto_allocate,restrict_after,lock_after,retention_days,cap_toman,enabled) values($1,'local fixture',now()-interval '30 days',false,'1 day','3 days',30,1000000,true)",[owner]);
 await db.query("update auth.users set email='billing@example.test',email_confirmed_at=now() where id=$1",[owner]);
 await db.query("insert into panel_profiles(user_id,data) values($1,$2)",[owner,{kind:"personal",name:"Local buyer",phone:"0000000000",address:"Test street",postalCode:"0000000000",nationalId:"0000000000"}]);
  const unrelated=await scalar("insert into panel_invoices(user_id,data) values($1,'{}') returning id",[owner]);
  const debt=await scalar("insert into panel_debts_v1(user_id,service_id,resource_id,kind,starts,ends,due_at,original,outstanding,evidence) values ($1,$2,'test-disk','disk',current_date-2,current_date-1,current_date,4000,4000,$3) returning id",[owner,service,crypto.randomUUID()]);
  const before=await ledgerTotal(owner);
  const context={issueId:"debt-review",serviceCategory:"general",debtId:debt,debtServiceId:"wrong"};
  const submit=(user,dept="billing")=>scalar("insert into panel_tickets(user_id,department,subject,context) values($1,$2,'local dispute',$3) returning id",[user,dept,context]);
  await assert.rejects(submit(other),/Charge unavailable/);
  await assert.rejects(submit(owner,"technical"),/Invalid debt review/);
  const ticket=await submit(owner);

  await assert.rejects(db.query("update panel_tickets set invoice_id=$2 where id=$1",[ticket,unrelated]),/Charge unavailable/);
  await assert.rejects(db.query("update panel_tickets set context='{}' where id=$1",[ticket]),/Debt link/);
  await db.query("update panel_tickets set subject='Edited by user' where id=$1",[ticket]);
  const verify=async id=>assert.deepEqual(await scalar("select context from panel_tickets where id=$1",[id]),{...context,debtServiceId:service});
  await verify(ticket);
  const batch=crypto.randomUUID();
  const files=followFiles.map(file=>({...file,path:[owner,batch,file.id].join("/")}));
  await db.query("insert into panel_ticket_upload_batches(id,user_id,paths) values($1,$2,$3)",[batch,owner,files.map(file=>file.path)]);
  const attached=await scalar("select panel_ticket_write_with_files($1,$2,null,'Dispute','billing',$3,null,'Details',$4,null)",
    [owner,batch,context,JSON.stringify(files)]);
  await verify(attached);
  assert.equal(await scalar("select outstanding from panel_debts_v1 where id=$1",[debt]),4000);
  assert.equal(await ledgerTotal(owner),before);
  console.log("Charge dispute SQL passed: ownership, department, invoice check, fixed link, attachments and unchanged balances.");
}
await db.exec(await readFile("supabase/migrations/20261218161000_display_currency.sql","utf8"));
{
  const owner=crypto.randomUUID();
  await db.query("insert into auth.users(id) values($1)",[owner]);
  await db.query("insert into panel_preferences(user_id,data) values($1,$2) on conflict(user_id) do update set data=excluded.data",[owner,{login:true}]);
  await db.query("insert into panel_preferences(user_id,display_currency) values($1,'USD') on conflict(user_id) do update set display_currency=excluded.display_currency",[owner]);
  assert.deepEqual((await db.query("select data, display_currency from panel_preferences where user_id=$1",[owner])).rows,[{data:{login:true},display_currency:"USD"}]);
  await assert.rejects(db.query("update panel_preferences set display_currency='XXX' where user_id=$1",[owner]));
  console.log("Display preference SQL passed: retained existing JSON, rejected unknown currency.");
}
await db.close();
