import {localizedDigits} from '@/lib/localized-number';
import {usePanelCopy} from './PanelPrimitives';
export default function PanelFooter(_: {onNavigate?:(tab:string)=>void}) {
  const {fa}=usePanelCopy();
  return <footer className="border-t bg-card px-3 py-2 text-xs text-muted-foreground shrink-0 text-center">
    <bdi dir="ltr">© {localizedDigits(new Date().getFullYear(),fa)} NOVIN VDS</bdi>
  </footer>;
}
