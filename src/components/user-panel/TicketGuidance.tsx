import { Info } from "lucide-react";
import { ticketGuidance } from "@/data/ticketGuidance";
import { usePanelCopy } from "./PanelPrimitives";

export default function TicketGuidance({department, category}: {department:string;category?:string}) {
  const { s,fa } = usePanelCopy();
  return <aside className="rounded-xl border bg-muted p-4 text-sm space-y-2">
    <h3 className="flex items-center gap-2 font-semibold"><Info size={16} />
      {s("نکات مهم قبل از ثبت درخواست","Before sending your request")}
    </h3>
    <p>{ticketGuidance(department,category)[fa?0:1]}</p>
    <p className="text-xs text-muted-foreground">{s(
      "رمز عبور، کد تأیید، کلید خصوصی یا اطلاعات کامل پرداخت را ارسال نکنید.",
      "Do not send passwords, verification codes, private keys or full payment details.")}</p>
  </aside>;
}
