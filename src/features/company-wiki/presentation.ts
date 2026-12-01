import type { CompanyWiki } from "./model";

type Section = CompanyWiki["sections"][number];
const scheduledTarget =
  /^([^:]+):\s*((?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)\s+\d{1,2})\s+target$/;

export function milestoneTargets(section: Section | undefined) {
  const snapshot = section?.rows.find(({ label }) => label.startsWith("Milestone snapshot"));
  if (!snapshot) return [];
  return snapshot.text.split(/\.\s+|\.$/).flatMap((sentence) => {
    const match = scheduledTarget.exec(sentence.trim());
    return match ? [{ label: match[1], date: match[2] }] : [];
  });
}
