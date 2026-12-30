export type ManualFundingMethod = "card2card" | "account" | "transfer";
export type FundingMethod = ManualFundingMethod | "gateway" | "crypto" | "faucetpay";

export type FundingDestinationOption = {
  id: string;
  method: ManualFundingMethod;
  bank_name: string;
  beneficiary: string;
  min_toman: number;
  max_toman: number;
};
export type FundingGateway = {
  id: string;
  label: string;
  min_toman: number;
  max_toman: number;
  fee_toman: number;
};
export type FundingOptions = {
  verified: boolean;
  destinations: FundingDestinationOption[];
  gateways: FundingGateway[];
  cryptoEnabled?: boolean;
  faucetpayEnabled?:boolean;
  partialFailure?:boolean;
};
export type FundingDestination = {
  name: string;
  beneficiary: string;
  card?: string;
  account?: string;
  iban?: string;
  instructions?: { fa?: string; en?: string };
};
export type FundingRequestDetail = {
  receiptSubmittedAt?:string;
  id: string;
  status: string;
  method: FundingMethod;
  amountToman: number;
  crypto?: {address:string; reviewTicket?:number; units:string; rateToman:number; receivedUnits:string; observation?:string; invoiceId?:string};
  paymentCode?: string;
  createdAt?: string;
  updatedAt?: string;
  expiresAt?: string;
  reference?: string;
  rejectionReason?: string;
  destinationName?: string;
  beneficiary?: string;
  destination?: FundingDestination;
};

export function isManualFunding(method: FundingMethod): method is ManualFundingMethod {
  return method === "card2card" || method === "account" || method === "transfer";
}

export const fundingRequestId = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;
