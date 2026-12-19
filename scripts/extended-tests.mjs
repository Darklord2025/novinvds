import test from "node:test";
import assert from "node:assert/strict";
import { crc32 } from "node:zlib";
import { matchesServiceFilter } from "../src/lib/service-filters.ts";
import { csvText } from "../src/lib/report-export.ts";

import { zipFiles } from "../src/lib/zip-store.ts";
import { bannerSizes, marketingBanner } from "../src/lib/marketing-banners.ts";
import {
  canonicalDomain,
  validDomain,
  emptySnapshot,
  accountWallet,
  withVat,
  renewalAmount,
  convertedToman,
  usageGroups,
} from "../src/lib/panel-model.ts";
import {
  normalizeDigits,
  localizedDigits,
} from "../src/lib/localized-number.ts";
import { cartInvoice } from "../src/lib/cart-invoice.ts";
import { invoiceTotals } from "../src/lib/billing.ts";
import { sessionPhase, SESSION_WARNING } from "../src/hooks/usePanelSession.ts";
import { createNavigationHandlers } from "../src/services/panelNavigationService.tsx";
import { addonsFor } from "../src/data/serviceAddons.ts";
import {
  deviceRequest,deviceAccess,readDeviceConsole,readDeviceDetails,readDeviceProgress,readDeviceQuote,
} from "../supabase/functions/_shared/device-operations.ts";
import {backupSchedule,readRecoveryQuote,recoveryQuoteInput} from "../supabase/functions/_shared/infrastructure-review.ts";
import {infrastructureOutcome,infrastructureRevalidated} from "../supabase/functions/_shared/infrastructure-outcome.ts";

test("device data is bound to the owned provider identity and omits undisclosed fields",()=>{
  const source={providerId:"provider",providerServerId:"vm-1",datacenterId:"dc-1"};
  const now=Date.now();
  const response={...source,verified:true,state:"running",observedAt:new Date(now).toISOString(),
    uptimeSeconds:120,compute:{cores:4,privateKey:"private-data"},operations:["shutdown"],
    drives:[{providerId:"provider",id:"drive-1",name:"Root",datacenterId:"dc-1",attachedTo:"vm-1",
      bytes:21474836480,type:"SSD",interface:"virtio",bootOrder:1,operations:["resize-drive"]}],
    network:[{id:"nic-1",mac:"00:11:22:33:44:55",model:"virtio",connected:true,
      addresses:[{value:"192.0.2.3",family:4,assignment:"static"},{value:"2001:db8::1",family:6,assignment:"dynamic"}]}],
    secret:"private-data"};
  const device=readDeviceDetails(response,source,now);
  assert.equal(device.state,"running");
  for (const [status,enabled] of [["suspended",true],["active",false],["expired",true],[undefined,true]]) {
    const view=deviceAccess({...device,consoleAvailable:true,consoleModes:["vnc"],
      powerSchedules:{options:[{id:"option"}],active:[{id:"active"}]},
      drives:[{...device.drives[0],operations:["resize-drive"]}],changes:[{change:"clone"}]},status,enabled);
    assert.deepEqual(view.operations,[]);
    assert.deepEqual(view.drives[0].operations,[]);
    assert.deepEqual(view.changes,[]);
    assert.equal(view.consoleAvailable,false);
    assert.deepEqual(view.consoleModes,[]);
    assert.deepEqual(view.powerSchedules.options,[]);
    assert.equal(view.powerSchedules.active.length,1);
    assert.equal(view.state,"running");
  }
  assert.deepEqual(deviceAccess(device,"expiring",true).operations,["shutdown"]);
  assert.equal(device.network[0].addresses[1].family,6);
  assert.equal(device.drives[0].bootOrder,1);
  assert.deepEqual(device.compute,{cores:4});
  assert.ok(!JSON.stringify(device).includes("private-data"));
  assert.throws(()=>readDeviceDetails(response,{...source,providerServerId:"vm-other"},now),/different device/);
  assert.throws(()=>readDeviceDetails({...response,drives:[{...response.drives[0],datacenterId:"dc-other"}]},source,now),/outside/);
  assert.throws(()=>readDeviceDetails(response,source,now+360_000),/not current/);
});

test("console sessions require the approved HTTPS origin, exact identity and a short single-use lifetime",()=>{
  const source={providerId:"provider",providerServerId:"vm-1",datacenterId:"dc-1"};
  const now=Date.now(), origin="https://console.example";
  const reply={...source,verified:true,url:origin+"/one",expiresAt:new Date(now+60_000).toISOString(),singleUse:true};
  assert.equal(readDeviceConsole(reply,source,origin,now).url,reply.url);
  for (const change of [{url:"https://console.example.other/one"},{providerServerId:"vm-2"},
    {expiresAt:new Date(now+121_000).toISOString()},{singleUse:false}])
    assert.throws(()=>readDeviceConsole({...reply,...change},source,origin,now));
});

test("app install requires a compatible matching blueprint and verified, private progress and completion",()=>{
  const source={providerId:"provider",providerServerId:"vm-1",datacenterId:"dc-1"};
  const now=Date.now(), expiresAt=new Date(now+60_000).toISOString();
  const request=deviceRequest({operation:"install-app",resourceId:"wordpress"});
  const blueprint={sha256:"f".repeat(64),sourceVerified:true,id:"wp-blueprint",appId:"wordpress",version:"Test version",license:"GPL",compatible:true};
  const {providerQuoteId,priceToman,blueprint:approved}=readDeviceQuote(
    {...source,verified:true,eligible:true,capacityVerified:true,request,id:"q-1",expiresAt,priceToman:0,blueprint},source,request);
  assert.equal(approved.id,"wp-blueprint");
  assert.throws(()=>readDeviceQuote({...source,verified:true,eligible:true,capacityVerified:true,request,
    id:"q-1",expiresAt,priceToman:0,blueprint:{...blueprint,appId:"docker"}},source,request),/Blueprint/);
  const progress={...source,verified:true,idempotencyKey:"r-1",quoteId:"q-1",percent:80,
    events:[{code:"installing",at:new Date(now).toISOString(),text:"sensitive provider log"}]};
  assert.deepEqual(readDeviceProgress(progress,source,"r-1","q-1").events,[{code:"installing",at:progress.events[0].at}]);
  assert.throws(()=>readDeviceProgress(progress,source,"r-other","q-1"),/does not match/);
  const job={id:"r-1",kind:"device-operation",data:{sourceIdentity:source,providerQuoteId,request,heldToman:priceToman,blueprint:approved}};
  const outcome={providerId:"provider",sourceServerId:"vm-1",sourceDatacenterId:"dc-1",idempotencyKey:"r-1",
    quoteId:"q-1",verified:true,status:"completed",appliedToman:0,reference:"provider-job",request,blueprintId:approved.id,artifactSha256:approved.sha256,
    version:approved.version,installationState:"installed",installationId:"installation-1"};
  assert.equal(infrastructureOutcome(outcome,job).result,"installation-1");
  assert.throws(()=>infrastructureOutcome({...outcome,installationState:"starting"},job),/installation required/);
});

test("funded infrastructure requests reject changed price, scope and capacity before provider application",()=>{
  const source={providerId:"provider",providerServerId:"vm-1",datacenterId:"dc-1",networkScopeId:"net-1"};
  const now=Date.now(), expiresAt=new Date(now+60_000).toISOString();
  const job={id:"r-1",kind:"ip-operation",data:{sourceIdentity:source,providerQuoteId:"q-1",heldToman:50,
    selection:"ip-1",mode:"buy",expiresAt}};
  const reply={verified:true,eligible:true,capacityVerified:true,idempotencyKey:"r-1",quoteId:"q-1",kind:job.kind,
    providerId:"provider",sourceServerId:"vm-1",sourceDatacenterId:"dc-1",sourceNetworkScopeId:"net-1",
    agreedToman:50,selection:"ip-1",mode:"buy",routingCompatible:true,expiresAt};
  assert.equal(infrastructureRevalidated(reply,job,now),true);
  for (const change of [{agreedToman:51},{sourceNetworkScopeId:"net-2"},{capacityVerified:false},{selection:"ip-2"}])
    assert.equal(infrastructureRevalidated({...reply,...change},job,now),false);
  assert.equal(infrastructureRevalidated(reply,job,now+60_000),false);
});

