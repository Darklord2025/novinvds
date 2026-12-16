// Shared by the ticket UI and Edge Function. Resource identity is resolved on the server.
export const supportDepartments = [
  {
    id: "technical",
    title: ["پشتیبانی فنی", "Technical support"],
    description: [
      "اتصال، منابع و تنظیمات سرویس",
      "Connectivity, resources and configuration",
    ],
  },
  {
    id: "billing",
    title: ["امور مالی", "Billing"],
    description: ["پرداخت، کیف پول و فاکتور", "Payments, wallet and invoices"],
  },
  {
    id: "sales",
    title: ["فروش و مشاوره", "Sales & advice"],
    description: [
      "انتخاب پلن، ارتقا و سفارش جدید",
      "Plans, upgrades and new orders",
    ],
  },
  {
    id: "security",
    title: ["امنیت حساب", "Account security"],
    description: [
      "ورود، احراز هویت و بازیابی دسترسی",
      "Sign-in, verification and recovery",
    ],
  },
  {
    id: "feedback",
    title: ["بازخورد و پیشنهاد", "Feedback & suggestions"],
    description: ["کیفیت خدمات و پیشنهادهای بهبود", "Service quality and improvement ideas"],
  },
] as const;
export type SupportDepartment = (typeof supportDepartments)[number]["id"];
export const supportResourceCategories = [
  { id: "vps", title: ["سرور مجازی", "Virtual servers"] },
  { id: "dedicated", title: ["سرور اختصاصی", "Dedicated servers"] },
  { id: "hosting", title: ["میزبانی وب", "Web hosting"] },
  { id: "domain", title: ["دامنه", "Domains"] },
  { id: "license", title: ["لایسنس و افزونه", "Licenses & add-ons"] },
  { id: "network", title: ["خدمات شبکه", "Network services"] },
  { id: "support", title: ["پشتیبانی مدیریت‌شده", "Managed support"] },
  { id: "general", title: ["عمومی و حساب کاربری", "General & account"] },
] as const;
export function supportCategoryForKind(kind?: string) {
  if (["vps", "cloud", "hourly", "multilocation"].includes(kind || ""))
    return "vps";
  if (["license", "ssl", "addon"].includes(kind || "")) return "license";
  return supportResourceCategories.some((v) => v.id === kind)
    ? kind!
    : "general";
}
export function routedDepartment(base: string, kind?: string, category?: string) {
  const team = kind ? supportCategoryForKind(kind) : category;
  return base === "technical" && team && team !== "general" &&
      supportResourceCategories.some((item) => item.id === team)
    ? "technical-" + team
    : base;
}
export function baseDepartment(id: string) {
  return id.startsWith("technical-") ? "technical" : id;
}
export const commissionTransferTopic = "commission-transfer-followup";
export const commissionTransferSubject = ["پیگیری انتقال پورسانت به اعتبار حساب", "Commission transfer to account credit"] as const;

