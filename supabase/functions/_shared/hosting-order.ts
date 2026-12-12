import { canonicalDomain } from "./domain-name.ts";
import {
  hostingPlans,
  validHostingResources,
  type HostingResources,
} from "../../../src/data/hostingCatalog.ts";
import { validDatacenter } from "../../../src/data/datacenters.ts";
import { addonsFor } from "../../../src/data/serviceAddons.ts";

export const hostingAddons = addonsFor("hosting");

export function fixedHostingPlan(id: string) {
  return hostingPlans.find((plan) => plan.id === id);
}

export function hostingResources({ cpu, ramGB, diskGB, trafficGB, sites }: HostingResources): HostingResources {
  return { cpu, ramGB, diskGB, trafficGB, sites };
}

export function hostingAddonEstimate(addons: string[], months: number) {
  return hostingAddons.reduce((sum, addon) =>
    sum + (addons.includes(addon.id) ? addon.price * months : 0), 0);
}

export function hostingQuoteMeta(input: unknown) {
  if (!input || typeof input !== "object") throw Error("Invalid hosting order");
  const meta = input as Record<string, unknown>;
  const { catalogId, billing, country, datacenterId, workload } = meta;
  if (typeof country !== "string" || typeof datacenterId !== "string" ||
      !validDatacenter(country, datacenterId)) throw Error("Invalid hosting location");
  if (typeof workload !== "string" ||
      !["linux", "wordpress", "windows", "python", "nodejs", "download"].includes(workload))
    throw Error("Invalid hosting workload");
  if (billing !== "monthly" && billing !== "yearly" && billing !== "usage")
    throw Error("Invalid hosting billing period");

  const plan = typeof catalogId === "string" ? fixedHostingPlan(catalogId) : undefined;
  if (!plan && catalogId !== "custom") throw Error("Unknown hosting plan");
  if (plan && billing === "usage") throw Error("Fixed plans require a fixed billing period");

  const requested = plan ?? meta.resources;
  if (!requested || typeof requested !== "object" || !validHostingResources(requested as HostingResources))
    throw Error("Invalid hosting resources");
  const hours = meta.estimatedAllocationHours;
  if (billing === "usage" && (typeof hours !== "number" || !Number.isFinite(hours) || hours < 0 || hours > 744))
    throw Error("Invalid hosting allocation hours");

  const addons = meta.addons === undefined ? [] : meta.addons;
  if (!Array.isArray(addons) || addons.length > hostingAddons.length ||
      new Set(addons).size !== addons.length ||
      !addons.every((id) => hostingAddons.some((addon) => addon.id === id)))
    throw Error("Invalid hosting add-ons");
  const domain = meta.domain;
  if (domain !== undefined && (typeof domain !== "string" || domain.length > 253))
    throw Error("Invalid hosting domain");
  return {
    catalogId: plan?.id ?? "custom",
    location: country === "ir" ? "ir" : "eu",
    country, datacenterId, workload, billing,
    resources: hostingResources(requested as HostingResources),
    ...(billing === "usage" ? { estimatedAllocationHours: hours } : {}),
    ...(typeof domain === "string" && domain.trim() ? { domain: canonicalDomain(domain) } : {}),
    addons,
    requiresQuote: true,
    pricingStatus: "proposal",
    inventoryVerified: false,
    metered: billing === "usage",
  };
}
