import {useLayoutEffect,useRef,type ReactNode} from "react";
import CountryFlag from "@/components/public/CountryFlag";
import {locationCountries} from "@/data/publicGeography";

// Native select retains its value and keyboard semantics. Render the same SVGs
// as option backgrounds in browsers supporting customizable select pickers.
export default function CountryOptions({children}:{children:ReactNode}){
  const flags=useRef<HTMLSpanElement>(null);
  useLayoutEffect(()=>{
    const select=flags.current?.previousElementSibling;
    if(!(select instanceof HTMLSelectElement))return;
    select.dataset.countryPicker="";
    for(const option of select.options){
      const index=locationCountries.findIndex(c=>c.id===option.value);
      const flag=flags.current?.children[index];
      if(flag)option.style.backgroundImage='url("data:image/svg+xml,'+encodeURIComponent(new XMLSerializer().serializeToString(flag))+'")';
    }
  },[children]);
  return <>{children}<span hidden ref={flags}>{locationCountries.map(c=><CountryFlag key={c.id} code={c.id} size={16}/>)}</span></>;
}
