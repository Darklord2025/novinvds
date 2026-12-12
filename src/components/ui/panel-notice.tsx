import {toast} from "sonner";
import {CheckCircle2,XCircle,AlertTriangle,Info,Loader2,ShieldCheck,X} from "lucide-react";
const icons={success:CheckCircle2,error:XCircle,warning:AlertTriangle,info:Info,processing:Loader2,security:ShieldCheck};
export type Severity=keyof typeof icons;
export function notice(id:string,severity:Severity,fa:boolean,text:string,important=false){
 const Icon=icons[severity]||Info;
 const duration=important?Infinity:severity==="processing"?12000:6000;
 toast.custom(()=> <div dir={fa?"rtl":"ltr"} className="nv-notice" role={severity==="error"?"alert":"status"}
   style={{"--notice-color":"var(--nv-"+severity+")","--notice-time":duration+"ms"} as React.CSSProperties}>
   <Icon size={20} className={severity==="processing"?"animate-spin":""}/>
   <span className="min-w-0 break-words">{text}</span>
   <button type="button" className="p-1" aria-label={fa?"بستن":"Close"} onClick={()=>toast.dismiss(id)}><X size={16}/></button>
   {!important&&<i key={severity+text} aria-hidden/>}
 </div>,{id,duration});
}
export function eventFeedback(name:string,status:string,fa:boolean):[Severity,string]{
 const s=(a:string,b:string)=>fa?a:b;
 if(["failed","rejected","cancelled"].includes(status))return ["error",s("درخواست انجام نشد","Request was not completed")];
 if(["processing","provider-pending"].includes(status))return ["processing",s("در حال اجرای عملیات","Operation in progress")];
 if(["review-required","awaiting-funds"].includes(status))return ["warning",s("درخواست نیاز به پیگیری دارد","Request needs attention")];
 if(/security|ssh-key|password/.test(name))return ["security",s("درخواست امنیتی دریافت شد","Security request received")];
 if(status==="completed"||status==="settled")return ["success",s("انجام عملیات تأیید شد","Completion confirmed")];
 if(name==="cart-invoice")return ["info",s("پیش‌فاکتور ثبت شد","Proforma created")];
 return ["info",s("درخواست ثبت شد","Request received")];
}