test("recovery quotes bind classified backup time settings and keep snapshot promotion separate",()=>{
  const source={providerId:"provider",providerServerId:"vm-1",datacenterId:"dc-1"};
  const schedule=backupSchedule({frequency:"weekly",weekday:6,time:"02:30",timezone:"Asia/Tehran"});
  const request=recoveryQuoteInput({kind:"backup",operation:"schedule",days:7,schedule});
  const result={...source,...request,eligible:true,expiresAt:new Date(Date.now()+60_000).toISOString(),id:"schedule-1",priceToman:400};
  assert.equal(readRecoveryQuote(result,source,request).priceToman,400);
  assert.throws(()=>readRecoveryQuote({...result,schedule:{...schedule,time:"10:00"}},source,request),/verify/);
  assert.throws(()=>backupSchedule({...schedule,timezone:"planet/Mars"}),/time zone/i);
  assert.throws(()=>recoveryQuoteInput({kind:"backup",operation:"promote",pointId:"point-1"}),/Invalid recovery operation/);
  assert.deepEqual(recoveryQuoteInput({kind:"snapshot",operation:"promote",pointId:"point-1"}),
    {kind:"snapshot",operation:"promote",pointId:"point-1"});
});

test("snapshot schedules bind a specific drive, retention and time to the quote and execution result",()=>{
  const service={providerId:"provider",providerServerId:"vm",datacenterId:"dc"};
  const schedule=backupSchedule({frequency:"weekly",weekday:0,time:"01:45",timezone:"UTC"});
  const request=recoveryQuoteInput({kind:"snapshot",operation:"schedule",driveId:"disk-a",days:5,schedule});
  const quote={...service,...request,eligible:true,id:"quote",expiresAt:new Date(Date.now()+60000).toISOString(),priceToman:25};
  assert.equal(readRecoveryQuote(quote,service,request).priceToman,25);
  assert.throws(()=>readRecoveryQuote({...quote,driveId:"disk-b"},service,request));
  assert.throws(()=>recoveryQuoteInput({...request,driveId:undefined}));
  const job={id:"operation",kind:"recovery-operation",data:{sourceIdentity:service,providerQuoteId:"quote",heldToman:25,request}};
  const result={idempotencyKey:job.id,quoteId:"quote",providerId:"provider",sourceServerId:"vm",sourceDatacenterId:"dc",
    status:"completed",verified:true,appliedToman:25,reference:"receipt",kind:"snapshot",operation:"schedule",driveId:"disk-a",scheduleActive:true,scheduleDays:5,schedule};
  assert.equal(infrastructureOutcome(result,job).status,"completed");
  const monthly=recoveryQuoteInput({...request,schedule:{frequency:"monthly",monthday:31,time:"01:45",timezone:"UTC"}});
  assert.equal(monthly.schedule.monthday,31);
  assert.throws(()=>readRecoveryQuote({...quote,schedule:{...monthly.schedule,monthday:1}},service,monthly));
  assert.throws(()=>recoveryQuoteInput({...monthly,schedule:{...monthly.schedule,monthday:32}}));
  assert.throws(()=>recoveryQuoteInput({...monthly,kind:"backup"}));
  for(const frequency of ["15min","hourly","4hour","12hour"])
    assert.equal(recoveryQuoteInput({...request,schedule:{frequency,time:"02:15",timezone:"UTC"}}).schedule.frequency,frequency);
  for(const change of [{driveId:"disk-b"},{kind:"backup"},{scheduleDays:6},{schedule:{...schedule,time:"10:00"}}])
    assert.throws(()=>infrastructureOutcome({...result,...change},job));
});

test("daily service filtering follows provider billing periods without relabeling monthly cloud contracts", () => {
  const dailyVps = { kind: "vps", billingCycle: "Daily", amount: 100000 };
  const monthlyCloud = {
    kind: "cloud",
    billingCycle: "Monthly",
    amount: 1800000,
  };
  const dailyBefore = { ...dailyVps },
    cloudBefore = { ...monthlyCloud };
  assert.equal(matchesServiceFilter(dailyVps, "daily"), true);
  assert.equal(matchesServiceFilter(monthlyCloud, "daily"), false);
  assert.equal(matchesServiceFilter(dailyVps, "vps"), true);
  assert.equal(matchesServiceFilter(monthlyCloud, "all"), true);
  assert.deepEqual(dailyVps, dailyBefore);
  assert.deepEqual(monthlyCloud, cloudBefore);
});

test("Persian and Arabic-Indic input roundtrips to canonical numbers", () => {
  assert.equal(normalizeDigits("۱۲۳٬۴۵۶٫۷"), "123,456.7");
  assert.equal(normalizeDigits("١٢٣٤"), "1234");
  assert.equal(localizedDigits("INV-123", true), "INV-۱۲۳");
  assert.equal(localizedDigits("INV-۱۲۳", false), "INV-123");
});
test("domain input rejects URLs, ports, credentials, IP addresses and invalid labels", () => {
  for (const value of [
    "https://example.com",
    "example.com:443",
    "user@example.com",
    "example.com/path",
    "example.com?x=1",
    "127.0.0.1",
    "-bad.com",
    "a..com",
    "a_b.com",
    "a.com\\evil",
    "bad domain.com",
  ])
    assert.equal(validDomain(value), false, value);
  assert.equal(canonicalDomain(" EXAMPLE.COM "), "example.com");
  assert.equal(canonicalDomain("مثال.ایران"), "xn--mgbh0fb.xn--mgba3a4f16a");
});
test("wallet excludes unconfirmed deposits and reserves pending withdrawals", () => {
  const data = emptySnapshot();
  assert.deepEqual(data.services, []);
  data.ledger = [
    {
      id: "a",
      at: "2026-10-19",
      category: "deposit",
      description: "",
      amountToman: 100000,
      status: "confirmed",
    },
    {
      id: "b",
      at: "2026-10-19",
      category: "deposit",
      description: "",
      amountToman: 900000,
      status: "pending",
    },
    {
      id: "c",
      at: "2026-10-19",
      category: "hosting",
      description: "",
      amountToman: -20000,
      status: "confirmed",
    },
  ];
  data.requests = [
    {
      id: "r",
      kind: "withdraw",
      status: "pending",
      createdAt: "",
      amountToman: 30000,
    },
  ];
  assert.equal(accountWallet(data).balance, 50000);
  assert.equal(accountWallet(data).pending, 2);
  assert.deepEqual(usageGroups(data.ledger), [
    { name: "hosting", value: 20000 },
  ]);
});
test("VAT, renewal and conversion do not silently invent unsupported terms or quotes", () => {
  assert.deepEqual(withVat(250000), {
    subtotal: 250000,
    tax: 25000,
    total: 275000,
  });
  assert.equal(renewalAmount(900000, "Quarterly", 1).total, 330000);
  assert.equal(renewalAmount(1200000, "Annually", 3).total, 330000);
  assert.throws(() => renewalAmount(1, "Hourly", 1));
  assert.throws(() => convertedToman(1, NaN));
  assert.equal(convertedToman(1.5, 60000), 90000);
});
test("cart discount follows quantity changes, respects cap and taxes discounted subtotal", () => {
  const items = [
    {
      id: "plan",
      type: "vps",
      name: "Plan",
      price: 2000000,
      quantity: 1,
      period: "Monthly",
    },
  ];
  const invoice = cartInvoice(items, "2026-10-19", {
    percent: 7,
    capToman: 100000,
  });
  assert.equal(invoice.discount, 100000);
  assert.equal(invoice.tax, 190000);
  assert.equal(invoiceTotals(invoice).total, 2090000);
  const small = cartInvoice(
    [{ ...items[0], price: 100000, quantity: 2 }],
    "2026-10-19",
    { percent: 3, capToman: 100000 },
  );
  assert.equal(invoiceTotals(small).total, 213400);
});
test("all offered service types renew and resolve their real account IDs", () => {
  for (const kind of [
    "vps",
    "dedicated",
    "hosting",
    "hourly",
    "cloud",
    "multilocation",
    "license",
    "ssl",
    "network",
    "addon",
    "support",
    "domain",
  ]) {
    let tab, id;
    const nav = createNavigationHandlers(
      (v) => (tab = v),
      (v) => (id = v),
      () => {},
      () => {},
      () => {},
      () => {},
      () => kind,
    );
    nav.handleRenewService(kind, "real-id");
    assert.equal(tab, "service-renewal");
    assert.equal(id, "real-id");
    nav.handleManageService("real-id");
    assert.equal(tab, kind + "-management");
  }
});
test("session countdown reaches prompt then expiry even after an inactive-tab time jump", () => {
  const deadline = 100000;
  assert.equal(sessionPhase(deadline, deadline - SESSION_WARNING - 1), "active");
  assert.equal(sessionPhase(deadline, deadline - SESSION_WARNING), "prompt");
  assert.equal(sessionPhase(deadline, deadline - 1), "prompt");
  assert.equal(sessionPhase(deadline, deadline), "expired");
  assert.equal(sessionPhase(deadline, deadline + 999999), "expired");
});
test("CSV reports preserve Unicode, quotes and protect spreadsheet formulas", () => {
  const csv = csvText(
    ["شرح", "Amount"],
    [
      ['a,"b"', 100],
      ['=HYPERLINK("evil")', 1],
      ["+SUM(1)", 2],
      ["@x", 3],
    ],
  );
  assert.ok(csv.startsWith("\uFEFF"));
  assert.ok(csv.includes('"a,""b"""'));
  assert.ok(csv.includes("\"'=HYPERLINK"));
  assert.ok(csv.includes("\"'+SUM"));
  assert.ok(csv.includes("\r\n"));
});
test("ZIP output is readable stored data with correct CRC, UTF-8 names and central directory", () => {
  const files = [
      { name: "بنر.svg", text: "<svg>نمونه</svg>" },
      { name: "a.txt", text: "hello" },
    ],
    bytes = zipFiles(files),
    b = Buffer.from(bytes);
  let offset = 0;
  for (const file of files) {
    assert.equal(b.readUInt32LE(offset), 0x04034b50);
    const n = b.readUInt16LE(offset + 26),
      len = b.readUInt32LE(offset + 18),
      data = b.subarray(offset + 30 + n, offset + 30 + n + len);
    assert.equal(
      b.subarray(offset + 30, offset + 30 + n).toString(),
      file.name,
    );
    assert.equal(data.toString(), file.text);
    assert.equal(b.readUInt32LE(offset + 14), crc32(data));
    offset += 30 + n + len;
  }
  assert.equal(b.readUInt32LE(offset), 0x02014b50);
  assert.equal(b.readUInt32LE(b.length - 22), 0x06054b50);
  assert.equal(b.readUInt16LE(b.length - 12), files.length);
});
test("576 banner variants cover all sizes, locales, campaigns, themes and motion preferences", () => {
  let count = 0;
  for (const size of bannerSizes)
    for (const campaign of ["cloud", "dedicated", "domain"])
      for (const fa of [true, false])
        for (const variant of ["blue", "dark", "light"])
          for (const animated of [true, false]) {
            const svg = marketingBanner({
              size,
              campaign,
              fa,
              variant,
              animated,
              logoData: "data:image/png;base64,AA==",
            });
            const [w, h] = size.split("x");
            assert.ok(svg.includes('width="' + w + '" height="' + h + '"'));
            assert.ok(svg.includes("data:image/png;base64,AA=="));
            assert.ok(!svg.includes("NaN"));
            assert.ok(!svg.includes("<script"));
            if (animated) assert.ok(svg.includes("prefers-reduced-motion"));
            count++;
          }
  assert.equal(count, 576);
});
test("service-specific add-ons exclude incompatible modules", () => {
  assert.ok(addonsFor("dedicated").some((v) => v.id === "cp"));
  assert.ok(!addonsFor("hourly").some((v) => v.id === "extra-ip"));
  assert.ok(addonsFor("hosting").some((v) => v.id === "malware"));
  assert.deepEqual(addonsFor("ssl"), []);
});

