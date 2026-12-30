import {searchEdit} from "@/lib/panel-display-text";
import { useId, useState } from "react";
import { PopoverAnchor } from "@radix-ui/react-popover";
import { Popover, PopoverContent } from "@/components/ui/popover";
import { Input } from "@/components/ui/input";
import { usePanelCopy } from "./PanelPrimitives";
import { searchText } from "@/lib/localized-number";

export const searchTerm=(value:string)=>searchText(value).replace(/^#\s*/,"");
export function serviceMatch(id:string,query:string){
  const key=searchTerm(query).replace(/[\s-]/g,"");
  return !!key&&searchText(id).replace(/[\s-]/g,"").includes(key);
}
type Choice={value:string; label:string};

export function SectionSearch({choices,value,change,className, ...props}:{
  choices:Choice[]; value:string; change:(value:string)=>void; className?:string;
  placeholder:string; "aria-label"?:string;
}){
  const id=useId();
  const {fa,n}=usePanelCopy();
  const [active,setActive]=useState(-1);
  const [focused,focus]=useState(false);
  const open=focused && !!searchTerm(value) && choices.length>0;
  function choose(choice:Choice){
    change(choice.value);
    focus(false);
    setActive(-1);
  }
  return <Popover open={open} onOpenChange={focus}>
    <PopoverAnchor asChild><div className={className}>
      <Input {...props} aria-label={props["aria-label"]||props.placeholder} value={n(value)}
        role="combobox" aria-autocomplete="list" aria-expanded={open} aria-controls={open?id:undefined}
        aria-activedescendant={open&&choices[active]?id+active:undefined}
        onFocus={()=>focus(true)} onBlur={()=>focus(false)}
        onChange={event=>{change(searchEdit(event.currentTarget,n));focus(true);setActive(-1)}}
        onKeyDown={event=>{
          if(!open)return;
          if(event.key==="Escape"){focus(false);setActive(-1)}
          if(event.key==="Enter"&&choices[active]){event.preventDefault();choose(choices[active])}
          if(event.key==="ArrowDown"||event.key==="ArrowUp"){
            event.preventDefault();
            const next=event.key==="ArrowDown"?(active+1)%choices.length:active<=0?choices.length-1:active-1;
            setActive(next);
            document.getElementById(id+next)?.scrollIntoView({block:"nearest"});
          }
        }}/>
    </div></PopoverAnchor>
    <PopoverContent dir={fa?"rtl":"ltr"} id={id} role="listbox" collisionPadding={10}
      onOpenAutoFocus={e=>e.preventDefault()} onCloseAutoFocus={e=>e.preventDefault()}
      className="p-1 w-[min(90vw,max(16rem,var(--radix-popover-trigger-width)))] max-h-[min(16rem,var(--radix-popover-content-available-height))] overflow-auto">
      {choices.map((choice,i)=><button type="button" key={choice.value} tabIndex={-1}
        id={id+i} role="option" aria-selected={active===i}
        className="block rounded p-2 text-start text-sm w-full break-words hover:bg-muted aria-selected:bg-muted"
        onMouseDown={e=>e.preventDefault()} onClick={()=>choose(choice)}>{choice.label}</button>)}
    </PopoverContent>
  </Popover>;
}
