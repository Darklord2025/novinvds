import { controlPanels } from "./operating-systems.ts";

export const addonCategories = {
  panel: ["کنترل پنل و لایسنس", "Panels & licenses"],
  backup: ["پشتیبان‌گیری", "Backup"],
  security: ["امنیت و نگهداری", "Security & maintenance"],
  network: ["شبکه و IP", "Network & IP"],
  management: ["مدیریت و پشتیبانی", "Management & support"],
};
export const serviceAddons = [
  ...controlPanels.map((p) => ({
    id: p.id,
    name: p.name,
    price: p.price,
    period: p.period === "once" ? "یکبار" : "ماهانه",
    category: "panel",
    kinds: ["vps", "dedicated", "cloud", "hourly", "multilocation"],
  })),
  {
    id: "litespeed",
    name: "LiteSpeed",
    price: 300000,
    period: "ماهانه",
    category: "panel",
    kinds: ["hosting", "vps", "dedicated"],
  },
  {
    id: "backup-50",
    name: "Backup 50 GB",
    price: 60000,
    period: "ماهانه",
    category: "backup",
    kinds: ["hosting", "vps", "dedicated", "cloud", "hourly", "multilocation"],
  },
  {
    id: "backup-100",
    name: "Backup 100 GB",
    price: 100000,
    period: "ماهانه",
    category: "backup",
    kinds: ["hosting", "vps", "dedicated", "cloud", "multilocation"],
  },
  {
    id: "extra-ip",
    name: "IPv4",
    price: 50000,
    period: "ماهانه",
    category: "network",
    kinds: ["vps", "dedicated", "cloud", "multilocation"],
  },
  {
    id: "managed",
    name: "Managed support",
    price: 500000,
    period: "ماهانه",
    category: "management",
    kinds: ["hosting", "vps", "dedicated", "cloud", "hourly", "multilocation"],
  },
  {
    id: "monitoring",
    name: "Monitoring",
    price: 150000,
    period: "ماهانه",
    category: "management",
    kinds: ["vps", "dedicated", "cloud", "hourly", "multilocation"],
  },
  {
    id: "malware",
    name: "Malware scan",
    price: 75000,
    period: "ماهانه",
    category: "security",
    kinds: ["hosting"],
  },
];
export function addonsFor(kind: string) {
  return serviceAddons.filter((a) => a.kinds.includes(kind));
}

export function toggleAddon(selected: string[], id: string) {
  const panelIds = controlPanels.map((p) => p.id);
  if (selected.includes(id)) return selected.filter((v) => v !== id);
  return [
    ...selected.filter((v) => !panelIds.includes(id) || !panelIds.includes(v)),
    id,
  ];
}

export function licenceListing(id:string) {
  const panel=controlPanels.find(p=>p.id===id && p.license==="commercial");
  if(!panel && id!=="litespeed")return null;
  const description=id==="litespeed"
    ? ["مجوز وب‌سرور LiteSpeed برای میزبانی وب","Web server licence for LiteSpeed hosting"]
    : ["مجوز کنترل‌پنل برای مدیریت وب‌سایت و حساب‌های میزبانی","Control panel licence for website and hosting account management"];
  return {status:"coming-soon" as const,description:{fa:description[0],en:description[1]}};
}

export function licenceOnly(id: string) {
  return licenceListing(id)?.status==="coming-soon";
}
export function eligibleAddonIds(kind:string, data:{status?:string;availableAddonIds?:unknown}, verifiedAt:unknown) {
  if (typeof verifiedAt!=="string" || !Number.isFinite(Date.parse(verifiedAt)) || data?.status!=="active") return [];
  const allowed=data.availableAddonIds;
  if (!Array.isArray(allowed)) return [];
  return addonsFor(kind).filter(option=>!licenceOnly(option.id) && allowed.includes(option.id)).map(option=>option.id);
}
export function checkAddon(kind:string,id:string) {
  const product=addonsFor(kind).find(p=>p.id===id);
  if (!product || licenceOnly(id)) throw Error("Unavailable add-on or licence");
  return product;
}