import {
  hostingPlans,
  hostingRates,
  hostingTrial,
  hostingEstimate,
  hostingCostLines,
  validHostingResources,
} from "../src/data/hostingCatalog.ts";
import {
  dedicatedModels,
  newDedicatedConfig,
  dedicatedErrors,
  dedicatedEstimate,
  driveCapacities,
  driveUnitPrice,
} from "../src/data/dedicatedCatalog.ts";
import { osCatalog, validOs, panelsFor } from "../src/data/operatingSystems.ts";
import { toggleAddon } from "../src/data/serviceAddons.ts";
test("hosting has original names, both location rates and bounded custom resources", () => {
  assert.equal(
    new Set(hostingPlans.map((p) => p.id)).size,
    hostingPlans.length,
  );
  for (const p of hostingPlans) {
    assert.ok(!/\b(ECO|PRO|VIP)\b/i.test(p.fa + p.en));
    assert.notEqual(p.ir, p.eu);
    assert.ok(validHostingResources(p));
  }
  assert.ok(validHostingResources(hostingTrial));
  assert.equal(validHostingResources({ ...hostingTrial, cpu: NaN }), false);
  assert.equal(validHostingResources({ ...hostingTrial, ramGB: 3 }), true);
  assert.equal(validHostingResources({ ...hostingTrial, diskGB: 201 }), false);
});
test("usage estimate separates allocation time, retained storage and transfer", () => {
  const r = { cpu: 2, ramGB: 2, diskGB: 5, trafficGB: 10, sites: 1 },
    rate = hostingRates.ir;
  assert.equal(
    hostingEstimate(r, "ir", 10),
    (2 * rate.cpuHour + 2 * rate.ramGBHour) * 10 +
      5 * rate.diskGBMonth +
      10 * rate.trafficGB,
  );
  assert.ok(hostingEstimate(r, "eu", 10) > hostingEstimate(r, "ir", 10));
  assert.ok(hostingEstimate(r, "ir", 0) > 0);
  assert.throws(() => hostingEstimate(r, "ir", -1));
});
test("all dedicated model defaults validate and CPU choices remain generation scoped", () => {
  for (const m of dedicatedModels) {
    const c = newDedicatedConfig(m.id);
    assert.deepEqual(dedicatedErrors(c), []);
    assert.ok(dedicatedEstimate(c) > 0);
    assert.ok(dedicatedErrors({ ...c, cpuCount: 3 }).includes("cpu"));
    assert.ok(
      dedicatedErrors({ ...c, cpu: "Intel Xeon incompatible" }).includes("cpu"),
    );
  }
  const g8 = dedicatedModels.find((m) => m.generation === 8),
    g12 = dedicatedModels.find((m) => m.generation === 12);
  assert.ok(!g8.profile.cpuModels.some((v) => v.includes("6505P")));
  assert.ok(g12.profile.cpuModels.some((v) => v.includes("6747P")));
});
test("DIMM slots follow CPU quantity; chassis and drive types cap physical quantities", () => {
  const c = newDedicatedConfig();
  assert.ok(dedicatedErrors({ ...c, ramCount: 13 }).includes("ram"));
  assert.deepEqual(dedicatedErrors({ ...c, cpuCount: 2, ramCount: 13 }), []);
  assert.ok(
    dedicatedErrors({
      ...c,
      drives: [{ type: "SATA SSD", capacityGB: 480, count: 9 }],
    }).includes("drives"),
  );
  assert.deepEqual(driveCapacities("SATA HDD", "SFF8"), []);
  assert.ok(
    dedicatedErrors({
      ...c,
      drives: [{ type: "NVMe SSD", capacityGB: 960, count: 1 }],
    }).includes("drives"),
  );
});
test("hardware totals multiply per-unit prices and RAID enforces matching drives", () => {
  const c = newDedicatedConfig();
  const p = dedicatedEstimate(c);
  const two = { ...c, drives: [{ ...c.drives[0], count: 2 }] };
  assert.equal(dedicatedEstimate(two) - p, driveUnitPrice(c.drives[0]));
  assert.ok(dedicatedErrors({ ...c, raid: "RAID1" }).includes("raid"));
  assert.deepEqual(dedicatedErrors({ ...two, raid: "RAID1" }), []);
  assert.ok(dedicatedErrors({ ...two, raid: "RAID10" }).includes("raid"));
});
test("OS family, release and edition are validated together; Windows Server is one product", () => {
  assert.equal(osCatalog.filter((p) => p.id === "windows-server").length, 1);
  assert.ok(
    validOs({
      family: "windows",
      product: "windows-server",
      version: "2025",
      edition: "Datacenter",
    }),
  );
  assert.ok(
    !validOs({
      family: "linux",
      product: "windows-server",
      version: "2025",
      edition: "Datacenter",
    }),
  );
  assert.ok(
    !validOs({
      family: "windows",
      product: "windows-server",
      version: "2025",
      edition: "",
    }),
  );
  assert.ok(
    !validOs({
      family: "windows",
      product: "windows-client",
      version: "10 LTSC 2021",
      edition: "Pro",
    }),
  );
  assert.ok(
    osCatalog.find((p) => p.id === "ubuntu").versions.includes("26.04 LTS"),
  );
});
test("control panel compatibility filters Windows and newer Linux; only one panel can be selected", () => {
  const windows = panelsFor({
    family: "windows",
    product: "windows-server",
    version: "2025",
    edition: "Standard",
  });
  assert.deepEqual(
    windows.map((p) => p.id),
    ["plesk"],
  );
  const ubuntu = panelsFor({
    family: "linux",
    product: "ubuntu",
    version: "26.04 LTS",
    edition: "",
  });
  assert.ok(ubuntu.some((p) => p.id === "hestia"));
  assert.ok(ubuntu.some((p) => p.id === "cloudpanel"));
  assert.ok(!ubuntu.some((p) => p.id === "cyberpanel"));
  assert.deepEqual(toggleAddon(["cp", "backup-50"], "aapanel"), [
    "backup-50",
    "aapanel",
  ]);
});
import { panelDate, panelDateInput } from "../src/lib/panel-date.ts";
import { controlPanels } from "../src/data/operatingSystems.ts";
test("Jalali report dates roundtrip, reject invalid leap days and retain Gregorian English", () => {
  assert.equal(panelDateInput("۱۴۰۵/۰۱/۰۱", true), "2026-03-21");
  assert.equal(panelDateInput("۱۴۰۳/۱۲/۳۰", true), "2025-03-20");
  assert.equal(panelDateInput("۱۴۰۴/۱۲/۳۰", true), null);
  assert.equal(panelDateInput("1405/07/31", true), null);
  assert.equal(panelDateInput("2026-02-30", false), null);
  assert.equal(panelDateInput("2026-10-21", false), "2026-10-21");
  assert.match(panelDate("2026-10-21", true), /۱۴۰۵/);
  assert.match(panelDate("2026-10-21", false), /2026/);
});
test("aaPanel Community setup and Pro are separate paid proposals", () => {
  const community = controlPanels.find((p) => p.id === "aapanel"),
    pro = controlPanels.find((p) => p.id === "aapanel-pro");
  assert.equal(community.period, "once");
  assert.ok(community.price > 0);
  assert.equal(community.license, "free");
  assert.ok(pro.price > 0);
  assert.equal(pro.license, "commercial");
  assert.ok(!community.name.includes("Free"));
});

