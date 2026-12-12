export interface FinanceAdviceInputV1 {
  version: 1;
  requestId: string;
  kind: "bank-verification" | "bank-deposit" | "withdraw";
  amountToman: number | null;
  checks: {
    ownershipMatch: boolean | null;
    referenceDuplicate: boolean;
    amountMatch: boolean | null;
    destinationMatch: boolean | null;
    evidencePresent: boolean;
  };
  requestsInPastDay: number;
}

export interface FinanceAdviceV1 {
  version: 1;
  requestId: string;
  recommendation: "approve" | "reject" | "escalate";
  flags: string[];
}

export type FinanceAdvisorV1 = (input: FinanceAdviceInputV1) => FinanceAdviceV1 | Promise<FinanceAdviceV1>;

export const deterministicFinanceAdvisor: FinanceAdvisorV1 = (input) => {
  const { checks } = input;
  const flags: string[] = [];
  if (checks.ownershipMatch === false) flags.push("ownership-mismatch");
  if (checks.referenceDuplicate) flags.push("duplicate-reference");
  if (checks.amountMatch === false) flags.push("amount-mismatch");
  if (checks.destinationMatch === false) flags.push("destination-mismatch");
  const mismatch = flags.length > 0;
  if (!checks.evidencePresent) flags.push("missing-evidence");
  if (checks.ownershipMatch === null || checks.amountMatch === null || checks.destinationMatch === null)
    flags.push("verification-incomplete");
  if (input.requestsInPastDay >= 5) flags.push("high-request-frequency");
  return {
    version: 1, requestId: input.requestId, flags,
    recommendation: mismatch ? "reject" : flags.length ? "escalate" : "approve",
  };
};
