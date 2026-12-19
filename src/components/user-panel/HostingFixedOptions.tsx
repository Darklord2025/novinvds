import { Input } from "@/components/ui/input";
import AddonPicker from "./AddonPicker";
import { usePanelCopy } from "./PanelPrimitives";

export default function HostingFixedOptions({ domain, addons, onDomain, onAddons }: {
  domain: string;
  addons: string[];
  onDomain: (value: string) => void;
  onAddons: (value: string[]) => void;
}) {
  const { s } = usePanelCopy();
  return (
    <div className="space-y-4">
      <label className="block space-y-2 text-sm font-medium">
        <span>{s("دامنه فعلی (اختیاری)", "Existing domain (optional)")}</span>
        <Input value={domain} onChange={(e) => onDomain(e.target.value)} dir="ltr"
          inputMode="url" autoCapitalize="none" spellCheck={false} maxLength={253} placeholder="example.com" />
      </label>
      <p className="text-xs text-muted-foreground">
        {s("ثبت یا انتقال دامنه از بخش دامنه انجام می‌شود.", "Use the domains section to register or transfer a domain.")}
      </p>
      <details className="rounded-xl border p-4">
        <summary className="cursor-pointer text-sm font-semibold">
          {s("افزونه‌های اختیاری", "Optional add-ons")}
        </summary>
        <div className="mt-4"><AddonPicker kind="hosting" value={addons} onChange={onAddons} /></div>
      </details>
    </div>
  );
}
