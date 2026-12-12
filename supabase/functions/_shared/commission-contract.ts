// Public panel-action v1 shapes. These contain no banking or provider credentials.
export const commissionTransferLimit = 100_000_000_000;
export const commissionTransferPageSize = 12;

export interface CommissionBalances {
  availableToman: number;
  creditAvailableToman: number;
  reservedToman: number;
  confirmedToman: number;
  pendingToman: number;
  transferredToman: number;
  reversedToman: number;
}
export interface CommissionReceipt {
  id: string;
  trackingNumber: string;
  at: string;
  grossToman: number;
  feeToman: number;
  netToman: number;
  source: "commission";
  destination: "credit";
  status: "completed";
  history: { at: string; status: "requested" | "completed" }[];
}
export interface CommissionTransferDetail {
  receipt: CommissionReceipt;
  tickets: { id: string; number: number; status: "open" | "answered" | "closed" }[];
  openTicket: { id: string; number: number } | null;
}
