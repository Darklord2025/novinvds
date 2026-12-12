import type { CommissionReceipt } from "../../supabase/functions/_shared/commission-contract";

const requestedAt = "2026-10-15T08:30:00.000Z";
const at = "2026-10-15T08:30:01.000Z";
export const previewCommissionReceipt: CommissionReceipt = {
  id: "80c094f1-0e86-41f5-a29f-a5722960beea",
  trackingNumber: "DEMO-CT-20261015", at,
  grossToman: 125000, feeToman: 0, netToman: 125000,
  source: "commission", destination: "credit", status: "completed",
  history: [{at:requestedAt,status:"requested"},{at,status:"completed"}],
};
