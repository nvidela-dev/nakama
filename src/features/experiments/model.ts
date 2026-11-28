import type { MembershipRole } from "@/shared/contracts/database.generated";

export function canEditExperiments(role: MembershipRole) {
  return role === "owner" || role === "member";
}

export type {
  Experiment,
  LabRun,
  LabPlan,
  LabEvidence,
  LabReview,
  LabProposal,
} from "./server/experiments";
export type { Plan, LabOperation } from "./input";
