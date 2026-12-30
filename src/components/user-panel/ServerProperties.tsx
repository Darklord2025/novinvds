import {displayText,textEdit} from "@/lib/panel-display-text";
import { useEffect, useId, useRef, useState } from "react";
import { usePanelData } from "@/contexts/PanelDataContext";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { usePanelCopy } from "./PanelPrimitives";
import { serviceColors, blankServerProperties, maxServerTags, serverProperties, tagSuggestions, validServerTag } from "../../../supabase/functions/_shared/server-properties";

export default function ServerProperties({serviceId}:{serviceId:string}) {
  const {action}=usePanelData();
  const {s,n,fa}=usePanelCopy();
  const descriptionId=useId();
  const actionRef=useRef(action);
  actionRef.current=action;
  const [fields,setFields]=useState<typeof blankServerProperties>();
  const [saved,setSaved]=useState<typeof blankServerProperties>();
  const [tag,setTag]=useState("");
  const [accountTags,setAccountTags]=useState<string[]>([]);
  const [message,setMessage]=useState("");
  const [error,setError]=useState("");
  const [attempt,setAttempt]=useState(0);
  const [busy,setBusy]=useState(false);

  useEffect(()=>{
    let active=true;
    void actionRef.current("server-properties-v1",{serviceId}).then(result=>{
      if (!active) return;
      const fetched=serverProperties(result.properties);
      setFields(fetched);
      setAccountTags(result.accountTags??[]);
      setSaved(fetched);
      setError("");
    }).catch(()=>{
      if (active) setError("load");
    });
    return ()=>{active=false;};
  },[serviceId,attempt]);

  const tags=fields?.tags ?? [];
  const canAdd=validServerTag(tag) && !tags.includes(tag.trim()) && tags.length<maxServerTags;
  const suggestions=tagSuggestions(accountTags,tags,tag);
  function addTag(value=tag) {
    if (!fields || !validServerTag(value) || tags.includes(value.trim()) || tags.length>=maxServerTags) return;
    setFields({...fields,tags:[...tags,value.trim()]});
    setTag("");
    setMessage("");
  }
  async function save() {
    if (!fields || busy) return;
    setBusy(true);setMessage("");setError("");
    try {
      const result=await action("server-properties-save-v1",{serviceId,properties:fields});
      const updated=serverProperties(result.properties);
      setSaved(updated);setFields(updated);
      setMessage(s("مشخصات پنل ذخیره شد.","Panel properties saved."));
    } catch {
      setError("save");
    } finally {setBusy(false);}
  }
  return <section className="space-y-4 rounded-2xl border bg-card p-4 sm:p-5">
    <h2 className="text-base font-semibold">{s("یادداشت و برچسب‌های سرور","Server notes and tags")}</h2>
    <p className="text-sm text-muted-foreground">{s("توضیحات و برچسب‌ها در حساب نوین وی‌دی‌اس ذخیره می‌شوند.","Notes and tags are saved in your NOVIN VDS account.")}</p>
    {fields && <form className="space-y-4" onSubmit={event=>{event.preventDefault();void save();}}>
      <div className="flex flex-wrap items-center gap-3 text-sm">
        <label>{s("نام مستعار","Alias")}<Input value={displayText(fields.alias??"",fa)} maxLength={32} disabled={busy}
          onChange={e=>{setFields({...fields,alias:textEdit(fields.alias??"",fa,e.currentTarget)});setMessage("")}}/></label>
        <label className="grid gap-1">{s("رنگ برچسب","Label color")}
          <select className="p-2 rounded-md border bg-background" disabled={busy} value={fields.color??""}
            onChange={e=>{setFields({...fields,color:e.target.value});setMessage("")}}>
            <option value="">{s("بدون رنگ","None")}</option>
            {serviceColors.map((color,i)=><option value={color} key={color}>{s(["آبی","سبز","بنفش","نارنجی","قرمز"][i],color)}</option>)}
          </select>
        </label>
        <label className="flex items-center gap-2"><input type="checkbox" disabled={busy} checked={fields.favorite??false}
          onChange={e=>{setFields({...fields,favorite:e.target.checked});setMessage("")}}/>{s("علاقه‌مندی","Favorite")}</label>
      </div>
      <div className="grid gap-1 text-sm">
        <label className="flex items-center gap-2"><input type="checkbox" disabled={busy} checked={fields.pinned??false}
          onChange={e=>{setFields({...fields,pinned:e.target.checked});setMessage("")}}/>{s("پین در فهرست","Pin in list")}</label>
        <label>{s("پروژه شخصی","Personal project")}<Input value={fields.project??""} maxLength={32} disabled={busy}
          onChange={e=>{setFields({...fields,project:e.target.value});setMessage("")}}/></label>
        <small className="text-muted-foreground">{s("رمز عبور یا کلید خصوصی را در یادداشت ذخیره نکنید.","Do not store passwords or private keys in notes.")}</small>
        <label htmlFor={descriptionId}>{s("توضیحات","Description")}</label>
        <textarea id={descriptionId} rows={3} maxLength={1000} disabled={busy} className="rounded-md border bg-background p-3"
          value={fields.description} onChange={event=>{setFields({...fields,description:event.target.value});setMessage("");}} />
      </div>
      <div className="flex flex-wrap items-end gap-2">
        <label className="grid min-w-0 flex-1 gap-1 text-sm sm:max-w-sm">{s("جست‌وجو یا افزودن برچسب","Find or add a tag")} · {n(tags.length)}/{n(maxServerTags)}
          <Input maxLength={32} value={tag} disabled={busy} onChange={event=>setTag(event.target.value)}
            onKeyDown={event=>{if (event.key==="Enter") {event.preventDefault();addTag();}}} />
        </label>
        <Button type="button" variant="outline" disabled={busy || !canAdd} onClick={()=>addTag()}>{s("افزودن برچسب","Add tag")}</Button>
      </div>
      {!!suggestions.length && tags.length<maxServerTags && <div className="flex flex-wrap items-center gap-2 text-sm">
        <span className="text-muted-foreground">{s("برچسب‌های حساب","Account tags")}</span>
        {suggestions.map(value=><Button type="button" variant="outline" size="sm" key={value} disabled={busy}
          onClick={()=>addTag(value)}>+ <bdi>{value}</bdi></Button>)}
      </div>}
      {!!tags.length && <ul className="flex flex-wrap gap-2">{tags.map(label=>
        <li className="flex items-center gap-1 rounded-full border bg-muted ps-3 text-sm" key={label}>
          <bdi>{label}</bdi><Button type="button" variant="ghost" size="sm" className="rounded-full" disabled={busy}
            aria-label={s("حذف برچسب","Remove tag")+" "+label}
            onClick={()=>{setFields({...fields,tags:tags.filter(item=>item!==label)});setMessage("");}}>×</Button>
        </li>
      )}</ul>}
      <Button type="submit" disabled={busy || JSON.stringify(fields)===JSON.stringify(saved)}>
        {busy?s("در حال ذخیره…","Saving…"):s("ذخیرهٔ مشخصات پنل","Save panel properties")}
      </Button>
    </form>}
    {!fields && !error && <p role="status" className="text-sm">{s("در حال دریافت مشخصات…","Loading properties…")}</p>}
    {error && <div className="space-y-2 text-sm text-destructive">
      <p role="alert">{error==="load"?s("دریافت مشخصات ممکن نشد.","Properties could not be loaded."):s("ذخیرهٔ مشخصات ممکن نشد.","Properties could not be saved.")}</p>
      {error==="load" && <Button variant="outline" onClick={()=>{setError("");setAttempt(value=>value+1);}}>{s("تلاش دوباره","Try again")}</Button>}
    </div>}
    {message && <p role="status" className="text-sm">{message}</p>}
  </section>;
}
