import { validOs, panelsFor, type OsSelection } from "./operating-systems.ts";
import { locations, customVpsEstimate, virtualPlans, hourlyPlans, multilocationPlans } from "./vps-catalog.ts";
import { isApprovedLocation } from "./multilocation-inventory.ts";

type Order = {
  id?: unknown;
  type?: unknown;
  meta?: {
    plan?: { id?: unknown } & Partial<Parameters<typeof customVpsEstimate>[0]>;
    location?: unknown;
    mode?: unknown;
    osSelection?: OsSelection;
    resources?: Parameters<typeof customVpsEstimate>[0];
    controlPanel?: unknown;
    hypervisor?: unknown;
  };
};

// Only new cart lines go through this boundary. Renewal uses the existing service.
// The provider still has to quote the exact request and confirm inventory.
export function validateVpsOrder(item: Order) {
  const sku = String(item.id ?? "");
  const m = item.meta;
  const plan = String(m?.plan?.id ?? "");
  if (item.type !== "vps") {
    if (/^(vps-)?order-vps-/.test(plan) || /^vps-(order-vps-|flex-)/.test(sku))
      throw Error("Invalid VPS line type");
    return;
  }
  if (/order-vps-(linux-ir|windows-ir|ir)(-|$)/.test(plan + "-" + sku))
    throw Error("This VPS product has been retired");
  const os = m?.osSelection;
  if (!os || !validOs(os) || os.family === "hypervisor" || m?.hypervisor != null ||
      (m?.controlPanel && m.controlPanel !== "none" && !panelsFor(os).some(panel => panel.id === m.controlPanel && panel.license!=="commercial")))
    throw Error("Invalid OS or control panel for this VPS");
  const location = String(m?.location ?? "");
  if (!locations.some(row => row.id === location)) throw Error("Unknown VPS location");
  if (/^vps-flex-\d+$/.test(sku) && !plan && m?.resources && !m.mode) {
    customVpsEstimate(m.resources);
    return;
  }
  if (sku !== "vps-" + plan && !sku.startsWith("vps-" + plan + "-") && !sku.startsWith("vps-"+plan+"~"))
    throw Error("VPS plan does not match the order");
  const match = /^order-vps(?:-(linux|windows|mikrotik|custom|storage|managed|hourly|daily|multilocation|ubuntu-desktop))?-([a-z0-9]+)$/.exec(plan);
  if (!match) throw Error("Unknown VPS profile");
  const [, profile, id] = match;
  const family = profile === "mikrotik" ? "appliance" : profile;
  if ((["linux", "windows", "appliance"].includes(family) && os.family !== family) ||
      ((!profile || family === "linux" || family === "windows") && location.startsWith("iran-")))
    throw Error("Invalid OS family or region for this VPS product");
  if (profile === "custom") {
    if (id !== "flex" || m?.mode !== "virtual") throw Error("Invalid custom plan");
    customVpsEstimate(m.plan as Parameters<typeof customVpsEstimate>[0]);
    return;
  }
  const mode = m?.mode;
  if (profile && (profile === "multilocation" ? "multilocation" : profile === "hourly" ? "hourly" : "virtual") !== mode)
    throw Error("Invalid VPS mode");
  if (mode === "multilocation" && !isApprovedLocation(location))
    throw Error("No verified multi-location inventory available");
  const plans = mode === "virtual" ? virtualPlans : mode === "hourly" ? hourlyPlans :
    mode === "multilocation" ? multilocationPlans : [];
  if (!plans.some(row => row.id === id)) throw Error("Unknown VPS plan");
}