test("finance overview, transactions and wallet keep distinct navigation destinations", () => {
  let tab;
  const noop = () => {};
  const nav = createNavigationHandlers(
    (v) => (tab = v),
    noop,
    noop,
    noop,
    noop,
    noop,
  );
  nav.navigateToServiceOrderPage("/billing");
  assert.equal(tab, "financial-overview");
  nav.navigateToServiceOrderPage("/transactions");
  assert.equal(tab, "transactions");
  nav.navigateToServiceOrderPage("/wallet");
  assert.equal(tab, "wallet");
  nav.navigateToServiceOrderPage("/order/domain");
  assert.equal(tab, "order-domain");
  nav.navigateToServiceOrderPage("/order/support");
  assert.equal(tab, "order-support");
});
import { proratedHostingUpgrade } from "../supabase/functions/_shared/hosting-upgrade.ts";
import {
  countries,
  datacenters,
  validDatacenter,
  countryFromCategory,
} from "../src/data/datacenters.ts";
import { sidebarItems } from "../src/data/sidebarItems.ts";
test("hosting upgrade charges only the remaining fraction before VAT and rejects invalid periods", () => {
  const start = "2026-10-01T00:00:00Z",
    end = "2026-11-01T00:00:00Z",
    half = Date.parse(start) + (Date.parse(end) - Date.parse(start)) / 2;
  const q = proratedHostingUpgrade(89000, 189000, start, end, half);
  assert.equal(q.subtotal, 50000);
  assert.equal(q.tax, 5000);
  assert.equal(q.total, 55000);
  assert.equal(q.fraction, 0.5);
  assert.equal(
    proratedHostingUpgrade(89000, 189000, start, end, Date.parse(start))
      .subtotal,
    100000,
  );
  assert.throws(() => proratedHostingUpgrade(189000, 89000, start, end, half));
  assert.throws(() =>
    proratedHostingUpgrade(89000, 189000, start, end, Date.parse(end)),
  );
  assert.throws(() =>
    proratedHostingUpgrade(89000, 189000, start, end, Date.parse(start) - 1),
  );
  assert.throws(() =>
    proratedHostingUpgrade(89000, 189000, "1405/07/01", end, half),
  );
});
test("country-specific datacenters cannot be mixed and every country has a reference location", () => {
  assert.equal(countryFromCategory("order-dedicated-dc-ir-asiatech"), "ir");
  assert.equal(countryFromCategory("order-dedicated-dc-ir-afranet"), "ir");
  assert.equal(countryFromCategory("order-dedicated-asia"), "sg");
  assert.ok(validDatacenter("fr", "fr-gra"));
  assert.ok(!validDatacenter("de", "fr-gra"));
  assert.equal(countryFromCategory("order-dedicated-country-ca"), "ca");
  assert.equal(countryFromCategory("order-hosting-country-sg"), "sg");
  for (const c of countries)
    assert.ok(datacenters.some((dc) => dc.country === c.id));
  assert.ok(datacenters.every((dc) => dc.inventoryVerified === false));
});
test("sidebar country branches have unique IDs and fully English labels", () => {
  const all = [];
  function visit(items) {
    for (const item of items) {
      all.push(item);
      if (item.submenu) visit(item.submenu);
    }
  }
  visit(sidebarItems);
  assert.equal(new Set(all.map((i) => i.id)).size, all.length);
  assert.ok(all.every((i) => i.en && !/[\u0600-\u06ff]/.test(i.en)));
  assert.ok(
    all
      .find((i) => i.id === "dedicated-international-group")
      .submenu.find((i) => i.id === "dedicated-region-eu")
      .submenu.some((i) => i.id === "order-dedicated-country-fr"),
  );
});

import {
  sidebarPath,
  toggleSidebarBranch,
} from "../src/lib/sidebar-navigation.ts";
import {
  customVpsEstimate,
  customVpsRates,
  locations as vpsLocations,
} from "../src/data/vpsCatalog.ts";
import { dedicatedDriveLimit } from "../src/data/dedicatedCatalog.ts";
test("sidebar accordion closes sibling and descendant branches while retaining ancestry", () => {
  const a = toggleSidebarBranch(
    sidebarItems,
    [],
    "hosting-international-group",
  );
  assert.deepEqual(a, [
    "order-services",
    "order-hosting",
    "hosting-international-group",
  ]);
  const b = toggleSidebarBranch(sidebarItems, a, "hosting-custom-group");
  assert.ok(b.includes("hosting-international-group"));
  const c = toggleSidebarBranch(sidebarItems, b, "hosting-trial-group");
  assert.ok(!c.includes("hosting-custom-group"));
  assert.ok(!c.includes("hosting-international-group"));
  assert.ok(c.includes("order-hosting"));
  assert.deepEqual(toggleSidebarBranch(sidebarItems, c, "financial"), [
    "financial",
  ]);
  assert.deepEqual(
    toggleSidebarBranch(sidebarItems, b, "hosting-international-group"),
    ["order-services", "order-hosting"],
  );
  assert.ok(
    sidebarPath(sidebarItems, "order-hosting-custom-country-de").includes(
      "hosting-international-group",
    ),
  );
});
test("hosting custom line items reconcile and arbitrary half-GB memory and site quantities affect price", () => {
  const r = { cpu: 3, ramGB: 3.5, diskGB: 12.5, trafficGB: 100, sites: 4 };
  for (const location of ["ir", "eu"]) {
    const lines = hostingCostLines(r, location);
    assert.equal(
      hostingEstimate(r, location),
      lines.reduce((sum, l) => sum + l.total, 0),
    );
    assert.equal(
      hostingEstimate(r, location) -
        hostingEstimate({ ...r, sites: 1 }, location),
      hostingRates[location].siteMonth * 3,
    );
  }
  assert.ok(validHostingResources(r));
  assert.ok(!validHostingResources({ ...r, ramGB: 3.25 }));
});
test("DL360 reference models cover each generation and reject DL380 drive cages", () => {
  for (const generation of [8, 9, 10, 11, 12]) {
    const model = dedicatedModels.find(
      (m) => m.family === "DL360" && m.generation === generation,
    );
    assert.ok(model);
    const c = newDedicatedConfig(model.id);
    assert.deepEqual(dedicatedErrors(c), []);
    c.chassis = "LFF4";
    c.drives = [{ type: "SATA HDD", capacityGB: 1000, count: 4 }];
    assert.equal(dedicatedDriveLimit(c), 4);
    assert.deepEqual(dedicatedErrors(c), []);
    c.drives[0].count = 5;
    assert.ok(dedicatedErrors(c).includes("drives"));
    c.chassis = "LFF12";
    assert.ok(dedicatedErrors(c).includes("drives"));
    assert.ok(!model.profile.inventoryVerified);
  }
});
test("custom VPS estimates use shared per-resource rates and reject unsupported allocations", () => {
  const r = { cpu: 3, ram: 7, disk: 90, trafficGB: 1300 };
  assert.equal(
    customVpsEstimate(r),
    3 * customVpsRates.cpu +
      7 * customVpsRates.ram +
      90 * customVpsRates.disk +
      300 * customVpsRates.extraTrafficGB,
  );
  assert.throws(() => customVpsEstimate({ ...r, cpu: 1.5 }));
  assert.throws(() => customVpsEstimate({ ...r, ram: 129 }));
  assert.equal(
    new Set(vpsLocations.map((l) => l.id)).size,
    vpsLocations.length,
  );
});

