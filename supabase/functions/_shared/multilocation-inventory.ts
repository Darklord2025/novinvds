// Sales approvals expire independently of the general datacenter reference catalog.
export interface LocationApproval {
  location: string;
  provider: string;
  verifiedAt: string;
  expiresAt: string;
}
export const locationApprovals: readonly LocationApproval[] = [];

export function isApprovedLocation(id: string, approvals = locationApprovals, now = Date.now()) {
  return Boolean(id && !id.startsWith("iran-") && approvals.some(row =>
    row.location === id && row.provider.trim() && Date.parse(row.verifiedAt) <= now && now < Date.parse(row.expiresAt)));
}