export interface TicketContext {
  debtId?: string;
  debtServiceId?: string;
  resourceId?: string;
  resourceKind?: string;
  resourceName?: string;
  issueId?: string;
  serviceCategory?: string;
}
export async function resolveSupportContext(
  department: string,
  input: TicketContext | undefined,
  findOwned: (
    id: string,
  ) => Promise<{ id: string; kind: string; name: string }>,
): Promise<TicketContext> {
  const context: TicketContext = {};
  if (input?.debtId!=null || input?.issueId==="debt-review") {
    if (department!=="billing" || input.issueId!=="debt-review" || input.serviceCategory!=="general" ||
        input.resourceId || typeof input.debtId!=="string" ||
        !/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(input.debtId))
      throw Error("Invalid debt review");
    // The edge handler verifies ownership and resolves the service and invoice.
    return {debtId:input.debtId,issueId:"debt-review",serviceCategory:"general"};
  }
  if (input?.resourceId) {
    if (typeof input.resourceId !== "string" || input.resourceId.length > 253)
      throw Error("Invalid service ID");
    const resource = await findOwned(input.resourceId);
    if (!resource || resource.id !== input.resourceId)
      throw Error("Service not found on this account");
    context.resourceId = resource.id;
    context.resourceKind = resource.kind;
    context.resourceName = resource.name;
  }
  if (input?.issueId) {
    if (typeof input.issueId !== "string" || input.issueId.length > 80)
      throw Error("Invalid issue");
    context.issueId = input.issueId;
  }
  if (input?.serviceCategory) context.serviceCategory = input.serviceCategory;
  return validateSupportContext(department, context);
}
export function technicalTeam(kind?: string): readonly string[] {
  const category = supportCategoryForKind(kind);
  if (category === "vps")
    return ["پشتیبانی سرور مجازی", "Virtual server support"];
  if (category === "dedicated")
    return ["پشتیبانی سرور اختصاصی", "Dedicated server support"];
  if (category === "domain")
    return ["پشتیبانی دامنه و DNS", "Domains & DNS support"];
  if (category === "hosting")
    return ["پشتیبانی میزبانی وب", "Web hosting support"];
  if (category === "license")
    return ["پشتیبانی لایسنس و افزونه", "Licenses & add-ons support"];
  if (category === "network")
    return ["پشتیبانی خدمات شبکه", "Network services support"];
  if (category === "support")
    return ["تیم پشتیبانی مدیریت‌شده", "Managed support team"];
  return supportDepartments[0].title;
}
export const supportIssues: {
  id: string;
  department: SupportDepartment;
  kinds: string[];
  title: string[];
  tips: string[];
  article: string;
}[] = [
  {
    id: "connection",
    department: "technical",
    kinds: ["vps", "dedicated", "hourly", "cloud", "multilocation", "network"],
    title: ["به سرور متصل نمی‌شوم", "I cannot connect to my server"],
    tips: [
      "وضعیت سرویس و IP را بررسی کنید. اتصال را از شبکه دیگری امتحان کنید و زمان و متن خطا را یادداشت کنید. بدون دسترسی جایگزین، فایروال یا شبکه سرور را تغییر ندهید.",
      "Check the service status and IP. Try another network and note the time and exact error. Do not change the firewall or networking without an alternative access path.",
    ],
    article: "choose-infrastructure",
  },
  {
    id: "website",
    department: "technical",
    kinds: ["hosting"],
    title: [
      "سایت باز نمی‌شود یا خطا دارد",
      "My website is unavailable or shows an error",
    ],
    tips: [
      "دامنه و وضعیت سرویس را بررسی کنید. متن خطا، آدرس صفحه و زمان شروع مشکل را ثبت کنید. پیش از تغییر فایل یا افزونه، از نسخه پشتیبان مطمئن شوید.",
      "Check the domain and service status. Record the error, page URL and when it started. Confirm you have a backup before changing files or plugins.",
    ],
    article: "choose-infrastructure",
  },
  {
    id: "dns",
    department: "technical",
    kinds: ["domain", "hosting"],
    title: ["دامنه یا DNS درست کار نمی‌کند", "Domain or DNS is not working"],
    tips: [
      "اعتبار دامنه و نیم‌سرورها را بررسی کنید. زمان آخرین تغییر و نوع رکورد DNS را اعلام کنید؛ رکوردهای قبلی را بدون بررسی حذف نکنید.",
      "Check domain expiry and nameservers. Note the last DNS change and record type. Do not delete existing records without reviewing them.",
    ],
    article: "renewal",
  },
  {
    id: "license",
    department: "technical",
    kinds: ["license", "addon", "ssl"],
    title: [
      "فعال‌سازی یا نصب انجام نشده",
      "Activation or installation is incomplete",
    ],
    tips: [
      "نام محصول، نسخه و متن خطا را آماده کنید. کلید لایسنس یا اطلاعات ورود را در متن تیکت قرار ندهید.",
      "Prepare the product name, version and error. Do not include license secrets or sign-in details.",
    ],
    article: "choose-infrastructure",
  },
  {
    id: "payment",
    department: "billing",
    kinds: [],
    title: ["پرداخت یا موجودی ثبت نشده", "A payment or balance is missing"],
    tips: [
      "گزارش تراکنش‌ها و فاکتور را بررسی کنید. شماره پیگیری، مبلغ و زمان پرداخت کافی است؛ شماره کامل کارت، رمز یا کد یک‌بارمصرف نفرستید.",
      "Review transactions and invoices. Include the reference, amount and time, without full card numbers, passwords or one-time codes.",
    ],
    article: "wallet",
  },
  {
    id: "invoice",
    department: "billing",
    kinds: [],
    title: [
      "فاکتور رسمی یا تمدید می‌خواهم",
      "I need an official invoice or renewal",
    ],
    tips: [
      "برای تمدید از صفحه سرویس و برای فاکتور رسمی از بخش فاکتورها اقدام کنید. اگر خطایی وجود دارد، شماره سند را درج کنید.",
      "Use the service page for renewal and Invoices for an official document. Include the document number if an error occurs.",
    ],
    article: "invoice",
  },
  {
    id: "upgrade",
    department: "sales",
    kinds: [],
    title: [
      "برای انتخاب یا ارتقا راهنمایی می‌خواهم",
      "I need help choosing or upgrading",
    ],
    tips: [
      "نوع برنامه، منابع، کشور و بودجه را مشخص کنید. امکان ارائه و هزینه نهایی پس از بررسی تأیید می‌شود.",
      "Describe the application, resources, country and budget. Availability and final pricing are confirmed after review.",
    ],
    article: "choose-infrastructure",
  },
  {
    id: "access",
    department: "security",
    kinds: [],
    title: [
      "مشکل ورود یا احراز دو مرحله‌ای دارم",
      "I have a sign-in or two-step verification issue",
    ],
    tips: [
      "از بازیابی در صفحه ورود استفاده کنید. رمز، کلید رمزساز یا کد یک‌بارمصرف را نفرستید؛ بازیابی نیازمند بررسی هویت است.",
      "Use recovery on the sign-in page. Never send passwords, authenticator keys or one-time codes. Recovery requires identity verification.",
    ],
    article: "mfa",
  },
];
const virtual = ["vps"];
const web = ["hosting"];
const domains = ["domain"];
const bareMetal = ["dedicated"];
const machines = [...virtual,...bareMetal];
const topic = (id:string, department:SupportDepartment, kinds:string[], fa:string,en:string, tips:[string,string],article="choose-infrastructure") =>
  ({id,department,kinds,title:[fa,en],tips,article});