import {
  referenceUsdRate,
  displayCurrencyValue,
} from "../src/lib/display-currency.ts";
test("display currency converts only with fresh positive reference FX and never changes accounting values", () => {
  const at = Date.parse("2026-10-23T00:00:00Z"),
    snapshot = {
      receivedAt: "2026-10-22T23:59:00Z",
      fxAsOf: "2026-10-22T00:00:00Z",
      usdToman: 100000,
      crypto: [],
      errors: [],
    };
  assert.equal(referenceUsdRate(snapshot, at), 100000);
  assert.equal(displayCurrencyValue(250000, "USD", 100000), 2.5);
  assert.equal(displayCurrencyValue(-250000, "USD", 100000), -2.5);
  assert.equal(displayCurrencyValue(250000, "TOMAN", null), 250000);
  assert.equal(snapshot.usdToman, 100000);
  assert.equal(displayCurrencyValue(250000, "USD", null), null);
  assert.equal(referenceUsdRate({ ...snapshot, usdToman: 0 }, at), null);
  assert.equal(
    referenceUsdRate({ ...snapshot, receivedAt: "2026-10-22T23:50:00Z" }, at),
    null,
  );
  assert.equal(
    referenceUsdRate({ ...snapshot, fxAsOf: "2026-10-19T00:00:00Z" }, at),
    null,
  );
  assert.equal(
    referenceUsdRate({ ...snapshot, fxAsOf: "2026-10-24T00:00:00Z" }, at),
    null,
  );
  assert.throws(() => displayCurrencyValue(NaN, "USD", 100000));
});
test("custom hosting is reachable under both Iran and international branches", () => {
  assert.ok(
    sidebarPath(sidebarItems, "order-hosting-custom-country-ir").includes(
      "hosting-iran-group",
    ),
  );
  assert.ok(
    sidebarPath(sidebarItems, "order-hosting-custom-country-de").includes(
      "hosting-international-group",
    ),
  );
});

import { displayUsdNumber } from "../src/lib/display-currency.ts";
test("sub-cent hourly USD estimates are not rounded into a free service", () => {
  assert.equal(displayUsdNumber(250 / 176324.3), "0.00142");
  assert.equal(displayUsdNumber(2.5), "2.50");
  assert.equal(displayUsdNumber(0), "0.00");
});

test("fixed hosting uses server catalog resources and strips client prices", async () => {
  const { hostingQuoteMeta, hostingResources } = await import("../supabase/functions/_shared/hosting-order.ts");
  const meta = {
    catalogId: "novin-bloom", country: "ir", datacenterId: "ir-asiatech",
    billing: "yearly", workload: "linux", domain: " EXAMPLE.COM ", addons: ["backup-50"],
    resources: { cpu: 99, diskGB: 1 }, price: 1, discount: 999, location: "eu", inventoryVerified: true, requiresQuote: false,
  };
  const order = hostingQuoteMeta(meta);
  assert.deepEqual(order.resources, hostingResources(hostingPlans.find(p => p.id === meta.catalogId)));
  assert.equal(order.location, "ir");
  assert.equal(order.inventoryVerified, false);
  assert.equal(order.requiresQuote, true);
  assert.equal(order.domain, "example.com");
  assert.deepEqual(order.addons, ["backup-50"]);
  assert.equal(order.billing, "yearly");
  for (const field of ["price", "discount"]) assert.ok(!(field in order));
  assert.throws(() => hostingQuoteMeta({ ...meta, billing: "usage" }), /billing period/);
  assert.throws(() => hostingQuoteMeta({ ...meta, catalogId: "unknown" }), /Unknown/);
  assert.throws(() => hostingQuoteMeta({ ...meta, addons: ["extra-ip"] }), /add-ons/);
  assert.throws(() => hostingQuoteMeta({ ...meta, addons: ["backup-50", "backup-50"] }), /add-ons/);
  assert.throws(() => hostingQuoteMeta({ ...meta, domain: "https://example.com/a" }), /domain/);
});

test("custom hosting preserves valid resources and rejects incompatible input", async () => {
  const { hostingQuoteMeta } = await import("../supabase/functions/_shared/hosting-order.ts");
  const resources = { cpu: 3, ramGB: 2.5, diskGB: 10.5, trafficGB: 80, sites: 2 };
  const meta = { catalogId: "custom", country: "de", datacenterId: "de-fsn", billing: "usage",
    workload: "wordpress", estimatedAllocationHours: 162, resources };
  assert.deepEqual(hostingQuoteMeta(meta).resources, resources);
  assert.equal(hostingQuoteMeta(meta).estimatedAllocationHours, 162);
  assert.equal(hostingQuoteMeta(meta).location, "eu");
  assert.throws(() => hostingQuoteMeta({ ...meta, resources: { ...resources, ramGB: 2.25 } }), /resources/);
  assert.throws(() => hostingQuoteMeta({ ...meta, estimatedAllocationHours: 745 }), /hours/);
  assert.throws(() => hostingQuoteMeta({ ...meta, datacenterId: "ir-asiatech" }), /location/);
  assert.throws(() => hostingQuoteMeta({ ...meta, billing: "trial" }), /billing/);
});

test("IP reassignment requires the same provider, datacenter and compatible network", async () => {
  const { infrastructureIdentity, ipReviewRequest, readIpReview } = await import("../supabase/functions/_shared/infrastructure-review.ts");
  assert.throws(() => infrastructureIdentity({datacenterId:"de"}),/Verified provider data/);
  const source = { providerId:"test", providerServerId:"one", datacenterId:"dc-1", networkScopeId:"zone-1" };
  const target = { ...source, providerServerId:"two" };
  assert.throws(() => ipReviewRequest(source,"reassign", {...target,providerId:"other"}),/same provider/);
  assert.throws(() => ipReviewRequest(source,"reassign", {...target,networkScopeId:"zone-2"}),/verified provider network/);
  assert.throws(() => ipReviewRequest(source,"reassign", {...target,datacenterId:"dc-2"}),/same datacenter/);
  const request = ipReviewRequest(source,"reassign",target);
  const now = Date.UTC(2026,10,21);
  const response = { mode:"reassign", providerId:"test", sourceServerId:"one",sourceDatacenterId:"dc-1",
    targetServerId:"two",targetDatacenterId:"dc-1",sourceNetworkScopeId:"zone-1",targetNetworkScopeId:"zone-1",
    eligible:true,routingCompatible:true,serviceCompatible:true,movable:true,
    expiresAt:new Date(now+60_000).toISOString(),resources:[{id:"ip-1",address:"192.0.2.8"}],
    costToman:2500,downtimeSeconds:10,rollback:"provider-approval" };
  assert.throws(() => readIpReview({...response,targetDatacenterId:"dc-2"},request,now),/verify eligibility/);
  assert.throws(() => readIpReview({...response,movable:false},request,now),/verify eligibility/);
  assert.equal(readIpReview(response,request,now).costToman,2500);
  assert.throws(() => readIpReview(response,request,now+60_000),/expired IP quote/);
  assert.throws(() => readIpReview({...response,targetNetworkScopeId:"zone-2"},request,now),/verify eligibility/);
});

test("IP reservation and attachment accept only capability-bound, individually priced provider outcomes", async () => {
  const { ipReviewRequest, readIpReview } = await import("../supabase/functions/_shared/infrastructure-review.ts");
  const { infrastructureOutcome } = await import("../supabase/functions/_shared/infrastructure-outcome.ts");
  const source = {providerId:"test",providerServerId:"one",datacenterId:"dc-1",networkScopeId:"zone-1"};
  const now = Date.now();
  for (const mode of ["buy","add"]) {
    const request=ipReviewRequest(source,mode);
    const raw={mode,providerId:"test",sourceServerId:"one",sourceDatacenterId:"dc-1",sourceNetworkScopeId:"zone-1",
      eligible:true,routingCompatible:true,serviceCompatible:true,operationCapability:true,rollback:"unavailable",
      costToman:2500,downtimeSeconds:0,expiresAt:new Date(now+60_000).toISOString(),
      resources:[{id:"ip-1",address:"192.0.2.8"}]};
    assert.equal(readIpReview(raw,request,now).costToman,2500);
    assert.throws(()=>readIpReview({...raw,operationCapability:false},request,now),/verify eligibility/);
    assert.throws(()=>readIpReview({...raw,resources:[...raw.resources,{id:"ip-2",address:"192.0.2.9"}]},request,now),/individually priced/);
    const job={id:"job-ip",kind:"ip-operation",data:{sourceIdentity:source,providerQuoteId:"quote-ip",
      heldToman:2500,mode,selection:"ip-1"}};
    const result={...raw,idempotencyKey:"job-ip",quoteId:"quote-ip",status:"completed",verified:true,reference:"ip-op",
      appliedToman:2500,resourceId:"ip-1",routingVerified:true,address:"192.0.2.8"};
    assert.throws(()=>infrastructureOutcome(result,job),/Verified IP assignment/);
    assert.equal(infrastructureOutcome({...result,assignmentState:mode==="buy"?"reserved":"attached"},job).status,"completed");
  }
});

