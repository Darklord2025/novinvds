import {TicketExitContext} from "./useTicketExit";
import {searchEdit} from "@/lib/panel-display-text";
import {knowledgeArticles} from "@/data/knowledgeArticles";
import {useNavigate} from "react-router-dom";
import {searchTerm,serviceMatch} from "./SectionSearch";
import {useContext,useEffect,useState} from "react";
import {usePanelData} from "@/contexts/PanelDataContext";
import {usePanelCopy} from "./PanelPrimitives";
import {Dialog,DialogContent,DialogTitle} from "@/components/ui/dialog";
import {Command,CommandInput,CommandList,CommandEmpty,CommandGroup,CommandItem} from "@/components/ui/command";
import type {NavigationHandlers} from "@/services/panelNavigationService";
import type {SidebarItem} from "@/data/sidebarItems";
import {searchText} from "@/lib/localized-number";

export default function PanelSearch({navigation,menu,activeTab,open,setOpen}:{
  navigation:NavigationHandlers;menu:SidebarItem[];activeTab:string;open:boolean;setOpen:(v:boolean)=>void;
}){
  const exit=useContext(TicketExitContext);
  const navigate=useNavigate();
  const {data}=usePanelData();
  const {s,fa,n}=usePanelCopy();
  const [recent,setRecent]=useState<string[]>([]);
  const [scope,setScope]=useState("");
  const [query,setQuery]=useState("");
  useEffect(()=>{
    const key=(e:KeyboardEvent)=>{
      if((e.ctrlKey||e.metaKey)&&e.code==="KeyK"&&!document.querySelector('[role="dialog"]')){
        e.preventDefault();setOpen(true);
      }
    };
    window.addEventListener("keydown",key);
    return ()=>window.removeEventListener("keydown",key);
  },[setOpen]);
  useEffect(()=>{setRecent(prev=>[activeTab,...prev.filter(id=>id!==activeTab)].slice(0,10))},[activeTab]);
  useEffect(()=>{if(!open){setQuery("");setScope("")}},[open]);
  if(!open)return null;
  function flatten(items:SidebarItem[]):SidebarItem[]{
    return items.flatMap(item=>[item,...flatten(item.submenu??[])]);
  }
  const pages=flatten(menu);
  const selected=pages.find(page=>page.id===scope);
  const visible=selected?flatten([selected]):pages;
  const allowed=(id:string)=>visible.some(page=>page.id===id);
  const caption=(item:SidebarItem)=>fa?item.label:item.en||item.label;
  const hits:{label:string;kind:string;go:()=>void;filter:boolean}[]=[];
  const q=searchTerm(query);
  function add(label:string,kind:string,go:()=>void,keys="",filter=false){
    if(searchText([label,kind,keys].join(" ")).includes(q)&&hits.filter(h=>h.kind===kind).length<(q?6:40))hits.push({label,kind,go,filter});
  }
  const recents=recent.filter(id=>id!==activeTab&&id!==scope).map(id=>visible.find(page=>page.id===id)).filter((item):item is SidebarItem=>!!item);
  for(const item of [...recents,...visible.filter(page=>page.id!==scope&&!recents.includes(page))]){
    add(caption(item),recents.includes(item)?s("اخیر","Recent"):s("صفحه","Page"),()=>{setScope(item.id);setQuery("")},item.id,true);
  }
  if(q||selected){
    if(allowed("servers"))for(const v of data.services)add([v.panelLabel?.alias,v.name,v.id].filter(Boolean).join(" · "),s("سرویس","Service"),()=>navigation.handleManageService(v.id,v.kind),[v.productName,v.ip,...(v.ips||[]),serviceMatch(v.id,q)?q:""].join(" "));
    if(allowed("domains"))for(const v of data.domains)add(v.domain,s("دامنه","Domain"),()=>navigation.handleManageService(v.id,"domain"));
    if(allowed("invoices"))for(const v of data.invoices)add(v.id,s("فاکتور","Invoice"),()=>navigation.handleViewInvoice(v.id),v.items.map(item=>item.name).join(" "));
    if(allowed("knowledge-base"))for(const article of knowledgeArticles)add(article.title[fa?0:1],s("دانشنامه","Knowledge"),()=>navigate("/blog/"+article.id),article.summary[fa?0:1]);
    if(allowed("tickets"))for(const v of data.tickets)add(n(v.number)+" · "+v.subject,s("تیکت","Ticket"),()=>navigation.handleViewTicket(v.id));
  }
  return <Dialog open={open} onOpenChange={setOpen}>
    <DialogContent dir={fa?"rtl":"ltr"} aria-describedby={undefined} className="max-w-[min(92vw,32rem)] p-4">
      <DialogTitle>{s("جستجو در پنل","Search panel")}</DialogTitle>
      {selected&&<button type="button" className="rounded-full bg-muted px-3 py-1 text-sm justify-self-start" aria-label={s("حذف محدوده","Clear scope")} onClick={()=>setScope("")}>{caption(selected)} ×</button>}
      <Command shouldFilter={false} onKeyDownCapture={e=>{
        if(e.key==="Enter"&&!e.nativeEvent.isComposing){
          e.preventDefault();e.stopPropagation();
          const item=e.currentTarget.querySelector<HTMLElement>('[cmdk-item][aria-selected="true"]');
          if(item?.dataset.filter==="true")item.click();
        }
      }}>
        <CommandInput value={n(query)} onInput={e=>searchEdit(e.currentTarget)} onValueChange={value=>setQuery(value.replace(/[۰-۹٠-٩]/g,d=>String(d.charCodeAt(0)&15)))} placeholder={s("سرویس، IP، دامنه، فاکتور یا تیکت","Service, IP, domain, invoice or ticket")}/>
        <CommandList>
          <CommandEmpty>{s("نتیجه‌ای یافت نشد","No matches")}</CommandEmpty>
          {[...new Set(hits.map(hit=>hit.kind))].map(group=><CommandGroup heading={group} key={group}>{hits.map(({kind,label,go,filter},i)=>kind===group&&<CommandItem key={kind+label+i} data-filter={filter} value={kind+label+i} className="gap-2" onSelect={()=>{if(filter)return go();setOpen(false);if(exit?.current)exit.current(go);else go()}}>
            <bdi className="break-all">{label}</bdi>{filter&&<small className="ms-auto text-muted-foreground">{s("محدوده","Filter")}</small>}
          </CommandItem>)}</CommandGroup>)}
        </CommandList>
      </Command>
    </DialogContent>
  </Dialog>;
}
