import { baseDepartment } from "../../supabase/functions/_shared/support-routing";

type Pair = readonly [string,string];
const departments: Record<string,Pair> = {
  technical:["شناسهٔ سرویس، زمان رخداد، متن خطا و کارهایی را که امتحان کرده‌اید بنویسید.",
    "Include the service ID, time, error message and what you have tried."],
  billing:["شمارهٔ فاکتور، نوع درخواست، مبلغ یا مغایرت و در صورت نیاز شناسهٔ پیگیری پرداخت را بنویسید.",
    "Include the invoice number, request type, amount or discrepancy and a payment reference if needed."],
  domain:["نام دامنه، عملیات موردنظر، مرحلهٔ درخواست و وضعیت یا خطای قابل مشاهده را بنویسید.",
    "Include the domain, requested operation, current stage and any visible status or error."],
  sales:["نوع سرویس، کاربرد، موقعیت و منابع موردنیاز را مشخص کنید.",
    "Describe the service, workload, region and resources you need."],
  security:["مرحلهٔ ورود یا بازیابی و خطای قابل مشاهده را توضیح دهید.",
    "Describe the sign-in or recovery step and visible error."],
  feedback:["تجربهٔ خود، تاریخ رخداد و یک پیشنهاد مشخص را بنویسید.",
    "Describe your experience, when it occurred and one specific improvement."],
};
const fields = {
  issue:["شرح درخواست","Request details"],time:["زمان وقوع","Time of occurrence"],
  service:["شناسهٔ سرویس یا IP مرتبط","Service ID or relevant IP"], error:["پیام خطا یا وضعیت فعلی","Error or current status"],
  attempts:["اقداماتی که انجام داده‌ام","What I have tried"], expected:["نتیجهٔ مورد انتظار","Expected result"],
  invoice:["شمارهٔ فاکتور","Invoice number"], payment:["شناسهٔ پیگیری پرداخت (در صورت وجود)","Payment reference (if available)"],
  amount:["مبلغ یا مغایرت","Amount or discrepancy"],domain:["نام دامنه","Domain name"],
  os:["سیستم‌عامل و نسخه","Operating system and version"], resource:["قطعه یا منابع درگیر","Affected hardware or resources"],
  target:["منابع یا پیکربندی موردنیاز","Required resources or configuration"], port:["پورت و پروتکل","Port and protocol"],
  source:["مبدأ و مقصد","Source and destination"], backup:["تاریخ یا وضعیت نسخهٔ پشتیبان","Backup date or status"],
  url:["نشانی صفحه یا بخش درگیر","Page URL or affected area"], record:["نوع رکورد یا تغییر موردنظر","Record type or requested change"],
  location:["موقعیت و بازهٔ زمانی مدنظر","Preferred location and timeframe"],
} satisfies Record<string,Pair>;
type Field = keyof typeof fields;
const generic:Record<string,Field[]> = {
  technical:["issue","time","service","error","attempts","expected"],
  domain:["domain","issue","error","time","attempts"],
  billing:["invoice","issue","amount","payment","expected"],
  sales:["issue","target","location","expected"],
  security:["issue","time","error","attempts"],
  feedback:["issue","time","expected"],
};
const byIssue:Record<string,Field[]> = {
  "network-ip":["issue","time","service","error","attempts"],
  connection:["issue","time","service","error","attempts"],
  firewall:["issue","time","service","port","attempts"],
  "operating-system":["issue","os","time","error","attempts"],
  reinstall:["service","os","backup","target","issue"],
  "server-backup":["service","backup","issue","error"],
  "hosting-backup":["service","backup","issue","error"],
  hardware:["service","resource","time","error","attempts"],
  "raid-storage":["service","resource","time","error","backup"],
  "dedicated-ip":["service","target","issue"],
  "server-resources":["service","resource","target","issue"],
  "hosting-upgrade":["service","resource","target","issue"],
  "hosting-migration":["domain","source","backup","location","issue"],
  "domain-transfer":["domain","source","error","time"],
  "domain-renewal":["domain","invoice","error","time"],
  dns:["domain","record","time","error"],
  "hosting-domain":["domain","service","record","error"],
  mail:["domain","time","error","attempts"],
  website:["url","time","error","attempts"],
  wordpress:["url","time","error","attempts"],
  "hosting-performance":["url","time","resource","attempts"],
  "hosting-ssl":["domain","error","time","attempts"],
  payment:["invoice","amount","payment","time","issue"],
  "billing-wallet":["amount","payment","time","issue"],
  "billing-renewal":["service","invoice","payment","issue"],
};
const group = (department:string, category?:string) =>
  baseDepartment(department)==="technical" && (department==="technical-domain" || category==="domain")
    ? "domain" : baseDepartment(department);
export const ticketGuidance = (department:string,category?:string) =>
  departments[group(department,category)] || departments.technical;
export function ticketTemplate(department:string,category:string | undefined,issue:string,fa:boolean) {
  const keys = byIssue[issue] || generic[group(department,category)] || generic.technical;
  return keys.map(key=>fields[key][fa?0:1]+": ").join("\n");
}