test("local server notes and tags reject invalid writes, and app inventory proves device identity", async () => {
  const { serverProperties } = await import("../supabase/functions/_shared/server-properties.ts");
  const { readInstalledVpsApps } = await import("../supabase/functions/_shared/vps-app-catalog.ts");
  assert.deepEqual(serverProperties({description:" net notes ",tags:[" prod ","prod","eu"]}),
    {description:"net notes",tags:["prod","eu"]});
  assert.throws(()=>serverProperties({description:"long".repeat(300),tags:[]}),/Invalid server properties/);
  assert.throws(()=>serverProperties({description:"",tags:["prod\nadmin"]}),/Invalid server properties/);
  const server={providerId:"test",providerServerId:"one",datacenterId:"dc-1"};
  const apps=[{id:"app:1",name:"Caddy",version:"v2"}];
  assert.deepEqual(readInstalledVpsApps({...server,verified:true,apps},server),apps);
  assert.throws(()=>readInstalledVpsApps({...server,verified:true,apps,providerServerId:"two"},server),/Verified software inventory/);
  assert.throws(()=>readInstalledVpsApps({...server,verified:true,apps:[...apps,...apps]},server),/Verified software inventory/);
});

test("recovery policy distinguishes backup pricing and provider deletion from wall-clock expiry", async () => {
  const { readRecoveryReview } = await import("../supabase/functions/_shared/infrastructure-review.ts");
  const service = {providerId:"test",providerServerId:"vm-1",datacenterId:"dc"};
  const snapshot = {minPoints:0,maxPoints:3,minRetentionDays:1,maxRetentionDays:7,defaultRetentionDays:3,
    initialPriceToman:1000,retentionPriceTomanPerDay:50,
    points:[{id:"point",createdAt:"2026-11-15T00:00:00Z",expiresAt:"2026-11-16T00:00:00Z",status:"delete-failed",storageBytes:1024}]};
  const backup = {...snapshot,initialPriceToman:5000,maxPoints:10,points:[]};
  assert.throws(() => readRecoveryReview({...service,snapshot,backup:{...backup,defaultRetentionDays:30}},service),/Invalid recovery policy/);
  assert.throws(() => readRecoveryReview({...service,snapshot,backup,datacenterId:"other"},service),/this service/);
  const result = readRecoveryReview({...service,snapshot,backup},service);
  assert.equal(result.snapshot.points[0].status,"delete-failed");
  assert.equal(result.backup.initialPriceToman,5000);
  assert.deepEqual(result.snapshotScheduleDrives,[]);
  const drive={driveId:"disk-1",days:2,schedule:{frequency:"daily",time:"04:00",timezone:"UTC"}};
  const parse=drives=>readRecoveryReview({...service,snapshot,backup,snapshotScheduleDrives:drives},service);
  assert.equal(parse([drive]).snapshotScheduleDrives[0].days,2);
  assert.throws(()=>parse([drive,drive]));
  assert.throws(()=>parse([{...drive,days:8}]));
  assert.throws(()=>parse([{...drive,frequencies:["weekly"]}]));
  assert.throws(()=>parse([{...drive,frequencies:["hourly","unknown"]}]));
});

test("automatic bank reconciliation authenticates exact bytes and rejects old evidence", async () => {
  const { bankReconciliationEvidence, verifyBankSignature } = await import("../supabase/functions/_shared/bank-reconciliation.ts");
  const evidence = {version:1,status:"settled",requestId:"00000000-0000-0000-0000-000000000071",
    externalId:"local-bank:041",amountToman:20,iban:"IR"+"0".repeat(24)};
  assert.equal(bankReconciliationEvidence(evidence).p_amount,20);
  assert.throws(() => bankReconciliationEvidence({...evidence,status:"pending"}),/Invalid settlement/);
  const secret = "disposable-test-key-".repeat(2);
  const encoder = new TextEncoder();
  const payload = JSON.stringify(evidence), stamp = "1795219200";
  const { createHmac } = await import("node:crypto");
  const signature = createHmac("sha256",secret).update(stamp+"."+payload).digest("hex");
  assert.equal(await verifyBankSignature(encoder.encode(payload),stamp,signature,secret,Number(stamp)*1000),true);
  assert.equal(await verifyBankSignature(encoder.encode(payload+" "),stamp,signature,secret,Number(stamp)*1000),false);
  assert.equal(await verifyBankSignature(encoder.encode(payload),stamp,signature,secret,Number(stamp)*1000+300_001),false);
});

test("import and browser generation produce a canonical Ed25519 public key without sharing private material", async () => {
  const { parsePanelPublicKey } = await import("../supabase/functions/_shared/ssh-public-key.ts");
  const { generateSshKey } = await import("../src/lib/generate-ssh-key.ts");
  const pair = await generateSshKey();
  const info = await parsePanelPublicKey(pair.publicKey + " example label");
  assert.equal(info.publicKey,pair.publicKey);
  assert.match(info.fingerprint,/^SHA256:[A-Za-z0-9+/]{43}$/);
  await assert.rejects(() => parsePanelPublicKey(pair.privateKey),/single Ed25519 public key/);
  await assert.rejects(() => parsePanelPublicKey("ssh-ed25519 " + "A".repeat(68)),/Invalid Ed25519/);
});

test("finance advice distinguishes confirmed mismatch from incomplete evidence", async () => {
  const { deterministicFinanceAdvisor } = await import("../supabase/functions/_shared/finance-advice.ts");
  const checks = {ownershipMatch:true,referenceDuplicate:false,amountMatch:true,destinationMatch:true,evidencePresent:true};
  const input = {version:1,requestId:"finance-fixture",kind:"bank-deposit",amountToman:200,checks,requestsInPastDay:1};
  assert.equal((await deterministicFinanceAdvisor(input)).recommendation,"approve");
  const incomplete = await deterministicFinanceAdvisor({...input,requestsInPastDay:6,checks:{...checks,amountMatch:null,evidencePresent:false}});
  assert.equal(incomplete.recommendation,"escalate");
  assert.ok(incomplete.flags.includes("high-request-frequency"));
  const mismatch = await deterministicFinanceAdvisor({...input,checks:{...checks,amountMatch:false,referenceDuplicate:true}});
  assert.equal(mismatch.recommendation,"reject");
  assert.deepEqual(mismatch.flags,["duplicate-reference","amount-mismatch"]);
});
test("infrastructure result cannot finish from a cross-location response or missing recovery point", async () => {
  const { infrastructureOutcome } = await import("../supabase/functions/_shared/infrastructure-outcome.ts");
  const job={id:"job",kind:"recovery-operation",data:{providerQuoteId:"quote",sourceIdentity:{providerId:"test",providerServerId:"vm",datacenterId:"dc"},
    heldToman:200,confirmedAt:"2026-11-23T00:00:00Z",request:{kind:"backup",operation:"create"}}};
  const response={idempotencyKey:"job",quoteId:"quote",providerId:"test",sourceServerId:"vm",sourceDatacenterId:"dc",
    status:"completed",verified:true,appliedToman:200,reference:"receipt",kind:"backup",operation:"create",
    point:{id:"p-1",status:"ready",createdAt:"2026-11-23T00:01:00Z",expiresAt:"2026-11-24T00:01:00Z"}};
  assert.throws(() => infrastructureOutcome({...response,sourceDatacenterId:"other"},job),/does not match/);
  assert.throws(() => infrastructureOutcome({...response,appliedToman:300},job),/terminal result/);
  assert.throws(() => infrastructureOutcome({...response,point:null},job),/recovery point required/);
  assert.throws(() => infrastructureOutcome({...response,point:{...response.point,status:"creating"}},job),/recovery point required/);
  assert.deepEqual(infrastructureOutcome(response,job),{status:"completed",reference:"receipt",result:"p-1"});
});

