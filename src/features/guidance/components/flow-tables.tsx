import Link from "next/link";
import { Fragment, useId, type ReactNode } from "react";
import { Button } from "@/shared/ui/button";
import { Icon } from "@/shared/ui/icon";
import { useT } from "@/shared/i18n/provider";
import { projectPageHref } from "@/shared/navigation/project-href";
import type { FlowNode, FlowStage } from "../model/flows";
import { CompletionBar, workspaceTableLink } from "@/shared/ui/workspace-table";
import { stageCoverage, stageLabel } from "../model/stage-progress";
import type { Answer, Guidance } from "../model/types";

export function StageTable({
  guidance,
  base,
  expansion,
}: {
  guidance: Guidance;
  base: string;
  expansion?: {
    expanded: ReadonlySet<string>;
    onToggle: (stage: string) => void;
    renderStage: (stage: FlowStage) => ReactNode;
    editingStage?: string | undefined;
  };
}) {
  const t = useT();
  const id = useId();
  return (
    <table className="w-full table-fixed text-left text-sm">
      <caption className="sr-only">{t("Project stages")}</caption>
      <thead className="border-b border-line text-xs text-muted">
        <tr>
          <th scope="col" className="py-2 pr-3">
            {t("Stage")}
          </th>
          <th scope="col" className="w-28 py-2 text-right sm:w-40">
            {t("Completion")}
          </th>
        </tr>
      </thead>
      {guidance.flow.stages.map((stage) => {
        const coverage = stageCoverage(stage, guidance);
        const expanded = expansion?.expanded.has(stage.id) ?? false;
        const panelId = `${id}-${stage.id}`;
        const label = t(stage.name);
        return (
          <tbody key={stage.id} className="border-b border-line last:border-b-0">
            <tr data-stage={stage.id}>
              <th scope="row" className="py-2 pr-3 font-medium wrap-anywhere">
                {expansion ? (
                  <div className="flex min-w-0 items-center gap-1">
                    <Button
                      variant="ghost"
                      size="small"
                      aria-expanded={expanded}
                      aria-controls={panelId}
                      onClick={() => expansion.onToggle(stage.id)}
                      className="min-h-8 min-w-0 gap-1.5 text-left max-[700px]:min-h-11 whitespace-normal! hover:text-lime!"
                    >
                      <Icon name={expanded ? "chevronDown" : "chevronRight"} />
                      <span className="min-w-0 wrap-anywhere">{label}</span>
                    </Button>
                    <Link
                      href={projectPageHref(
                        base,
                        new URLSearchParams({ stage: stage.id, comments: "1" }),
                      )}
                      prefetch={false}
                      scroll={false}
                      title={t("Comments for {stage}", { stage: label })}
                      aria-label={t("Comments for {stage}", { stage: label })}
                      className="inline-grid size-8 shrink-0 place-items-center rounded text-muted! hover:text-ink! focus-visible:outline-2 focus-visible:outline-lime pointer-coarse:size-11 max-[700px]:size-11"
                    >
                      <Icon name="discussion" />
                    </Link>
                  </div>
                ) : (
                  <Link
                    className={`inline-flex min-w-11 min-h-8 items-center ${workspaceTableLink} pointer-coarse:min-h-11`}
                    href={projectPageHref(base, { stage: stage.id })}
                  >
                    {label}
                  </Link>
                )}
                {coverage.revisit && (
                  <small className="block text-muted">{t("Needs review")}</small>
                )}
              </th>
              <td className="py-2 text-right tabular-nums">
                <CompletionBar
                  completed={coverage.answered}
                  total={coverage.total}
                  label={`${label} · ${t("questions answered")} · ${t(stageLabel(coverage))}`}
                  showCount
                />
              </td>
            </tr>
            {expansion && (
              <tr hidden={!expanded}>
                <td
                  colSpan={2}
                  id={panelId}
                  className="border-t border-line bg-bg px-2 py-2 sm:px-4"
                >
                  {(expanded || expansion.editingStage === stage.id) &&
                    expansion.renderStage(stage)}
                </td>
              </tr>
            )}
          </tbody>
        );
      })}
    </table>
  );
}

export function QuestionTable({
  stages,
  answerById,
  base,
  readOnly = false,
  groupByStage = false,
  activeNodeId,
  renderEditor,
}: {
  stages: readonly FlowStage[];
  answerById: ReadonlyMap<string, Answer>;
  base: string;
  readOnly?: boolean;
  groupByStage?: boolean;
  activeNodeId?: string | undefined;
  renderEditor?: ((node: FlowNode) => ReactNode) | undefined;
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
            const editing = node.id === activeNodeId && !!renderEditor;
            return (
              <Fragment key={node.id}>
                <tr className="align-top">
                  <th scope="row" className="py-3 pr-3 font-normal wrap-anywhere">
                    <Link
                      prefetch={false}
                      scroll={false}
                      href={href}
                      className={`inline-flex min-w-11 items-center pointer-coarse:min-h-11 ${workspaceTableLink}`}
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
                        scroll={false}
                        href={href}
                        aria-label={t(
                          readOnly ? "View answer for {question}" : "Edit answer for {question}",
                          { question: t(node.question) },
                        )}
                        className={`inline-flex min-w-11 items-center pointer-coarse:min-h-11 ${workspaceTableLink}`}
                      >
                        {t(readOnly ? "View" : "Edit")}
                      </Link>
                    </div>
                  </td>
                </tr>
                {editing && (
                  <tr>
                    <td colSpan={2} className="py-2">
                      {renderEditor(node)}
                    </td>
                  </tr>
                )}
              </Fragment>
            );
          })}
        </tbody>
      ))}
    </table>
  );
}