supportIssues.push(
  topic("network-ip","technical",machines,"شبکه، مسیریابی یا IP","Network, routing or IP",
    ["زمان مشکل، IP مرتبط و نتیجهٔ یک آزمون اتصال را بنویسید.","Include the time, affected IP and a connectivity test result."]),
  topic("operating-system","technical",machines,"خطای سیستم‌عامل یا نرم‌افزار","Operating system or software error",
    ["نسخهٔ سیستم‌عامل، نشانه‌ها و آخرین تغییر را بنویسید.","Include the OS version, symptoms and last change."]),
  topic("reinstall","technical",machines,"بررسی نصب مجدد یا ISO","Reinstall or ISO review",
    ["سیستم‌عامل موردنظر و وضعیت نسخهٔ پشتیبان را ذکر کنید. این تیکت دستور پاک‌سازی نیست.","Include the target OS and backup status. The ticket does not authorize deletion."]),
  topic("server-resources","technical",machines,"مصرف منابع یا درخواست ارتقا","Resource usage or upgrade",
    ["منبع موردنظر، مصرف فعلی و ظرفیت لازم را مشخص کنید.","Name the resource, current usage and required capacity."]),
  topic("console","technical",virtual,"مشکل کنسول سرور","Server console issue",
    ["زمان و متن خطای کنسول را بنویسید؛ رمز سرور را درج نکنید.","Include the time and console error without the server password."]),
  topic("server-backup","technical",machines,"بررسی نسخهٔ پشتیبان سرور","Server backup review",
    ["تاریخ نسخه و موارد لازم برای بررسی را مشخص کنید.","State the backup date and what you need reviewed."]),
  topic("firewall","technical",machines,"فایروال یا بسته بودن پورت","Firewall or blocked port",
    ["پورت و پروتکل، جهت اتصال و نتیجهٔ آزمون را بنویسید.","Include port, protocol, direction and the test result."]),
  topic("traffic","technical",machines,"ترافیک یا پهنای باند","Traffic or bandwidth",
    ["بازهٔ زمانی و اختلاف یا افت مشاهده‌شده را شرح دهید.","Describe the time window and any discrepancy or drop."]),
  topic("mikrotik","technical",virtual,"مشکل RouterOS یا MikroTik","RouterOS or MikroTik issue",
    ["نسخه، بخش دچار مشکل و خروجی بدون اطلاعات محرمانه را بنویسید.","Include version, affected feature and sanitized output."]),
  topic("mail","technical",web,"ارسال یا دریافت ایمیل","Email delivery",
    ["دامنه، زمان و متن خطای برگشتی را بدون محتوای خصوصی ایمیل بنویسید.","Include domain, time and bounce error without private email content."]),
  topic("hosting-ssl","technical",web,"گواهی SSL یا HTTPS","SSL certificate or HTTPS",
    ["دامنه و خطای مرورگر یا صدور گواهی را درج کنید.","Include the domain and browser or certificate issuance error."]),
  topic("database","technical",web,"دیتابیس یا اتصال پایگاه‌داده","Database connectivity",
    ["نوع دیتابیس و متن خطای بدون نام کاربری و رمز را بنویسید.","State the database type and sanitized error; omit credentials."]),
  topic("hosting-backup","technical",web,"نسخهٔ پشتیبان هاست","Hosting backup",
    ["بازهٔ زمانی و فایل یا بخش نیازمند بررسی را مشخص کنید.","State the time window and data that need review."]),
  topic("hosting-panel","technical",web,"مشکل کنترل‌پنل هاست","Hosting control panel issue",
    ["بخش دچار مشکل، زمان و متن خطا را درج کنید.","Include the affected area, time and error."]),
  topic("wordpress","technical",web,"خطا یا تنظیمات وردپرس","WordPress error or configuration",
    ["نسخهٔ وردپرس، نشانی صفحه و تغییر اخیر را مشخص کنید.","Include WordPress version, page and recent changes."]),
  topic("hosting-migration","technical",web,"انتقال یا جابه‌جایی سایت","Website migration",
    ["مبدأ، مقصد، اندازهٔ داده و زمان پیشنهادی را مشخص کنید؛ اطلاعات ورود را نفرستید.","State source, destination, data size and preferred timing. Omit credentials."]),
  topic("hosting-performance","technical",web,"کندی یا محدودیت منابع هاست","Hosting performance or resource limit",
    ["زمان کندی، صفحهٔ نمونه و تغییر مصرف را بنویسید.","Include the time, an example page and any usage change."]),
  topic("hosting-upgrade","technical",web,"ارتقای پلن هاست","Hosting plan upgrade",
    ["پلن فعلی، ظرفیت موردنیاز و علت ارتقا را ذکر کنید.","Include current plan, desired capacity and the reason for upgrading."]),
  topic("hosting-domain","technical",web,"افزودن یا اتصال دامنه به هاست","Connect a domain to hosting",
    ["دامنه، نوع اتصال و خطای قابل مشاهده را ذکر کنید.","Include the domain, connection type and visible error."]),
  topic("domain-register","technical",domains,"ثبت دامنه","Domain registration",
    ["نام کامل دامنه و مرحله‌ای که ثبت متوقف شده را ذکر کنید.","Include the full domain and the step where registration stopped."],"renewal"),
  topic("domain-transfer","technical",domains,"انتقال دامنه","Domain transfer",
    ["نام دامنه، جهت انتقال و وضعیت فعلی را بنویسید. کد انتقال را داخل پیام نگذارید.","Include domain, transfer direction and current status. Do not include the transfer code."],"renewal"),
  topic("domain-renewal","technical",domains,"تمدید یا بازیابی دامنه","Domain renewal or restoration",
    ["نام دامنه، وضعیت انقضا و شمارهٔ فاکتور در صورت وجود را بنویسید.","Include domain, expiry status and invoice number if available."],"renewal"),
  topic("domain-whois","technical",domains,"وضعیت WHOIS یا اطلاعات تماس","WHOIS or contact status",
    ["نام دامنه و مورد نیاز به بررسی را بنویسید؛ اطلاعات شخصی غیرضروری ارسال نکنید.","Include the domain and issue. Avoid unnecessary personal information."],"renewal"),
  topic("domain-lock","technical",domains,"قفل دامنه","Domain lock",
    ["نام دامنه و عملیاتی را که به دلیل قفل متوقف شده مشخص کنید.","Include the domain and the operation blocked by its lock."],"renewal"),
  topic("domain-ownership","technical",domains,"تأیید مالکیت دامنه","Domain ownership verification",
    ["نام دامنه و مرحلهٔ تأیید را بنویسید؛ کد یا مدارک را در پیام عمومی قرار ندهید.","Include domain and verification step; do not paste codes or documents."],"renewal"),
  topic("hardware","technical",bareMetal,"خطای سخت‌افزار","Hardware failure",
    ["شناسهٔ سرور، قطعهٔ درگیر و زمان خطا را ذکر کنید.","Include the server ID, affected component and time."]),
  topic("dedicated-ip","technical",bareMetal,"درخواست IP یا Subnet","Request an IP or subnet",
    ["تعداد IP، کاربرد و بازهٔ موردنیاز را بنویسید.","Include the address count, intended use and required term."]),
  topic("raid-storage","technical",bareMetal,"RAID، دیسک یا Storage","RAID, disk or storage",
    ["شناسهٔ سرور، وضعیت آرایه و رخداد مشاهده‌شده را ذکر کنید.","Include the server ID, array status and observed event."]),
  topic("management-access","technical",bareMetal,"دسترسی مدیریتی یا iLO","Management access or iLO",
    ["شناسهٔ سرویس و متن خطا را بنویسید؛ نام کاربری و رمز را نفرستید.","Include the service ID and error. Do not send credentials."]),
  topic("invoice-review","billing",[],"بررسی صورتحساب","Invoice review",
    ["شمارهٔ فاکتور و مورد موردنیاز برای بررسی را مشخص کنید.","Include the invoice number and what needs review."],"invoice"),
  topic("billing-mismatch","billing",[],"مغایرت مالی یا مبلغ نادرست","Billing discrepancy",
    ["شمارهٔ سند، مبلغ موردانتظار و اختلاف مشاهده‌شده را بنویسید.","Include the invoice, expected amount and discrepancy."],"invoice"),
  topic("billing-renewal","billing",[],"بررسی پرداخت تمدید","Renewal payment review",
    ["شناسهٔ سرویس، شمارهٔ پیش‌فاکتور و وضعیت پرداخت را مشخص کنید.","Include the service ID, proforma and payment status."],"renewal"),
  topic("billing-wallet","billing",[],"بررسی کیف پول","Wallet review",
    ["نوع تراکنش، مبلغ و زمان را بنویسید. رمز و اطلاعات کامل حساب بانکی را نفرستید.","Include transaction type, amount and time, without banking credentials."],"wallet"),
  topic("commission-withdrawal-followup","billing",[],"پیگیری برداشت پورسانت","Commission withdrawal follow-up",
    ["شمارهٔ درخواست برداشت و شرح مشکل را بنویسید.","Include the withdrawal request number and a description."],"wallet"),
  topic(commissionTransferTopic,"billing",[],...commissionTransferSubject,
    ["انتقال مربوط به درخواست را با شمارهٔ پیگیری انتخاب کنید.","Select the transfer using its tracking number."],"wallet"),
  topic("billing-refund","billing",[],"درخواست بررسی بازگشت وجه","Refund review",
    ["شمارهٔ فاکتور، دلیل درخواست و مرجع پرداخت در صورت وجود را بنویسید.","Include the invoice, reason and payment reference if available."],"invoice"),
  topic("availability","sales",[],"موجودی، موقعیت یا هزینهٔ سفارش","Availability, location or order quote",
    ["نوع سرویس، منطقه و منابع موردنیاز را مشخص کنید.","Include service type, region and required capacity."]),
  topic("identity","security",[],"تغییر هویت یا بازیابی حساب","Identity change or account recovery",
    ["مرحلهٔ متوقف‌شده را توضیح دهید و مدارک را فقط از مسیر امن درخواست‌شده ارسال کنید.","Describe the step that failed and use the requested secure channel for documents."],"mfa"),
  topic("service-feedback","feedback",[],"بازخورد دربارهٔ خدمات","Service feedback",
    ["شرح تجربه، زمان و پیشنهاد مشخص خود را بنویسید.","Describe the experience, date and specific improvement."]),
);

export function issuesFor(department: string, kind?: string, category?: string) {
  const team = kind ? supportCategoryForKind(kind) : category;
  return supportIssues.filter(
    (v) =>
      v.department === baseDepartment(department) &&
      (!v.kinds.length || v.kinds.includes(kind || "") || v.kinds.includes(team || "")),
  );
}
export function validateSupportContext(
  department: string,
  context: TicketContext,
) {
  if (!supportDepartments.some((v) => v.id === baseDepartment(department)))
    throw Error("Invalid support department");
  if (context.serviceCategory &&
    (!supportResourceCategories.some((v) => v.id === context.serviceCategory) ||
      (context.resourceKind && supportCategoryForKind(context.resourceKind) !== context.serviceCategory)))
    throw Error("Invalid support category");
  if (
    department.startsWith("technical-") &&
    department !== routedDepartment("technical", context.resourceKind, context.serviceCategory)
  )
    throw Error("Support team does not match the owned service");
  if (
    context.issueId &&
    context.issueId !== "other" &&
    !issuesFor(department, context.resourceKind, context.serviceCategory).some(
      (v) => v.id === context.issueId,
    )
  )
    throw Error("Issue does not match the service and department");
  return context;
}