test("VPS server properties and hosted gateway reject untrusted inputs", async () => {
  const {parseVpsIdentity}=await import("../supabase/functions/_shared/vps-identity.ts");
  const {hostedGatewayUrl,hostedGatewayEvidence}=await import("../supabase/functions/_shared/hosted-funding.ts");
  const valid={displayName:"سرور آزمایشی",hostname:"VM-01.EXAMPLE",tags:["ایران","ایران"],group:"lab"};
  assert.deepEqual(parseVpsIdentity(valid),{displayName:"سرور آزمایشی",hostname:"vm-01.example",tags:["ایران"],group:"lab",description:""});
  assert.throws(()=>parseVpsIdentity({...valid,hostname:"https://server"}),/hostname/);
  assert.throws(()=>parseVpsIdentity({...valid,tags:Array(11).fill("x")}),/tags/);
  const id="00000000-0000-0000-0000-000000000077";
  const intent={id,gateway:"test-gateway",merchant:"test-merchant",currency:"TOMAN",payableToman:100,domain:"payment.example"};
  const good={requestId:id,gateway:intent.gateway,merchant:intent.merchant,currency:intent.currency,payableToman:100,url:"https://payment.example/pay"};
  assert.equal(hostedGatewayUrl(good,intent),good.url);
  for(const url of ["http://payment.example/pay","https://payment.example.external.test/pay","https://payment.example:444/pay","https://fake@payment.example/pay"])
    assert.throws(()=>hostedGatewayUrl({...good,url},intent),/domain/);
  assert.throws(()=>hostedGatewayUrl({...good,payableToman:101},intent),/match/);
  const settlement={...good,kind:"hosted-funding",version:1,status:"settled",externalId:"lab:1",paidToman:100,verifiedPayerIban:"IR"+"0".repeat(24)};
  assert.equal(hostedGatewayEvidence(settlement,intent.gateway).p_request,id);
  assert.throws(()=>hostedGatewayEvidence(settlement,"other"),/Invalid hosted/);
});

test("archived payment names remain printable but never selectable", async () => {
  const {paymentMethods,historicalPaymentNames}=await import("../src/data/paymentMethods.ts");
  for (const id of ["perfectmoney","webmoney","payeer"]) {
    assert.ok(historicalPaymentNames[id]);
    assert.equal(paymentMethods.some(method=>method.id===id),false);
  }
});

test("TRON public address and solidified receipt validation",async()=>{
 const {tronAddress,tronUsdt,normalizeSolidBlock}=await import("../supabase/functions/_shared/tron-receiving.ts");
 assert.equal(await tronAddress(tronUsdt.contract),"TR7NHqjeKQxGTCi8q8ZY4pL8otSzgjLj6t");
 const height=21,parent="0".repeat(64),id=height.toString(16).padStart(16,"0")+"a".repeat(48),tx="b".repeat(64),time=1715000000000;
 const block={blockID:id,block_header:{raw_data:{number:height,parentHash:parent,timestamp:time}},transactions:[{txID:tx}]};
 const log={address:tronUsdt.contract,topics:["ddf252ad1be2c89b69c2b068fc378daa952ba7f163c4a11628f55a4df523b3ef","0".repeat(64),"0".repeat(24)+"3".repeat(40)],data:"1".padStart(64,"0")};
 const receipt={id:tx,blockNumber:height,blockTimeStamp:time,receipt:{result:"SUCCESS"},log:[log]};
 const read=rs=>normalizeSolidBlock(block,rs,height,parent).events;
 assert.deepEqual(read({transactionInfo:[receipt]}),read([receipt]));
 assert.deepEqual(read([{...receipt,log:[{...log,topics:[log.topics[0],log.topics[2],log.topics[2]]}]}]),[]);
 assert.equal(read([receipt])[0].units,"1");assert.deepEqual(read([{...receipt,receipt:{result:"REVERT"}}]),[]);
 assert.deepEqual(read([{...receipt,result:"FAILED"}]),[]);assert.throws(()=>read([]),/Incomplete/);
 assert.throws(()=>read([{...receipt,id:"a".repeat(64)}]),/match/);
 assert.throws(()=>normalizeSolidBlock(block,[receipt],height,"1".repeat(64)),/continuity/);
});

test("configuration changes bind the stopped machine revision, eligible disk, selected option and verified result",async()=>{
 const {changeRequest,availableChange,readChanges}=await import("../supabase/functions/_shared/device-changes.ts");
 const label={fa:"نمونه",en:"Sample"};
 const raw={change:"boot-order",revision:"r1",requiresStopped:true,options:[{id:"disk-first",firstDiskBootable:true,bootOrder:["d1"],label,effect:label}]};
 const request=changeRequest({change:"boot-order",revision:"r1",option:"disk-first"});
 const device={state:"stopped",drives:[{id:"d1",attached:true}],changes:readChanges([raw])};
 availableChange(request,device);
 assert.throws(()=>availableChange(request,{...device,state:"running"}));assert.throws(()=>availableChange(request,{...device,drives:[]}));
 assert.throws(()=>readChanges([{...raw,options:[{...raw.options[0],firstDiskBootable:false}]}]));
 assert.throws(()=>changeRequest({change:"metadata",revision:"r1",option:"system.reserved",input:"fixture"}));
 assert.throws(()=>changeRequest({change:"clone",revision:"r1",option:"a",input:"invalid name"}));
 const job={id:"j",kind:"device-operation",data:{sourceIdentity:{providerId:"p",providerServerId:"v",datacenterId:"d"},providerQuoteId:"q",heldToman:0,request}};
 const reply={status:"completed",verified:true,idempotencyKey:"j",quoteId:"q",providerId:"p",sourceServerId:"v",sourceDatacenterId:"d",appliedToman:0,reference:"ref",
 observedAfterApply:true,appliedRevision:"r2",appliedOption:"disk-first",request};
 assert.equal(infrastructureOutcome(reply,job).result,"r2");
 assert.throws(()=>infrastructureOutcome({...reply,appliedOption:"other"},job));assert.throws(()=>infrastructureOutcome({...reply,appliedRevision:"r1"},job));
});
test("closed hourly statement checks each meter and identity without billing externally charged hours",async()=>{
 const {hourlyStatement}=await import("../supabase/functions/_shared/hourly-statement.ts");
 const source={providerId:"p",providerServerId:"s",datacenterId:"d"},start="2025-01-01T10:00:00.000Z";
 const raw={...source,owner:"u",agreement:"a",start,end:"2025-01-01T11:00:00.000Z",verified:true,closed:true,reference:"r",currency:"TOMAN",subtotalToman:15,
 lines:[{meter:"cpu",unit:"core-hour",quantityMilli:1500,rateToman:10,amountToman:15}],billingOwner:"novinvds",externallyBilled:false};
 const read=v=>hourlyStatement(v,source,"u","a",start);
 assert.equal(read(raw).billable,true);
 for(const meter of ["ram","disk","ip","traffic","snapshot","backup","license"]) assert.equal(read({...raw,lines:[{...raw.lines[0],meter}]}).lines[0].meter,meter);
 assert.throws(()=>read({...raw,lines:[],subtotalToman:0}));assert.equal(read({...raw,externallyBilled:true}).billable,false);
 for(const change of [{owner:"v"},{closed:false},{providerServerId:"other"},{subtotalToman:16},{lines:[{...raw.lines[0],quantityMilli:1000}]}])assert.throws(()=>read({...raw,...change}));
});

test("reconciliation reports factual signals without authorizing accounting actions",async()=>{
 const {cryptoReviewSignals}=await import("../supabase/functions/_shared/crypto-reconciliation.ts");
 assert.deepEqual(cryptoReviewSignals("paid",true,false),{version:1,flags:[],requiresHumanReview:false});
 assert.deepEqual(cryptoReviewSignals("paid",false,true).flags,["unsupported-contract","posting-mismatch"]);
 assert.equal(cryptoReviewSignals("late_payment",null,false).requiresHumanReview,true);
 assert.equal(cryptoReviewSignals("expired",null,false).requiresHumanReview,false);
});

test("FaucetPay uses merchant checkout and independently verified records",async()=>{
 const {merchantSettings,hostedMerchantForm,verifyMerchantToken}=await import("../supabase/functions/_shared/faucetpay-merchant.ts");
 const cfg=merchantSettings("APPROVED","shop","https://billing.example/callback","https://shop.example"),id=crypto.randomUUID();
 assert.equal(merchantSettings("PENDING_APPROVAL","shop","https://billing.example/callback","https://shop.example"),null);
 assert.equal(hostedMerchantForm(cfg,id,"1234567").fields.amount1,"1.234567");
 const record={valid:true,custom:id,amount1:"1.23456700",amount2:"1.234567",currency1:"USDT",currency2:"USDT",merchant_username:"shop",transaction_id:"12345"};
 const check=v=>verifyMerchantToken("test-token",async url=>{assert.equal(url,"https://faucetpay.io/merchant/get-payment/test-token");return Response.json(v);});
 assert.equal((await check(record)).p_units,"1234567");
 for(const bad of [{valid:false},{currency1:"BTC"},{currency2:"TRX"},{custom:"x"},{amount1:"1.00000001"},{amount2:"1"},{amount2:"0.1e1"},{amount2:null},{amount1:"0",amount2:"0"}])await assert.rejects(check({...record,...bad}));
});

