import { useState } from "react";
import { Button } from "@/components/ui/button";
import { usePanelCopy } from "./PanelPrimitives";

export default function PreviewBankAccounts({owner}:{owner:string}){
  const {s,fa,n}=usePanelCopy();
  const [accounts,setAccounts]=useState(["01"]);
  return <section data-demo-bank className="rounded-2xl border bg-card p-5 space-y-4">
    <h2 className="font-bold">{s("حساب‌های بانکی آزمایشی","Demo bank accounts")} · {n(accounts.length)} / {n(3)}</h2>
    <p>{s("فقط برای تمرین با دادهٔ ساختگی. ثبت بانکی و تأیید مالکیت انجام نمی‌شود.","Synthetic examples only. No registration or ownership verification.")}</p>

    {accounts.map(ref=><div key={ref} className="flex items-center flex-wrap gap-2 border-b py-2 text-sm">
      <span>{s("بانک نمونه","Demo bank")}</span><bdi>{owner}</bdi><bdi dir="ltr">DEMO ••••{n(ref)}</bdi><span className="me-auto text-muted-foreground">{s("تأیید نشده","Unverified")}</span>
      {(["edit","remove"] as const).map(kind=><Button key={kind} size="sm" variant="outline" asChild>
        <a href={"?mode=panel&lang="+(fa?"fa":"en")+"&tab=tickets&newTicket=1&department=billing&bankDemo="+kind+ref}>
          {kind==="edit"?s("درخواست ویرایش","Request edit"):s("درخواست حذف","Request removal")}
        </a>
      </Button>)}
    </div>)}
    <Button disabled={!owner||accounts.length>=3} onClick={()=>setAccounts(a=>a.length<3?[...a,"0"+(a.length+1)]:a)}>
      {s("افزودن حساب نمونه","Add demo account")}
    </Button>
  </section>
}
