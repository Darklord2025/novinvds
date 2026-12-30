import {notice} from "@/components/ui/panel-notice";

export async function copyReferral(value:string, success:string, fa:boolean){
  if (!value) return;
  try {
    await navigator.clipboard.writeText(value);
  } catch {
    window.prompt(fa?"کپی خودکار ممکن نشد. متن را دستی کپی کنید.":"Clipboard unavailable. Copy the text manually.",value);
    return;
  }
  notice("referral-copy","success",fa,success);
}