import {shouldNotify,eventFeedback} from "../src/lib/panel-feedback.ts";
test("interactive actions use confirmed outcomes and never treat a queued or unverified payment as success",()=>{
  for (const name of ["snapshot","device-details-v1","notifications-v1","device-progress-v1","hosting-access-v1"])
    assert.equal(shouldNotify(name,{}),false);
  assert.equal(shouldNotify("hosting-access-v1",{feature:"files"}),true);
  for(const name of ["commission-transfer-create-v1","domain-request","profile","calendar-create-v1","device-confirm-v1","ticket-create","ticket-survey","wallet-funding-receipt-v1"])
    assert.equal(shouldNotify(name,{}),true);
  for(const fa of [false,true]) {
    const level=(response,name="device-confirm-v1")=>eventFeedback(name,response,fa)[0];
    assert.equal(level({status:"completed"}),"success");
    assert.equal(level({status:"cancelled"}),"cancelled");
    assert.equal(level({status:"failed"}),"error");
    assert.equal(level({status:"awaiting_funds"}),"warning");
    assert.equal(level({status:"insufficient_funds"}),"warning");
    assert.equal(level({receipt:{status:"pending"}}),"processing");
    assert.equal(level({status:"provider-pending"}),"processing");
    assert.equal(level({status:"receipt_submitted"},"wallet-funding-receipt-v1"),"info");
    assert.equal(level({ok:true},"ssh-key-save-v1"),"security");
    assert.equal(level({ok:true},"finance-review-bank-v1"),"info");
    assert.equal(level({checkoutUrl:"local"},"invoice-pay"),"info");
    assert.equal(level({},"server-properties-save-v1"),"error");
  }
});

import {requireAppTarget} from "../supabase/functions/_shared/vps-app-catalog.ts";
import {eligibleAddonIds} from "../supabase/functions/_shared/service-addons.ts";
test("installed service checks use only attached capacity and an approved OS and product",()=>{
  const device={os:"Debian 12",compute:{cores:1,ramMiB:1024},drives:[{attached:true,bytes:15*1024**3},{attached:false,bytes:500*1024**3}]};
  requireAppTarget("vps","caddy",device);
  assert.throws(()=>requireAppTarget("vps","wordpress",device));
  assert.throws(()=>requireAppTarget("dedicated","caddy",device));
  for (const change of [{os:"Windows Server 2022"},{os:null},{compute:{}},{drives:null},{drives:device.drives.slice(1)}])
    assert.throws(()=>requireAppTarget("cloud","caddy",{...device,...change}));
  const state={status:"active",availableAddonIds:["backup-50","litespeed","malware","unknown"]};
  assert.deepEqual(eligibleAddonIds("vps",state,"2026-01-01"),["backup-50"]);
  assert.deepEqual(eligibleAddonIds("vps",state,null),[]);
  assert.deepEqual(eligibleAddonIds("vps",{...state,status:"suspended"},"2026-01-01"),[]);
});

import {resolveSupportContext as resolveDebtContext} from "../supabase/functions/_shared/support-routing.ts";
test("debt review cannot substitute a client service or another department",async()=>{
  const input={debtId:"12345678-1000-4000-8000-111111111111",issueId:"debt-review",serviceCategory:"general"};
  const resolve=(d,p)=>resolveDebtContext(d,p,async()=>assert.fail());
  assert.deepEqual(await resolve("billing",{...input,debtServiceId:"fake"}),input);
  await assert.rejects(resolve("technical",input));
  await assert.rejects(resolve("billing",{...input,debtId:""}));
  await assert.rejects(resolve("billing",{...input,issueId:"other"}));
});

import { connectionInfo } from "../supabase/functions/_shared/connection-info.ts";
import { createHmac } from "node:crypto";
test("connection-info-v1 requires fresh ingress proof bound to this exact account authorization",async()=>{
  const now=Date.now(), secret="a".repeat(36);
  async function check(ip,country,offset=0,tamper={}){
    const raw=JSON.stringify({ip,country,at:now+offset,asn:15169,isp:"Test ISP",other:"ignored"});
    const signature=createHmac("sha256",secret).update("connection-info-v1\nBearer fixture\n"+raw).digest("hex");
    return connectionInfo(new Headers({authorization:"Bearer fixture","x-forwarded-for":"10.1.1.1",
      "x-novin-connection":raw,"x-novin-signature":signature,...tamper}),secret,now);
  }
  const unknown=await connectionInfo(new Headers({"x-forwarded-for":"8.8.8.8"}),undefined,now);
  assert.equal(unknown.status,"unknown");
  assert.equal("ip" in unknown,false);
  for(const ip of ["127.0.0.1","192.168.1.1","100.64.1.1","::1","fc00::1","2001:db8::1","::ffff:8.8.8.8","8.8.8.8, 1.1.1.1","8.8.8.999"])
    assert.deepEqual(await check(ip,"IR"),unknown);
  assert.deepEqual(await check("8.8.8.8","DE",-31000),unknown);
  assert.deepEqual(await check("8.8.8.8","DE",0,{authorization:"Bearer other"}),unknown);
  assert.deepEqual(await check("8.8.8.8","DE",0,{"x-novin-signature":"0".repeat(64)}),unknown);
  const ir=await check("8.8.8.8","IR");
  assert.equal(ir.status,"iran");
  assert.equal(ir.version,4);
  assert.equal("other" in ir,false);
  const foreign=await check("2606:4700:4700::1111","DE");
  assert.equal(foreign.status,"international");
  assert.equal(foreign.version,6);
  assert.equal((await check("8.8.8.8","ZZ")).status,"unknown");
});

import {spendingForecast} from "../src/lib/spending-forecast.ts";
test("Forecast reconciles with confirmed credit usage at Tehran midnight",()=>{
  const now=Date.parse("2026-12-03T10:00:00Z");
  const row={status:"confirmed",at:"2026-12-02T20:29:00Z",amountToman:-200,category:"vps"};
  const ledger=[row,{...row,at:"2026-12-02T20:30:00Z",amountToman:-50},{...row,status:"pending"},{...row,category:"withdraw"},{...row,category:"commission-transfer"},{...row,at:"2026-11-30T20:29:59Z"}];
  assert.deepEqual(spendingForecast(ledger,900,250,now),{today:50,total:250,week:450,previous:200,projected:3100,remaining:9});
  assert.equal(spendingForecast(ledger,900,100,now),null);
  const jan=Date.parse("2027-01-03T11:00:00Z");
  const history=["2026-12-27T20:29:59Z","2026-12-27T20:30:00Z","2026-12-31T20:29:59Z","2026-12-31T20:30:00Z"].map(at=>({...row,at}));
  const report=spendingForecast(history,900,200,jan);
  assert.equal(report.previous,600);
  assert.equal(report.week,600);
  assert.equal(spendingForecast([...history,{...row,at:"2027-01-10T12:00:00Z"}],900,200,jan),null);
  assert.equal(spendingForecast(ledger,900,undefined,now),null);
  assert.equal(spendingForecast([],900,0,now).projected,null);
});

import {serverProperties} from "../supabase/functions/_shared/server-properties.ts";
test("Optional personal service labels preserve existing properties and reject invalid controls",()=>{
 const value={tags:["A"],description:"Host",alias:"Web",color:"violet",favorite:true};
 assert.deepEqual(serverProperties(value),value);
 assert.deepEqual(serverProperties({...value,project:" درگاه ",pinned:true}),{...value,project:"درگاه",pinned:true});
 for(const fields of [{pinned:1},{project:"project\nname"},{project:"a".repeat(33)},{alias:"\nadmin"},{color:"red-500"},{favorite:1}])assert.throws(()=>serverProperties({...value,...fields}));
});

import {fundingDigits,fundingWords} from "../src/lib/funding-input.ts";
test("Funding entry preserves whole Toman and rejects invalid amounts",()=>{
  assert.equal(fundingDigits("۲۵۰٬٠٠٠"),"250000");
  for(const entry of ["-5","1.2","1e4","100000000001"])assert.equal(fundingDigits(entry),null);
  assert.equal(fundingWords(250000,true),"دویست و پنجاه هزار تومان");
  assert.equal(fundingWords(100000000000,false),"one hundred billion Toman");
});
