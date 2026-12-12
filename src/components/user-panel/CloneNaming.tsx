import type {CloneNaming} from "../../../supabase/functions/_shared/device-changes";
import {usePanelCopy} from "./PanelPrimitives";
const labels={none:["بدون پسوند","No suffix"],increment:["شماره ترتیبی","Increment"],date:["تاریخ","Date"],timestamp:["برچسب زمانی","Timestamp"]};
export default function Naming({options,selected,onChange,manual=false}:{options:CloneNaming[];selected:string;onChange:(v:string)=>void;manual?:boolean}){
 const {fa,s}=usePanelCopy();
 return options.length?<label className="grid gap-1 text-sm">{s("نام‌گذاری کپی","Clone naming")}
  <select value={selected} className="rounded border bg-background p-2" onChange={e=>onChange(e.target.value)}>
  <option value="">{manual?s("نام دلخواه","Custom name"):s("پیش‌فرض ارائه‌دهنده","Provider default")}</option>
  {options.map(o=><option key={o} value={o}>{labels[o][fa?0:1]}</option>)}</select></label>:null;
}
