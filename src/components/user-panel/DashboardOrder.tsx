import {Children,useState,type ReactNode} from "react";
import {useLocalSetting} from "./useLocalSetting";
import {usePanelCopy} from "./PanelPrimitives";
export default function DashboardOrder({children}:{children:ReactNode}){
  const {s}=usePanelCopy();
  const [editing,edit]=useState(false);
  const [saved,save]=useLocalSetting("cards","0123");
  const order=(saved.split("").sort().join("")==="0123"?saved:"0123").split("");
  const names=[s("تراکنش‌ها","Transactions"),s("فاکتورها","Invoices"),s("تیکت‌ها","Tickets"),s("سررسیدها","Renewals")];
  const cards=Children.toArray(children);
  function move(i:number,j:number){
    if(i<0||j<0||i>3||j>3)return;
    const list=order.slice();list.splice(j,0,...list.splice(i,1));save(list.join(""));
  }
  return <>
    <div className="text-sm space-y-2">
      <button className="border rounded-lg px-3 py-2" aria-expanded={editing} onClick={()=>edit(!editing)}>{s("شخصی‌سازی داشبورد","Customize dashboard")}</button>
      {editing&&<div className="grid gap-2 sm:grid-cols-2">{order.map((id,i)=>
        <div className="flex items-center border rounded-lg px-3 py-1 cursor-grab" key={id} draggable
          onDragStart={e=>e.dataTransfer.setData("application/x-novin-card",id)}
          onDragOver={e=>e.preventDefault()} onDrop={e=>{e.preventDefault();move(order.indexOf(e.dataTransfer.getData("application/x-novin-card")),i)}}>
          <span className="flex-1">{names[+id]}</span>
          {[-1,1].map(d=><button key={d} className="size-10 disabled:opacity-30" disabled={!order[i+d]} aria-label={names[+id]+" "+(d<0?s("بالا","Up"):s("پایین","Down"))} onClick={()=>move(i,i+d)}>{d<0?"↑":"↓"}</button>)}
        </div>)}
        <button className="text-primary" onClick={()=>save("0123")}>{s("بازنشانی ترتیب","Reset order")}</button>
      </div>}
    </div>
    <div className="grid lg:grid-cols-2 lg:auto-rows-fr gap-3 [&>*]:min-w-0" data-dashboard-recent>{order.map(id=>cards[+id])}</div>
  </>;
}
