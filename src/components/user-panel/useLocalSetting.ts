import {useContext,useState} from "react";
import {AccountScope} from "./account-scope";
import {usePanelData} from "@/contexts/PanelDataContext";
export function useLocalSetting(key:string,initial:string){
  const user=useContext(AccountScope);
  const {preview}=usePanelData();
  const id=user||(preview?"preview":"");
  const storage="novin.ui."+id+"."+key;
  const [value,setValue]=useState(()=>{try{return id?localStorage.getItem(storage)??initial:initial}catch{return initial}});
  return [value,(next:string)=>{setValue(next);try{if(id)localStorage.setItem(storage,next)}catch{/* session only */}}] as const;
}
