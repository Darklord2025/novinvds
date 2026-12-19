import {useEffect,useState} from "react";
import {usePanelData} from "@/contexts/PanelDataContext";
import {usePanelCopy} from "./PanelPrimitives";
import {Dialog,DialogContent,DialogTitle} from "@/components/ui/dialog";
import {Command,CommandInput,CommandList,CommandEmpty,CommandItem} from "@/components/ui/command";
import type {NavigationHandlers} from "@/services/panelNavigationService";
import type {SidebarItem} from "@/data/sidebarItems";
import {searchText} from "@/lib/localized-number";

export default function PanelSearch({navigation,menu,activeTab,open,setOpen}:{
  navigation:NavigationHandlers;menu:SidebarItem[];activeTab:string;open:boolean;setOpen:(v:boolean)=>void;
}){
  const {data}=usePanelData();
  const {s,fa,n}=usePanelCopy();
  const [recent,setRecent]=useState<string[]>([]);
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
  useEffect(()=>{if(!open)setQuery("")},[open]);
  if(!open)return null;
  const pages=menu.flatMap(item=>item.submenu||[item]).filter(item=>!item.submenu);
  const hits:{label:string;kind:string;go:()=>void}[]=[];
  const q=searchText(query);
  function add(label:string,kind:string,go:()=>void,keys=""){
    if(hits.length<40&&searchText([label,kind,keys].join(" ")).includes(q))hits.push({label,kind,go});
  }
  const recents=recent.filter(id=>id!==activeTab).map(id=>pages.find(page=>page.id===id)).filter((item):item is SidebarItem=>!!item);
  for(const item of [...recents,...pages.filter(page=>!recents.includes(page))]){
    add(fa?item.label:item.en||item.id,recents.includes(item)?s("اخیر","Recent"):s("صفحه","Page"),()=>navigation.handleSidebarClick(item.id),item.id);
  }
  if(q){
    for(const v of data.services)add([v.panelLabel?.alias,v.name,v.id].filter(Boolean).join(" · "),s("سرویس","Service"),()=>navigation.handleManageService(v.id,v.kind),[v.productName,v.ip,...(v.ips||[])].join(" "));
    for(const v of data.domains)add(v.domain,s("دامنه","Domain"),()=>navigation.handleManageService(v.id,"domain"));
    for(const v of data.invoices)add(v.id,s("فاکتور","Invoice"),()=>navigation.handleViewInvoice(v.id),v.items.map(item=>item.name).join(" "));
    for(const v of data.tickets)add(n(v.number)+" · "+v.subject,s("تیکت","Ticket"),()=>navigation.handleViewTicket(v.id));
  }
  return <Dialog open={open} onOpenChange={setOpen}>
    <DialogContent dir={fa?"rtl":"ltr"} aria-describedby={undefined} className="max-w-[min(92vw,32rem)] p-4">
      <DialogTitle>{s("جستجو در پنل","Search panel")}</DialogTitle>
      <Command shouldFilter={false}>
        <CommandInput value={query} onValueChange={setQuery} placeholder={s("سرویس، IP، دامنه، فاکتور یا تیکت","Service, IP, domain, invoice or ticket")}/>
        <CommandList>
          <CommandEmpty>{s("نتیجه‌ای یافت نشد","No matches")}</CommandEmpty>
          {hits.map(({kind,label,go},i)=><CommandItem key={i} value={String(i)} className="gap-2" onSelect={()=>{setOpen(false);go()}}>
            <small className="text-muted-foreground shrink-0">{kind}</small><bdi className="break-all">{label}</bdi>
          </CommandItem>)}
        </CommandList>
      </Command>
    </DialogContent>
  </Dialog>;
}
