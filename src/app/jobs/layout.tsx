import type { ReactNode } from "react";
import { jobSearchTypography } from "@/features/jobs/heuristics-layout";

export default function JobsLayout({ children }: { children: ReactNode }) {
  return <div className={jobSearchTypography}>{children}</div>;
}
