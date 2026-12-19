import {toast} from "sonner";
import {CheckCircle2,XCircle,AlertTriangle,Info,Loader2,ShieldCheck,X} from "lucide-react";
const icons={success:CheckCircle2,error:XCircle,warning:AlertTriangle,info:Info,processing:Loader2,security:ShieldCheck,cancelled:X};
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
