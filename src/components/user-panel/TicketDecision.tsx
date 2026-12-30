import { AlertDialog, AlertDialogContent, AlertDialogTitle, AlertDialogDescription, AlertDialogFooter, AlertDialogCancel, AlertDialogAction } from "@/components/ui/alert-dialog";
import {usePanelCopy} from "./PanelPrimitives";

export default function TicketDecision({open,onOpenChange,onConfirm,discard=false}:{
  open:boolean;onOpenChange:(v:boolean)=>void;onConfirm:()=>void;discard?:boolean;
}){
  const {fa,s}=usePanelCopy();
  return <AlertDialog open={open} onOpenChange={onOpenChange}>
    <AlertDialogContent dir={fa?"rtl":"ltr"}>
      <AlertDialogTitle>{discard?s("از نوشتن تیکت خارج می‌شوید؟","Discard draft?"):s("تیکت بسته شود؟","Close this ticket?")}</AlertDialogTitle>
      <AlertDialogDescription>{discard?s("متن و پیوست‌های ذخیره‌نشده از دست می‌روند.","Unsaved text and attachments will be lost."):s("پس از بستن، ارسال پاسخ ممکن نیست.","You cannot reply after closing.")}</AlertDialogDescription>
      <AlertDialogFooter>
        <AlertDialogCancel>{discard?s("ماندن","Stay"):s("انصراف","Cancel")}</AlertDialogCancel>
        <AlertDialogAction onClick={onConfirm}>{discard?s("خروج بدون ذخیره","Discard"):s("بستن تیکت","Close ticket")}</AlertDialogAction>
      </AlertDialogFooter>
    </AlertDialogContent>
  </AlertDialog>
}
