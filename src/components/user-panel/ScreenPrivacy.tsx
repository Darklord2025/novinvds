import { useLayoutEffect, useState } from "react";
import { EyeOff, Eye } from "lucide-react";
import { Button } from "@/components/ui/button";
import { usePanelCopy } from "./PanelPrimitives";
import { usePanelData } from "@/contexts/PanelDataContext";

const storage="nv.screen-mask";
function enabled(){
  try{return sessionStorage.getItem(storage)==="on"}catch{return false}
}

// Presentation only. Leave source values and accessible labels intact.
// Scan added/changed text, including portals, without rewriting React nodes.
export default function ScreenPrivacy(){
  const {s}=usePanelCopy();
  const {data}=usePanelData();
  const [active,toggle]=useState(enabled);
  const title=active?s("پایان پوشاندن اطلاعات","Stop masking data"):s("پوشاندن اطلاعات هنگام اشتراک صفحه","Mask data for screen sharing");
  useLayoutEffect(()=>{
    try{sessionStorage.setItem(storage,active?"on":"off")}catch{/* session storage optional */}
    function shortcut(e:KeyboardEvent){
      if(!e.repeat&&e.altKey&&e.shiftKey&&e.code==="KeyP"){
        e.preventDefault();toggle(value=>!value);
      }
    }
    window.addEventListener("keydown",shortcut);
    return ()=>window.removeEventListener("keydown",shortcut);
  },[active]);
  useLayoutEffect(()=>{
    if(!active)return;
    const tokens=new Set([data.profile.name,data.profile.company,data.profile.email,data.profile.username,
      ...data.services.flatMap(v=>[v.id,v.name,v.panelLabel?.alias,v.panelLabel?.project]),
      ...data.tickets.map(v=>v.id),...data.requests.map(v=>v.id)].filter(Boolean));
    const sensitive=(text:string)=>/[\p{N}@]|(?:[\da-f]{0,4}:){2}|(?:\w[\w-]*\.)+[a-z]{2,}/iu.test(text)
      || tokens.has(text.trim());
    const mark=(node:Element)=>{
      if(node.matches("script,style,noscript,svg,path"))return;
      const privateText=Array.from(node.childNodes).some(child=>child.nodeType===Node.TEXT_NODE&&sensitive(child.textContent||""));
      node.toggleAttribute("data-nv-mask",privateText);
    };
    function scan(root:Element){
      mark(root);
      root.querySelectorAll("*").forEach(mark);
    }
    document.body.classList.add("nv-sharing");
    scan(document.body);
    const observer=new MutationObserver(records=>{
      for(const r of records){
        const el=r.target instanceof Element?r.target:r.target.parentElement;
        if(el)mark(el);
        for(const child of Array.from(r.addedNodes))if(child instanceof Element)scan(child);
      }
    });
    observer.observe(document.body,{subtree:true,characterData:true,childList:true});
    return ()=>{
      observer.disconnect();
      document.body.classList.remove("nv-sharing");
      document.querySelectorAll("[data-nv-mask]").forEach(el=>el.removeAttribute("data-nv-mask"));
    };
  },[active,data]);
  return <Button size="icon" variant={active?"default":"ghost"} onClick={()=>toggle(!active)}
    aria-pressed={active} aria-label={title} aria-keyshortcuts="Alt+Shift+P" title={title+" · Alt Shift P"}>
    {active?<EyeOff size={17}/>:<Eye size={17}/>}
  </Button>;
}
