import {hostingPlans} from "@/data/hostingCatalog";
import { userServices, userDomains } from "@/data/userServices";
import { emptySnapshot, withVat, type PanelSnapshot } from "./panel-model";
import { draftInvoiceBuyer } from "./invoice-buyer";
export function previewSnapshot(): PanelSnapshot {
  const s = emptySnapshot();
  const today=new Date(),start=new Date(Date.UTC(today.getUTCFullYear(),today.getUTCMonth(),1)),end=new Date(Date.UTC(today.getUTCFullYear(),today.getUTCMonth()+1,1));
  s.services = userServices.map(service=>{if(service.kind!=='hosting')return service;const p=hostingPlans[service.id==='HOST-7890'?0:1],country=service.id==='HOST-7890'?'ir':'de';return {...service,hostingPlanId:p.id,country,datacenterId:country==='ir'?'ir-asiatech':'de-fsn',amount:p[country==='ir'?'ir':'eu']*10,billingCycle:'Monthly',plan:p.fa,billingPeriodStart:start.toISOString(),billingPeriodEnd:end.toISOString(),expiry:end.toISOString().slice(0,10)};});
  s.domains = userDomains;
  s.profile = {
    ...s.profile,
    name: "علی رضایی",
    email: "preview@example.com",
    phone: "+12025550101",
    username: "ali.rezaei",
    nationalId: "0000000000",
    postalCode: "0000000000",
    address: "",
  };
  s.loyalty = {balance:0,level:{id:"base",rank:0,threshold:0,title:{fa:"پایه",en:"Base"}}};
  s.updates = [{
    id:"sample-update-feature",kind:"feature",important:false,read:false,publishedAt:today.toISOString(),
    title:{fa:"نمونهٔ تازه‌های پنل",en:"Sample panel update"},
    body:{fa:"این خبر برای بررسی پیش‌نمایش استوری در پنل نمایش داده می‌شود.",en:"This sample is shown in the panel preview to demonstrate stories."},
  },{
    id:"sample-update-guide",kind:"guide",important:false,read:false,publishedAt:today.toISOString(),
    title:{fa:"نمونهٔ راهنمای خدمات",en:"Sample service guide"},
    body:{fa:"با دکمه‌های قبلی و بعدی می‌توانید خبرها را مرور کنید.",en:"Use Previous and Next to browse updates."},
    href:"/blog",
  }];
  s.notifications = [
    {
      id: "sample-notice",
      title: {
        fa: "به پیش‌نمایش پنل خوش آمدید",
        en: "Welcome to the panel preview",
      },
      body: {
        fa: "این اعلان فقط برای بررسی طراحی، جهت متن و زبان است.",
        en: "This notification is a design, direction and language fixture.",
      },
      at: "2026-10-18T10:00:00Z",
      read: false,
      important: true,
    },
  ];
  s.affiliate = {
    code: "DEMO1001",
    referrals: 0,
    clicks: 0,
    commissions: [],
    terms:
      "نمونه طراحی — شرایط واقعی همکاری ارائه نشده / Design preview — real program terms unavailable",
  };
  s.tickets = [
    {
      id: "1001",
      number: 1001,
      subject: "بررسی سرویس مجازی",
      department: "technical",
      status: "answered",
      createdAt: "2026-10-16T10:00:00Z",
      messages: [
        {
          sender: "customer",
          body: "لطفاً وضعیت سرویس نمونه بررسی شود.",
          at: "2026-10-16T10:00:00Z",
        },
        {
          sender: "support",
          body: "این پیام فقط نمونه‌ای از طراحی گفتگو است.",
          at: "2026-10-16T10:20:00Z",
        },
      ],
    },
    {
      id: "1002",
      number: 1002,
      subject: "سؤال درباره صورتحساب",
      department: "billing",
      status: "open",
      createdAt: "2026-10-17T12:00:00Z",
      messages: [],
    },
  ];
  // Keep synthetic debit activity inside the interactive review periods.
  const reviewDay=(ago:number)=>new Date(Date.now()-ago*86400000).toISOString();
  s.ledger = [
    {
      id: "DEMO-TX-1001",
      at: reviewDay(12),
      category: "deposit",
      description: "واریز نمونه",
      amountToman: 2500000,
      status: "confirmed",
      originalCurrency: "TOMAN",
      originalAmount: 2500000,
      rateToman: 1,
    },
    {
      id: "DEMO-TX-1002",
      at: reviewDay(6),
      category: "vps",
      description: "تمدید سرور مجازی",
      amountToman: -450000,
      status: "confirmed",
    },
    {
      id: "DEMO-TX-1003",
      at: reviewDay(2),
      category: "hosting",
      description: "میزبانی وب",
      amountToman: -180000,
      status: "confirmed",
    },
    {
      id: "DEMO-TX-1004",
      at: reviewDay(0),
      category: "domain",
      description: "دامنه",
      amountToman: -320000,
      status: "confirmed",
    },
  ];
  s.invoices = ["Paid", "Unpaid", "Overdue", "Cancelled"].map((status, i) => ({
    id: "INV-" + (1001 + i),
    issueDate: "2026-10-10",
    dueDate: "2026-10-20",
    status: status as any,
    currency: "TOMAN",
    demo: true,
    buyer: draftInvoiceBuyer(s.profile),
    items: [
      { name: "سرویس نمونه " + (i + 1), quantity: 1, price: 250000 * (i + 1) },
    ],
    tax: withVat(250000 * (i + 1) - (i === 0 ? 35000 : 0)).tax,
    ...(i === 0 ? {
      discount: 35000,
      discountDetails: [
        { title: { fa: "تخفیف ثابت نمونه", en: "Sample fixed discount" }, amount: 10000 },
        { title: { fa: "تخفیف درصدی نمونه", en: "Sample percentage discount" }, amount: 25000, percent: 10 },
      ],
      payments: [
        { method: "wallet", amountToman: 100000, paidAt: "2026-10-11T09:00:00Z" },
        { method: "online", amountToman: 136500, paidAt: "2026-10-11T09:05:00Z", reference: "DEMO-CAPTURE-001" },
      ],
    } : {}),
  }));
  return s;
}
