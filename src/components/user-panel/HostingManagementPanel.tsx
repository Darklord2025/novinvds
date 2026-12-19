import { useSearchParams } from "react-router-dom";
import HostingAccess from "./HostingAccess";
import HostingUpgrade from "./HostingUpgrade";
import BackButton from "./BackButton";
import {categoryLabel} from '@/lib/panel-model';
import {usePanelData,useServiceCatalog} from '@/contexts/PanelDataContext';
import {RefreshCw,Calendar,Server,ShieldCheck} from 'lucide-react';
import {ColorStat} from './PanelPrimitives';
import {cycleLabel} from '@/lib/service-labels';
import { useLanguage } from '@/contexts/LanguageContext';

import { localize } from '@/lib/billing';
import { Button } from '@/components/ui/button';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';

import ServiceDeliveryInfo from './ServiceDeliveryInfo';
import ServiceResourceSummary from './ServiceResourceSummary';
export default function HostingManagementPanel({ serviceId,onBack,onRenew,onInvoice }: { onInvoice?:(id:string)=>void; serviceId:string;onBack?:()=>void;onRenew?:()=>void }) {
const [params,setParams]=useSearchParams();
 const {data}=usePanelData();
 const {getServiceById,preview}=useServiceCatalog();
 const { language } = useLanguage();const fa=language==='fa';const service=getServiceById(serviceId);
 const back=onBack && <BackButton variant="outline" onClick={onBack}>{fa ? 'بازگشت به سرویس‌ها' : 'Back to services'}</BackButton>;
 if (!service || service.kind!=='hosting') return <div className="space-y-4">{back}<p role="status">{fa ? 'هاست در دسترس نیست.' : 'Hosting unavailable.'}</p></div>;
 const tabs=[['overview','نمای کلی','Overview'],['domains','دامنه و DNS','Domains / DNS'],['files','فایل و FTP','Files / FTP'],['database','پایگاه داده','Databases'],['email','ایمیل','Mail'],['security','امنیت','Security'],['tools','ابزارها','Tools'],['resources','منابع','Resources'],['billing','صورتحساب','Billing']];
 const section=tabs.find(([id])=>id===params.get("section"))?.[0]??"overview";
 const bills=data.invoices.filter(i=>i.renewal?.serviceId===service.id);
 return <div className="space-y-5 min-w-0" dir={fa ? 'rtl' : 'ltr'}><header className="flex flex-wrap gap-3 items-center">{back}<div className="min-w-0"><h1 className="text-xl font-bold break-words text-start" dir="auto">{localize(service.name,fa)}</h1><p className="text-sm text-muted-foreground">{localize(service.id,fa)} · {service.panel ?? (fa ? 'پنل نامشخص' : 'Unknown panel')}</p></div><Button className="ms-auto bg-gradient-to-r from-blue-600 to-indigo-600" onClick={onRenew}><RefreshCw size={16}/>{fa?"تمدید سرویس":"Renew service"}</Button></header><div className="grid sm:grid-cols-3 gap-3"><ColorStat title={fa?"وضعیت سرویس":"Service status"} value={preview?(fa?'نمونه':'Sample'):({active:fa?'فعال':'Active',expiring:fa?'در حال انقضا':'Expiring',expired:fa?'منقضی':'Expired',suspended:fa?'تعلیق‌شده':'Suspended',pending:fa?'در انتظار':'Pending'})[service.status]} icon={ShieldCheck} color="green"/><ColorStat title={fa?"دوره پرداخت":"Billing cycle"} value={cycleLabel(service.billingCycle,fa)} icon={Calendar} color="blue"/><ColorStat title={fa?"نوع سرویس":"Service type"} value={categoryLabel(service.kind,fa)} icon={Server} color="purple"/></div>
 <HostingUpgrade service={service}/>
 <Tabs dir={fa?"rtl":"ltr"} value={section} onValueChange={value=>setParams(current=>{const next=new URLSearchParams(current);next.set("section",value);return next;},{replace:true})}><TabsList className="w-full flex flex-wrap justify-start h-auto gap-1">{tabs.map(([v,f,e]) => <TabsTrigger key={v} value={v} className="text-xs">{fa ? f : e}</TabsTrigger>)}</TabsList>{tabs.map(([v,f,e]) => <TabsContent key={v} value={v}>
 {v==='overview'&&<ServiceDeliveryInfo serviceId={service.id} />}
 {v==='resources'?<ServiceResourceSummary service={service} />:v==='billing'?
 <section className="nv-panel-card space-y-3">
 <h2 className="font-bold">{fa?"صورتحساب‌های تمدید":"Renewal invoices"}</h2>
 {!bills.length&&<p>{fa?"صورتحساب تمدیدی برای این سرویس ثبت نشده است.":"No renewal invoices recorded for this service."}</p>}
 {bills.map(b=><button type="button" className="block break-all text-start underline" key={b.id} onClick={()=>onInvoice?.(b.id)}>{localize(b.id,fa)} · {localize(b.issueDate,fa)}</button>)}
 </section>:<HostingAccess key={service.id+v} id={service.id} section={v}/>}
 </TabsContent>)}</Tabs></div>;
}
