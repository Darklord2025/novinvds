import type { UnifiedService } from "@/data/userServices";
import { serviceIPs } from "@/lib/serviceIdentity";
import { usePanelCopy } from "./PanelPrimitives";

export default function ServiceAddresses({ service }: {service: UnifiedService}) {
  const {s,n}=usePanelCopy();
  const [first,...rest]=serviceIPs(service);
  if (!first) return null;
  const address=(ip:typeof first)=><bdi key={ip.address} dir="ltr" className="block break-all font-mono">{ip.address}</bdi>;
  return <div className="text-xs flex flex-wrap items-start gap-x-3 gap-y-1">
    {address(first)}
    {!!rest.length && <details className="min-w-0">
      <summary className="cursor-pointer font-medium text-blue-700 dark:text-blue-300">
        {s(n(rest.length)+" نشانی دیگر",n(rest.length)+" more IPs")}
      </summary>
      <div className="mt-1 grid gap-1">{rest.map(address)}</div>
    </details>}
  </div>;
}
