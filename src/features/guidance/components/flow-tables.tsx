import Link from "next/link";
import { useT } from "@/shared/i18n/provider";
import { projectPageHref } from "@/shared/navigation/project-href";
import type { FlowStage } from "../model/flows";
import { stageCoverage, stageLabel } from "../model/stage-progress";
import type { Answer, Guidance } from "../model/types";

export function StageTable({
  guidance,
  base,
  currentStage,
}: {
  guidance: Guidance;
  base: string;
  currentStage?: string;
}) {
  const t = useT();
  return (
    <table className="w-full table-fixed text-left text-sm">
      <caption className="sr-only">{t("Project stages")}</caption>
      <thead className="border-b border-line text-xs text-muted">
        <tr>
          <th scope="col" className="py-2 pr-3">
            {t("Stage")}
          </th>
          <th scope="col" className="w-28 py-2 text-right">
            {t("Completion")}
          </th>
        </tr>
      </thead>
      <tbody className="divide-y divide-line">
        {guidance.flow.stages.map((stage) => {
          const coverage = stageCoverage(stage, guidance);
          const percent = coverage.total
            ? Math.round((100 * coverage.answered) / coverage.total)
            : 0;
          return (
            <tr key={stage.id}>
              <th scope="row" className="py-2 pr-3 font-medium wrap-anywhere">
                <Link
                  aria-current={currentStage === stage.id ? "step" : undefined}
                  className="inline-flex min-w-11 min-h-8 items-center underline underline-offset-2 pointer-coarse:min-h-11"
                  href={projectPageHref(base, { stage: stage.id })}
                >
                  {t(stage.name)}
                </Link>
                {coverage.revisit && (
                  <small className="block text-muted">{t("Needs review")}</small>
                )}
              </th>
              <td className="py-2 text-right tabular-nums">
                <span>{percent}%</span>
                <span className="block text-xs text-muted">
                  {coverage.answered}/{coverage.total}{" "}
                  <span className="sr-only">
                    {t("questions answered")} · {t(stageLabel(coverage))}
                  </span>
                </span>
              </td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}

export function QuestionTable({
  stages,
  answerById,
  base,
  readOnly = false,
  groupByStage = false,
}: {
  stages: readonly FlowStage[];
  answerById: ReadonlyMap<string, Answer>;
  base: string;
  readOnly?: boolean;
  groupByStage?: boolean;
}) {
  const t = useT();
  const groups = stages.flatMap((stage) => {
    if (groupByStage) return [{ id: stage.id, label: stage.name, stage, nodes: stage.nodes }];
    const kinds = [
      ["question", "Questions"],
      ["action", "Activities"],
      ["outcome", "Decisions"],
    ] as const;
    return kinds
      .map(([kind, label]) => ({
        id: stage.id + kind,
        label,
        stage,
        nodes: stage.nodes.filter((node) => node.kind === kind),
      }))
      .filter((group) => group.nodes.length);
  });
  return (
    <table className="w-full table-fixed text-left text-sm">
      <caption className="sr-only">{t("Questions and answers")}</caption>
      <thead className="border-b border-line text-xs text-muted">
        <tr>
          <th scope="col" className="w-1/2 py-2 pr-3">
            {t("Question")}
          </th>
          <th scope="col" className="py-2 pl-2">
            {t("Answer")}
          </th>
        </tr>
      </thead>
      {groups.map(({ id, stage, nodes, label }) => (
        <tbody key={id} className="divide-y divide-line">
          <tr>
            <th scope="rowgroup" colSpan={2} className="bg-panel py-2 px-2 text-xs font-semibold">
              {t(label)}
            </th>
          </tr>
          {nodes.map((node) => {
            const answer = answerById.get(node.id);
            const href = projectPageHref(base, { stage: stage.id, node: node.id });
            return (
              <tr key={node.id} className="align-top">
                <th scope="row" className="py-3 pr-3 font-normal wrap-anywhere">
                  <Link
                    prefetch={false}
                    href={href}
                    className="inline-flex min-w-11 items-center pointer-coarse:min-h-11 underline underline-offset-2"
                  >
                    {t(node.question)}
                  </Link>
                </th>
                <td className="py-3 pl-2 wrap-anywhere">
                  {answer?.choice && <p className="m-0">{t(answer.choice)}</p>}
                  {answer?.content && <p className="m-0 whitespace-pre-wrap">{answer.content}</p>}
                  <div className="flex flex-wrap items-baseline gap-x-2 text-xs text-muted">
                    <span>
                      {t(answer?.status ?? "unanswered")}
                      {answer?.needs_review && t(" · revisit")}
                    </span>
                    <Link
                      prefetch={false}
                      href={href}
                      aria-label={t(
                        readOnly ? "View answer for {question}" : "Edit answer for {question}",
                        { question: t(node.question) },
                      )}
                      className="inline-flex min-w-11 items-center pointer-coarse:min-h-11 underline underline-offset-2"
                    >
                      {t(readOnly ? "View" : "Edit")}
                    </Link>
                  </div>
                </td>
              </tr>
            );
          })}
        </tbody>
      ))}
    </table>
  );
}
